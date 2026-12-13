import { z } from "zod";
import { jsonError } from "@/lib/auth";
import { unitByToken } from "@/lib/data";
import { q, notify, audit } from "@/lib/db";
import { warrantyExpiry, fmtDate } from "@/lib/domain";

const schema = z.object({
  customerName: z.string().min(2).max(80),
  customerPhone: z.string().min(10).max(15),
  customerEmail: z.email().optional().or(z.literal("")),
  address: z.string().min(5).max(300),
  city: z.string().min(2).max(40),
  pincode: z.string().regex(/^\d{6}$/, "Pincode must be 6 digits"),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  billFile: z.string().max(200).optional(),
});
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unit = await unitByToken((await params).token);
  if (!unit) return jsonError("This QR link is not valid.", 404);
  if (unit.status === "activated") return jsonError("Warranty is already activated for this product.", 409);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Check the activation details.", 400);
  const d = parsed.data;
  if (Date.parse(d.purchaseDate) > Date.now()) return jsonError("Purchase date cannot be in the future.", 400);
  const expiry = warrantyExpiry(d.purchaseDate, unit.warranty_months);
  await q(`UPDATE units SET status='activated', customer_name=$1, customer_phone=$2, customer_email=$3,
      address=$4, city=$5, pincode=$6, purchase_date=$7, warranty_start=$7, warranty_expiry=$8,
      bill_file=COALESCE($9,bill_file), activated_at=now() WHERE id=$10`,
    [d.customerName, d.customerPhone, d.customerEmail || null, d.address, d.city, d.pincode,
     d.purchaseDate, expiry, d.billFile ?? null, unit.id]);
  await notify("WhatsApp", d.customerPhone, "Warranty activated",
    `Vanakkam ${d.customerName}! Your ${unit.model_name} warranty is active until ${fmtDate(expiry)}. This QR link is your service pass — raise claims and track repairs anytime.`);
  if (d.customerEmail) await notify("Email", d.customerEmail, "Your Aurevia warranty certificate",
    `Warranty for ${unit.model_name} (serial ${unit.serial}) is active from ${fmtDate(d.purchaseDate)} to ${fmtDate(expiry)}.`);
  await audit(d.customerName + " (customer)", "warranty.activated", unit.serial, `Expiry ${expiry}`);
  return Response.json({ ok: true, warrantyExpiry: expiry });
}
