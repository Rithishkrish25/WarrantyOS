import { pgTable, serial, text, integer, boolean, timestamp, date, real, jsonb } from "drizzle-orm/pg-core";

/** Drizzle schema — source of truth for the WarrantyOS database.
 *  Runtime DDL in db.ts mirrors this so embedded PGlite can bootstrap itself;
 *  with DATABASE_URL set (Neon/Supabase) use `npx drizzle-kit push`. */

export const dealers = pgTable("dealers", {
  id: serial("id").primaryKey(), name: text("name").notNull(), city: text("city").notNull(),
  pincode: text("pincode").notNull(), phone: text("phone").notNull(), email: text("email").notNull(),
});
export const centres = pgTable("centres", {
  id: serial("id").primaryKey(), name: text("name").notNull(), city: text("city").notNull(),
  pincode: text("pincode").notNull(), phone: text("phone").notNull(), email: text("email").notNull(),
});
export const users = pgTable("users", {
  id: serial("id").primaryKey(), email: text("email").unique().notNull(),
  passwordHash: text("password_hash").notNull(), name: text("name").notNull(),
  role: text("role").notNull(), // admin | dealer | centre | technician
  dealerId: integer("dealer_id"), centreId: integer("centre_id"), technicianId: integer("technician_id"),
});
export const technicians = pgTable("technicians", {
  id: serial("id").primaryKey(), name: text("name").notNull(), phone: text("phone").notNull(),
  centreId: integer("centre_id").notNull(), skills: jsonb("skills").notNull(),
  pincode: text("pincode").notNull(), available: boolean("available").default(true),
  rating: real("rating").default(4.5),
});
export const models = pgTable("models", {
  id: serial("id").primaryKey(), name: text("name").notNull(), category: text("category").notNull(),
  sku: text("sku").unique().notNull(), price: integer("price").notNull(),
  warrantyMonths: integer("warranty_months").notNull(), compressorMonths: integer("compressor_months"),
  imageHue: integer("image_hue").default(190),
});
export const units = pgTable("units", {
  id: serial("id").primaryKey(), modelId: integer("model_id").notNull(),
  serial: text("serial").unique().notNull(), qrToken: text("qr_token").unique().notNull(),
  dealerId: integer("dealer_id"), status: text("status").notNull(), // in_stock | sold | activated
  customerName: text("customer_name"), customerPhone: text("customer_phone"),
  customerEmail: text("customer_email"), address: text("address"), city: text("city"),
  pincode: text("pincode"), purchaseDate: date("purchase_date"), pricePaid: integer("price_paid"),
  warrantyStart: date("warranty_start"), warrantyExpiry: date("warranty_expiry"),
  billFile: text("bill_file"), activatedAt: timestamp("activated_at"),
});
export const claims = pgTable("claims", {
  id: serial("id").primaryKey(), code: text("code").unique().notNull(),
  unitId: integer("unit_id").notNull(), category: text("category").notNull(),
  description: text("description").notNull(), status: text("status").notNull(),
  priority: text("priority").default("Normal"), preferredTime: text("preferred_time"),
  address: text("address"), centreId: integer("centre_id"), technicianId: integer("technician_id"),
  diagnosis: text("diagnosis"), otp: text("otp"), otpVerified: boolean("otp_verified").default(false),
  signature: text("signature"), photoFile: text("photo_file"),
  labourCost: integer("labour_cost").default(0), partsCost: integer("parts_cost").default(0),
  customerRating: integer("customer_rating"), slaDue: timestamp("sla_due").notNull(),
  createdAt: timestamp("created_at").notNull(), closedAt: timestamp("closed_at"),
});
export const claimEvents = pgTable("claim_events", {
  id: serial("id").primaryKey(), claimId: integer("claim_id").notNull(),
  status: text("status").notNull(), note: text("note"), actor: text("actor").notNull(),
  createdAt: timestamp("created_at").notNull(),
});
export const parts = pgTable("parts", {
  id: serial("id").primaryKey(), name: text("name").notNull(), sku: text("sku").unique().notNull(),
  category: text("category").notNull(), price: integer("price").notNull(), stock: integer("stock").default(0),
});
export const claimParts = pgTable("claim_parts", {
  id: serial("id").primaryKey(), claimId: integer("claim_id").notNull(),
  partId: integer("part_id").notNull(), qty: integer("qty").default(1), price: integer("price").notNull(),
});
export const amcPlans = pgTable("amc_plans", {
  id: serial("id").primaryKey(), name: text("name").notNull(), months: integer("months").notNull(),
  price: integer("price").notNull(), covers: text("covers").notNull(),
});
export const amcSubscriptions = pgTable("amc_subscriptions", {
  id: serial("id").primaryKey(), unitId: integer("unit_id").notNull(), planId: integer("plan_id").notNull(),
  startDate: date("start_date").notNull(), endDate: date("end_date").notNull(),
  amount: integer("amount").notNull(), paymentRef: text("payment_ref").notNull(),
  status: text("status").default("active"), createdAt: timestamp("created_at").notNull(),
});
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(), channel: text("channel").notNull(), // WhatsApp | SMS | Email
  recipient: text("recipient").notNull(), subject: text("subject").notNull(),
  body: text("body").notNull(), status: text("status").default("sent"),
  createdAt: timestamp("created_at").notNull(),
});
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(), actor: text("actor").notNull(), action: text("action").notNull(),
  entity: text("entity").notNull(), detail: text("detail"),
  createdAt: timestamp("created_at").notNull(),
});
export const payouts = pgTable("payouts", {
  id: serial("id").primaryKey(), claimId: integer("claim_id").notNull(),
  centreId: integer("centre_id").notNull(), labour: integer("labour").notNull(),
  partsMargin: integer("parts_margin").notNull(), slaAdjustment: integer("sla_adjustment").notNull(),
  total: integer("total").notNull(), status: text("status").default("pending"),
  createdAt: timestamp("created_at").notNull(),
});
export const uploads = pgTable("uploads", {
  id: serial("id").primaryKey(), filename: text("filename").notNull(),
  storedName: text("stored_name").notNull(), mime: text("mime").notNull(),
  size: integer("size").notNull(), kind: text("kind").notNull(),
  createdAt: timestamp("created_at").notNull(),
});
