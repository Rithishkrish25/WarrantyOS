import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { analytics } from "@/lib/data";
import { inr } from "@/lib/domain";
import { MonthlyChart, CategoryChart, ModelFailureChart, CentreChart } from "@/components/Charts";

export const dynamic = "force-dynamic";
export default async function AnalyticsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "technician") redirect("/app");
  const a = await analytics(user);
  const amcConversion = a.amc && a.amc.eligible ? Math.round((a.amc.subs / a.amc.eligible) * 100) : 0;
  const kpis = [
    ["Avg resolution time", a.avgResolutionHrs + " hrs", "Closed claims, created → closed"],
    ["SLA performance", a.slaPct + "%", "Closed within 48-hour SLA"],
    ["Repeat-repair units", String(a.repeatUnits), "Units with 2+ claims"],
    ["AMC conversion", amcConversion + "%", `${a.amc?.subs ?? 0} plans · ${inr(a.amc?.revenue ?? 0)} revenue`],
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Analytics</h1>
        <p className="text-stone-500 mt-1">Failure patterns, service performance and AMC economics from live claim data.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map(([label, value, hint]) => (
          <div key={label} className="card p-4">
            <p className="text-2xl font-extrabold text-ink num">{value}</p>
            <p className="text-xs font-bold text-stone-600 uppercase tracking-wide mt-0.5">{label}</p>
            <p className="text-xs text-stone-500 mt-1">{hint}</p>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5"><h2 className="font-bold text-ink">Claims trend — last 6 months</h2>
          <div className="mt-3"><MonthlyChart data={a.monthly} /></div></div>
        <div className="card p-5"><h2 className="font-bold text-ink">Claims by issue category</h2>
          <div className="mt-3"><CategoryChart data={a.byCategory} /></div></div>
        <div className="card p-5"><h2 className="font-bold text-ink">Failure volume by model</h2>
          <div className="mt-3"><ModelFailureChart data={a.modelFailure} /></div></div>
        <div className="card p-5"><h2 className="font-bold text-ink">Service centre jobs vs closed</h2>
          <div className="mt-3"><CentreChart data={a.centrePerf} /></div></div>
      </div>
      <div className="card overflow-hidden">
        <h2 className="font-bold text-ink p-5 pb-3">Model failure rate &amp; claim cost</h2>
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>Model</th><th>Units</th><th>Claims</th><th>Failure rate</th><th>Claim cost</th><th>Cost / unit</th></tr></thead>
          <tbody>{a.modelFailure.map((m) => {
            const rate = m.units ? Math.round((m.claims / m.units) * 100) : 0;
            return (
              <tr key={m.model}>
                <td className="font-medium">{m.model}<span className="block text-xs text-stone-500">{m.category}</span></td>
                <td className="num">{m.units}</td><td className="num font-bold">{m.claims}</td>
                <td><span className={`chip ${rate >= 60 ? "bg-red-100 text-red-900" : rate >= 35 ? "bg-amber-100 text-amber-900" : "bg-teal-100 text-teal-900"}`}>{rate}%</span></td>
                <td className="num">{inr(m.cost)}</td>
                <td className="num">{m.units ? inr(m.cost / m.units) : "—"}</td>
              </tr>);
          })}</tbody>
        </table></div>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card overflow-hidden">
          <h2 className="font-bold text-ink p-5 pb-3">Technician performance</h2>
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Technician</th><th>Centre</th><th>Jobs</th><th>Closed</th><th>Rating</th></tr></thead>
            <tbody>{a.techPerf.map((t) => (
              <tr key={t.name}><td className="font-medium">{t.name}{!t.available && <span className="chip bg-stone-200 text-stone-600 ml-2">on leave</span>}</td>
                <td className="text-sm">{t.centre.replace("Aurevia Care — ", "")}</td>
                <td className="num">{t.jobs}</td><td className="num font-bold">{t.closed}</td>
                <td className="num">{Number(t.rating).toFixed(1)} / 5</td></tr>
            ))}</tbody>
          </table></div>
        </div>
        <div className="card overflow-hidden">
          <h2 className="font-bold text-ink p-5 pb-3">Centre payouts</h2>
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Service centre</th><th>Jobs</th><th>Closed</th><th>Total payout</th></tr></thead>
            <tbody>{a.centrePerf.map((c) => (
              <tr key={c.centre}><td className="font-medium">{c.centre}</td>
                <td className="num">{c.jobs}</td><td className="num font-bold">{c.closed}</td>
                <td className="num font-bold">{inr(c.payout)}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      </div>
    </div>
  );
}
