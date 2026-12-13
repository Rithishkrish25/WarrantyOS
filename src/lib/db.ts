import { randomBytes, scryptSync } from "crypto";
import { warrantyExpiry, calculatePayout } from "./domain";

/* Database layer.
   - With DATABASE_URL: real PostgreSQL via `pg` (Neon / Supabase ready).
   - Without: embedded PGlite (WASM Postgres), persisted in .data/ locally
     and /tmp on serverless. Tables auto-create + seed on first run. */

type Row = Record<string, unknown>;
interface Driver { query(sql: string, params?: unknown[]): Promise<Row[]> }

// Global singleton: Next.js bundles page and API routes separately, and each
// bundle would otherwise open its own PGlite instance over the same data
// directory — writes from an API route would be invisible to page reads.
const globalForDb = globalThis as unknown as { __warrantyDriver?: Promise<Driver> };
let driverPromise: Promise<Driver> | null = globalForDb.__warrantyDriver ?? null;

async function createDriver(): Promise<Driver> {
  if (process.env.DATABASE_URL) {
    // Single client per instance: keeps init's transaction/advisory lock on
    // one session (Neon's pooled endpoint multiplexes across instances).
    const { Client } = await import("pg");
    const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
    await client.connect();
    return { async query(sql, params = []) { const r = await client.query(sql, params as never[]); return r.rows as Row[]; } };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.VERCEL ? "/tmp/warrantyos-db" : ".data/warrantyos-db";
  const { mkdirSync } = await import("fs");
  mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return {
    async query(sql, params = []) {
      const r = await db.query(sql, params as never[]);
      return r.rows as Row[];
    },
  };
}

const DDL = `
CREATE TABLE IF NOT EXISTS dealers(id SERIAL PRIMARY KEY,name TEXT NOT NULL,city TEXT NOT NULL,pincode TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS centres(id SERIAL PRIMARY KEY,name TEXT NOT NULL,city TEXT NOT NULL,pincode TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,dealer_id INT,centre_id INT,technician_id INT);
CREATE TABLE IF NOT EXISTS technicians(id SERIAL PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,centre_id INT NOT NULL,skills JSONB NOT NULL,pincode TEXT NOT NULL,available BOOLEAN DEFAULT true,rating REAL DEFAULT 4.5);
CREATE TABLE IF NOT EXISTS models(id SERIAL PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,sku TEXT UNIQUE NOT NULL,price INT NOT NULL,warranty_months INT NOT NULL,compressor_months INT,image_hue INT DEFAULT 190);
CREATE TABLE IF NOT EXISTS units(id SERIAL PRIMARY KEY,model_id INT NOT NULL,serial TEXT UNIQUE NOT NULL,qr_token TEXT UNIQUE NOT NULL,dealer_id INT,status TEXT NOT NULL,customer_name TEXT,customer_phone TEXT,customer_email TEXT,address TEXT,city TEXT,pincode TEXT,purchase_date DATE,price_paid INT,warranty_start DATE,warranty_expiry DATE,bill_file TEXT,activated_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS claims(id SERIAL PRIMARY KEY,code TEXT UNIQUE NOT NULL,unit_id INT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,status TEXT NOT NULL,priority TEXT DEFAULT 'Normal',preferred_time TEXT,address TEXT,centre_id INT,technician_id INT,diagnosis TEXT,otp TEXT,otp_verified BOOLEAN DEFAULT false,signature TEXT,photo_file TEXT,labour_cost INT DEFAULT 0,parts_cost INT DEFAULT 0,customer_rating INT,sla_due TIMESTAMPTZ NOT NULL,created_at TIMESTAMPTZ NOT NULL,closed_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS claim_events(id SERIAL PRIMARY KEY,claim_id INT NOT NULL,status TEXT NOT NULL,note TEXT,actor TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS parts(id SERIAL PRIMARY KEY,name TEXT NOT NULL,sku TEXT UNIQUE NOT NULL,category TEXT NOT NULL,price INT NOT NULL,stock INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS claim_parts(id SERIAL PRIMARY KEY,claim_id INT NOT NULL,part_id INT NOT NULL,qty INT DEFAULT 1,price INT NOT NULL);
CREATE TABLE IF NOT EXISTS amc_plans(id SERIAL PRIMARY KEY,name TEXT NOT NULL,months INT NOT NULL,price INT NOT NULL,covers TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS amc_subscriptions(id SERIAL PRIMARY KEY,unit_id INT NOT NULL,plan_id INT NOT NULL,start_date DATE NOT NULL,end_date DATE NOT NULL,amount INT NOT NULL,payment_ref TEXT NOT NULL,status TEXT DEFAULT 'active',created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS notifications(id SERIAL PRIMARY KEY,channel TEXT NOT NULL,recipient TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,status TEXT DEFAULT 'sent',created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log(id SERIAL PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,detail TEXT,created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS payouts(id SERIAL PRIMARY KEY,claim_id INT NOT NULL,centre_id INT NOT NULL,labour INT NOT NULL,parts_margin INT NOT NULL,sla_adjustment INT NOT NULL,total INT NOT NULL,status TEXT DEFAULT 'pending',created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS uploads(id SERIAL PRIMARY KEY,filename TEXT NOT NULL,stored_name TEXT NOT NULL,mime TEXT NOT NULL,size INT NOT NULL,kind TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL);
`;

export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(pw, salt, 64).toString("hex");
}

