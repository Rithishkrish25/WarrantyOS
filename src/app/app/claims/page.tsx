import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { listClaims } from "@/lib/data";
import ClaimsTable from "@/components/ClaimsTable";

export const dynamic = "force-dynamic";
export default async function ClaimsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const claims = await listClaims(user);
  const sp = await searchParams;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
          {user.role === "technician" ? "My service jobs" : "Service claims"}
        </h1>
        <p className="text-stone-500 mt-1">
          {user.role === "technician" ? "Tap a job for customer details, diagnosis and completion."
            : "New → Verified → Assigned → On The Way → Diagnosis → Repaired → Quality Check → Closed."}
        </p>
      </div>
      <ClaimsTable claims={claims} initialStatus={sp.status ?? ""} />
    </div>
  );
}
