import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin, Phone, Printer, Navigation } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { getClaim, claimEvents, claimParts, unitClaims } from "@/lib/data";
import { q } from "@/lib/db";
import { fmtDate, inr, CLAIM_STATUSES, nowMs } from "@/lib/domain";
import { StatusChip, WarrantyChip } from "@/components/ui";
import ClaimActions from "@/components/ClaimActions";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function ClaimDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const claim = await getClaim(user, Number((await params).id));
  if (!claim) notFound();
  const [events, usedParts, history, allParts] = await Promise.all([
    claimEvents(claim.id), claimParts(claim.id), unitClaims(claim.unit_id),
    q<{ id: number; name: string; price: number; stock: number }>("SELECT id,name,price,stock FROM parts ORDER BY name"),
  ]);
  const stepIdx = CLAIM_STATUSES.indexOf(claim.status as typeof CLAIM_STATUSES[number]);
  const breached = claim.status !== "Closed" && Date.parse(claim.sla_due) < nowMs();
  const mapsUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(claim.address ?? `${claim.city} ${claim.pincode}`);

  return (
    <div className="space-y-5">
      <Link href="/app/claims" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-ink no-print">
        <ArrowLeft size={16} /> Claims
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink tracking-tight">{claim.code}</h1>
          <p className="text-stone-500 mt-1">{claim.category} · {claim.model_name}</p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <StatusChip status={claim.status} />
          <span className={`chip ${breached ? "bg-red-100 text-red-900" : "bg-stone-200 text-stone-700"}`}>
            SLA {fmtDate(claim.sla_due)}{breached ? " · breached" : ""}</span>
          <PrintButton label="Service report" />
        </div>
      </div>

      <ol className="flex gap-1 overflow-x-auto pb-1 no-print" aria-label="Claim progress">
        {CLAIM_STATUSES.map((s, i) => (
          <li key={s} className={`flex-1 min-w-[92px] rounded-lg px-2 py-2 text-center text-[11px] font-bold leading-tight ${
            i < stepIdx ? "bg-teal-brand text-white" : i === stepIdx ? "bg-ink text-amber-300" : "bg-stone-200/70 text-stone-500"}`}>
            {s}
          </li>
        ))}
      </ol>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="space-y-4 lg:col-span-2 print-area">
          <div className="card p-5">
            <h2 className="font-bold text-ink">Customer &amp; product</h2>
            <div className="mt-3 grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="font-bold text-ink text-base">{claim.customer_name}</p>
                <p className="text-stone-600 flex items-center gap-1.5 mt-1"><Phone size={14} /> {claim.customer_phone}</p>
                <p className="text-stone-600 flex items-start gap-1.5 mt-1"><MapPin size={14} className="mt-0.5 shrink-0" /> {claim.address}</p>
                <p className="text-stone-600 mt-1">Preferred: {claim.preferred_time ?? "Any time"} · Priority: {claim.priority}</p>
                <a href={mapsUrl} target="_blank" rel="noreferrer" className="btn btn-dark !py-2 mt-3 no-print">
                  <Navigation size={15} /> Navigate to customer</a>
              </div>
              <div>
                <p className="font-medium">{claim.model_name}</p>
                <p className="text-stone-600 font-mono text-[13px] mt-1">Serial {claim.serial}</p>
                <p className="mt-2"><WarrantyChip expiry={claim.warranty_expiry} />
                  <span className="text-stone-600 ml-2">till {fmtDate(claim.warranty_expiry)}</span></p>
                <p className="text-stone-600 mt-2">Dealer: {claim.dealer_name ?? "—"}</p>
                <p className="text-stone-600">Centre: {claim.centre_name ?? "Not assigned"} · Technician: {claim.technician_name ?? "Unassigned"}</p>
                <Link href={`/app/products/${claim.unit_id}`} className="text-teal-dark font-semibold hover:underline no-print">Open unit record →</Link>
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-paper border border-line p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-stone-400">Customer reported</p>
              <p className="text-sm text-ink mt-1 leading-relaxed">{claim.description}</p>
              {claim.photo_file && <p className="text-xs text-stone-500 mt-2">Photo evidence: {claim.photo_file}</p>}
            </div>
            {claim.diagnosis && (
              <div className="mt-3 rounded-xl bg-teal-50 border border-teal-100 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-teal-700">Technician diagnosis</p>
                <p className="text-sm text-teal-950 mt-1 leading-relaxed">{claim.diagnosis}</p>
              </div>
            )}
          </div>

          <ClaimActions claimId={claim.id} status={claim.status} role={user.role}
            hasDiagnosis={Boolean(claim.diagnosis)} parts={allParts}
            demoOtp={claim.status === "Quality Check" ? claim.otp : null} />

          <div className="card p-5">
            <h2 className="font-bold text-ink flex items-center gap-2"><Printer size={17} className="text-teal-brand" /> Service report</h2>
            <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div><dt className="text-xs font-bold uppercase text-stone-400">Labour</dt><dd className="font-bold num mt-0.5">{inr(claim.labour_cost)}</dd></div>
              <div><dt className="text-xs font-bold uppercase text-stone-400">Parts</dt><dd className="font-bold num mt-0.5">{inr(claim.parts_cost)}</dd></div>
              <div><dt className="text-xs font-bold uppercase text-stone-400">Total claim cost</dt><dd className="font-bold num mt-0.5">{inr(claim.labour_cost + claim.parts_cost)}</dd></div>
              <div><dt className="text-xs font-bold uppercase text-stone-400">Customer rating</dt><dd className="font-bold mt-0.5">{claim.customer_rating ? claim.customer_rating + " / 5" : "—"}</dd></div>
            </dl>
            {usedParts.length > 0 && (
              <table className="tbl mt-3">
                <thead><tr><th>Spare part used</th><th>SKU</th><th>Qty</th><th>Price</th></tr></thead>
                <tbody>{usedParts.map((p) => (
                  <tr key={p.id}><td>{p.name}</td><td className="font-mono text-[13px]">{p.sku}</td><td>{p.qty}</td><td className="num">{inr(p.price * p.qty)}</td></tr>
                ))}</tbody>
              </table>
            )}
            <p className="text-xs text-stone-500 mt-3">
              Opened {fmtDate(claim.created_at)}{claim.closed_at ? ` · Closed ${fmtDate(claim.closed_at)}` : ""} ·
              OTP confirmation: {claim.otp_verified ? "verified" : "pending"} · Signature: {claim.signature ? "captured" : "—"}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="font-bold text-ink">Timeline</h2>
            <ol className="mt-4 space-y-0">
              {events.map((e, i) => (
                <li key={e.id} className="relative pl-6 pb-5 last:pb-0">
                  {i < events.length - 1 && <span className="absolute left-[7px] top-4 bottom-0 w-px bg-line" />}
                  <span className={`absolute left-0 top-1 w-[15px] h-[15px] rounded-full border-2 ${i === events.length - 1 ? "bg-teal-brand border-teal-brand" : "bg-card border-stone-300"}`} />
                  <p className="font-bold text-sm text-ink">{e.status}</p>
                  {e.note && <p className="text-sm text-stone-600 mt-0.5">{e.note}</p>}
                  <p className="text-xs text-stone-400 mt-0.5">{e.actor} · {fmtDate(e.created_at)}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="card p-5">
            <h2 className="font-bold text-ink">Product history</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-2">
                  <Link href={`/app/claims/${h.id}`} className={`font-semibold hover:underline ${h.id === claim.id ? "text-ink" : "text-teal-dark"}`}>{h.code}</Link>
                  <span className="text-stone-500 text-xs">{h.category}</span>
                  <StatusChip status={h.status} />
                </li>
              ))}
            </ul>
            {history.length >= 2 && <p className="text-xs font-semibold text-amber-brand mt-3">Repeat-repair unit — {history.length} claims on this product.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
