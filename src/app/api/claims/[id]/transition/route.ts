import { z } from "zod";
import { currentUser, jsonError } from "@/lib/auth";
import { getClaim } from "@/lib/data";
import { q, notify, audit } from "@/lib/db";
import { canTransition, CLAIM_STATUSES } from "@/lib/domain";
import { closeClaimPayout } from "@/lib/claims-service";

const schema = z.object({
  to: z.enum(CLAIM_STATUSES),
  note: z.string().max(500).optional(),
  diagnosis: z.string().max(1000).optional(),
  labourCost: z.number().int().min(0).max(100000).optional(),
  otp: z.string().max(10).optional(),
  signature: z.string().max(200000).optional(),
  rating: z.number().int().min(1).max(5).optional(),
});

/** Role rules per target status — enforced server-side. */
function roleAllowed(role: string, to: string): boolean {
  if (role === "admin") return true;
  if (role === "centre") return ["Verified", "Assigned", "Quality Check", "Closed"].includes(to);
  if (role === "technician")
    return ["Technician On The Way", "Diagnosis", "Waiting For Part", "Repaired", "Quality Check"].includes(to);
  return false; // dealer: read-only on claims
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  const id = Number((await params).id);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid transition request.", 400);
  const { to, note, diagnosis, labourCost, otp, signature, rating } = parsed.data;

  const claim = await getClaim(user, id); // ownership-scoped: other roles' claims are invisible
  if (!claim) return jsonError("Claim not found or not in your scope.", 404);
  if (!roleAllowed(user.role, to))
    return jsonError(`Your role (${user.role}) cannot move a claim to “${to}”.`, 403);
  if (!canTransition(claim.status, to))
    return jsonError(`Illegal transition: ${claim.status} → ${to}. Follow the workflow order.`, 400);

  if (to === "Diagnosis" && diagnosis) {
    await q("UPDATE claims SET diagnosis=$1 WHERE id=$2", [diagnosis, id]);
  }
  if (to === "Repaired") {
    if (!claim.diagnosis && !diagnosis)
      return jsonError("Record a diagnosis before marking repaired.", 400);
    if (diagnosis) await q("UPDATE claims SET diagnosis=$1 WHERE id=$2", [diagnosis, id]);
    if (labourCost !== undefined) await q("UPDATE claims SET labour_cost=$1 WHERE id=$2", [labourCost, id]);
  }
  if (to === "Closed") {
    const otpOk = otp && claim.otp && otp.trim() === claim.otp;
    if (!otpOk && !signature)
      return jsonError("Customer confirmation required: enter the customer's OTP or capture their signature to close.", 400);
    await q("UPDATE claims SET otp_verified=$1, signature=COALESCE($2,signature), customer_rating=COALESCE($3,customer_rating), closed_at=now() WHERE id=$4",
      [Boolean(otpOk), signature ?? null, rating ?? null, id]);
  }
  await q("UPDATE claims SET status=$1 WHERE id=$2", [to, id]);
  await q("INSERT INTO claim_events(claim_id,status,note,actor,created_at) VALUES($1,$2,$3,$4,now())",
    [id, to, note ?? diagnosis ?? null, user.name]);
  await audit(user.name, "claim.transition", claim.code, `${claim.status} → ${to}`);

  const phone = claim.customer_phone ?? "";
  const messages: Record<string, string> = {
    "Verified": `Aurevia: Claim ${claim.code} verified under warranty. Technician assignment in progress.`,
    "Technician On The Way": `Aurevia: ${claim.technician_name ?? "Your technician"} is on the way for claim ${claim.code}. Please keep the product accessible.`,
    "Waiting For Part": `Aurevia: A spare part is ordered for claim ${claim.code}. We will reschedule once it arrives.`,
    "Repaired": `Aurevia: Repair completed for claim ${claim.code}. Quality check in progress.`,
    "Closed": `Aurevia: Claim ${claim.code} closed. Thank you! Rate your experience from your QR page.`,
  };
  if (messages[to] && phone) await notify("WhatsApp", phone, `Claim ${claim.code} — ${to}`, messages[to]);

  let payout = null;
  if (to === "Closed") payout = await closeClaimPayout(id);
  return Response.json({ ok: true, status: to, payout });
}
