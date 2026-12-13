import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { scryptSync, timingSafeEqual } from "crypto";
import { one } from "./db";

export type Role = "admin" | "dealer" | "centre" | "technician";
export interface SessionUser {
  id: number; email: string; name: string; role: Role;
  dealerId: number | null; centreId: number | null; technicianId: number | null;
}

const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET ?? "warrantyos-dev-secret-change-in-production");

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(pw, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export async function createSession(user: SessionUser) {
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secret());
  (await cookies()).set("wos_session", token, {
    httpOnly: true, sameSite: "lax",
    // Secure only behind HTTPS (Vercel / explicit app URL) so local prod demos still log in.
    secure: Boolean(process.env.VERCEL) || (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://"),
    path: "/", maxAge: 7 * 24 * 3600,
  });
}
export async function destroySession() { (await cookies()).delete("wos_session"); }

export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get("wos_session")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as SessionUser;
  } catch { return null; }
}

export async function authenticate(email: string, password: string): Promise<SessionUser | null> {
  const row = await one<Record<string, unknown>>("SELECT * FROM users WHERE email=$1", [email.toLowerCase().trim()]);
  if (!row || !verifyPassword(password, String(row.password_hash))) return null;
  return {
    id: row.id as number, email: row.email as string, name: row.name as string,
    role: row.role as Role, dealerId: row.dealer_id as number | null,
    centreId: row.centre_id as number | null, technicianId: row.technician_id as number | null,
  };
}

/** SQL scope fragment for units/claims per role. Returns [whereSql, params] using $n offset. */
export function unitScope(user: SessionUser, alias = "u"): { sql: string; params: unknown[] } {
  if (user.role === "dealer") return { sql: `${alias}.dealer_id=$1`, params: [user.dealerId] };
  if (user.role === "centre") return { sql: `${alias}.id IN (SELECT unit_id FROM claims WHERE centre_id=$1)`, params: [user.centreId] };
  if (user.role === "technician") return { sql: `${alias}.id IN (SELECT unit_id FROM claims WHERE technician_id=$1)`, params: [user.technicianId] };
  return { sql: "TRUE", params: [] };
}
export function claimScope(user: SessionUser, alias = "c"): { sql: string; params: unknown[] } {
  if (user.role === "dealer") return { sql: `${alias}.unit_id IN (SELECT id FROM units WHERE dealer_id=$1)`, params: [user.dealerId] };
  if (user.role === "centre") return { sql: `${alias}.centre_id=$1`, params: [user.centreId] };
  if (user.role === "technician") return { sql: `${alias}.technician_id=$1`, params: [user.technicianId] };
  return { sql: "TRUE", params: [] };
}
export const jsonError = (message: string, status: number) =>
  Response.json({ error: message }, { status });
