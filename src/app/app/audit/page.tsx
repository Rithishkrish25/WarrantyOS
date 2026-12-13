import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDate } from "@/lib/domain";

export const dynamic = "force-dynamic";
export default async function AuditPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin" && user.role !== "centre") redirect("/app");
  const rows = await q<{ id: number; actor: string; action: string; entity: string; detail: string | null; created_at: string }>(
    "SELECT * FROM audit_log ORDER BY created_at DESC, id DESC LIMIT 100");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Audit log</h1>
        <p className="text-stone-500 mt-1">Every important action — who did what, to which record, and when.</p>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Detail</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap">{fmtDate(r.created_at)}</td>
              <td className="font-medium">{r.actor}</td>
              <td><span className="chip bg-ink text-amber-200 font-mono">{r.action}</span></td>
              <td className="font-mono text-[13px]">{r.entity}</td>
              <td className="text-stone-600">{r.detail ?? "—"}</td>
            </tr>))}
          </tbody></table></div>
      </div>
    </div>
  );
}
