import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { ArrowLeft, ExternalLink, Printer } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { getUnit, unitClaims } from "@/lib/data";
import { q } from "@/lib/db";
import { fmtDate, inr } from "@/lib/domain";
import { StatusChip, WarrantyChip, Empty } from "@/components/ui";
import RaiseClaim from "@/components/RaiseClaim";
import ProductViewer from "@/components/ProductViewer";

export const dynamic = "force-dynamic";

export default async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const unit = await getUnit(user, Number((await params).id));
  if (!unit) notFound();
  const [claims, amc] = await Promise.all([
    unitClaims(unit.id),
    q<{ name: string; start_date: string; end_date: string; amount: number; payment_ref: string }>(
      `SELECT p.name, s.start_date, s.end_date, s.amount, s.payment_ref
       FROM amc_subscriptions s JOIN amc_plans p ON p.id=s.plan_id WHERE s.unit_id=$1 ORDER BY s.created_at DESC`, [unit.id]),
  ]);
  const qrPath = `/w/${unit.qr_token}`;
  const qrImg = await QRCode.toDataURL(qrPath, { width: 320, margin: 1, color: { dark: "#12263c", light: "#fffdf9" } });
  const facts: [string, string][] = [
    ["Serial number", unit.serial], ["Category", unit.category],
    ["Customer", unit.customer_name ?? "—"], ["Phone", unit.customer_phone ?? "—"],
    ["Address", unit.address ?? "—"], ["City / pincode", unit.city ? `${unit.city} · ${unit.pincode}` : "—"],
    ["Dealer", unit.dealer_name ?? "—"], ["Purchase date", fmtDate(unit.purchase_date)],
    ["Price paid", unit.price_paid ? inr(unit.price_paid) : "—"],
    ["Warranty", unit.warranty_start ? `${fmtDate(unit.warranty_start)} → ${fmtDate(unit.warranty_expiry)} (${unit.warranty_months} months)` : "Not activated"],
    ["Bill on file", unit.bill_file ?? "Uploaded at activation / with dealer"],
  ];
  return (
    <div className="space-y-5">
      <Link href="/app/products" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-ink no-print">
        <ArrowLeft size={16} /> Product registry
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink tracking-tight">{unit.model_name}</h1>
          <p className="text-stone-500 mt-1 font-mono text-sm">{unit.serial}</p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <StatusChip status={unit.status} /><WarrantyChip expiry={unit.warranty_expiry} />
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="space-y-4">
          <div className="card p-5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrImg} alt={`QR code for unit ${unit.serial}`} className="w-44 h-44 mx-auto rounded-xl border border-line" />
            <p className="font-bold text-ink mt-3">Customer QR pass</p>
            <p className="text-xs text-stone-500 mt-1 break-all font-mono">{qrPath}</p>
            <div className="flex gap-2 justify-center mt-4 no-print">
              <Link href={qrPath} target="_blank" className="btn btn-ghost !py-2"><ExternalLink size={15} /> Open QR page</Link>
              <button className="btn btn-ghost !py-2" onClick={undefined} formAction={undefined} id="print-qr">
                <Printer size={15} /> Print sticker
              </button>
            </div>
            <script dangerouslySetInnerHTML={{ __html: `document.getElementById('print-qr')?.addEventListener('click',()=>window.print())` }} />
          </div>
          <div className="card p-5 no-print">
            <RaiseClaim unitId={unit.id} disabled={unit.status !== "activated" || user.role === "technician"} />
            {unit.status !== "activated" && <p className="text-xs text-stone-500 mt-2">Claims unlock after the customer activates warranty via QR.</p>}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="card p-5">
            <h2 className="font-bold text-ink">Unit record</h2>
            <dl className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {facts.map(([k, v]) => (
                <div key={k}><dt className="text-xs font-bold uppercase tracking-wide text-stone-400">{k}</dt>
                  <dd className="font-medium text-ink mt-0.5">{v}</dd></div>
              ))}
            </dl>
          </div>
          <ProductViewer />
          <div className="card overflow-hidden">
            <h2 className="font-bold text-ink p-5 pb-3">Service history ({claims.length})</h2>
            {claims.length === 0 ? <Empty title="No service claims yet" hint="This unit has a clean record." /> : (
              <div className="overflow-x-auto"><table className="tbl">
                <thead><tr><th>Claim</th><th>Issue</th><th>Status</th><th>Technician</th><th>Cost</th><th>Opened</th></tr></thead>
                <tbody>{claims.map((c) => (
                  <tr key={c.id}>
                    <td><Link href={`/app/claims/${c.id}`} className="font-bold text-teal-dark hover:underline">{c.code}</Link></td>
                    <td>{c.category}</td><td><StatusChip status={c.status} /></td>
                    <td>{c.technician_name ?? "—"}</td>
                    <td className="num">{inr(c.labour_cost + c.parts_cost)}</td>
                    <td>{fmtDate(c.created_at)}</td>
                  </tr>))}
                </tbody></table></div>
            )}
          </div>
          {amc.length > 0 && (
            <div className="card p-5">
              <h2 className="font-bold text-ink">AMC cover</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {amc.map((a, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium">{a.name}</span>
                    <span className="text-stone-500">{fmtDate(a.start_date)} → {fmtDate(a.end_date)} · {inr(a.amount)} · <span className="font-mono text-xs">{a.payment_ref}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
