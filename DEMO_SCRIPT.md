# WarrantyOS — 2-minute demo script

**Setup:** `npm run build && npm start`, open `http://localhost:3000`.
Reset anytime by deleting `.data/` and restarting (fresh seed, current dates).

## 0:00 — The problem (landing page)
> "Every appliance brand loses money after the sale — paper warranty cards, duplicate
> claims, technicians assigned by phone calls. WarrantyOS puts the whole life of a
> product behind one QR sticker."
Drag the 3D fridge, tap **Exploded view**, click the **Inverter compressor** hotspot.

## 0:20 — Customer activates warranty (no app)
Click **Try customer QR activation** → Suresh Babu's unit. Confirm details, upload any
bill photo, **Activate warranty**. Expiry is calculated automatically; WhatsApp
confirmation is logged. Refresh — the page now shows days of cover left.

## 0:45 — Customer raises a claim; duplicate blocked
**Raise a service claim** → category *Motor / drum issue*, describe it, submit.
Try raising the **same category again** — blocked with a clear message. That's duplicate
prevention working live.

## 1:05 — Brand verifies & smart-assigns
Open `/login` → **Brand Admin** (one click). Dashboard: SLA breaches, claim cost,
model-wise failures. Open the new claim → **Move to Verified** → smart assignment panel
shows scored technicians with reasons (pincode, skill, workload) → **Auto-assign**.

## 1:30 — Technician repairs & closes with proof
On the claim: **Technician On The Way → Diagnosis** (type root cause) → add a spare part
(stock decrements) → **Repaired** with labour cost → **Quality Check** → enter the
customer OTP (shown for demo; in production it's on the customer's phone), 5-star rating
→ **Close claim**. Payout is calculated instantly: labour + parts margin + SLA bonus.

## 1:50 — Analytics & audit
**Analytics**: failure rate by model, repeat repairs, SLA %, AMC conversion.
**Notifications** and **Audit log**: every WhatsApp/SMS/email event and every action,
recorded. Close with:
> "One QR — activation to analytics. That's the after-sales operating system."
