import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { listUnits } from "@/lib/data";
import { q } from "@/lib/db";
import ProductsTable from "@/components/ProductsTable";

export const dynamic = "force-dynamic";
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const [units, models] = await Promise.all([
    listUnits(user),
    q<{ id: number; name: string; price: number }>("SELECT id,name,price FROM models ORDER BY id"),
  ]);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Product &amp; serial registry</h1>
        <p className="text-stone-500 mt-1">
          {user.role === "dealer" ? "Units sold by your store." : user.role === "admin" ? "Every registered unit in the network, with its QR identity." : "Units linked to your service jobs."}
        </p>
      </div>
      <ProductsTable units={units} models={models} canRegister={user.role === "admin" || user.role === "dealer"}
        initialSearch={sp.q ?? ""} initialStatus={sp.status ?? ""} />
    </div>
  );
}
