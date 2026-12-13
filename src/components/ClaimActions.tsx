"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, UserCheck, Star } from "lucide-react";
import { Toast, api, useBusy } from "./ui";
import { inr, nextStatuses } from "@/lib/domain";

interface Candidate { id: number; name: string; score: number; reasons: string[]; available: boolean; openJobs: number; rating: number }

export default function ClaimActions({ claimId, status, role, hasDiagnosis, parts, demoOtp }: {
  claimId: number; status: string; role: string; hasDiagnosis: boolean;
  parts: { id: number; name: string; price: number; stock: number }[]; demoOtp: string | null;
}) {
  const router = useRouter();
  const { busy, msg, kind, run } = useBusy();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [diagnosis, setDiagnosis] = useState("");
  const [labour, setLabour] = useState("650");
  const [otp, setOtp] = useState("");
  const [rating, setRating] = useState(5);
  const [partId, setPartId] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [signed, setSigned] = useState(false);

  const canAssign = (role === "admin" || role === "centre") && ["Verified", "Assigned"].includes(status);
  useEffect(() => {
    if (!canAssign) return;
    fetch(`/api/claims/${claimId}/assign`).then((r) => r.json())
      .then((d) => setCandidates(d.candidates ?? [])).catch(() => setCandidates([]));
  }, [canAssign, claimId]);

  const refresh = () => router.refresh();
  async function transition(to: string, extra: Record<string, unknown> = {}) {
    await run(async () => {
      const res = await api(`/api/claims/${claimId}/transition`, { to, ...extra });
      refresh();
      return res.payout ? `Claim closed. Service-centre payout: ${inr(res.payout.total)} (labour ${inr(res.payout.labour)} + parts margin ${inr(res.payout.partsMargin)} + SLA adjustment ${inr(res.payout.slaAdjustment)}).`
        : `Claim moved to “${to}”. Customer notified.`;
    });
  }
  async function assign(technicianId?: number) {
    await run(async () => {
      const res = await api(`/api/claims/${claimId}/assign`, technicianId ? { technicianId } : {});
      refresh();
      return `Assigned to ${res.technician.name} (score ${res.technician.score}). WhatsApp + SMS sent.`;
    });
  }
  async function addPart() {
    if (!partId) return;
    await run(async () => {
      const res = await api(`/api/claims/${claimId}/parts`, { partId: Number(partId), qty: 1 });
      refresh();
      return `${res.part} added — parts cost +${inr(res.partsCostAdded)}, stock updated.`;
    });
  }
  function signatureData(): string | undefined {
    if (!signed || !canvasRef.current) return undefined;
    return canvasRef.current.toDataURL("image/png");
  }

  const next = nextStatuses(status);
  const roleNext = next.filter((to) => {
    if (role === "admin") return true;
    if (role === "centre") return ["Verified", "Assigned", "Quality Check", "Closed"].includes(to);
    if (role === "technician") return ["Technician On The Way", "Diagnosis", "Waiting For Part", "Repaired", "Quality Check"].includes(to);
    return false;
  });

  if (status === "Closed")
    return <div className="card p-5"><p className="font-bold text-ink">Claim closed</p>
      <p className="text-sm text-stone-500 mt-1">Payout calculated and customer notified. This record is now read-only audit history.</p>
      <Toast msg={msg} kind={kind} /></div>;

  return (
    <div className="space-y-4 no-print">
      <div className="card p-5 space-y-4">
        <h2 className="font-bold text-ink">Workflow actions</h2>
        <Toast msg={msg} kind={kind} />

        {canAssign && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
            <p className="font-bold text-teal-900 flex items-center gap-2"><Sparkles size={17} /> Smart assignment</p>
            <p className="text-xs text-teal-900/70 mt-1">Scored by pincode proximity, skill match, availability and workload.</p>
            <button className="btn btn-primary mt-3" disabled={busy} onClick={() => assign()}>
              <UserCheck size={16} /> Auto-assign best technician
            </button>
            <ul className="mt-3 space-y-2">
              {candidates.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 bg-white rounded-lg border border-teal-100 px-3 py-2.5">
                  <div className="text-sm">
                    <p className="font-bold text-ink">{c.name}
                      <span className={`chip ml-2 ${c.score >= 70 ? "bg-teal-100 text-teal-900" : c.score >= 40 ? "bg-amber-100 text-amber-900" : "bg-stone-200 text-stone-600"}`}>
                        score {Math.max(0, c.score)}</span></p>
                    <p className="text-xs text-stone-500 mt-0.5">{c.reasons.join(" · ")}</p>
                  </div>
                  <button className="btn btn-ghost !py-1.5 !px-3 !text-xs shrink-0" disabled={busy || !c.available}
                    onClick={() => assign(c.id)}>{c.available ? "Assign" : "Unavailable"}</button>
                </li>
              ))}
              {candidates.length === 0 && <li className="text-sm text-stone-500">Loading candidates…</li>}
            </ul>
          </div>
        )}

        {(status === "Diagnosis" || status === "Technician On The Way") && role !== "dealer" && (
          <div>
            <label className="lbl" htmlFor="diagnosis">Diagnosis {hasDiagnosis ? "(update)" : ""}</label>
            <textarea id="diagnosis" className="input" rows={3} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Root cause found, tests done, part needed…" />
          </div>
        )}
        {["Diagnosis", "Waiting For Part", "Repaired"].includes(status) && role !== "dealer" && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="lbl" htmlFor="part">Add spare part</label>
              <div className="flex gap-2">
                <select id="part" className="input" value={partId} onChange={(e) => setPartId(e.target.value)}>
                  <option value="">Select part…</option>
                  {parts.map((p) => <option key={p.id} value={p.id} disabled={p.stock === 0}>
                    {p.name} — {inr(p.price)} (stock {p.stock})</option>)}
                </select>
                <button className="btn btn-ghost" disabled={busy || !partId} onClick={addPart}>Add</button>
              </div>
            </div>
            <div>
              <label className="lbl" htmlFor="labour">Labour cost (₹)</label>
              <input id="labour" type="number" min={0} className="input" value={labour} onChange={(e) => setLabour(e.target.value)} />
            </div>
          </div>
        )}

        {status === "Quality Check" && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
            <p className="font-bold text-amber-900">Customer confirmation to close</p>
            {demoOtp && <p className="text-xs text-amber-900/80">Demo OTP sent to customer by SMS: <span className="font-mono font-bold text-base">{demoOtp}</span> (shown here only for the demo)</p>}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="lbl" htmlFor="otp">Customer OTP</label>
                <input id="otp" className="input font-mono tracking-[0.3em]" maxLength={4} inputMode="numeric"
                  value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
              </div>
              <div>
                <span className="lbl">Customer rating</span>
                <div className="flex gap-1" role="radiogroup" aria-label="Customer rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} stars`}
                      onClick={() => setRating(n)} className="p-1">
                      <Star size={24} className={n <= rating ? "fill-amber-400 text-amber-400" : "text-stone-300"} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <span className="lbl">Or customer signature</span>
              <canvas ref={canvasRef} width={520} height={130}
                className="w-full h-[110px] bg-white border border-line rounded-xl touch-none cursor-crosshair"
                aria-label="Signature pad — draw with mouse or finger"
                onPointerDown={(e) => { drawing.current = true; const r = e.currentTarget.getBoundingClientRect();
                  const ctx = e.currentTarget.getContext("2d")!; ctx.beginPath();
                  ctx.moveTo((e.clientX - r.left) * (520 / r.width), (e.clientY - r.top) * (130 / r.height)); }}
                onPointerMove={(e) => { if (!drawing.current) return; const r = e.currentTarget.getBoundingClientRect();
                  const ctx = e.currentTarget.getContext("2d")!; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#12263c";
                  ctx.lineTo((e.clientX - r.left) * (520 / r.width), (e.clientY - r.top) * (130 / r.height)); ctx.stroke(); setSigned(true); }}
                onPointerUp={() => { drawing.current = false; }} />
              <button type="button" className="text-xs font-semibold text-stone-500 underline mt-1"
                onClick={() => { const c = canvasRef.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setSigned(false); }}>
                Clear signature</button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {roleNext.map((to) => (
            <button key={to} className="btn btn-primary" disabled={busy}
              onClick={() => transition(to, {
                ...(diagnosis ? { diagnosis } : {}),
                ...(to === "Repaired" ? { labourCost: Number(labour) || 0 } : {}),
                ...(to === "Closed" ? { otp, signature: signatureData(), rating } : {}),
              })}>
              {busy ? "Working…" : to === "Closed" ? "Close claim with confirmation" : `Move to ${to}`}
            </button>
          ))}
          {roleNext.length === 0 && (
            <p className="text-sm text-stone-500">
              {role === "dealer" ? "Dealers have read-only visibility on claims for their customers."
                : `Waiting on ${status === "New" ? "brand/centre verification" : "the next team"} — no action for your role at “${status}”.`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
