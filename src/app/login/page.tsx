"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { QrCode, Building2, Store, LifeBuoy, Wrench, ArrowLeft } from "lucide-react";
import { api, Toast } from "@/components/ui";

const DEMOS = [
  { role: "admin", icon: Building2, title: "Brand Admin", who: "Meera Krishnan", desc: "Command centre, registry, analytics, payouts" },
  { role: "dealer", icon: Store, title: "Dealer", who: "Sri Murugan Electronics, Rajapalayam", desc: "Sales, activations, AMC opportunities" },
  { role: "centre", icon: LifeBuoy, title: "Service Centre Manager", who: "Aurevia Care — Rajapalayam", desc: "Jobs, SLA, technicians, payouts" },
  { role: "technician", icon: Wrench, title: "Technician", who: "Murugan Selvam", desc: "Mobile job view, diagnosis, OTP closure" },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busyRole, setBusyRole] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string; password: string }>();

  async function demo(role: string) {
    setBusyRole(role); setErr("");
    try { await api("/api/auth/demo", { role }); router.push("/app"); router.refresh(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Demo login failed"); setBusyRole(""); }
  }
  async function onSubmit(data: { email: string; password: string }) {
    setErr("");
    try { await api("/api/auth/login", data); router.push("/app"); router.refresh(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Sign in failed"); }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden lg:flex flex-col justify-between bg-ink text-stone-200 p-10">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-white/10 text-amber-300 flex items-center justify-center"><QrCode size={20} /></span>
          <span className="font-extrabold text-lg text-white">Warranty<span className="text-teal-300">OS</span></span>
        </Link>
        <div>
          <h1 className="text-4xl font-extrabold text-white leading-tight">The after-sales<br />operating system.</h1>
          <p className="mt-4 text-stone-400 leading-relaxed max-w-md">
            Demo network seeded across Tamil Nadu — 72 product units, 6 dealers, 5 service centres,
            12 technicians and a full claim pipeline. Pick a role and walk the workflow.
          </p>
          <p className="mt-6 text-sm text-stone-400">
            Customer? No login needed — <Link className="text-teal-300 font-semibold underline" href="/w/avr_demo_fridge_2026">open a QR page</Link>.
          </p>
        </div>
        <p className="text-xs text-stone-500">Demo password for all accounts: <span className="font-mono text-stone-300">demo1234</span></p>
      </div>

      <div className="p-5 sm:p-10 flex flex-col justify-center max-w-2xl w-full mx-auto">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-ink mb-6">
          <ArrowLeft size={16} /> Back to home
        </Link>
        <h2 className="text-2xl font-extrabold text-ink">One-click demo login</h2>
        <p className="text-sm text-stone-500 mt-1">Every role sees only its own scope — enforced on the server.</p>
        <div className="grid sm:grid-cols-2 gap-3 mt-5">
          {DEMOS.map(({ role, icon: Icon, title, who, desc }) => (
            <button key={role} onClick={() => demo(role)} disabled={Boolean(busyRole)}
              className="card p-4 text-left hover:border-teal-brand hover:shadow-md transition disabled:opacity-60">
              <Icon size={22} className="text-teal-brand" />
              <p className="font-bold text-ink mt-2">{title}</p>
              <p className="text-xs font-medium text-stone-500">{who}</p>
              <p className="text-sm text-stone-600 mt-1">{busyRole === role ? "Signing in…" : desc}</p>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 my-7"><span className="flex-1 border-t border-line" /><span className="text-xs font-semibold text-stone-400">OR SIGN IN WITH EMAIL</span><span className="flex-1 border-t border-line" /></div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label className="lbl" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" placeholder="admin@aurevia.in" autoComplete="email"
              {...register("email", { required: "Email is required" })} />
            {errors.email && <p className="text-sm text-red-700 mt-1">{errors.email.message}</p>}
          </div>
          <div>
            <label className="lbl" htmlFor="password">Password</label>
            <input id="password" type="password" className="input" placeholder="demo1234" autoComplete="current-password"
              {...register("password", { required: "Password is required" })} />
            {errors.password && <p className="text-sm text-red-700 mt-1">{errors.password.message}</p>}
          </div>
          <Toast msg={err} kind="err" />
          <button className="btn btn-primary w-full justify-center !py-3" disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
          <p className="text-xs text-stone-500 text-center">
            Demo accounts: admin@ / dealer@ / centre@ / tech@aurevia.in · password demo1234
          </p>
        </form>
      </div>
    </div>
  );
}
