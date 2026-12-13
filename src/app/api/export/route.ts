import { currentUser, jsonError } from "@/lib/auth";
import { listUnits, listClaims } from "@/lib/data";

const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  const type = new URL(req.url).searchParams.get("type") ?? "claims";
  let csv: string, filename: string;
  if (type === "units") {
    const rows = await listUnits(user);
    csv = ["Serial,Model,Category,Status,Customer,City,Pincode,Purchase,Warranty Expiry,Price Paid,Dealer",
      ...rows.map((r) => [r.serial, r.model_name, r.category, r.status, r.customer_name, r.city, r.pincode,
        r.purchase_date, r.warranty_expiry, r.price_paid, r.dealer_name].map(esc).join(","))].join("\n");
    filename = "warrantyos-units.csv";
  } else {
    const rows = await listClaims(user);
    csv = ["Claim,Serial,Model,Customer,City,Category,Status,Priority,Technician,Centre,Labour,Parts,Created,SLA Due,Closed",
      ...rows.map((r) => [r.code, r.serial, r.model_name, r.customer_name, r.city, r.category, r.status, r.priority,
        r.technician_name, r.centre_name, r.labour_cost, r.parts_cost, r.created_at, r.sla_due, r.closed_at].map(esc).join(","))].join("\n");
    filename = "warrantyos-claims.csv";
  }
  return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${filename}"` } });
}
