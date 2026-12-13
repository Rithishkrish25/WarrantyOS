"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { StatusChip, Empty } from "./ui";
import { fmtDate, inr, CLAIM_STATUSES, nowMs } from "@/lib/domain";
import type { ClaimRow } from "@/lib/data";

export default function ClaimsTable({ claims, initialStatus = "" }: { claims: ClaimRow[]; initialStatus?: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [sort, setSort] = useState<"new" | "sla" | "cost">("new");
  const filtered = useMemo(() => {
    let rows = claims.filter((c) => {
      if (status === "open" && c.status === "Closed") return false;
      if (status && status !== "open" && c.status !== status) return false;
      if (search) {
        const s = search.toLowerCase();
        return [c.code, c.serial, c.customer_name ?? "", c.category, c.city ?? ""].some((v) => v.toLowerCase().includes(s));
      }
      return true;
    });
    if (sort === "sla") rows = [...rows].sort((a, b) => Date.parse(a.sla_due) - Date.parse(b.sla_due));
    if (sort === "cost") rows = [...rows].sort((a, b) => (b.labour_cost + b.parts_cost) - (a.labour_cost + a.parts_cost));
    return rows;
  }, [claims, search, status, sort]);
  const [page, setPage] = useState(0);
  const pageRows = filtered.slice(page * 12, page * 12 + 12);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center no-print">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <label className="sr-only" htmlFor="csearch">Search claims</label>
          <input id="csearch" className="input !pl-9" placeholder="Search claim code, serial, customer, city…"
            value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
        </div>
        <label className="sr-only" htmlFor="cstatus">Filter by status</label>
        <select id="cstatus" className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="">All claims</option><option value="open">Open only</option>
          {CLAIM_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="sr-only" htmlFor="csort">Sort claims</label>
        <select id="csort" className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="new">Newest first</option><option value="sla">SLA due first</option><option value="cost">Highest cost</option>
        </select>
        <a href="/api/export?type=claims" className="btn btn-ghost"><Download size={16} /> CSV</a>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Claim</th><th>Customer</th><th>Issue</th><th>Status</th><th>Technician</th><th>Cost</th><th>SLA due</th></tr></thead>
            <tbody>
              {pageRows.map((c) => {
                const breached = c.status !== "Closed" && Date.parse(c.sla_due) < nowMs();
                return (
                  <tr key={c.id}>
                    <td><Link href={`/app/claims/${c.id}`} className="font-bold text-teal-dark hover:underline">{c.code}</Link>
                      <span className="block text-xs text-stone-500">{c.model_name.replace("Aurevia ", "")} · {c.priority}</span></td>
                    <td>{c.customer_name}<span className="block text-xs text-stone-500">{c.city} · {c.pincode}</span></td>
                    <td>{c.category}</td>
                    <td><StatusChip status={c.status} /></td>
                    <td>{c.technician_name ?? <span className="text-stone-400">Unassigned</span>}</td>
                    <td className="num">{inr(c.labour_cost + c.parts_cost)}</td>
                    <td className={breached ? "text-red-brand font-bold" : ""}>{fmtDate(c.sla_due)}{breached ? " · breached" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && <Empty title="No claims match" hint="Try another status or search term." />}
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-line text-sm no-print">
          <span className="text-stone-500">{filtered.length} claim{filtered.length !== 1 ? "s" : ""}</span>
          <div className="flex gap-2">
            <button className="btn btn-ghost !py-1.5" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn btn-ghost !py-1.5" disabled={(page + 1) * 12 >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}
