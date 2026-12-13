"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ShieldCheck, ShieldAlert, Wrench, CreditCard, Upload, CheckCircle2, Refrigerator,
  WashingMachine, AirVent, Tv, Droplets, CalendarDays, Store, ReceiptIndianRupee,
  MapPin, Clock3, Star, Sparkles, ChevronRight, BadgeIndianRupee,
} from "lucide-react";
import { Modal, Toast, api, useBusy, StatusChip } from "./ui";
import { CLAIM_STATUSES, ISSUE_CATEGORIES, fmtDate, inr, nowMs } from "@/lib/domain";
import type { UnitRow, ClaimRow } from "@/lib/data";

const FridgeViewer = dynamic(() => import("./FridgeViewer"), {
  ssr: false,
  loading: () => (
    <div className="h-[340px] rounded-2xl bg-ink flex items-center justify-center text-stone-300 text-sm">
      Loading 3D product view…
    </div>
  ),
});

interface Plan { id: number; name: string; months: number; price: number; covers: string }

async function uploadFile(file: File, kind: string): Promise<string> {
  const fd = new FormData();
  fd.append("file", file); fd.append("kind", kind);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Upload failed");
  return data.storedName as string;
}

const CATEGORY_ICON: Record<string, typeof Refrigerator> = {
  "Refrigerator": Refrigerator, "Washing Machine": WashingMachine,
  "Air Conditioner": AirVent, "Television": Tv, "Water Purifier": Droplets,
};

function Spec({ icon: Icon, label, value }: { icon: typeof Store; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <span className="mt-0.5 w-8 h-8 shrink-0 rounded-lg bg-teal-50 border border-teal-100 text-teal-dark flex items-center justify-center">
        <Icon size={16} />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-stone-400">{label}</span>
        <span className="block text-sm font-semibold text-ink leading-snug">{value}</span>
      </span>
    </div>
  );
}

