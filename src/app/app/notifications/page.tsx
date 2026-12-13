import { redirect } from "next/navigation";
import { MessageCircle, Mail, MessageSquareText } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { fmtDate } from "@/lib/domain";
import { StatusChip } from "@/components/ui";

export const dynamic = "force-dynamic";
const ICONS: Record<string, typeof Mail> = { WhatsApp: MessageCircle, Email: Mail, SMS: MessageSquareText };
export default async function NotificationsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const rows = await q<{ id: number; channel: string; recipient: string; subject: string; body: string; status: string; created_at: string }>(
    "SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 80");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Notification centre</h1>
        <p className="text-stone-500 mt-1">WhatsApp, SMS and email events triggered by warranty activation, claims, assignment and AMC — simulated in demo, logged for real.</p>
      </div>
      <div className="space-y-3">
        {rows.map((n) => {
          const Icon = ICONS[n.channel] ?? Mail;
          return (
            <article key={n.id} className="card p-4 flex gap-4">
              <span className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${
                n.channel === "WhatsApp" ? "bg-emerald-100 text-emerald-800" : n.channel === "SMS" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>
                <Icon size={19} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-ink text-sm">{n.subject}</h2>
                  <span className="chip bg-stone-200 text-stone-700">{n.channel}</span>
                  <StatusChip status={n.status} />
                  <span className="text-xs text-stone-400 ml-auto">{fmtDate(n.created_at)}</span>
                </div>
                <p className="text-xs text-stone-500 mt-0.5">To: {n.recipient}</p>
                <p className="text-sm text-stone-700 mt-1.5 leading-relaxed">{n.body}</p>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
