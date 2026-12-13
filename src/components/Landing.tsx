"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import {
  QrCode, ShieldCheck, Wrench, BarChart3, BellRing, IndianRupee,
  ScanLine, ClipboardCheck, MapPin, ArrowRight, Building2, Store, LifeBuoy,
} from "lucide-react";

const FridgeViewer = dynamic(() => import("./FridgeViewer"), {
  ssr: false,
  loading: () => <div className="h-[500px] rounded-2xl bg-ink flex items-center justify-center text-stone-300 text-sm">Loading product viewer…</div>,
});

const fade = { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.55 } };

export default function Landing() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-paper/90 backdrop-blur border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-ink text-amber-300 flex items-center justify-center"><QrCode size={20} /></span>
            <span className="font-extrabold text-lg tracking-tight text-ink">Warranty<span className="text-teal-brand">OS</span></span>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#roles" className="hover:text-ink">For every team</a>
            <a href="#analytics" className="hover:text-ink">Analytics</a>
            <Link href="/w/avr_demo_fridge_2026" className="hover:text-ink">Customer QR demo</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn btn-ghost">Sign in</Link>
            <Link href="/login" className="btn btn-primary">Live demo <ArrowRight size={16} /></Link>
          </div>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 grid lg:grid-cols-2 gap-10 items-center">
        <motion.div {...fade}>
          <p className="inline-flex items-center gap-2 chip bg-teal-100 text-teal-900 !text-xs !py-1 !px-3">
            <ScanLine size={14} /> Built for appliance &amp; electronics brands in India
          </p>
          <h1 className="mt-5 text-4xl sm:text-[3.4rem] font-extrabold leading-[1.05] tracking-tight text-ink">
            One QR code.<br />The complete life<br />of every product.
          </h1>
          <p className="mt-5 text-lg text-stone-600 leading-relaxed max-w-xl">
            A customer scans the sticker on their fridge to activate warranty, raise a claim and track the
            technician. Your team validates warranty instantly, stops duplicate claims, assigns by pincode
            and skill, and sees exactly what every model costs to service.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/login" className="btn btn-primary !px-6 !py-3 !text-base">Open the live demo</Link>
            <Link href="/w/avr_demo_activate_2026" className="btn btn-dark !px-6 !py-3 !text-base">
              <QrCode size={18} /> Try customer QR activation
            </Link>
          </div>
          <dl className="mt-10 grid grid-cols-3 gap-4 max-w-lg">
            {[["30 sec", "warranty activation"], ["48 hr", "claim SLA tracking"], ["0", "duplicate claims"]].map(([v, l]) => (
              <div key={l} className="border-l-2 border-teal-brand pl-3">
                <dt className="sr-only">{l}</dt>
                <dd className="text-2xl font-extrabold text-ink num">{v}</dd>
                <dd className="text-xs text-stone-500 font-medium">{l}</dd>
              </div>
            ))}
          </dl>
        </motion.div>
        <motion.div {...fade} transition={{ duration: 0.55, delay: 0.12 }}>
          <FridgeViewer />
          <p className="text-xs text-stone-500 mt-2 text-center">Aurevia FrostFree 340L — interactive service view. Explode it to see compressor, PCB and gasket.</p>
        </motion.div>
      </section>

      <section id="how" className="bg-ink text-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <h2 className="text-3xl font-extrabold text-white tracking-tight">From sticker to closure, one workflow</h2>
          <p className="mt-2 text-stone-400 max-w-2xl">No app for customers. No spreadsheets for your service team. Every step writes to the same product record.</p>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              [QrCode, "1 · Scan & activate", "Customer confirms purchase details and uploads the bill. Warranty start and expiry are calculated automatically."],
              [ClipboardCheck, "2 · Claim without duplicates", "Issue category, photo, preferred time. An open claim for the same issue blocks duplicates with a clear message."],
              [MapPin, "3 · Right technician, first time", "Assignment scores pincode proximity, skill match, availability and current workload — with reasons you can audit."],
              [ShieldCheck, "4 · Close with proof", "Diagnosis, spare parts, service photo and customer OTP or signature. Payout to the service centre is calculated on closure."],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof QrCode;
              return (
                <motion.div key={title as string} {...fade} className="rounded-2xl bg-white/[0.05] border border-white/10 p-5">
                  <I size={24} className="text-amber-300" />
                  <h3 className="mt-3 font-bold text-white">{title as string}</h3>
                  <p className="mt-1.5 text-sm text-stone-400 leading-relaxed">{body as string}</p>
                </motion.div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap gap-2 text-xs font-semibold">
            {["New", "Verified", "Assigned", "Technician On The Way", "Diagnosis", "Waiting For Part", "Repaired", "Quality Check", "Closed"].map((s, i, a) => (
              <span key={s} className="inline-flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-stone-200">{s}</span>
                {i < a.length - 1 && <ArrowRight size={13} className="text-teal-300" />}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section id="roles" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <h2 className="text-3xl font-extrabold text-ink tracking-tight">One system, five points of view</h2>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            [Building2, "Brand Admin", "Command centre: active warranties, SLA breaches, claim cost and model-wise failure insight across every dealer and centre."],
            [Store, "Dealer", "Products sold, activation rate, open claims for your customers and AMC opportunities before warranties expire."],
            [LifeBuoy, "Service Centre", "Job board, SLA risk, technician performance, spare-part usage and payout calculation per closed job."],
            [Wrench, "Technician", "Mobile-first job view: customer, history, navigation, diagnosis, parts, photo and OTP confirmation."],
            [QrCode, "Customer", "No app, no password. The QR link shows bill, expiry, claim tracking, service history and AMC renewal."],
            [BellRing, "Everyone stays informed", "WhatsApp, SMS and email events on every milestone, with a complete notification log and audit trail."],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof QrCode;
            return (
              <motion.div key={title as string} {...fade} className="card p-5">
                <I size={24} className="text-teal-brand" />
                <h3 className="mt-3 font-bold text-ink">{title as string}</h3>
                <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{body as string}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section id="analytics" className="border-y border-line bg-[#f1eadd]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-2 gap-10 items-center">
          <motion.div {...fade}>
            <h2 className="text-3xl font-extrabold text-ink tracking-tight">Know what each model really costs you</h2>
            <p className="mt-3 text-stone-600 leading-relaxed">
              Failure rate by model, repeat repairs, average resolution time, SLA performance and AMC
              conversion — computed from live claim data, not month-end spreadsheets. When a PCB revision
              starts failing in Madurai, you see it the same week.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm font-medium text-stone-700">
              {["Model-wise failure rate and claim cost in ₹", "Repeat-repair units flagged automatically", "Service-centre payouts: labour + parts margin ± SLA adjustment", "AMC renewal pipeline 60 days before expiry"].map((t) => (
                <li key={t} className="flex gap-2.5"><ShieldCheck size={18} className="text-teal-brand shrink-0" />{t}</li>
              ))}
            </ul>
            <Link href="/login" className="btn btn-primary mt-7 !px-6 !py-3">See the analytics demo <BarChart3 size={17} /></Link>
          </motion.div>
          <motion.div {...fade} className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-ink">Claim cost by model — this quarter</h3>
              <span className="chip bg-amber-100 text-amber-900"><IndianRupee size={12} /> live demo data</span>
            </div>
            <div className="mt-5 space-y-4">
              {[["FrostFree 340L Refrigerator", 82, "₹48,210"], ["AquaWash Front Load 7.5kg", 64, "₹37,540"], ["CoolEdge 1.5T Split AC", 51, "₹29,980"], ["Vivid 55\" QLED TV", 33, "₹19,340"], ["PureFlow RO Purifier", 18, "₹10,620"]].map(([name, pct, val]) => (
                <div key={name as string}>
                  <div className="flex justify-between text-sm"><span className="font-medium text-stone-700">{name}</span><span className="font-bold text-ink num">{val}</span></div>
                  <div className="mt-1.5 h-2.5 rounded-full bg-stone-200 overflow-hidden">
                    <div className="h-full rounded-full bg-teal-brand" style={{ width: pct + "%" }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-stone-500 mt-4">Illustrative preview. Sign in to the demo for live charts from the seeded database.</p>
          </motion.div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h2 className="text-3xl font-extrabold text-ink tracking-tight">See it run a real service day</h2>
        <p className="mt-3 text-stone-600 max-w-xl mx-auto">Seeded with a Tamil Nadu service network — Rajapalayam to Chennai — and demo logins for every role. Two minutes, QR to analytics.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="btn btn-primary !px-6 !py-3 !text-base">Open demo logins</Link>
          <Link href="/w/avr_demo_fridge_2026" className="btn btn-ghost !px-6 !py-3 !text-base">Open a customer QR page</Link>
        </div>
      </section>

      <footer className="bg-ink text-stone-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row justify-between gap-4 text-sm">
          <p><span className="font-extrabold text-white">Warranty<span className="text-teal-300">OS</span></span> — after-sales operating system for appliance brands.</p>
          <p>Demo brand “Aurevia Appliances” is fictional. Payments and messages run in test/simulation mode.</p>
        </div>
      </footer>
    </div>
  );
}