async function init(d: Driver) {
  // One transaction + advisory xact lock: on permanent Postgres several
  // cold-start instances may initialise at once; only one creates tables/
  // seeds, the rest wait then see existing data. Seed runs only when users
  // is empty, so production data is never overwritten or duplicated.
  // Fast path (every cold start after first seed): one query, no DDL/lock.
  try {
    const existing = await d.query("SELECT COUNT(*)::int AS c FROM users");
    if ((existing[0].c as number) > 0) return;
  } catch { /* tables do not exist yet — full init below */ }
  await d.query("BEGIN");
  try {
    try { await d.query("SELECT pg_advisory_xact_lock(727272)"); } catch { /* embedded driver without advisory locks */ }
    await d.query(DDL);
    const existing = await d.query("SELECT COUNT(*)::int AS c FROM users");
    if ((existing[0].c as number) === 0) await seed(d);
    await d.query("COMMIT");
  } catch (e) {
    try { await d.query("ROLLBACK"); } catch { /* already aborted */ }
    throw e;
  }
}

export async function db(): Promise<Driver> {
  if (!driverPromise) {
    driverPromise = (async () => { const d = await createDriver(); await init(d); return d; })();
    globalForDb.__warrantyDriver = driverPromise;
  }
  return driverPromise;
}
export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db()).query(sql, params) as Promise<T[]>;
}
export async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}
export async function notify(channel: string, recipient: string, subject: string, body: string) {
  await q("INSERT INTO notifications(channel,recipient,subject,body,created_at) VALUES($1,$2,$3,$4,now())",
    [channel, recipient, subject, body]);
}
export async function audit(actor: string, action: string, entity: string, detail = "") {
  await q("INSERT INTO audit_log(actor,action,entity,detail,created_at) VALUES($1,$2,$3,$4,now())",
    [actor, action, entity, detail]);
}

/* ---------------- Seed: realistic Tamil Nadu business data ---------------- */
// Deterministic RNG so every fresh install seeds identically (dates relative to seed day).
let _s = 20261213;
const rnd = () => { _s = (_s * 1103515245 + 12345) % 2147483648; return _s / 2147483648; };
const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const ts = (d: Date) => d.toISOString();

