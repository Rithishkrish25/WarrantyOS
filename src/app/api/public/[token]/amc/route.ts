import { randomBytes } from "crypto";
import { z } from "zod";
import { jsonError } from "@/lib/auth";
import { unitByToken } from "@/lib/data";
import { q, one, notify, audit } from "@/lib/db";
import { warrantyExpiry, fmtDate, inr } from "@/lib/domain";

/** AMC purchase — Razorpay TEST mode simulation. No real keys, no real charge.
 *  With RAZORPAY_KEY_ID/SECRET set, swap the simulated order for Razorpay Orders API. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unit = await unitByToken((await params).token);
  if (!unit) return jsonError("This QR link is not valid.", 404);
  if (unit.status !== "activated") return jsonError("Activate warranty before buying AMC.", 409);
  const parsed = z.object({ planId: z.number().int().positive() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Choose an AMC plan.", 400);
  const plan = await one<{ id: number; name: string; months: number; price: number }>(
    "SELECT * FROM amc_plans WHERE id=$1", [parsed.data.planId]);
  if (!plan) return jsonError("AMC plan not found.", 404);
  const today = new Date().toISOString().slice(0, 10);
  const start = unit.warranty_expiry && unit.warranty_expiry > today ? unit.warranty_expiry : today;
  const end = warrantyExpiry(start, plan.months);
  const paymentRef = "pay_TEST" + randomBytes(7).toString("hex").toUpperCase();
  await q("INSERT INTO amc_subscriptions(unit_id,plan_id,start_date,end_date,amount,payment_ref,created_at) VALUES($1,$2,$3,$4,$5,$6,now())",
    [unit.id, plan.id, start, end, plan.price, paymentRef]);
  await notify("WhatsApp", unit.customer_phone ?? "", "AMC active — " + plan.name,
    `Payment ${inr(plan.price)} received (test mode). Your ${plan.name} cover runs ${fmtDate(start)} to ${fmtDate(end)}. Receipt: ${paymentRef}`);
  await audit(unit.customer_name ?? "Customer", "amc.purchased", unit.serial, `${plan.name} · ${paymentRef}`);
  return Response.json({ ok: true, paymentRef, startDate: start, endDate: end, testMode: true });
}
