import { randomBytes } from "crypto";
import { z } from "zod";
import { currentUser, jsonError } from "@/lib/auth";
import { q, one, audit, notify } from "@/lib/db";

const schema = z.object({
  modelId: z.number().int().positive(),
  serial: z.string().min(6).max(40),
  customerName: z.string().min(2).max(80),
  customerPhone: z.string().min(10).max(15),
  city: z.string().min(2).max(40),
  pincode: z.string().regex(/^\d{6}$/, "Pincode must be 6 digits"),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pricePaid: z.number().int().positive(),
});
/** Register a sale (admin or dealer). Creates the unit + QR token in 'sold' state. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  if (user.role !== "admin" && user.role !== "dealer")
    return jsonError("Only brand admin or dealers can register sales.", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid sale details.", 400);
  const d = parsed.data;
  const dup = await one("SELECT id FROM units WHERE UPPER(serial)=UPPER($1)", [d.serial]);
  if (dup) return jsonError("This serial number is already registered. Duplicate registration blocked.", 409);
  const dealerId = user.role === "dealer" ? user.dealerId : 1;
  const token = "avr_" + randomBytes(12).toString("hex");
  const row = await one<{ id: number }>(
    `INSERT INTO units(model_id,serial,qr_token,dealer_id,status,customer_name,customer_phone,city,pincode,purchase_date,price_paid)
     VALUES($1,$2,$3,$4,'sold',$5,$6,$7,$8,$9,$10) RETURNING id`,
    [d.modelId, d.serial.toUpperCase(), token, dealerId, d.customerName, d.customerPhone, d.city, d.pincode, d.purchaseDate, d.pricePaid]);
  await audit(user.name, "unit.sold", d.serial.toUpperCase(), `Sold to ${d.customerName}, ${d.city}`);
  await notify("WhatsApp", d.customerPhone, "Activate your Aurevia warranty",
    `Vanakkam ${d.customerName}! Scan the QR sticker on your new Aurevia product to activate warranty in 30 seconds.`);
  void q;
  return Response.json({ id: row!.id, qrToken: token }, { status: 201 });
}
