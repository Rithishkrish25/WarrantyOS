import { z } from "zod";
import { authenticate, createSession, jsonError } from "@/lib/auth";

const DEMO: Record<string, string> = {
  admin: "admin@aurevia.in", dealer: "dealer@aurevia.in",
  centre: "centre@aurevia.in", technician: "tech@aurevia.in",
};
export async function POST(req: Request) {
  const parsed = z.object({ role: z.enum(["admin", "dealer", "centre", "technician"]) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Unknown demo role.", 400);
  const user = await authenticate(DEMO[parsed.data.role], "demo1234");
  if (!user) return jsonError("Demo account unavailable.", 500);
  await createSession(user);
  return Response.json({ ok: true, role: user.role });
}
