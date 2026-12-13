import { q, one, notify, audit } from "./db";
import { isDuplicateClaim, calculatePayout } from "./domain";

/** Shared claim creation used by staff API and public QR page. */
export async function createClaim(input: {
  unitId: number; category: string; description: string; preferredTime?: string;
  address?: string; priority?: string; photoFile?: string; actor: string;
}): Promise<{ id: number; code: string } | { error: string }> {
  const unit = await one<Record<string, unknown>>(
    "SELECT u.*, m.name model_name FROM units u JOIN models m ON m.id=u.model_id WHERE u.id=$1", [input.unitId]);
  if (!unit) return { error: "Product unit not found." };
  if (unit.status !== "activated")
    return { error: "Warranty is not activated for this product yet. Activate it first from the QR page." };
  const existing = await q<{ unit_id: number; category: string; status: string }>(
    "SELECT unit_id, category, status FROM claims WHERE unit_id=$1", [input.unitId]);
  if (isDuplicateClaim(existing.map((e) => ({ unitId: e.unit_id, category: e.category, status: e.status })), input.unitId, input.category))
    return { error: `An open claim already exists for this product under “${input.category}”. Track that claim instead of raising a duplicate.` };
  const seqRow = await one<{ n: number }>("SELECT COALESCE(MAX(id),1041)+1042 AS n FROM claims");
  const code = "CLM-2026-" + (seqRow?.n ?? 2000);
  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const row = await one<{ id: number }>(
    `INSERT INTO claims(code,unit_id,category,description,status,priority,preferred_time,address,otp,photo_file,sla_due,created_at)
     VALUES($1,$2,$3,$4,'New',$5,$6,$7,$8,$9,now()+interval '48 hours',now()) RETURNING id`,
    [code, input.unitId, input.category, input.description, input.priority ?? "Normal",
     input.preferredTime ?? null, input.address ?? unit.address, otp, input.photoFile ?? null]);
  const id = row!.id;
  await q("INSERT INTO claim_events(claim_id,status,note,actor,created_at) VALUES($1,'New',$2,$3,now())",
    [id, "Claim raised: " + input.category, input.actor]);
  const phone = String(unit.customer_phone ?? "");
  await notify("WhatsApp", phone, "Claim received — " + code,
    `Vanakkam ${unit.customer_name}! Your service claim ${code} for ${unit.model_name} is received. We will verify warranty and assign a technician shortly. Track anytime from your QR link.`);
  await notify("SMS", phone, "Claim " + code,
    `Aurevia: Claim ${code} received. Completion OTP (share only after repair): ${otp}`);
  await audit(input.actor, "claim.created", code, `${input.category} · unit ${unit.serial}`);
  return { id, code };
}

export async function closeClaimPayout(claimId: number) {
  const c = await one<Record<string, unknown>>("SELECT * FROM claims WHERE id=$1", [claimId]);
  if (!c || !c.centre_id) return null;
  const existing = await one("SELECT id FROM payouts WHERE claim_id=$1", [claimId]);
  if (existing) return null;
  const slaMet = new Date(String(c.closed_at ?? Date.now())) <= new Date(String(c.sla_due));
  const events = await q<{ c: number }>(
    "SELECT COUNT(*)::int c FROM claim_events WHERE claim_id=$1 AND status='Waiting For Part'", [claimId]);
  const pay = calculatePayout({
    labourCost: Number(c.labour_cost ?? 0), partsCost: Number(c.parts_cost ?? 0),
    slaMet, firstTimeFix: Number(events[0]?.c ?? 0) === 0,
  });
  await q("INSERT INTO payouts(claim_id,centre_id,labour,parts_margin,sla_adjustment,total,created_at) VALUES($1,$2,$3,$4,$5,$6,now())",
    [claimId, c.centre_id, pay.labour, pay.partsMargin, pay.slaAdjustment, pay.total]);
  return pay;
}
