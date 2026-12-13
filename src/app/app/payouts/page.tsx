import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDate, inr } from "@/lib/domain";
import { StatusChip } from "@/components/ui";

export const dynamic = "force-dynamic";
export default async function PayoutsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin" && user.role !== "centre") redirect("/app");
  const rows = await q<{ id: number; code: string; claim_id: number; centre: string; labour: number; parts_margin: number; sla_adjustment: number; total: number; status: string; created_at: string }>(
    `SELECT p.*, c.code, ce.name centre FROM payouts p
     JOIN claims c ON c.id=p.claim_id JOIN centres ce ON ce.id=p.centre_id
     ${user.role === "centre" ? "WHERE p.centre_id=$1" : ""} ORDER BY p.created_at DESC`,
    user.role === "centre" ? [user.centreId] : []);
  const total = rows.reduce((s, r) => s + r.total, 0);
  const pending = rows.filter((r) => r.status === "pending").reduce((s, r) => s + r.total, 0);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Service-centre payouts</h1>
        <p className="text-stone-500 mt-1">Labour + 18% parts margin, +5% for SLA met, −10% for breach, +₹150 first-time fix. Calculated automatically on claim closure.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[["Total payouts", inr(total)], ["Pending settlement", inr(pending)], ["Jobs settled", String(rows.length)]].map(([l, v]) => (
          <div key={l} className="card p-4"><p className="text-2xl font-extrabold text-ink num">{v}</p>
            <p className="text-xs font-bold text-stone-600 uppercase tracking-wide mt-0.5">{l}</p></div>
        ))}
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>Claim</th><th>Centre</th><th>Labour</th><th>Parts margin</th><th>SLA adjustment</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><Link href={`/app/claims/${r.claim_id}`} className="font-bold text-teal-dark hover:underline">{r.code}</Link></td>
              <td className="text-sm">{r.centre.replace("Aurevia Care — ", "")}</td>
              <td className="num">{inr(r.labour)}</td>
              <td className="num">{inr(r.parts_margin)}</td>
              <td className={`num font-semibold ${r.sla_adjustment >= 0 ? "text-teal-brand" : "text-red-brand"}`}>
                {r.sla_adjustment >= 0 ? "+" : "−"}{inr(Math.abs(r.sla_adjustment))}</td>
              <td className="num font-extrabold">{inr(r.total)}</td>
              <td><StatusChip status={r.status} /></td>
              <td>{fmtDate(r.created_at)}</td>
            </tr>))}
          </tbody></table></div>
      </div>
    </div>
  );
}
