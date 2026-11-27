// Generates deterministic IDs for the seed data, writes src/data/seed.json
// (used by Demo Mode) and injects matching INSERTs into supabase/schema.sql.
// Usage: npm run seed:sql
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(join(root, "src/data/seed-source.json"), "utf8"));

const hex = (n, w) => n.toString(16).padStart(w, "0");
// prefix: 1 bar, 2 deal, 3 event, 4 menu, 5 wait, 6 vibe
const uid = (prefix, bar, idx = 0) => `${prefix}0000000-0000-4000-8000-${hex(bar, 2)}${hex(idx, 10)}`;

const q = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const arr = (a) => `array[${a.map(q).join(",")}]::text[]`;
const intArr = (a) => `'{${a.join(",")}}'::smallint[]`;
const ago = (m) => `now() - interval '${m} minutes'`;
const TONIGHT = `(((now() at time zone 'America/New_York') - interval '4 hours')::date)`;

const bars = src.bars.map((b, i) => {
  const n = i + 1;
  return {
    ...b,
    id: uid(1, n),
    deals: b.deals.map((d, j) => ({ ...d, id: uid(2, n, j + 1) })),
    events: b.events.map((e, j) => ({ ...e, id: uid(3, n, j + 1) })),
    menu: b.menu.map((m, j) => ({ ...m, id: uid(4, n, j + 1), sort_order: j })),
    waits: b.waits.map((w, j) => ({ ...w, id: uid(5, n, j + 1) })),
    vibes: b.vibes.map((v, j) => ({ ...v, id: uid(6, n, j + 1) })),
  };
});

writeFileSync(join(root, "src/data/seed.json"), JSON.stringify({ bars }, null, 2) + "\n");

const L = [];
L.push("insert into public.bars (id, slug, name, address, description, tags, music, price_level, hours, staff_wait_bucket, capacity_status, cover_charge, staff_updated_at) values");
L.push(bars.map((b) => `  (${q(b.id)}, ${q(b.slug)}, ${q(b.name)}, ${q(b.address)}, ${q(b.description)}, ${arr(b.tags)}, ${q(b.music)}, ${q(b.price_level)}, ${q(JSON.stringify(b.hours))}::jsonb, ${b.staff ? b.staff.bucket : "null"}, ${q(b.staff?.capacity)}, ${q(b.staff?.cover)}, ${b.staff ? ago(b.staff.minutesAgo) : "null"})`).join(",\n"));
L.push("on conflict (id) do nothing;\n");

const deals = bars.flatMap((b) => b.deals.map((d) => `  (${q(d.id)}, ${q(b.id)}, ${q(d.title)}, ${q(d.category)}, ${intArr(d.days)}, ${q(d.time_label)}, ${q(d.price)}, ${q(d.details)})`));
L.push("insert into public.deals (id, bar_id, title, category, days, time_label, price, details) values");
L.push(deals.join(",\n"));
L.push("on conflict (id) do nothing;\n");

const events = bars.flatMap((b) => b.events.map((e) => `  (${q(e.id)}, ${q(b.id)}, ${q(e.title)}, ${q(e.category)}, ((${TONIGHT} + ${e.dayOffset}) + time '${e.time}') at time zone 'America/New_York', ${q(e.cover)}, ${q(e.description)})`));
L.push("-- Events are scheduled relative to tonight; re-running refreshes their dates.");
L.push("insert into public.events (id, bar_id, title, category, starts_at, cover, description) values");
L.push(events.join(",\n"));
L.push("on conflict (id) do update set starts_at = excluded.starts_at;\n");

const menu = bars.flatMap((b) => b.menu.map((m) => `  (${q(m.id)}, ${q(b.id)}, ${q(m.category)}, ${q(m.name)}, ${m.price}, ${q(m.description)}, ${m.sort_order})`));
L.push("insert into public.menu_items (id, bar_id, category, name, price, description, sort_order) values");
L.push(menu.join(",\n"));
L.push("on conflict (id) do nothing;\n");

const waits = bars.flatMap((b) => b.waits.map((w) => `  (${q(w.id)}, ${q(b.id)}, null, ${w.bucket}, ${ago(w.minutesAgo)})`));
L.push("-- Sample crowd reports & vibe checks; re-running the file makes them fresh again.");
L.push("insert into public.wait_reports (id, bar_id, user_id, bucket, created_at) values");
L.push(waits.join(",\n"));
L.push("on conflict (id) do update set created_at = excluded.created_at;\n");

const vibes = bars.flatMap((b) => b.vibes.map((v) => `  (${q(v.id)}, ${q(b.id)}, null, ${q(v.author)}, ${q(v.crowd)}, ${q(v.music)}, ${q(v.caption)}, ${ago(v.minutesAgo)})`));
L.push("insert into public.vibe_checks (id, bar_id, user_id, author_name, crowd_level, music, caption, created_at) values");
L.push(vibes.join(",\n"));
L.push("on conflict (id) do update set created_at = excluded.created_at;");

const schemaPath = join(root, "supabase/schema.sql");
const schema = readFileSync(schemaPath, "utf8");
const out = schema.replace(/-- @@SEED_START@@[\s\S]*-- @@SEED_END@@/, () => `-- @@SEED_START@@\n${L.join("\n")}\n-- @@SEED_END@@`);
writeFileSync(schemaPath, out);
console.log(`Seeded ${bars.length} bars, ${deals.length} deals, ${events.length} events, ${menu.length} menu items, ${waits.length} wait reports, ${vibes.length} vibe checks.`);
