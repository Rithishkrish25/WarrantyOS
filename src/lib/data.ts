import { q, one } from "./db";
import { claimScope, unitScope, type SessionUser } from "./auth";

export interface UnitRow {
  id: number; model_id: number; serial: string; qr_token: string; dealer_id: number | null;
  status: string; customer_name: string | null; customer_phone: string | null;
  customer_email: string | null; address: string | null; city: string | null; pincode: string | null;
  purchase_date: string | null; price_paid: number | null; warranty_start: string | null;
  warranty_expiry: string | null; bill_file: string | null;
  model_name: string; category: string; sku: string; model_price: number; warranty_months: number; compressor_months: number | null;
  dealer_name: string | null; dealer_city: string | null;
}
export interface ClaimRow {
  id: number; code: string; unit_id: number; category: string; description: string;
  status: string; priority: string; preferred_time: string | null; address: string | null;
  centre_id: number | null; technician_id: number | null; diagnosis: string | null;
  otp: string | null; otp_verified: boolean; signature: string | null; photo_file: string | null;
  labour_cost: number; parts_cost: number; customer_rating: number | null;
  sla_due: string; created_at: string; closed_at: string | null;
  serial: string; model_name: string; model_category: string; customer_name: string | null;
  customer_phone: string | null; city: string | null; pincode: string | null;
  warranty_expiry: string | null; technician_name: string | null; centre_name: string | null;
  dealer_name: string | null;
}

const UNIT_SELECT = `SELECT u.*, m.name AS model_name, m.category, m.sku, m.price AS model_price,
  m.warranty_months, m.compressor_months, d.name AS dealer_name, d.city AS dealer_city
  FROM units u JOIN models m ON m.id=u.model_id LEFT JOIN dealers d ON d.id=u.dealer_id`;
const CLAIM_SELECT = `SELECT c.*, u.serial, u.customer_name, u.customer_phone, u.city, u.pincode,
  u.warranty_expiry, m.name AS model_name, m.category AS model_category,
  t.name AS technician_name, ce.name AS centre_name, d.name AS dealer_name
  FROM claims c JOIN units u ON u.id=c.unit_id JOIN models m ON m.id=u.model_id
  LEFT JOIN technicians t ON t.id=c.technician_id LEFT JOIN centres ce ON ce.id=c.centre_id
  LEFT JOIN dealers d ON d.id=u.dealer_id`;

export async function listUnits(user: SessionUser, opts: { search?: string; status?: string; category?: string } = {}) {
  const scope = unitScope(user);
  const params: unknown[] = [...scope.params];
  let where = scope.sql;
  const add = (cond: string, val: unknown) => { params.push(val); where += ` AND ${cond.replace("?", "$" + params.length)}`; };
  if (opts.status) add("u.status=?", opts.status);
  if (opts.category) add("m.category=?", opts.category);
  if (opts.search) { params.push("%" + opts.search.toLowerCase() + "%"); const n = "$" + params.length;
    where += ` AND (LOWER(u.serial) LIKE ${n} OR LOWER(COALESCE(u.customer_name,'')) LIKE ${n} OR LOWER(m.name) LIKE ${n} OR LOWER(COALESCE(u.city,'')) LIKE ${n})`; }
  return q<UnitRow>(`${UNIT_SELECT} WHERE ${where} ORDER BY u.id DESC LIMIT 300`, params);
}
export async function getUnit(user: SessionUser, id: number) {
  const scope = unitScope(user);
  const params = [...scope.params, id];
  return one<UnitRow>(`${UNIT_SELECT} WHERE ${scope.sql} AND u.id=$${params.length}`, params);
}
export async function unitByToken(token: string) {
  return one<UnitRow>(`${UNIT_SELECT} WHERE u.qr_token=$1`, [token]);
}
export async function listClaims(user: SessionUser, opts: { search?: string; status?: string } = {}) {
  const scope = claimScope(user);
  const params: unknown[] = [...scope.params];
  let where = scope.sql;
  if (opts.status === "open") where += " AND c.status<>'Closed'";
  else if (opts.status) { params.push(opts.status); where += ` AND c.status=$${params.length}`; }
  if (opts.search) { params.push("%" + opts.search.toLowerCase() + "%"); const n = "$" + params.length;
    where += ` AND (LOWER(c.code) LIKE ${n} OR LOWER(u.serial) LIKE ${n} OR LOWER(COALESCE(u.customer_name,'')) LIKE ${n} OR LOWER(c.category) LIKE ${n})`; }
  return q<ClaimRow>(`${CLAIM_SELECT} WHERE ${where} ORDER BY c.created_at DESC LIMIT 300`, params);
}
export async function getClaim(user: SessionUser, id: number) {
  const scope = claimScope(user);
  const params = [...scope.params, id];
  return one<ClaimRow>(`${CLAIM_SELECT} WHERE ${scope.sql} AND c.id=$${params.length}`, params);
}
export async function claimEvents(claimId: number) {
  return q<{ id: number; status: string; note: string | null; actor: string; created_at: string }>(
    "SELECT * FROM claim_events WHERE claim_id=$1 ORDER BY created_at, id", [claimId]);
}
export async function claimParts(claimId: number) {
  return q<{ id: number; part_id: number; qty: number; price: number; name: string; sku: string }>(
    "SELECT cp.*, p.name, p.sku FROM claim_parts cp JOIN parts p ON p.id=cp.part_id WHERE cp.claim_id=$1", [claimId]);
}
export async function unitClaims(unitId: number) {
  return q<ClaimRow>(`${CLAIM_SELECT} WHERE c.unit_id=$1 ORDER BY c.created_at DESC`, [unitId]);
}

