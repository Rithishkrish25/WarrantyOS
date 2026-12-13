import { currentUser, jsonError } from "@/lib/auth";
import { one } from "@/lib/db";
import { warrantyState } from "@/lib/domain";

/** Warranty validation by serial number (staff only). */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  const serial = new URL(req.url).searchParams.get("serial")?.trim();
  if (!serial) return jsonError("Provide a serial number.", 400);
  const row = await one<Record<string, unknown>>(
    `SELECT u.serial,u.status,u.customer_name,u.city,u.purchase_date,u.warranty_start,u.warranty_expiry,
       m.name model_name, d.name dealer_name
     FROM units u JOIN models m ON m.id=u.model_id LEFT JOIN dealers d ON d.id=u.dealer_id
     WHERE UPPER(u.serial)=UPPER($1)`, [serial]);
  if (!row) return Response.json({ found: false, message: "No unit found for this serial. Possible counterfeit or unregistered product." });
  const expiry = row.warranty_expiry ? String(row.warranty_expiry).slice(0, 10) : null;
  return Response.json({ found: true, ...row, state: warrantyState(expiry, new Date().toISOString().slice(0, 10)) });
}
