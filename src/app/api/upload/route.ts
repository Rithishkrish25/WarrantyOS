import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { jsonError } from "@/lib/auth";
import { q } from "@/lib/db";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX = 5 * 1024 * 1024;

/** Bill / service-photo upload. Validated server-side, stored on local disk
 *  (.data/uploads, /tmp on serverless). Set S3_* env vars to swap in
 *  S3-compatible storage — see README. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = String(form?.get("kind") ?? "bill");
  if (!(file instanceof File)) return jsonError("No file received.", 400);
  if (!ALLOWED.has(file.type)) return jsonError("Only JPG, PNG, WebP or PDF files are allowed.", 400);
  if (file.size > MAX) return jsonError("File is larger than 5 MB.", 400);
  const ext = path.extname(file.name).slice(0, 8) || ".bin";
  const storedName = kind + "_" + randomBytes(10).toString("hex") + ext;
  const dir = process.env.VERCEL ? "/tmp/warrantyos-uploads" : path.join(process.cwd(), ".data", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, storedName), Buffer.from(await file.arrayBuffer()));
  await q("INSERT INTO uploads(filename,stored_name,mime,size,kind,created_at) VALUES($1,$2,$3,$4,$5,now())",
    [file.name, storedName, file.type, file.size, kind]);
  return Response.json({ ok: true, storedName, filename: file.name });
}
