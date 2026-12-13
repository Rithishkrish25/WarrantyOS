import { z } from "zod";
import { jsonError } from "@/lib/auth";
import { unitByToken } from "@/lib/data";
import { createClaim } from "@/lib/claims-service";
import { ISSUE_CATEGORIES } from "@/lib/domain";

const schema = z.object({
  category: z.enum(ISSUE_CATEGORIES),
  description: z.string().min(10).max(1000),
  preferredTime: z.string().max(60).optional(),
  photoFile: z.string().max(200).optional(),
});
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unit = await unitByToken((await params).token);
  if (!unit) return jsonError("This QR link is not valid.", 404);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Describe the issue in at least 10 characters.", 400);
  const result = await createClaim({
    unitId: unit.id, ...parsed.data, address: unit.address ?? undefined,
    actor: (unit.customer_name ?? "Customer") + " (customer)",
  });
  if ("error" in result) return jsonError(result.error, 409);
  return Response.json(result, { status: 201 });
}
