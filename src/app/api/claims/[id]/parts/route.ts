import { z } from "zod";
import { currentUser, jsonError } from "@/lib/auth";
import { getClaim } from "@/lib/data";
import { q, one, audit } from "@/lib/db";

const schema = z.object({ partId: z.number().int().positive(), qty: z.number().int().min(1).max(10).default(1) });
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  if (user.role === "dealer") return jsonError("Dealers cannot add spare parts.", 403);
  const id = Number((await params).id);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid part request.", 400);
  const claim = await getClaim(user, id);
  if (!claim) return jsonError("Claim not found or not in your scope.", 404);
  if (claim.status === "Closed") return jsonError("Claim is closed.", 400);
  const part = await one<{ id: number; name: string; price: number; stock: number }>(
    "SELECT * FROM parts WHERE id=$1", [parsed.data.partId]);
  if (!part) return jsonError("Part not found.", 404);
  if (part.stock < parsed.data.qty)
    return jsonError(`Only ${part.stock} in stock for ${part.name}. Move claim to Waiting For Part.`, 409);
  await q("INSERT INTO claim_parts(claim_id,part_id,qty,price) VALUES($1,$2,$3,$4)",
    [id, part.id, parsed.data.qty, part.price]);
  await q("UPDATE parts SET stock=stock-$1 WHERE id=$2", [parsed.data.qty, part.id]);
  await q("UPDATE claims SET parts_cost=parts_cost+$1 WHERE id=$2", [part.price * parsed.data.qty, id]);
  await audit(user.name, "claim.part_added", claim.code, `${part.name} × ${parsed.data.qty}`);
  return Response.json({ ok: true, part: part.name, partsCostAdded: part.price * parsed.data.qty });
}
