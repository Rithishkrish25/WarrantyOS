import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ShieldCheck, ClipboardList, AlarmClock, IndianRupee, Package, RefreshCcw,
  ArrowRight, TriangleAlert,
} from "lucide-react";
import { currentUser } from "@/lib/auth";
import { dashboardStats, listClaims, listUnits } from "@/lib/data";
import { inr, fmtDate, nowMs } from "@/lib/domain";
import { StatusChip } from "@/components/ui";
import { ModelFailureChart } from "@/components/Charts";
import ValidateSerial from "@/components/ValidateSerial";

export const dynamic = "force-dynamic";

const TITLES: Record<string, [string, string]> = {
  admin: ["Brand command centre", "Every warranty, claim and rupee across the Aurevia network."],
  dealer: ["Dealer dashboard", "Your sales, activations and customers who need attention."],
  centre: ["Service centre dashboard", "Jobs, SLA risk and payouts for your centre."],
  technician: ["My jobs", "Your assigned visits, in the order to run them."],
};

export default async function Dashboard() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [stats, recentClaims, units] = await Promise.all([
    dashboardStats(user), listClaims(user, { status: "open" }), listUnits(user),
  ]);
  const expiring = units.filter((u) => u.warranty_expiry &&
    Date.parse(u.warranty_expiry) > nowMs() && Date.parse(u.warranty_expiry) < nowMs() + 60 * 86400000).slice(0, 5);
  const [title, sub] = TITLES[user.role];
  const cards = [
    { icon: ShieldCheck, label: "Active warranties", value: stats.activeWarranty, hint: `${stats.activated} activated of ${stats.totalUnits} units`, tone: "text-teal-brand" },
    { icon: ClipboardList, label: "Open claims", value: stats.openClaims, hint: `${stats.closedClaims} closed so far`, tone: "text-ink" },
    { icon: AlarmClock, label: "SLA breaches", value: stats.slaBreached, hint: stats.slaBreached ? "Past 48-hour SLA — act now" : "All open claims within SLA", tone: stats.slaBreached ? "text-red-brand" : "text-teal-brand" },
    { icon: RefreshCcw, label: "AMC renewals due", value: stats.expiringSoon, hint: `${stats.amcActive} active AMC plans`, tone: "text-amber-brand" },
    { icon: IndianRupee, label: "Total claim cost", value: inr(stats.claimCost), hint: "Labour + spare parts", tone: "text-ink" },
    { icon: Package, label: "Units in scope", value: stats.totalUnits, hint: "Registered serial numbers", tone: "text-ink" },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">{title}</h1>
          <p className="text-stone-500 mt-1">{sub}</p>
        </div>
        <div className="flex gap-2 no-print">
          <Link href="/app/claims" className="btn btn-ghost">View claims</Link>
          <Link href="/app/products" className="btn btn-primary">Product registry <ArrowRight size={16} /></Link>
        </div>
      </div>

      {stats.slaBreached > 0 && (
        <div className="flex items-center gap-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900" role="alert">
          <TriangleAlert size={18} /> {stats.slaBreached} open claim{stats.slaBreached > 1 ? "s are" : " is"} past the 48-hour SLA.
          <Link href="/app/claims?status=open" className="underline font-bold">Review now</Link>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map(({ icon: Icon, label, value, hint, tone }) => (
          <div key={label} className="card p-4">
            <Icon size={20} className={tone} />
            <p className="text-2xl font-extrabold text-ink mt-2 num">{value}</p>
            <p className="text-xs font-bold text-stone-600 uppercase tracking-wide mt-0.5">{label}</p>
            <p className="text-xs text-stone-500 mt-1">{hint}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-ink">Model-wise failure insight</h2>
            <Link href="/app/analytics" className="text-sm font-semibold text-teal-brand hover:underline">Full analytics</Link>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">Claims per model across the network — spot a failing batch early.</p>
          <div className="mt-3"><ModelFailureChart data={stats.modelFailures} /></div>
        </div>
        <div className="space-y-4">
          <ValidateSerial />
          <div className="card p-5">
            <h3 className="font-bold text-ink">Claim pipeline</h3>
            <ul className="mt-3 space-y-2">
              {stats.byStatus.sort((a, b) => b.c - a.c).map((s) => (
                <li key={s.status} className="flex items-center justify-between text-sm">
                  <StatusChip status={s.status} /><span className="font-bold text-ink num">{s.c}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold text-ink">{user.role === "technician" ? "My open jobs" : "Open claims needing action"}</h2>
            <Link href="/app/claims?status=open" className="text-sm font-semibold text-teal-brand hover:underline">All claims</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Claim</th><th>Customer</th><th>Issue</th><th>Status</th><th>SLA due</th></tr></thead>
              <tbody>
                {recentClaims.slice(0, 8).map((c) => {
                  const breached = Date.parse(c.sla_due) < nowMs();
                  return (
                    <tr key={c.id}>
                      <td><Link href={`/app/claims/${c.id}`} className="font-bold text-teal-dark hover:underline">{c.code}</Link>
                        <span className="block text-xs text-stone-500">{c.model_name.replace("Aurevia ", "")}</span></td>
                      <td>{c.customer_name}<span className="block text-xs text-stone-500">{c.city} · {c.pincode}</span></td>
                      <td>{c.category}</td>
                      <td><StatusChip status={c.status} /></td>
                      <td className={breached ? "text-red-brand font-bold" : ""}>{fmtDate(c.sla_due)}{breached ? " · breached" : ""}</td>
                    </tr>
                  );
                })}
                {recentClaims.length === 0 && <tr><td colSpan={5} className="text-center py-8 text-stone-500">No open claims. All caught up.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold text-ink">Warranties expiring in 60 days</h2>
          <p className="text-xs text-stone-500 mt-0.5">AMC renewal opportunities — reminders go out automatically.</p>
          <ul className="mt-4 space-y-3">
            {expiring.map((u) => (
              <li key={u.id} className="flex items-start justify-between gap-2 text-sm">
                <div>
                  <Link href={`/app/products/${u.id}`} className="font-semibold text-ink hover:underline">{u.customer_name}</Link>
                  <p className="text-xs text-stone-500">{u.model_name.replace("Aurevia ", "")} · {u.city}</p>
                </div>
                <span className="chip bg-amber-100 text-amber-900 shrink-0">{fmtDate(u.warranty_expiry)}</span>
              </li>
            ))}
            {expiring.length === 0 && <li className="text-sm text-stone-500">None expiring in your scope right now.</li>}
          </ul>
          <Link href="/app/amc" className="btn btn-ghost w-full justify-center mt-4">Open AMC pipeline</Link>
        </div>
      </div>
    </div>
  );
}
