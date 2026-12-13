// Pure domain logic — unit-tested in tests/domain.test.ts

export const CLAIM_STATUSES = [
  "New", "Verified", "Assigned", "Technician On The Way", "Diagnosis",
  "Waiting For Part", "Repaired", "Quality Check", "Closed",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

const TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  "New": ["Verified"],
  "Verified": ["Assigned"],
  "Assigned": ["Technician On The Way"],
  "Technician On The Way": ["Diagnosis"],
  "Diagnosis": ["Waiting For Part", "Repaired"],
  "Waiting For Part": ["Repaired"],
  "Repaired": ["Quality Check"],
  "Quality Check": ["Closed"],
  "Closed": [],
};

export function canTransition(from: string, to: string): boolean {
  return (TRANSITIONS[from as ClaimStatus] ?? []).includes(to as ClaimStatus);
}
export function nextStatuses(from: string): ClaimStatus[] {
  return TRANSITIONS[from as ClaimStatus] ?? [];
}
export const isOpenClaim = (s: string) => s !== "Closed";

/** Warranty expiry = start + months, clamping month-end (31 Jan + 1mo = 28/29 Feb). */
export function warrantyExpiry(startISO: string, months: number): string {
  const d = new Date(startISO + (startISO.length === 10 ? "T00:00:00Z" : ""));
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

export function warrantyState(expiryISO: string | null, todayISO: string): "active" | "expiring" | "expired" | "not-activated" {
  if (!expiryISO) return "not-activated";
  const days = Math.round((Date.parse(expiryISO) - Date.parse(todayISO)) / 86400000);
  if (days < 0) return "expired";
  if (days <= 60) return "expiring";
  return "active";
}

/** Duplicate = an open claim already exists for same unit + same category. */
export function isDuplicateClaim(
  existing: { unitId: number; category: string; status: string }[],
  unitId: number, category: string,
): boolean {
  return existing.some(
    (c) => c.unitId === unitId && c.category.toLowerCase() === category.toLowerCase() && isOpenClaim(c.status),
  );
}

export interface TechCandidate {
  id: number; name: string; skills: string[]; pincode: string;
  available: boolean; openJobs: number; rating: number;
}
export interface ScoredTech extends TechCandidate { score: number; reasons: string[] }

/** Assignment scoring: pincode proximity, skill match, availability, workload, rating. */
export function scoreTechnician(t: TechCandidate, jobPincode: string, category: string): ScoredTech {
  const reasons: string[] = [];
  let score = 0;
  if (!t.available) { reasons.push("On leave / unavailable"); return { ...t, score: -1, reasons }; }
  const pin = (p: string) => p.replace(/\D/g, "");
  const a = pin(t.pincode), b = pin(jobPincode);
  if (a === b) { score += 40; reasons.push("Same pincode as customer"); }
  else if (a.slice(0, 3) === b.slice(0, 3)) { score += 28; reasons.push("Same postal zone (first 3 digits)"); }
  else if (a.slice(0, 2) === b.slice(0, 2)) { score += 16; reasons.push("Same district region"); }
  else if (a[0] === b[0]) { score += 6; reasons.push("Same state region"); }
  else reasons.push("Different region — long travel");

  const cat = category.toLowerCase();
  const skillHit = t.skills.some((s) => cat.includes(s.toLowerCase()) || s.toLowerCase().includes(cat.split(" ")[0]));
  if (skillHit) { score += 30; reasons.push(`Skill match: ${t.skills.join(", ")}`); }
  else reasons.push("No direct skill match");

  const workloadPts = Math.max(0, 20 - t.openJobs * 5);
  score += workloadPts;
  reasons.push(t.openJobs === 0 ? "No open jobs — free now" : `${t.openJobs} open job${t.openJobs > 1 ? "s" : ""}`);

  score += Math.round((t.rating - 3) * 5);
  reasons.push(`Rating ${t.rating.toFixed(1)}/5`);
  return { ...t, score, reasons };
}
export function rankTechnicians(list: TechCandidate[], pincode: string, category: string): ScoredTech[] {
  return list.map((t) => scoreTechnician(t, pincode, category)).sort((x, y) => y.score - x.score);
}

/** Service-centre payout: labour + parts margin (18%) + SLA bonus / breach penalty. */
export function calculatePayout(input: {
  labourCost: number; partsCost: number; slaMet: boolean; firstTimeFix: boolean;
}): { labour: number; partsMargin: number; slaAdjustment: number; total: number } {
  const labour = Math.round(input.labourCost);
  const partsMargin = Math.round(input.partsCost * 0.18);
  const base = labour + partsMargin;
  let slaAdjustment = 0;
  if (input.slaMet) slaAdjustment += Math.round(base * 0.05);
  else slaAdjustment -= Math.round(base * 0.10);
  if (input.firstTimeFix) slaAdjustment += 150;
  return { labour, partsMargin, slaAdjustment, total: Math.max(0, base + slaAdjustment) };
}

export const ISSUE_CATEGORIES = [
  "Cooling issue", "Not starting / no power", "Water leakage", "Unusual noise",
  "Display / control panel", "Motor / drum issue", "Heating issue", "Installation / demo",
  "General service", "Other",
] as const;

export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Current time — wrapped so render code stays lint-pure. */
export const nowMs = () => Date.now();
