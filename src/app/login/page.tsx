"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Field, PageHeader } from "@/components/ui";

export default function LoginPage() {
  const { store, run, demoMode } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <>
      <PageHeader title="Welcome back" subtitle="Log in to post wait times and Vibe Checks." />
      <form
        className="card space-y-4 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await run(() => store.signIn(email, password), "Logged in");
          setBusy(false);
          if (ok) router.push("/");
        }}
      >
        <Field label="Email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@ohio.edu" />
        </Field>
        <Field label="Password">
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input" />
        </Field>
        <button disabled={busy} className="btn-primary w-full py-3">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />} Log in
        </button>
        <p className="text-center text-sm text-slate-400">
          New here?{" "}
          <Link href="/signup" className="font-semibold text-amber-300">
            Create an account
          </Link>
        </p>
      </form>
      {demoMode && (
        <div className="mt-4 rounded-2xl bg-cyan-500/10 p-4 text-sm text-cyan-100 ring-1 ring-cyan-400/20">
          <p className="mb-2 font-semibold">Demo accounts (password: demo1234)</p>
          <div className="grid gap-1.5">
            {[
              ["student@demo.app", "Regular user"],
              ["venue@demo.app", "Venue admin · The Pub"],
              ["admin@demo.app", "Super admin"],
            ].map(([e, label]) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  setEmail(e);
                  setPassword("demo1234");
                }}
                className="flex justify-between rounded-lg bg-white/5 px-3 py-2 text-left text-xs hover:bg-white/10"
              >
                <span>{e}</span>
                <span className="text-cyan-300">{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
