import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { inr } from "@/lib/domain";

export const dynamic = "force-dynamic";
export default async function PartsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const parts = await q<{ id: number; name: string; sku: string; category: string; price: number; stock: number; used: number }>(
    `SELECT p.*, COALESCE((SELECT SUM(qty) FROM claim_parts cp WHERE cp.part_id=p.id),0)::int used
     FROM parts p ORDER BY p.category, p.name`);
  const low = parts.filter((p) => p.stock <= 10);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Spare parts</h1>
        <p className="text-stone-500 mt-1">Stock decrements automatically when a technician adds a part to a claim.</p>
      </div>
      {low.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm font-medium text-amber-900" role="alert">
          Low stock: {low.map((p) => `${p.name} (${p.stock})`).join(" · ")}
        </div>
      )}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>Part</th><th>SKU</th><th>For issue</th><th>Price</th><th>Stock</th><th>Used in claims</th></tr></thead>
          <tbody>{parts.map((p) => (
            <tr key={p.id}>
              <td className="font-medium">{p.name}</td>
              <td className="font-mono text-[13px]">{p.sku}</td>
              <td>{p.category}</td>
              <td className="num">{inr(p.price)}</td>
              <td><span className={`chip ${p.stock === 0 ? "bg-red-100 text-red-900" : p.stock <= 10 ? "bg-amber-100 text-amber-900" : "bg-teal-100 text-teal-900"}`}>{p.stock} in stock</span></td>
              <td className="num">{p.used}</td>
            </tr>))}
          </tbody></table></div>
      </div>
    </div>
  );
}