function ClaimProgress({ status }: { status: string }) {
  const idx = Math.max(0, CLAIM_STATUSES.indexOf(status as (typeof CLAIM_STATUSES)[number]));
  return (
    <div aria-label={`Claim status: ${status}`}>
      <div className="flex gap-1">
        {CLAIM_STATUSES.slice(0, -1).map((s, i) => (
          <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= idx ? "bg-teal-brand" : "bg-stone-200"}`} />
        ))}
      </div>
      <p className="text-xs font-semibold text-teal-dark mt-1.5">
        Step {idx + 1} of {CLAIM_STATUSES.length - 1} · {status}
      </p>
    </div>
  );
}

export default function CustomerQr({ unit, claims, plans, token }: {
  unit: UnitRow; claims: ClaimRow[]; plans: Plan[]; token: string;
}) {
  const router = useRouter();
  const { busy, msg, kind, run } = useBusy();
  const [claimOpen, setClaimOpen] = useState(false);
  const [checkout, setCheckout] = useState<Plan | null>(null);
  const [paid, setPaid] = useState<{ ref: string; end: string } | null>(null);
  const activated = unit.status === "activated";
  const daysLeft = unit.warranty_expiry ? Math.round((Date.parse(unit.warranty_expiry) - nowMs()) / 86400000) : null;
  const expired = daysLeft !== null && daysLeft < 0;
  const openClaims = claims.filter((c) => c.status !== "Closed");
  const CategoryIcon = CATEGORY_ICON[unit.category] ?? Refrigerator;

  const coverPct = (() => {
    if (!unit.warranty_start || !unit.warranty_expiry) return null;
    const total = Date.parse(unit.warranty_expiry) - Date.parse(unit.warranty_start);
    if (total <= 0) return null;
    const used = nowMs() - Date.parse(unit.warranty_start);
    return Math.min(100, Math.max(0, Math.round((used / total) * 100)));
  })();

  async function activate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await run(async () => {
      const bill = fd.get("bill") as File | null;
      const billFile = bill && bill.size > 0 ? await uploadFile(bill, "bill") : undefined;
      const res = await api(`/api/public/${token}/activate`, {
        customerName: String(fd.get("customerName")), customerPhone: String(fd.get("customerPhone")),
        customerEmail: String(fd.get("customerEmail") ?? ""), address: String(fd.get("address")),
        city: String(fd.get("city")), pincode: String(fd.get("pincode")),
        purchaseDate: String(fd.get("purchaseDate")), billFile,
      });
      router.refresh();
      return `Warranty activated! Covered till ${fmtDate(res.warrantyExpiry)}. Details sent on WhatsApp.`;
    });
  }
  async function raiseClaim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await run(async () => {
      const photo = fd.get("photo") as File | null;
      const photoFile = photo && photo.size > 0 ? await uploadFile(photo, "claim-photo") : undefined;
      const res = await api(`/api/public/${token}/claim`, {
        category: String(fd.get("category")), description: String(fd.get("description")),
        preferredTime: String(fd.get("preferredTime")), photoFile,
      });
      setClaimOpen(false); router.refresh();
      return `Claim ${res.code} created. We will verify and assign a technician — track it below.`;
    });
  }
  async function payAmc() {
    if (!checkout) return;
    await run(async () => {
      const res = await api(`/api/public/${token}/amc`, { planId: checkout.id });
      setPaid({ ref: res.paymentRef, end: res.endDate });
      router.refresh();
      return "AMC payment successful (test mode).";
    });
  }

  const warrantyPanel = activated ? (
    <section className="rounded-2xl bg-ink text-stone-200 p-5 sm:p-6 shadow-[0_18px_40px_-18px_rgba(12,26,43,0.55)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={`text-xs font-bold tracking-[0.16em] ${expired ? "text-amber-300" : "text-teal-300"}`}>
            WARRANTY {expired ? "EXPIRED" : "ACTIVE"}
          </p>
          <p className="text-[28px] sm:text-[32px] font-extrabold text-white mt-1 leading-none tracking-tight">
            {daysLeft !== null && daysLeft >= 0
              ? <>{daysLeft.toLocaleString("en-IN")} <span className="text-lg font-bold text-stone-300">days of cover left</span></>
              : "Renew with AMC to stay covered"}
          </p>
          <p className="text-sm text-stone-400 mt-2">
            {fmtDate(unit.warranty_start)} → {fmtDate(unit.warranty_expiry)}
            {" "}· {unit.warranty_months}-month comprehensive warranty
            {unit.compressor_months ? ` · compressor covered ${Math.round(unit.compressor_months / 12)} years` : ""}
          </p>
        </div>
        {expired
          ? <ShieldAlert size={38} className="text-amber-300 shrink-0" />
          : <ShieldCheck size={38} className="text-teal-300 shrink-0" />}
      </div>
      {coverPct !== null && (
        <div className="mt-5">
          <div className="h-2 rounded-full bg-white/10 overflow-hidden" role="progressbar"
            aria-valuenow={coverPct} aria-valuemin={0} aria-valuemax={100}
            aria-label={`${coverPct}% of warranty period used`}>
            <div className={`h-full rounded-full ${expired ? "bg-amber-400" : "bg-teal-400"}`} style={{ width: `${coverPct}%` }} />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-stone-400 mt-1.5">
            <span>{fmtDate(unit.warranty_start)}</span>
            <span>{coverPct}% of cover used</span>
            <span>{fmtDate(unit.warranty_expiry)}</span>
          </div>
        </div>
      )}
      <ul className="mt-5 grid sm:grid-cols-2 gap-x-4 gap-y-2 text-sm text-stone-300">
        {["Free labour on covered repairs", "Genuine Aurevia spare parts",
          "Technician visit at your home", "Bill & history stored on this QR"].map((t) => (
          <li key={t} className="flex items-center gap-2">
            <CheckCircle2 size={15} className="text-teal-300 shrink-0" /> {t}
          </li>
        ))}
      </ul>
    </section>
  ) : (
    <section className="rounded-2xl bg-ink text-stone-200 p-5 sm:p-6 shadow-[0_18px_40px_-18px_rgba(12,26,43,0.55)]">
      <p className="text-xs font-bold tracking-[0.16em] text-amber-300">WARRANTY NOT ACTIVATED YET</p>
      <p className="text-2xl font-extrabold text-white mt-1.5 leading-tight">
        Activate in 30 seconds, get {unit.warranty_months} months of cover
        {unit.compressor_months ? ` + ${Math.round(unit.compressor_months / 12)}-year compressor cover` : ""}.
      </p>
      <ul className="mt-4 space-y-2 text-sm text-stone-300">
        {["No paper warranty card to lose — this QR is your proof",
          "Raise a service claim anytime, no phone queues",
          "Bill, expiry and full service history in one place"].map((t) => (
          <li key={t} className="flex items-center gap-2">
            <CheckCircle2 size={15} className="text-teal-300 shrink-0" /> {t}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div>
      <Toast msg={msg} kind={kind} />
      <div className="grid lg:grid-cols-[1.02fr_0.98fr] gap-6 items-start mt-4">
        {/* ---------- Left: product + warranty ---------- */}
        <div className="space-y-5 min-w-0">
          <section className="card p-4 sm:p-5 shadow-[0_10px_30px_-18px_rgba(12,26,43,0.35)]">
            {unit.category === "Refrigerator" ? (
              <FridgeViewer compact autoRotate={false} />
            ) : (
              <div className="rounded-2xl bg-ink text-stone-200 px-6 py-10 flex flex-col items-center text-center">
                <span className="w-20 h-20 rounded-3xl bg-white/[0.07] border border-white/10 text-teal-300 flex items-center justify-center">
                  <CategoryIcon size={42} strokeWidth={1.4} />
                </span>
                <p className="mt-5 text-xs font-bold tracking-[0.18em] text-teal-300">{unit.category.toUpperCase()}</p>
                <p className="mt-1.5 text-xl font-bold text-white leading-snug max-w-sm">{unit.model_name}</p>
                <p className="mt-2 text-sm text-stone-400">Scan this QR anytime for warranty, claims and service history.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 mt-5 px-1">
              <Spec icon={CategoryIcon} label="Category" value={`${unit.category} · ${unit.sku}`} />
              <Spec icon={CalendarDays} label="Purchased" value={unit.purchase_date ? fmtDate(unit.purchase_date) : "—"} />
              <Spec icon={Store} label="Dealer" value={unit.dealer_name ? `${unit.dealer_name}${unit.dealer_city ? `, ${unit.dealer_city}` : ""}` : "—"} />
              <Spec icon={ReceiptIndianRupee} label="Bill amount" value={unit.price_paid ? inr(unit.price_paid) : "On file"} />
            </div>
          </section>
          {warrantyPanel}
        </div>

        {/* ---------- Right: actions, tracking, history, AMC ---------- */}
        <div className="space-y-5 min-w-0">
          {!activated && (
            <section id="activate" className="card p-5 sm:p-6 shadow-[0_10px_30px_-18px_rgba(12,26,43,0.35)] scroll-mt-6">
              <h2 className="font-extrabold text-ink text-lg flex items-center gap-2">
                <ShieldCheck size={20} className="text-teal-brand" /> Activate your warranty
              </h2>
              <p className="text-sm text-stone-500 mt-1">Confirm your purchase details. Warranty start and expiry are calculated automatically.</p>
              <form onSubmit={activate} className="mt-5 space-y-3.5">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div><label className="lbl" htmlFor="customerName">Your name</label>
                    <input id="customerName" name="customerName" className="input" required defaultValue={unit.customer_name ?? ""} /></div>
                  <div><label className="lbl" htmlFor="customerPhone">Mobile (WhatsApp)</label>
                    <input id="customerPhone" name="customerPhone" className="input" required defaultValue={unit.customer_phone ?? ""} placeholder="98430 22147" /></div>
                </div>
                <div><label className="lbl" htmlFor="customerEmail">Email (optional)</label>
                  <input id="customerEmail" name="customerEmail" type="email" className="input" placeholder="you@gmail.com" /></div>
                <div><label className="lbl" htmlFor="address">Home address</label>
                  <input id="address" name="address" className="input" required placeholder="12, Gandhi Nagar" /></div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div><label className="lbl" htmlFor="city">City</label>
                    <input id="city" name="city" className="input" required defaultValue={unit.city ?? ""} /></div>
                  <div><label className="lbl" htmlFor="pincode">Pincode</label>
                    <input id="pincode" name="pincode" className="input" required pattern="\d{6}" defaultValue={unit.pincode ?? ""} /></div>
                  <div className="col-span-2 sm:col-span-1"><label className="lbl" htmlFor="purchaseDate">Purchase date</label>
                    <input id="purchaseDate" name="purchaseDate" type="date" className="input" required
                      defaultValue={unit.purchase_date ? new Date(unit.purchase_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)} /></div>
                </div>
                <div>
                  <label className="lbl" htmlFor="bill">Upload bill (photo / PDF, max 5 MB)</label>
                  <input id="bill" name="bill" type="file" accept="image/*,.pdf"
                    className="input file:mr-3 file:btn file:btn-ghost file:!py-1 file:!px-3" />
                </div>
                <button className="btn btn-primary w-full justify-center !py-3.5 !text-base" disabled={busy}>
                  {busy ? "Activating…" : "Activate warranty"} <ChevronRight size={18} />
                </button>
                <p className="text-xs text-stone-400 text-center">Free · Takes 30 seconds · Confirmation on WhatsApp</p>
              </form>
            </section>
          )}

          {activated && (
            <>
              <section className="card p-5 sm:p-6 shadow-[0_10px_30px_-18px_rgba(12,26,43,0.35)] border-t-4 !border-t-teal-brand">
                <h2 className="font-extrabold text-ink text-lg">Something wrong with your {unit.category.toLowerCase()}?</h2>
                <p className="text-sm text-stone-500 mt-1 leading-relaxed">
                  Raise a claim in under a minute. We verify warranty instantly from this QR,
                  assign a nearby technician, and you track every step here.
                </p>
                <button className="btn btn-primary w-full justify-center !py-3.5 !text-base mt-4" onClick={() => setClaimOpen(true)}>
                  <Wrench size={18} /> Raise a service claim
                </button>
                <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-3.5 text-xs font-medium text-stone-500">
                  <span className="inline-flex items-center gap-1.5"><Clock3 size={13} className="text-teal-dark" /> Technician within 48 hours</span>
                  <span className="inline-flex items-center gap-1.5"><BadgeIndianRupee size={13} className="text-teal-dark" /> {expired ? "Transparent estimate before repair" : "₹0 for covered repairs"}</span>
                </div>
              </section>

              {openClaims.length > 0 && (
                <section className="card p-5 sm:p-6 shadow-[0_10px_30px_-18px_rgba(12,26,43,0.35)]">
                  <h2 className="font-extrabold text-ink flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-60" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-brand" />
                    </span>
                    Live tracking
                  </h2>
                  <div className="mt-4 space-y-4">
                    {openClaims.map((c) => (
                      <article key={c.id} className="rounded-xl border border-line bg-white/60 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-ink">{c.code}</span>
                          <StatusChip status={c.status} />
                          <span className="text-xs text-stone-400 ml-auto">Raised {fmtDate(c.created_at)}</span>
                        </div>
                        <p className="text-sm text-stone-600 mt-2 leading-relaxed">
                          <span className="font-semibold text-stone-700">{c.category}</span> — {c.description}
                        </p>
                        <div className="mt-3.5"><ClaimProgress status={c.status} /></div>
                        {c.technician_name ? (
                          <div className="flex items-center gap-3 mt-4 rounded-xl bg-teal-50/70 border border-teal-100 px-3.5 py-3">
                            <span className="w-10 h-10 rounded-full bg-teal-brand text-white font-extrabold flex items-center justify-center shrink-0">
                              {c.technician_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                            </span>
                            <span className="min-w-0 text-sm">
                              <span className="block font-bold text-ink">{c.technician_name}</span>
                              <span className="block text-stone-500 leading-snug">{c.centre_name}{c.preferred_time ? ` · ${c.preferred_time}` : ""}</span>
                            </span>
                            <MapPin size={17} className="ml-auto text-teal-dark shrink-0" />
                          </div>
                        ) : (
                          <p className="text-sm text-stone-500 mt-3.5">We are verifying your claim and assigning a technician near {unit.city ?? "you"}.</p>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}

              <section className="card p-5 sm:p-6 shadow-[0_10px_30px_-18px_rgba(12,26,43,0.35)]">
                <h2 className="font-extrabold text-ink">Service history</h2>
                {claims.length === 0 && (
                  <p className="text-sm text-stone-500 mt-2 leading-relaxed">
                    No claims yet — your {unit.category.toLowerCase()} has a clean record.
                    If something goes wrong, raise a claim above. No phone calls, no waiting on hold.
                  </p>
                )}
                {claims.length > 0 && (
                  <ol className="relative mt-5 ml-1.5 border-l-2 border-stone-200 space-y-6">
                    {claims.map((c) => (
                      <li key={c.id} className="relative pl-6">
                        <span className={`absolute -left-[7px] top-1 w-3 h-3 rounded-full border-2 border-card ${c.status === "Closed" ? "bg-stone-300" : "bg-teal-brand"}`} />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-ink text-[15px]">{c.code}</span>
                          <StatusChip status={c.status} />
                          <span className="text-xs text-stone-400 ml-auto">{fmtDate(c.created_at)}</span>
                        </div>
                        <p className="text-sm text-stone-600 mt-1 leading-relaxed">
                          <span className="font-semibold text-stone-700">{c.category}</span> — {c.description}
                        </p>
                        {c.status === "Closed" ? (
                          <p className="text-sm text-stone-500 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>Completed {fmtDate(c.closed_at)} · Covered under warranty: <b className="text-teal-dark">{inr(c.labour_cost + c.parts_cost)}</b></span>
                            {c.customer_rating ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-brand">
                                <Star size={14} fill="currentColor" /> {c.customer_rating}/5
                              </span>
                            ) : null}
                          </p>
                        ) : c.technician_name ? (
                          <p className="text-sm font-medium text-teal-dark mt-1.5">
                            Technician: {c.technician_name} · {c.centre_name}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="card p-5 sm:p-6 shadow-[0_10px_30px_-18px_rgba(12,26,43,0.35)]">
                <h2 className="font-extrabold text-ink flex items-center gap-2">
                  <Sparkles size={18} className="text-amber-brand" /> Extend cover with Aurevia Care AMC
                </h2>
                <p className="text-sm text-stone-500 mt-1">Starts when your warranty ends. Pay securely online, stay covered without a gap.</p>
                <div className="mt-4 space-y-3">
                  {plans.map((p, i) => (
                    <div key={p.id} className={`relative flex flex-wrap items-center gap-3 rounded-xl border p-4 ${i === 1 ? "border-teal-brand/50 bg-teal-50/50" : "border-line"}`}>
                      {i === 1 && (
                        <span className="absolute -top-2.5 right-4 chip bg-amber-400 text-ink">Most popular</span>
                      )}
                      <div className="flex-1 min-w-[190px]">
                        <p className="font-bold text-ink">{p.name}</p>
                        <p className="text-sm text-stone-500 leading-snug">{p.covers}</p>
                      </div>
                      <p className="text-xl font-extrabold text-ink num">{inr(p.price)}</p>
                      <button className={i === 1 ? "btn btn-primary" : "btn btn-ghost"}
                        onClick={() => { setCheckout(p); setPaid(null); }}>Buy AMC</button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Mobile sticky CTA */}
      {!activated && (
        <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-card/95 backdrop-blur border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <a href="#activate" className="btn btn-primary w-full justify-center !py-3.5 !text-base shadow-lg">
            <ShieldCheck size={18} /> Activate warranty — free
          </a>
        </div>
      )}
      {activated && (
        <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-card/95 backdrop-blur border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button className="btn btn-primary w-full justify-center !py-3.5 !text-base shadow-lg" onClick={() => setClaimOpen(true)}>
            <Wrench size={18} /> Raise a service claim
          </button>
        </div>
      )}

      {claimOpen && (
        <Modal title="Raise a service claim" onClose={() => setClaimOpen(false)}>
          <form onSubmit={raiseClaim} className="space-y-3">
            <div><label className="lbl" htmlFor="category">What is the issue?</label>
              <select id="category" name="category" className="input" required>
                {ISSUE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select></div>
            <div><label className="lbl" htmlFor="description">Describe it</label>
              <textarea id="description" name="description" className="input" rows={4} required minLength={10}
                placeholder="Example: Fridge not cooling since yesterday, display showing E5…" /></div>
            <div><label className="lbl" htmlFor="preferredTime">Preferred visit time</label>
              <select id="preferredTime" name="preferredTime" className="input">
                <option>Morning (9 AM – 12 PM)</option><option>Afternoon (12 – 4 PM)</option><option>Evening (4 – 7 PM)</option>
              </select></div>
            <div>
              <label className="lbl" htmlFor="photo">Photo of the issue (optional)</label>
              <input id="photo" name="photo" type="file" accept="image/*" className="input" />
            </div>
            <p className="text-xs text-stone-500 flex items-center gap-1.5"><Upload size={13} /> Address on file: {unit.address ?? unit.city}. Duplicate open claims are blocked automatically.</p>
            <Toast msg={msg} kind={kind} />
            <button className="btn btn-primary w-full justify-center !py-3" disabled={busy}>
              {busy ? "Submitting…" : "Submit claim"}
            </button>
          </form>
        </Modal>
      )}

      {checkout && (
        <Modal title="AMC checkout" onClose={() => setCheckout(null)}>
          {paid ? (
            <div className="text-center py-4">
              <CheckCircle2 size={48} className="text-teal-brand mx-auto" />
              <p className="font-extrabold text-ink text-lg mt-3">AMC active till {fmtDate(paid.end)}</p>
              <p className="text-sm text-stone-500 mt-1">Payment reference <span className="font-mono">{paid.ref}</span> · Receipt sent on WhatsApp.</p>
              <button className="btn btn-primary mt-5" onClick={() => setCheckout(null)}>Done</button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-paper border border-line p-4 text-sm space-y-1.5">
                <p className="flex justify-between"><span>{checkout.name}</span><b className="num">{inr(checkout.price)}</b></p>
                <p className="flex justify-between text-stone-500"><span>GST included</span><span>{checkout.months} months cover</span></p>
                <p className="flex justify-between border-t border-line pt-2 font-bold text-ink"><span>Total payable</span><span className="num">{inr(checkout.price)}</span></p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <b>Razorpay test mode:</b> this is a simulated checkout for the demo — no real money is charged.
                In production this opens Razorpay with UPI, cards and netbanking.
              </div>
              <Toast msg={msg} kind={kind} />
              <button className="btn btn-primary w-full justify-center !py-3" disabled={busy} onClick={payAmc}>
                <CreditCard size={17} /> {busy ? "Processing…" : `Pay ${inr(checkout.price)} (test)`}
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
