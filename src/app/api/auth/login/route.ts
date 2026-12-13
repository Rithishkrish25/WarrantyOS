import { z } from "zod";
import { authenticate, createSession, jsonError } from "@/lib/auth";
import { audit } from "@/lib/db";

const schema = z.object({ email: z.email(), password: z.string().min(1) });
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid email and password.", 400);
  const user = await authenticate(parsed.data.email, parsed.data.password);
  if (!user) return jsonError("Incorrect email or password.", 401);
  await createSession(user);
  await audit(user.name, "auth.login", user.email, `Role: ${user.role}`);
  return Response.json({ ok: true, role: user.role });
}
