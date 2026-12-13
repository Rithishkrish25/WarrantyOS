"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { nowMs } from "@/lib/domain";

/* Hand-built primitives in the shadcn/ui style (accessible, Tailwind-driven).
   See README "Honest limitations" — Radix primitives are a roadmap swap-in. */

export function StatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    "New": "bg-sky-100 text-sky-900", "Verified": "bg-teal-100 text-teal-900",
    "Assigned": "bg-indigo-100 text-indigo-900", "Technician On The Way": "bg-violet-100 text-violet-900",
    "Diagnosis": "bg-amber-100 text-amber-900", "Waiting For Part": "bg-orange-100 text-orange-900",
    "Repaired": "bg-emerald-100 text-emerald-900", "Quality Check": "bg-lime-100 text-lime-900",
    "Closed": "bg-stone-200 text-stone-700",
    "activated": "bg-teal-100 text-teal-900", "sold": "bg-amber-100 text-amber-900",
    "in_stock": "bg-stone-200 text-stone-700", "active": "bg-teal-100 text-teal-900",
    "paid": "bg-emerald-100 text-emerald-900", "pending": "bg-amber-100 text-amber-900",
    "sent": "bg-teal-100 text-teal-900",
  };
  const label = status === "in_stock" ? "In stock" : status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`chip ${map[status] ?? "bg-stone-200 text-stone-700"}`}>{label}</span>;
}

export function WarrantyChip({ expiry }: { expiry: string | null }) {
  if (!expiry) return <span className="chip bg-stone-200 text-stone-700">Not activated</span>;
  const days = Math.round((Date.parse(expiry) - nowMs()) / 86400000);
  if (days < 0) return <span className="chip bg-red-100 text-red-900">Expired</span>;
  if (days <= 60) return <span className="chip bg-amber-100 text-amber-900">Expires in {days}d</span>;
  return <span className="chip bg-teal-100 text-teal-900">In warranty</span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}
      onClick={onClose}>
      <div className="bg-card w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-lg text-ink">{title}</h2>
          <button onClick={onClose} aria-label="Close dialog" className="p-1.5 rounded-lg hover:bg-stone-200"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ msg, kind }: { msg: string; kind: "ok" | "err" }) {
  if (!msg) return null;
  return <div role="status" className={`rounded-xl px-4 py-3 text-sm font-medium ${kind === "ok" ? "bg-teal-50 text-teal-900 border border-teal-200" : "bg-red-50 text-red-900 border border-red-200"}`}>{msg}</div>;
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return <div className="py-14 text-center">
    <p className="font-semibold text-ink">{title}</p>
    {hint && <p className="text-sm text-stone-500 mt-1">{hint}</p>}
  </div>;
}

export function useBusy() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState<"ok" | "err">("ok");
  async function run(fn: () => Promise<string | void>) {
    setBusy(true); setMsg("");
    try { const m = await fn(); if (m) { setMsg(m); setKind("ok"); } }
    catch (e) { setMsg(e instanceof Error ? e.message : "Something went wrong"); setKind("err"); }
    finally { setBusy(false); }
  }
  return { busy, msg, kind, run, setMsg };
}

export async function api(path: string, body?: unknown, method = "POST") {
  const res = await fetch(path, {
    method, headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}