export async function dashboardStats(user: SessionUser) {
  const us = unitScope(user), cs = claimScope(user);
  const n = async (sql: string, params: unknown[]) => Number((await one<{ c: number }>(sql, params))?.c ?? 0);
  const [totalUnits, activated, activeWarranty, expiringSoon, openClaims, slaBreached, closedClaims, claimCost, amcActive, amcRevenue] = await Promise.all([
    n(`SELECT COUNT(*)::int c FROM units u WHERE ${us.sql}`, us.params),
    n(`SELECT COUNT(*)::int c FROM units u WHERE ${us.sql} AND u.status='activated'`, us.params),
    n(`SELECT COUNT(*)::int c FROM units u WHERE ${us.sql} AND u.warranty_expiry >= CURRENT_DATE`, us.params),
    n(`SELECT COUNT(*)::int c FROM units u WHERE ${us.sql} AND u.warranty_expiry BETWEEN CURRENT_DATE AND CURRENT_DATE + 60`, us.params),
    n(`SELECT COUNT(*)::int c FROM claims c WHERE ${cs.sql} AND c.status<>'Closed'`, cs.params),
    n(`SELECT COUNT(*)::int c FROM claims c WHERE ${cs.sql} AND c.status<>'Closed' AND c.sla_due < now()`, cs.params),
    n(`SELECT COUNT(*)::int c FROM claims c WHERE ${cs.sql} AND c.status='Closed'`, cs.params),
    n(`SELECT COALESCE(SUM(labour_cost+parts_cost),0)::int c FROM claims c WHERE ${cs.sql}`, cs.params),
    n(`SELECT COUNT(*)::int c FROM amc_subscriptions WHERE status='active' AND end_date>=CURRENT_DATE`, []),
    n(`SELECT COALESCE(SUM(amount),0)::int c FROM amc_subscriptions`, []),
  ]);
  const byStatus = await q<{ status: string; c: number }>(
    `SELECT c.status, COUNT(*)::int c FROM claims c WHERE ${cs.sql} GROUP BY c.status`, cs.params);
  const modelFailures = await q<{ model: string; units: number; claims: number; cost: number }>(
    `SELECT m.name model, COUNT(DISTINCT u.id)::int units, COUNT(c.id)::int claims,
       COALESCE(SUM(c.labour_cost+c.parts_cost),0)::int cost
     FROM models m LEFT JOIN units u ON u.model_id=m.id LEFT JOIN claims c ON c.unit_id=u.id
     GROUP BY m.name ORDER BY claims DESC`);
  return { totalUnits, activated, activeWarranty, expiringSoon, openClaims, slaBreached, closedClaims, claimCost, amcActive, amcRevenue, byStatus, modelFailures };
}

