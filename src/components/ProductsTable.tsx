"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useReactTable, getCoreRowModel, getSortedRowModel, getPaginationRowModel,
  flexRender, type ColumnDef, type SortingState,
} from "@tanstack/react-table";
import { ArrowUpDown, Download, Plus, Search } from "lucide-react";
import { StatusChip, WarrantyChip, Modal, Toast, Empty, api, useBusy } from "./ui";
import { fmtDate, inr } from "@/lib/domain";
import type { UnitRow } from "@/lib/data";

export default function ProductsTable({ units, models, canRegister, initialSearch = "", initialStatus = "" }: {
  units: UnitRow[]; models: { id: number; name: string; price: number }[];
  canRegister: boolean; initialSearch?: string; initialStatus?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);
  const [category, setCategory] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [showRegister, setShowRegister] = useState(false);
  const { busy, msg, kind, run } = useBusy();
  const categories = useMemo(() => [...new Set(units.map((u) => u.category))], [units]);

  const filtered = useMemo(() => units.filter((u) => {
    if (status && u.status !== status) return false;
    if (category && u.category !== category) return false;
    if (search) {
      const s = search.toLowerCase();
      return [u.serial, u.customer_name ?? "", u.model_name, u.city ?? ""].some((v) => v.toLowerCase().includes(s));
    }
    return true;
  }), [units, search, status, category]);

  const columns: ColumnDef<UnitRow>[] = [
    { accessorKey: "serial", header: "Serial / Model", cell: ({ row }) => (
      <div>
        <Link href={`/app/products/${row.original.id}`} className="font-bold text-teal-dark hover:underline font-mono text-[13px]">{row.original.serial}</Link>
        <span className="block text-xs text-stone-500">{row.original.model_name}</span>
      </div>) },
    { accessorKey: "customer_name", header: "Customer", cell: ({ row }) => row.original.customer_name
      ? <div>{row.original.customer_name}<span className="block text-xs text-stone-500">{row.original.city} · {row.original.pincode}</span></div>
      : <span className="text-stone-400">—</span> },
    { accessorKey: "status", header: "Status", cell: ({ row }) => <StatusChip status={row.original.status} /> },
    { accessorKey: "warranty_expiry", header: "Warranty", cell: ({ row }) => (
      <div><WarrantyChip expiry={row.original.warranty_expiry} />
        <span className="block text-xs text-stone-500 mt-1">{row.original.warranty_expiry ? "till " + fmtDate(row.original.warranty_expiry) : "awaiting QR activation"}</span></div>) },
    { accessorKey: "price_paid", header: "Price paid", cell: ({ row }) => <span className="num">{row.original.price_paid ? inr(row.original.price_paid) : "—"}</span> },
    { accessorKey: "dealer_name", header: "Dealer", cell: ({ row }) => <span className="text-sm">{row.original.dealer_name ?? "—"}</span> },
  ];
  const table = useReactTable({
    data: filtered, columns, state: { sorting }, onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 12 } },
  });

  async function registerSale(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await run(async () => {
      const res = await api("/api/units", {
        modelId: Number(fd.get("modelId")), serial: String(fd.get("serial")),
        customerName: String(fd.get("customerName")), customerPhone: String(fd.get("customerPhone")),
        city: String(fd.get("city")), pincode: String(fd.get("pincode")),
        purchaseDate: String(fd.get("purchaseDate")), pricePaid: Number(fd.get("pricePaid")),
      });
      setShowRegister(false); router.refresh();
      return `Sale registered. Customer QR link: /w/${res.qrToken}`;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center no-print">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <label className="sr-only" htmlFor="psearch">Search products</label>
          <input id="psearch" className="input !pl-9" placeholder="Search serial, customer, model, city…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="sr-only" htmlFor="pstatus">Filter by status</label>
        <select id="pstatus" className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option><option value="activated">Activated</option>
          <option value="sold">Sold — not activated</option><option value="in_stock">In stock</option>
        </select>
        <label className="sr-only" htmlFor="pcat">Filter by category</label>
        <select id="pcat" className="input !w-auto" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <a href="/api/export?type=units" className="btn btn-ghost"><Download size={16} /> CSV</a>
        {canRegister && <button className="btn btn-primary" onClick={() => setShowRegister(true)}><Plus size={16} /> Register sale</button>}
      </div>
      <Toast msg={msg} kind={kind} />
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>{table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>{hg.headers.map((h) => (
                <th key={h.id}>
                  <button className="inline-flex items-center gap-1 hover:text-ink" onClick={h.column.getToggleSortingHandler()}
                    aria-label={`Sort by ${String(h.column.columnDef.header)}`}>
                    {flexRender(h.column.columnDef.header, h.getContext())} <ArrowUpDown size={12} />
                  </button>
                </th>))}
              </tr>))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id}>{row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <Empty title="No product units match" hint="Try a different search or clear the filters." />}
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-line text-sm no-print">
          <span className="text-stone-500">{filtered.length} unit{filtered.length !== 1 ? "s" : ""} · page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span>
          <div className="flex gap-2">
            <button className="btn btn-ghost !py-1.5" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Previous</button>
            <button className="btn btn-ghost !py-1.5" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next</button>
          </div>
        </div>
      </div>

      {showRegister && (
        <Modal title="Register a sale" onClose={() => setShowRegister(false)}>
          <form onSubmit={registerSale} className="space-y-3">
            <div><label className="lbl" htmlFor="modelId">Model</label>
              <select id="modelId" name="modelId" className="input" required>
                {models.map((m) => <option key={m.id} value={m.id}>{m.name} — {inr(m.price)}</option>)}
              </select></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="lbl" htmlFor="serial">Serial number</label>
                <input id="serial" name="serial" className="input font-mono" required placeholder="AVRFF34026…" /></div>
              <div><label className="lbl" htmlFor="pricePaid">Price paid (₹)</label>
                <input id="pricePaid" name="pricePaid" type="number" min={1} className="input" required /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="lbl" htmlFor="customerName">Customer name</label>
                <input id="customerName" name="customerName" className="input" required /></div>
              <div><label className="lbl" htmlFor="customerPhone">Customer phone</label>
                <input id="customerPhone" name="customerPhone" className="input" required placeholder="98430 22147" /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="lbl" htmlFor="city">City</label>
                <input id="city" name="city" className="input" required placeholder="Rajapalayam" /></div>
              <div><label className="lbl" htmlFor="pincode">Pincode</label>
                <input id="pincode" name="pincode" className="input" required pattern="\d{6}" placeholder="626117" /></div>
              <div><label className="lbl" htmlFor="purchaseDate">Purchase date</label>
                <input id="purchaseDate" name="purchaseDate" type="date" className="input" required
                  defaultValue={new Date().toISOString().slice(0, 10)} /></div>
            </div>
            <p className="text-xs text-stone-500">A unique QR token is generated. The customer scans it to activate warranty — duplicate serials are blocked.</p>
            <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy ? "Registering…" : "Register sale & generate QR"}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
