import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDate, inr } from "@/lib/domain";
import { StatusChip, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";
export default async function AmcPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const plans = await q<{ id: number; name: string; months: number; price: number; covers: string }>(
    "SELECT * FROM amc_plans ORDER BY price");
  const subs = await q<{ id: number; plan: string; customer_name: string; model_name: string; city: string; start_date: string; end_date: string; amount: number; payment_ref: string; status: string; unit_id: number }>(
    `SELECT s.id, p.name plan, u.customer_name, m.name model_name, u.city, s.start_date, s.end_date, s.amount, s.payment_ref, s.status, u.id unit_id
     FROM amc_subscriptions s JOIN amc_plans p ON p.id=s.plan_id JOIN units u ON u.id=s.unit_id JOIN models m ON m.id=u.model_id
     ${user.role === "dealer" ? "WHERE u.dealer_id=$1" : ""} ORDER BY s.created_at DESC`,
    user.role === "dealer" ? [user.dealerId] : []);
  const pipeline = await q<{ id: number; customer_name: string; model_name: string; city: string; warranty_expiry: string; customer_phone: string }>(
    `SELECT u.id, u.customer_name, m.name model_name, u.city, u.warranty_expiry, u.customer_phone
     FROM units u JOIN models m ON m.id=u.model_id
     WHERE u.status='activated' AND u.warranty_expiry BETWEEN CURRENT_DATE AND CURRENT_DATE + 90
       AND u.id NOT IN (SELECT unit_id FROM amc_subscriptions WHERE status='active')
       ${user.role === "dealer" ? "AND u.dealer_id=$1" : ""}
     ORDER BY u.warranty_expiry LIMIT 20`,
    user.role === "dealer" ? [user.dealerId] : []);
  const revenue = subs.reduce((s, x) => s + x.amount, 0);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">AMC plans &amp; renewals</h1>
        <p className="text-stone-500 mt-1">{subs.length} subscriptions · {inr(revenue)} collected (Razorpay test mode in demo).</p>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        {plans.map((p, i) => (
          <div key={p.id} className={`card p-5 ${i === 1 ? "border-teal-brand border-2 relative" : ""}`}>
            {i === 1 && <span className="chip bg-teal-brand text-white absolute -top-2.5 left-4">Most chosen</span>}
            <h2 className="font-bold text-ink">{p.name}</h2>
            <p className="text-3xl font-extrabold text-ink mt-2 num">{inr(p.price)}<span className="text-sm font-medium text-stone-500"> / {p.months} months</span></p>
            <p className="text-sm text-stone-600 mt-2 leading-relaxed">{p.covers}</p>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card overflow-hidden">
          <h2 className="font-bold text-ink p-5 pb-3">Renewal pipeline — expiring in 90 days, no AMC yet</h2>
          {pipeline.length === 0 ? <Empty title="No renewals due" hint="Every expiring unit already has AMC cover." /> : (
            <div className="overflow-x-auto"><table className="tbl">
              <thead><tr><th>Customer</th><th>Product</th><th>Expiry</th></tr></thead>
              <tbody>{pipeline.map((u) => (
                <tr key={u.id}>
                  <td><Link href={`/app/products/${u.id}`} className="font-semibold text-teal-dark hover:underline">{u.customer_name}</Link>
                    <span className="block text-xs text-stone-500">{u.city} · {u.customer_phone}</span></td>
                  <td className="text-sm">{u.model_name.replace("Aurevia ", "")}</td>
                  <td><span className="chip bg-amber-100 text-amber-900">{fmtDate(u.warranty_expiry)}</span></td>
                </tr>))}
              </tbody></table></div>
          )}
          <p className="text-xs text-stone-500 px-5 pb-4">WhatsApp reminders are sent automatically at 60, 30 and 7 days before expiry (see Notifications).</p>
        </div>
        <div className="card overflow-hidden">
          <h2 className="font-bold text-ink p-5 pb-3">Active subscriptions</h2>
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Customer</th><th>Plan</th><th>Cover till</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{subs.slice(0, 14).map((s) => (
              <tr key={s.id}>
                <td><Link href={`/app/products/${s.unit_id}`} className="font-semibold text-teal-dark hover:underline">{s.customer_name}</Link>
                  <span className="block text-xs text-stone-500">{s.model_name.replace("Aurevia ", "")} · {s.city}</span></td>
                <td className="text-sm">{s.plan.replace("Aurevia ", "")}<span className="block text-xs text-stone-400 font-mono">{s.payment_ref}</span></td>
                <td>{fmtDate(s.end_date)}</td>
                <td className="num font-bold">{inr(s.amount)}</td>
                <td><StatusChip status={s.status} /></td>
              </tr>))}
            </tbody></table></div>
        </div>
      </div>
    </div>
  );
}