async function seed(d: Driver) {
  const ins = async (sql: string, p: unknown[]) => (await d.query(sql + " RETURNING id", p))[0].id as number;

  const dealersData = [
    ["Sri Murugan Electronics", "Rajapalayam", "626117", "98430 22147"],
    ["Kumaran Home Appliances", "Madurai", "625001", "94432 88510"],
    ["Vetri Electronics & Furniture", "Coimbatore", "641012", "98947 33126"],
    ["Anandha Traders", "Salem", "636007", "94435 67208"],
    ["Trichy Mega Electronics", "Trichy", "620002", "98424 11963"],
    ["Chennai Home World", "Chennai", "600040", "98840 77452"],
  ];
  const dealerIds: number[] = [];
  for (const [name, city, pin, phone] of dealersData)
    dealerIds.push(await ins("INSERT INTO dealers(name,city,pincode,phone,email) VALUES($1,$2,$3,$4,$5)",
      [name, city, pin, phone, name.toLowerCase().replace(/[^a-z]+/g, ".") + "@gmail.com"]));

  const centresData = [
    ["Aurevia Care — Rajapalayam", "Rajapalayam", "626117", "04563 221 480"],
    ["Aurevia Care — Madurai", "Madurai", "625020", "0452 258 3310"],
    ["Aurevia Care — Coimbatore", "Coimbatore", "641018", "0422 439 8820"],
    ["Aurevia Care — Salem & Trichy", "Salem", "636009", "0427 244 5561"],
    ["Aurevia Care — Chennai South", "Chennai", "600042", "044 2247 9035"],
  ];
  const centreIds: number[] = [];
  for (const [name, city, pin, phone] of centresData)
    centreIds.push(await ins("INSERT INTO centres(name,city,pincode,phone,email) VALUES($1,$2,$3,$4,$5)",
      [name, city, pin, phone, "care." + city.toLowerCase().replace(/[^a-z]/g, "") + "@aurevia.in"]));

  const techData: [string, number, string[], string, boolean, number][] = [
    ["Murugan Selvam", 0, ["Cooling", "Compressor", "Refrigerator"], "626117", true, 4.8],
    ["Karuppasamy R", 0, ["Motor", "Washing Machine", "General"], "626108", true, 4.6],
    ["Deepa Lakshmi", 0, ["Display", "Control Panel", "TV"], "626117", true, 4.9],
    ["Arun Prakash", 1, ["Cooling", "AC", "Heating"], "625020", true, 4.7],
    ["Vignesh Kumar", 1, ["Motor", "Drum", "Washing Machine"], "625001", true, 4.4],
    ["Sathish Kumar", 2, ["Cooling", "Compressor", "AC"], "641018", true, 4.8],
    ["Priya Dharshini", 2, ["Display", "PCB", "TV"], "641012", false, 4.9],
    ["Rajendran M", 3, ["General", "Leakage", "Water Purifier"], "636009", true, 4.5],
    ["Karthik Raja", 3, ["Cooling", "Refrigerator", "Motor"], "620002", true, 4.6],
    ["Mohamed Asif", 4, ["AC", "Cooling", "Heating"], "600042", true, 4.7],
    ["Saravanan P", 4, ["Washing Machine", "Motor", "Drum"], "600040", true, 4.3],
    ["Ilavarasi K", 1, ["General", "Installation", "Mixer"], "625007", true, 4.8],
  ];
  const techIds: number[] = [];
  for (const [name, ci, skills, pin, avail, rating] of techData)
    techIds.push(await ins("INSERT INTO technicians(name,phone,centre_id,skills,pincode,available,rating) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [name, "9" + String(400000000 + Math.floor(rnd() * 599999999)), centreIds[ci], JSON.stringify(skills), pin, avail, rating]));

  const pw = hashPassword("demo1234");
  const users: [string, string, string, number | null, number | null, number | null][] = [
    ["admin@aurevia.in", "Meera Krishnan (Brand Admin)", "admin", null, null, null],
    ["dealer@aurevia.in", "S. Murugan — Sri Murugan Electronics", "dealer", dealerIds[0], null, null],
    ["centre@aurevia.in", "Divya Raman — Rajapalayam Centre", "centre", null, centreIds[0], null],
    ["tech@aurevia.in", "Murugan Selvam (Technician)", "technician", null, centreIds[0], techIds[0]],
  ];
  for (const [email, name, role, di, ci, ti] of users)
    await d.query("INSERT INTO users(email,password_hash,name,role,dealer_id,centre_id,technician_id) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [email, pw, name, role, di, ci, ti]);

  const modelsData: [string, string, string, number, number, number | null][] = [
    ["Aurevia FrostFree 340L Double Door Refrigerator", "Refrigerator", "AVR-FF340", 38990, 24, 120],
    ["Aurevia FrostFree 260L Double Door Refrigerator", "Refrigerator", "AVR-FF260", 31490, 24, 120],
    ["Aurevia AquaWash 7.5kg Front Load Washing Machine", "Washing Machine", "AVW-FL75", 34990, 36, 120],
    ["Aurevia AquaWash 8kg Top Load Washing Machine", "Washing Machine", "AVW-TL80", 23990, 24, 60],
    ["Aurevia CoolEdge 1.5 Ton 5-Star Inverter Split AC", "Air Conditioner", "AVA-CE15", 42990, 60, 120],
    ["Aurevia CoolEdge 1 Ton 3-Star Inverter Split AC", "Air Conditioner", "AVA-CE10", 31990, 60, 120],
    ["Aurevia Vivid 55\" 4K QLED Smart TV", "Television", "AVT-VQ55", 52990, 24, null],
    ["Aurevia PureFlow RO+UV Water Purifier 8L", "Water Purifier", "AVP-PF08", 16490, 12, null],
  ];
  const modelIds: number[] = [];
  for (const [name, cat, sku, price, wm, cm] of modelsData)
    modelIds.push(await ins("INSERT INTO models(name,category,sku,price,warranty_months,compressor_months,image_hue) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [name, cat, sku, price, wm, cm, 175 + Math.floor(rnd() * 30)]));

  const partsData: [string, string, string, number, number][] = [
    ["Inverter Compressor 1/4 HP", "PRT-CMP-014", "Cooling", 6850, 14],
    ["Main PCB — FrostFree Series", "PRT-PCB-FF2", "Display / control panel", 2950, 22],
    ["Door Gasket — 340L Double Door", "PRT-GSK-340", "Cooling", 890, 35],
    ["Drain Pump — Front Load", "PRT-DRP-FL1", "Motor / drum issue", 1450, 18],
    ["BLDC Wash Motor", "PRT-MTR-BL7", "Motor / drum issue", 4200, 9],
    ["AC Outdoor Fan Motor", "PRT-FAN-AC5", "Cooling", 2350, 16],
    ["Copper Coil Sensor Kit", "PRT-SEN-CU3", "Cooling", 640, 48],
    ["TV Backlight Strip Set 55\"", "PRT-BKL-55Q", "Display / control panel", 1980, 11],
    ["RO Membrane 100 GPD", "PRT-ROM-100", "General service", 1250, 60],
    ["Inlet Valve Assembly", "PRT-VLV-IN2", "Water leakage", 720, 27],
    ["Heating Element 2000W", "PRT-HE-2000", "Heating issue", 980, 20],
    ["Drum Bearing Kit", "PRT-BRG-DR8", "Unusual noise", 1675, 13],
    ["Temperature Thermostat", "PRT-THM-T01", "Cooling", 540, 42],
    ["Power Supply Board — TV", "PRT-PSB-TV9", "Not starting / no power", 2150, 8],
  ];
  const partIds: number[] = [];
  for (const [name, sku, cat, price, stock] of partsData)
    partIds.push(await ins("INSERT INTO parts(name,sku,category,price,stock) VALUES($1,$2,$3,$4,$5)", [name, sku, cat, price, stock]));

  const customers: [string, string, string][] = [
    ["Kavitha Rajendran", "Rajapalayam", "626117"], ["Suresh Babu", "Rajapalayam", "626117"],
    ["Anitha Devi", "Srivilliputhur", "626125"], ["Ramesh Chandra", "Rajapalayam", "626108"],
    ["Lakshmi Narayanan", "Madurai", "625001"], ["Fatima Beevi", "Madurai", "625020"],
    ["Gopalakrishnan S", "Madurai", "625007"], ["Revathi Shanmugam", "Coimbatore", "641012"],
    ["Dinesh Kumar", "Coimbatore", "641018"], ["Sharmila Begum", "Coimbatore", "641045"],
    ["Venkatesh Prasad", "Salem", "636007"], ["Mythili Rangan", "Salem", "636009"],
    ["Prabhu Deva", "Trichy", "620002"], ["Nandhini Sri", "Trichy", "620018"],
    ["Harish Raghavan", "Chennai", "600040"], ["Divya Bharathi", "Chennai", "600042"],
    ["Mohan Raj", "Chennai", "600078"], ["Sangeetha Mani", "Rajapalayam", "626117"],
    ["Balasubramanian K", "Madurai", "625003"], ["Chitra Velu", "Coimbatore", "641006"],
    ["Arulmozhi Varman", "Salem", "636016"], ["Kanaga Durga", "Trichy", "620001"],
    ["Selvaraj Pandian", "Rajapalayam", "626117"], ["Rani Meenakshi", "Madurai", "625016"],
    ["Thirunavukkarasu M", "Chennai", "600091"], ["Padma Priya", "Coimbatore", "641021"],
    ["Jegadeesan R", "Rajapalayam", "626108"], ["Vijaya Lakshmi", "Salem", "636004"],
    ["Abdul Rahman", "Madurai", "625009"], ["Keerthana Murali", "Chennai", "600020"],
    ["Saranya Devi", "Trichy", "620006"], ["Manikandan S", "Coimbatore", "641035"],
    ["Gayathri Venkat", "Rajapalayam", "626117"], ["Raja Mohammed", "Madurai", "625001"],
    ["Uma Maheswari", "Salem", "636007"], ["Karthikeyan D", "Chennai", "600042"],
    ["Bhuvaneswari A", "Coimbatore", "641012"], ["Sivakumar N", "Rajapalayam", "626125"],
    ["Malathi Chandran", "Trichy", "620002"], ["Yusuf Khan", "Chennai", "600040"],
  ];
  const streets = ["12, Gandhi Nagar", "45/2, Kamarajar Salai", "8, Anna Nagar 3rd Street", "27, Nehru Street", "3B, Bharathi Nagar", "19, VOC Street", "6, Rajaji Road", "31, Periyar Nagar"];

  interface UnitRec { id: number; modelIdx: number; dealerIdx: number; custIdx: number; status: string; expiry: string; city: string; pin: string; name: string; phone: string }
  const unitRecs: UnitRec[] = [];
  const TOTAL_UNITS = 72;
  for (let i = 0; i < TOTAL_UNITS; i++) {
    const mi = i % modelIds.length;
    const di = Math.floor(rnd() * dealerIds.length);
    const ci = i % customers.length;
    const [cname, city, pin] = customers[ci];
    const serial = modelsData[mi][2].replace("-", "") + "26" + String(100000 + i * 137 + Math.floor(rnd() * 90));
    const token = "avr_" + randomBytes(12).toString("hex");
    const roll = rnd();
    const status = i < 6 ? "in_stock" : roll < 0.18 ? "sold" : "activated";
    // Purchase spread: some recent, some near expiry, a few expired.
    const ageDays = status === "in_stock" ? 0 : Math.floor(20 + rnd() * 780);
    const purchase = daysAgo(ageDays);
    const wm = modelsData[mi][4];
    const expiry = status === "activated" ? warrantyExpiry(iso(purchase), wm) : "";
    const phone = "9" + String(600000000 + Math.floor(rnd() * 399999999));
    const id = await ins(
      `INSERT INTO units(model_id,serial,qr_token,dealer_id,status,customer_name,customer_phone,customer_email,address,city,pincode,purchase_date,price_paid,warranty_start,warranty_expiry,activated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [modelIds[mi], serial, token, dealerIds[di], status,
       status === "in_stock" ? null : cname, status === "in_stock" ? null : phone,
       status === "in_stock" ? null : cname.toLowerCase().replace(/[^a-z]+/g, ".") + "@gmail.com",
       status === "in_stock" ? null : pick(streets) + ", " + city,
       status === "in_stock" ? null : city, status === "in_stock" ? null : pin,
       status === "in_stock" ? null : iso(purchase),
       status === "in_stock" ? null : Math.round(modelsData[mi][3] * (0.92 + rnd() * 0.08)),
       status === "activated" ? iso(purchase) : null,
       status === "activated" ? expiry : null,
       status === "activated" ? ts(purchase) : null]);
    unitRecs.push({ id, modelIdx: mi, dealerIdx: di, custIdx: ci, status, expiry, city, pin, name: cname, phone });
  }
  // Guarantee a demo-friendly unit: first activated Rajapalayam fridge, in warranty.
  const demoUnit = unitRecs.find((u) => u.status === "activated" && u.city === "Rajapalayam") ?? unitRecs[10];
  await d.query("UPDATE units SET qr_token='avr_demo_fridge_2026', serial='AVRFF3402699001', customer_name='Kavitha Rajendran', address='12, Gandhi Nagar, Rajapalayam', city='Rajapalayam', pincode='626117', dealer_id=$1, model_id=$2, purchase_date=$3, warranty_start=$3, warranty_expiry=$4, price_paid=37490 WHERE id=$5",
    [dealerIds[0], modelIds[0], iso(daysAgo(210)), warrantyExpiry(iso(daysAgo(210)), 24), demoUnit.id]);
  const soldUnit = unitRecs.find((u) => u.status === "sold") ?? unitRecs[20];
  await d.query("UPDATE units SET qr_token='avr_demo_activate_2026', serial='AVWFL7526999002', customer_name='Suresh Babu', city='Rajapalayam', pincode='626117', dealer_id=$1, model_id=$2, purchase_date=$3, price_paid=34990 WHERE id=$4",
    [dealerIds[0], modelIds[2], iso(daysAgo(3)), soldUnit.id]);

  // Claim text is matched to the unit's appliance category — a fridge unit
  // must never carry a washing-machine complaint (and vice versa).
  const issuesByCategory: Record<string, [string, string][]> = {
    "Refrigerator": [
      ["Cooling issue", "Fridge not cooling properly since yesterday. Milk spoiled in the morning. Compressor sound is coming but temperature is not dropping."],
      ["Cooling issue", "Freezer section forming excess ice, vegetables getting frozen in the fridge section."],
      ["Display / control panel", "Fridge display showing E5 error and touch buttons not responding."],
      ["Unusual noise", "Compressor making a loud humming and rattling noise at night, especially after power comes back."],
      ["Water leakage", "Water pooling inside the fridge below the vegetable tray, and a slow drip near the door."],
      ["General service", "Annual general service requested — condenser cleaning, door gasket check and temperature calibration."],
      ["Not starting / no power", "Refrigerator completely dead after a voltage fluctuation. No display, no compressor sound."],
      ["Cooling issue", "Door not sealing properly, cold air escaping from the side. Cooling has dropped in the last one week."],
    ],
    "Washing Machine": [
      ["Water leakage", "Water leaking from the bottom of the washing machine during the spin cycle."],
      ["Unusual noise", "Heavy grinding noise from the drum while spinning at high speed."],
      ["Motor / drum issue", "Drum not rotating, machine stops after water filling and shows an error."],
      ["Heating issue", "Heater wash mode not heating — wash completes with cold water only."],
      ["Not starting / no power", "Washing machine completely dead after the power cut yesterday evening."],
      ["Display / control panel", "Control panel buttons responding on their own, cycle changes midway."],
      ["General service", "Annual service requested — drum clean cycle, inlet filter and drain hose check."],
      ["Water leakage", "Foam and water coming out from the detergent drawer during wash."],
    ],
    "Air Conditioner": [
      ["Cooling issue", "AC cooling very low even at 18 degrees. Outdoor unit running continuously."],
      ["Water leakage", "Water dripping from the indoor unit onto the wall after 30 minutes of running."],
      ["Unusual noise", "Outdoor unit vibrating heavily and making a loud noise at night."],
      ["Not starting / no power", "AC not switching on from remote or manual button since this morning."],
      ["General service", "Pre-summer general service requested — filter wash, gas pressure check and drain cleaning."],
      ["Cooling issue", "Ice forming on the copper pipe near the indoor unit, cooling drops after one hour."],
      ["Display / control panel", "Temperature display flickering and showing wrong room temperature."],
    ],
    "Television": [
      ["Not starting / no power", "TV not switching on. Red standby light blinking three times."],
      ["Display / control panel", "Vertical lines appearing on the right side of the screen since yesterday."],
      ["Display / control panel", "Screen brightness dropped suddenly, picture looks dull even at full backlight."],
      ["Unusual noise", "Crackling sound from TV speakers at medium volume, picture is fine."],
      ["General service", "Wall-mount alignment and software update requested after shifting house."],
      ["Not starting / no power", "TV switches off automatically after 10 minutes and restarts on its own."],
    ],
    "Water Purifier": [
      ["Water leakage", "Purifier leaking from the filter housing joint, slow drip through the day."],
      ["General service", "Annual service due — RO membrane, pre-filter and UV lamp check requested."],
      ["Not starting / no power", "Purifier not starting, tank empty and no motor sound."],
      ["Water leakage", "Water overflowing from the storage tank, auto cut-off not working."],
      ["Unusual noise", "Booster pump making a loud buzzing noise while filling the tank."],
    ],
  };
  const diagnosesByCategory: Record<string, string[]> = {
    "Refrigerator": [
      "Compressor capacitor weak. Replaced; cooling restored to 3.8°C in the fridge section.",
      "Door gasket hardened causing cold-air leak. New gasket fitted and seal tested.",
      "Main PCB relay failure confirmed. Board replaced and cooling cycle tested.",
      "Condenser coils choked with dust; cleaned and gas pressure verified normal.",
      "Defrost sensor faulty, causing excess ice. Sensor replaced, defrost cycle normal.",
    ],
    "Washing Machine": [
      "Drain pump impeller jammed with a coin. Cleared and tested a full wash cycle.",
      "Drum bearing worn out. Bearing kit replaced; spin test silent at 1200 rpm.",
      "BLDC motor controller fault. Motor replaced and load test completed.",
      "Heating element open circuit. New 2000W element fitted, water reaches 60°C.",
      "Inlet valve diaphragm torn. Valve assembly replaced, no leakage observed.",
    ],
    "Air Conditioner": [
      "Gas pressure low; leak traced to flare joint. Re-gassed and pressure tested.",
      "Drain pipe blocked with algae. Flushed and slope corrected; no dripping now.",
      "Outdoor fan motor bearing noisy. Motor replaced, vibration within limits.",
      "Copper coil sensor reading wrong. Sensor kit replaced, cooling normal at 24°C set point.",
    ],
    "Television": [
      "Power supply board capacitor bulged. Board replaced; TV powers on normally.",
      "Backlight strip failure on right edge. Strip set replaced, brightness uniform.",
      "Main board firmware corrupted. Reflashed and factory settings restored.",
    ],
    "Water Purifier": [
      "RO membrane exhausted, TDS at 210 ppm. Membrane replaced, output TDS 42 ppm.",
      "Filter housing O-ring flattened. Replaced and leak-tested for 30 minutes.",
      "Float valve stuck causing overflow. Valve replaced, auto cut-off working.",
    ],
  };
  // Spare-part indices (into partsData) that belong to each appliance category.
  const partsByCategory: Record<string, number[]> = {
    "Refrigerator": [0, 1, 2, 6, 12],
    "Washing Machine": [3, 4, 9, 10, 11],
    "Air Conditioner": [0, 5, 6],
    "Television": [7, 13],
    "Water Purifier": [8, 9],
  };
  const statuses = ["New", "New", "Verified", "Verified", "Assigned", "Assigned", "Technician On The Way",
    "Diagnosis", "Diagnosis", "Waiting For Part", "Repaired", "Quality Check"];
  const activated = unitRecs.filter((u) => u.status === "activated" && u.id !== demoUnit.id);
  let claimSeq = 1042;
  const makeClaim = async (unit: UnitRec, status: string, createdDaysAgo: number) => {
    const appliance = modelsData[unit.modelIdx][1];
    const [cat, desc] = pick(issuesByCategory[appliance]);
    const created = daysAgo(createdDaysAgo);
    created.setHours(9 + Math.floor(rnd() * 9), Math.floor(rnd() * 60));
    const sla = new Date(created.getTime() + 48 * 3600 * 1000);
    const closed = status === "Closed";
    const closedAt = closed ? new Date(created.getTime() + (20 + rnd() * 60) * 3600 * 1000) : null;
    const needsTech = !["New", "Verified"].includes(status);
    // Technician from centre nearest to unit city (simple mapping), else random available.
    const centreIdx = unit.city === "Rajapalayam" || unit.city === "Srivilliputhur" ? 0
      : unit.city === "Madurai" ? 1 : unit.city === "Coimbatore" ? 2
      : unit.city === "Chennai" ? 4 : 3;
    const centreTechs = techData.map((t, i) => ({ t, i })).filter(({ t }) => t[1] === centreIdx && t[4]);
    const skilled = centreTechs.filter(({ t }) => t[2].some((sk) =>
      appliance.toLowerCase().includes(sk.toLowerCase()) || cat.toLowerCase().includes(sk.toLowerCase())));
    const techIdx = skilled.length ? pick(skilled).i
      : centreTechs.length ? pick(centreTechs).i : Math.floor(rnd() * techIds.length);
    const labour = closed || ["Repaired", "Quality Check"].includes(status) ? pick([450, 550, 650, 750, 900]) : 0;
    const code = "CLM-2026-" + claimSeq++;
    const id = await ins(
      `INSERT INTO claims(code,unit_id,category,description,status,priority,preferred_time,address,centre_id,technician_id,diagnosis,otp,otp_verified,labour_cost,parts_cost,customer_rating,sla_due,created_at,closed_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [code, unit.id, cat, desc, status, pick(["Normal", "Normal", "High", "Urgent"]),
       pick(["Morning (9 AM – 12 PM)", "Afternoon (12 – 4 PM)", "Evening (4 – 7 PM)"]),
       pick(streets) + ", " + unit.city + " – " + unit.pin,
       needsTech || status === "Verified" ? centreIds[centreIdx] : null,
       needsTech ? techIds[techIdx] : null,
       ["Diagnosis", "Waiting For Part", "Repaired", "Quality Check", "Closed"].includes(status)
         ? (cat === "General service"
             ? "General service completed: cleaning, performance checks and calibration done. No fault found."
             : pick(diagnosesByCategory[appliance])) : null,
       String(1000 + Math.floor(rnd() * 9000)), closed,
       labour, 0, closed ? pick([4, 5, 5, 5, 3]) : null,
       ts(sla), ts(created), closedAt ? ts(closedAt) : null]);
    // Parts for repaired/closed claims
    let partsCost = 0;
    if (cat !== "General service" && ["Repaired", "Quality Check", "Closed", "Waiting For Part"].includes(status)) {
      const nParts = rnd() < 0.6 ? 1 : 2;
      for (let k = 0; k < nParts; k++) {
        const pi = pick(partsByCategory[appliance]);
        await d.query("INSERT INTO claim_parts(claim_id,part_id,qty,price) VALUES($1,$2,1,$3)", [id, partIds[pi], partsData[pi][3]]);
        partsCost += partsData[pi][3];
      }
      await d.query("UPDATE claims SET parts_cost=$1 WHERE id=$2", [partsCost, id]);
    }
    // Event timeline
    const flow = ["New", "Verified", "Assigned", "Technician On The Way", "Diagnosis", "Waiting For Part", "Repaired", "Quality Check", "Closed"];
    const upto = flow.indexOf(status);
    for (let s = 0; s <= upto; s++) {
      if (flow[s] === "Waiting For Part" && status !== "Waiting For Part" && rnd() < 0.7) continue;
      const at = new Date(created.getTime() + s * 7 * 3600 * 1000);
      await d.query("INSERT INTO claim_events(claim_id,status,note,actor,created_at) VALUES($1,$2,$3,$4,$5)",
        [id, flow[s], s === 0 ? "Claim raised by customer via QR page" : null,
         s === 0 ? unit.name : s <= 2 ? "Meera Krishnan (Brand Admin)" : techData[techIdx][0], ts(at)]);
    }
    if (closed) {
      const slaMet = closedAt!.getTime() <= sla.getTime();
      const pay = calculatePayout({ labourCost: labour, partsCost, slaMet, firstTimeFix: rnd() < 0.7 });
      await d.query("INSERT INTO payouts(claim_id,centre_id,labour,parts_margin,sla_adjustment,total,status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
        [id, centreIds[centreIdx], pay.labour, pay.partsMargin, pay.slaAdjustment, pay.total,
         rnd() < 0.6 ? "paid" : "pending", ts(closedAt!)]);
    }
    return id;
  };

  // Open claims: recent (some SLA-breached), across every workflow status.
  for (let i = 0; i < statuses.length; i++)
    await makeClaim(activated[(i * 3 + 1) % activated.length], statuses[i], i < 4 ? Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 4));
  for (let i = 0; i < 8; i++)
    await makeClaim(activated[(i * 5 + 7) % activated.length], pick(statuses), Math.floor(rnd() * 3));
  // Closed history for analytics / payouts / repeat-repair insight.
  for (let i = 0; i < 24; i++)
    await makeClaim(activated[(i * 2 + 3) % activated.length], "Closed", 6 + Math.floor(rnd() * 150));
  // Curated history for the demo fridge: one closed repair + one live claim,
  // so its QR page shows tracking and history that match the product.
  const demoRec = { ...demoUnit, modelIdx: 0, city: "Rajapalayam", pin: "626117", name: "Kavitha Rajendran" };
  await makeClaim(demoRec, "Closed", 96);
  await makeClaim(demoRec, "Assigned", 1);

  const plans: [string, number, number, string][] = [
    ["Aurevia Care Essential — 1 Year", 12, 2499, "Labour + unlimited service visits, 10% off spare parts"],
    ["Aurevia Care Complete — 2 Years", 24, 4499, "Labour + spare parts covered, 2 free deep-clean services"],
    ["Aurevia Care Complete — 3 Years", 36, 5999, "Labour + spare parts + compressor cover, priority 24h SLA"],
  ];
  const planIds: number[] = [];
  for (const [name, months, price, covers] of plans)
    planIds.push(await ins("INSERT INTO amc_plans(name,months,price,covers) VALUES($1,$2,$3,$4)", [name, months, price, covers]));
  for (let i = 0; i < 14; i++) {
    const unit = activated[(i * 4 + 2) % activated.length];
    const pi = i % planIds.length;
    const start = daysAgo(Math.floor(rnd() * 300));
    await d.query("INSERT INTO amc_subscriptions(unit_id,plan_id,start_date,end_date,amount,payment_ref,status,created_at) VALUES($1,$2,$3,$4,$5,$6,'active',$7)",
      [unit.id, planIds[pi], iso(start), warrantyExpiry(iso(start), plans[pi][1]), plans[pi][2],
       "pay_TEST" + randomBytes(6).toString("hex").toUpperCase(), ts(start)]);
  }

  const notifs: [string, string, string, string, number][] = [
    ["WhatsApp", "98430 22147", "Warranty activated", "Vanakkam Kavitha Rajendran! Your Aurevia FrostFree refrigerator warranty is active. View bill, expiry and service history anytime from your QR link.", 1],
    ["SMS", "94432 88510", "Technician assigned", "Aurevia: Technician Murugan Selvam is assigned to your claim CLM-2026-1047. He will call before arriving.", 1],
    ["Email", "kavitha.rajendran@gmail.com", "Your Aurevia warranty certificate", "Your warranty certificate and bill copy are attached. Keep your QR sticker safe — it is your service pass.", 2],
    ["WhatsApp", "98947 33126", "AMC renewal reminder", "Your Aurevia warranty expires in 45 days. Renew with Care Complete and stay covered for parts + labour.", 2],
    ["SMS", "94435 67208", "Service completed", "Aurevia: Your service is complete. Please rate your technician experience from your QR page.", 3],
    ["WhatsApp", "98424 11963", "Spare part dispatched", "The spare part for your claim has reached Trichy service centre. Technician visit will be rescheduled shortly.", 3],
    ["Email", "care.madurai@aurevia.in", "SLA risk digest", "3 claims in Madurai zone are within 6 hours of SLA breach. Please review assignments.", 0],
    ["SMS", "98840 77452", "Claim verified", "Aurevia: Your claim is verified under warranty. No charges for covered repairs.", 0],
  ];
  for (const [ch, to, subj, body, ago] of notifs)
    await d.query("INSERT INTO notifications(channel,recipient,subject,body,created_at) VALUES($1,$2,$3,$4,$5)",
      [ch, to, subj, body, ts(daysAgo(ago))]);

  const audits: [string, string, string, string, number][] = [
    ["Meera Krishnan (Brand Admin)", "claim.verified", "CLM-2026-1045", "Warranty validated against serial registry", 0],
    ["Divya Raman — Rajapalayam Centre", "technician.assigned", "CLM-2026-1047", "Auto-assigned Murugan Selvam (score 92)", 0],
    ["Murugan Selvam (Technician)", "claim.diagnosis", "CLM-2026-1043", "Diagnosis recorded with photo evidence", 1],
    ["System", "amc.reminder", "AMC batch", "45-day expiry reminders sent to 18 customers", 1],
    ["S. Murugan — Sri Murugan Electronics", "unit.sold", "AVRFF34026100137", "Sold to Kavitha Rajendran, Rajapalayam", 2],
    ["Meera Krishnan (Brand Admin)", "payout.approved", "Aurevia Care — Madurai", "Weekly payout batch approved", 2],
  ];
  for (const [actor, action, entity, detail, ago] of audits)
    await d.query("INSERT INTO audit_log(actor,action,entity,detail,created_at) VALUES($1,$2,$3,$4,$5)",
      [actor, action, entity, detail, ts(daysAgo(ago))]);
}
