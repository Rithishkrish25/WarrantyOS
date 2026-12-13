import { z } from "zod";
import { currentUser, jsonError } from "@/lib/auth";
import { createClaim } from "@/lib/claims-service";
import { ISSUE_CATEGORIES } from "@/lib/domain";

const schema = z.object({
  unitId: z.number().int().positive(),
  category: z.enum(ISSUE_CATEGORIES),
  description: z.string().min(10).max(1000),
  preferredTime: z.string().max(60).optional(),
  priority: z.enum(["Normal", "High", "Urgent"]).optional(),
});
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in required.", 401);
  if (user.role === "technician") return jsonError("Technicians cannot raise claims.", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Check the claim details — description needs at least 10 characters.", 400);
  const result = await createClaim({ ...parsed.data, actor: user.name });
  if ("error" in result) return jsonError(result.error, 409);
  return Response.json(result, { status: 201 });
}
