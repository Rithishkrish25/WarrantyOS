import { z } from "zod";
import { currentUser, jsonError } from "@/lib/auth";
import { getClaim } from "@/lib/data";
import { q, one, notify, audit } from "@/lib/db";
import { rankTechnicians, type TechCandidate } from "@/lib/domain";

async function candidates(centreId: number | null): Promise<TechCandidate[]> {
  const rows = await q<Record<string, unknown>>(
    `SELECT t.*, (SELECT COUNT(*)::int FROM claims c WHERE c.technician_id=t.id AND c.status<>'Closed') open_jobs
     FROM technicians t ${centreId ? "WHERE t.centre_id=$1" : ""}`, centreId ? [centreId] : []);
  return rows.map((r) => ({
    id: r.id as number, name: r.name as string,
    skills: (typeof r.skills === "string" ? JSON.parse(r.skills) : r.skills) as string[],
    pincode: r.pincode as string, available: Boolean(r.available),
    openJobs: Number(r.open_jobs), rating: Number(r.rating),
  }));
}

/** GET: ranked technician candidates with score reasons. POST: assign (auto or chosen). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  if (user.role !== "admin" && user.role !== "centre") return jsonError("Only admin or centre managers assign technicians.", 403);
  const claim = await getClaim(user, Number((await params).id));
  if (!claim) return jsonError("Claim not found or not in your scope.", 404);
  const pool = await candidates(user.role === "centre" ? user.centreId : claim.centre_id);
  const ranked = rankTechnicians(pool.length ? pool : await candidates(null), claim.pincode ?? "", claim.category);
  return Response.json({ candidates: ranked });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  if (user.role !== "admin" && user.role !== "centre") return jsonError("Only admin or centre managers assign technicians.", 403);
  const id = Number((await params).id);
  const parsed = z.object({ technicianId: z.number().int().positive().optional() })
    .safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonError("Invalid assignment request.", 400);
  const claim = await getClaim(user, id);
  if (!claim) return jsonError("Claim not found or not in your scope.", 404);
  if (!["Verified", "Assigned"].includes(claim.status))
    return jsonError(`Claim must be Verified before assignment (currently ${claim.status}).`, 400);

  const pool = await candidates(user.role === "centre" ? user.centreId : claim.centre_id);
  const ranked = rankTechnicians(pool.length ? pool : await candidates(null), claim.pincode ?? "", claim.category);
  const chosen = parsed.data.technicianId
    ? ranked.find((t) => t.id === parsed.data.technicianId)
    : ranked.find((t) => t.score >= 0);
  if (!chosen) return jsonError("No available technician found for this claim.", 409);
  if (!chosen.available) return jsonError(`${chosen.name} is unavailable.`, 409);

  const tech = await one<{ centre_id: number; phone: string }>("SELECT centre_id, phone FROM technicians WHERE id=$1", [chosen.id]);
  await q("UPDATE claims SET technician_id=$1, centre_id=$2, status='Assigned' WHERE id=$3", [chosen.id, tech!.centre_id, id]);
  await q("INSERT INTO claim_events(claim_id,status,note,actor,created_at) VALUES($1,'Assigned',$2,$3,now())",
    [id, `Assigned to ${chosen.name} (score ${chosen.score}: ${chosen.reasons.join("; ")})`, user.name]);
  await audit(user.name, "technician.assigned", claim.code, `${chosen.name} · score ${chosen.score}`);
  if (claim.customer_phone)
    await notify("WhatsApp", claim.customer_phone, "Technician assigned — " + claim.code,
      `Aurevia: ${chosen.name} is assigned to your claim ${claim.code} and will call before arriving.`);
  await notify("SMS", tech!.phone, "New job " + claim.code,
    `Aurevia: New job ${claim.code} (${claim.category}) at ${claim.city} ${claim.pincode}. Open WarrantyOS to view.`);
  return Response.json({ ok: true, technician: chosen });
}