export async function analytics(user: SessionUser) {
  const cs = claimScope(user);
  const monthly = await q<{ month: string; claims: number; cost: number }>(
    `SELECT TO_CHAR(c.created_at,'Mon YYYY') AS month, COUNT(*)::int claims, COALESCE(SUM(c.labour_cost+c.parts_cost),0)::int cost
     FROM claims c WHERE ${cs.sql} AND c.created_at > now() - interval '6 months'
     GROUP BY DATE_TRUNC('month',c.created_at), TO_CHAR(c.created_at,'Mon YYYY') ORDER BY DATE_TRUNC('month',c.created_at)`, cs.params);
  const byCategory = await q<{ category: string; claims: number; cost: number }>(
    `SELECT c.category, COUNT(*)::int claims, COALESCE(SUM(c.labour_cost+c.parts_cost),0)::int cost
     FROM claims c WHERE ${cs.sql} GROUP BY c.category ORDER BY claims DESC`, cs.params);
  const modelFailure = await q<{ model: string; category: string; units: number; claims: number; cost: number }>(
    `SELECT m.name model, m.category, COUNT(DISTINCT u.id)::int units, COUNT(c.id)::int claims,
       COALESCE(SUM(c.labour_cost+c.parts_cost),0)::int cost
     FROM models m LEFT JOIN units u ON u.model_id=m.id LEFT JOIN claims c ON c.unit_id=u.id
     GROUP BY m.name, m.category ORDER BY claims DESC`);
  const repeat = await one<{ c: number }>(
    `SELECT COUNT(*)::int c FROM (SELECT unit_id FROM claims GROUP BY unit_id HAVING COUNT(*)>=2) x`);
  const resolution = await one<{ hrs: number | null; sla_pct: number | null }>(
    `SELECT ROUND(AVG(EXTRACT(EPOCH FROM (closed_at-created_at))/3600))::int hrs,
       ROUND(100.0*SUM(CASE WHEN closed_at<=sla_due THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0))::int sla_pct
     FROM claims c WHERE ${cs.sql} AND c.status='Closed'`, cs.params);
  const centrePerf = await q<{ centre: string; jobs: number; closed: number; payout: number }>(
    `SELECT ce.name centre, COUNT(c.id)::int jobs, SUM(CASE WHEN c.status='Closed' THEN 1 ELSE 0 END)::int closed,
       COALESCE((SELECT SUM(total) FROM payouts p WHERE p.centre_id=ce.id),0)::int payout
     FROM centres ce LEFT JOIN claims c ON c.centre_id=ce.id GROUP BY ce.id, ce.name ORDER BY jobs DESC`);
  const techPerf = await q<{ name: string; centre: string; jobs: number; closed: number; rating: number; available: boolean }>(
    `SELECT t.name, ce.name centre, COUNT(c.id)::int jobs,
       SUM(CASE WHEN c.status='Closed' THEN 1 ELSE 0 END)::int closed, t.rating, t.available
     FROM technicians t JOIN centres ce ON ce.id=t.centre_id LEFT JOIN claims c ON c.technician_id=t.id
     GROUP BY t.id, t.name, ce.name, t.rating, t.available ORDER BY closed DESC`);
  const amc = await one<{ subs: number; revenue: number; eligible: number }>(
    `SELECT (SELECT COUNT(*)::int FROM amc_subscriptions) subs,
       (SELECT COALESCE(SUM(amount),0)::int FROM amc_subscriptions) revenue,
       (SELECT COUNT(*)::int FROM units WHERE status='activated') eligible`);
  return { monthly, byCategory, modelFailure, repeatUnits: Number(repeat?.c ?? 0),
    avgResolutionHrs: resolution?.hrs ?? 0, slaPct: resolution?.sla_pct ?? 0, centrePerf, techPerf, amc };
}
