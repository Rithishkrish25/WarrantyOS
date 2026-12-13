"use client";
import { useState } from "react";
import { ScanLine } from "lucide-react";
import { fmtDate } from "@/lib/domain";

export default function ValidateSerial() {
  const [serial, setSerial] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  async function check(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setResult(null);
    try {
      const res = await fetch("/api/validate?serial=" + encodeURIComponent(serial.trim()));
      setResult(await res.json());
    } catch { setResult({ found: false, message: "Validation failed. Try again." }); }
    finally { setBusy(false); }
  }
  const stateLabel: Record<string, string> = {
    active: "In warranty ✓", expiring: "In warranty — expiring soon", expired: "Warranty expired", "not-activated": "Not activated yet",
  };
  return (
    <div className="card p-5">
      <h3 className="font-bold text-ink flex items-center gap-2"><ScanLine size={18} className="text-teal-brand" /> Validate warranty by serial</h3>
      <form onSubmit={check} className="flex gap-2 mt-3">
        <label className="sr-only" htmlFor="serial">Serial number</label>
        <input id="serial" className="input font-mono" placeholder="e.g. AVRFF34026100137" value={serial}
          onChange={(e) => setSerial(e.target.value)} required />
        <button className="btn btn-primary" disabled={busy}>{busy ? "Checking…" : "Validate"}</button>
      </form>
      {result && (
        <div className={`mt-3 rounded-xl p-3.5 text-sm ${result.found ? "bg-teal-50 border border-teal-200" : "bg-red-50 border border-red-200"}`} role="status">
          {result.found ? (
            <>
              <p className="font-bold text-teal-900">{stateLabel[String(result.state)] ?? String(result.state)}</p>
              <p className="text-teal-900/80 mt-1">{String(result.model_name)} · {String(result.customer_name ?? "—")}, {String(result.city ?? "—")}</p>
              <p className="text-teal-900/80">Purchased {fmtDate(String(result.purchase_date ?? ""))} · Warranty till {fmtDate(String(result.warranty_expiry ?? ""))} · Sold by {String(result.dealer_name ?? "—")}</p>
            </>
          ) : <p className="font-medium text-red-900">{String(result.message ?? "Not found.")}</p>}
        </div>
      )}
    </div>
  );
}
