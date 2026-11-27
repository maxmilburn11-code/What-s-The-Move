"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { TermsModal } from "@/components/TermsModal";
import { Chip, Field, PageHeader } from "@/components/ui";
import { PREFERENCES } from "@/lib/constants";

export default function SignupPage() {
  const { store, run } = useApp();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [prefs, setPrefs] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (p: string) => setPrefs((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <>
      <PageHeader title="Join the move" subtitle="Know the line before you walk Court Street." />
      <form
        className="card space-y-4 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!agreed) return setError("Please agree to the User Terms & Community Guidelines.");
          if (password.length < 6) return setError("Password must be at least 6 characters.");
          if (phone.replace(/\D/g, "").length < 10) return setError("Enter a valid 10-digit phone number.");
          setBusy(true);
          const ok = await run(() => store.signUp({ fullName, email, phone, password, preferences: prefs, agreedTerms: agreed }), "Welcome to What's the Move?");
          setBusy(false);
          if (ok) router.push("/");
        }}
      >
        <Field label="Full name">
          <input required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="input" placeholder="Rufus Bobcat" />
        </Field>
        <Field label="Email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@ohio.edu" />
        </Field>
        <Field label="Phone number">
          <input type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="(740) 555-0123" />
        </Field>
        <Field label="Password" hint="At least 6 characters.">
          <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input" />
        </Field>
        <div>
          <span className="label">What&apos;s your move? (pick any)</span>
          <div className="flex flex-wrap gap-1.5">
            {PREFERENCES.map((p) => (
              <Chip key={p} active={prefs.includes(p)} onClick={() => toggle(p)} size="sm" tone="cyan">
                {p}
              </Chip>
            ))}
          </div>
        </div>
        <label className="flex items-start gap-2.5 text-sm text-slate-300">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-400" required />
          <span>
            I agree to the{" "}
            <button type="button" onClick={() => setTerms(true)} className="font-semibold text-amber-300 underline underline-offset-2">
              User Terms &amp; Community Guidelines
            </button>
            .
          </span>
        </label>
        {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-200 ring-1 ring-rose-400/20">{error}</p>}
        <button disabled={busy} className="btn-primary w-full py-3">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <UserPlus size={18} />} Create account
        </button>
        <p className="text-center text-sm text-slate-400">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-amber-300">
            Log in
          </Link>
        </p>
      </form>
      <TermsModal open={terms} onClose={() => setTerms(false)} onAgree={() => setAgreed(true)} />
    </>
  );
}
