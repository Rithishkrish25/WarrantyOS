import Link from "next/link";
import { notFound } from "next/navigation";
import { QrCode, Phone, BadgeCheck } from "lucide-react";
import { unitByToken, unitClaims } from "@/lib/data";
import { q } from "@/lib/db";
import { fmtDate } from "@/lib/domain";
import CustomerQr from "@/components/CustomerQr";

export const dynamic = "force-dynamic";
export default async function CustomerPage({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const unit = await unitByToken(token);
  if (!unit) notFound();
  const [claims, plans] = await Promise.all([
    unitClaims(unit.id),
    q<{ id: number; name: string; months: number; price: number; covers: string }>("SELECT * FROM amc_plans ORDER BY price"),
  ]);
  return (
    <div className="min-h-screen">
      <header className="bg-ink text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-white/10 text-amber-300 flex items-center justify-center"><QrCode size={20} /></span>
            <span className="leading-tight">
              <span className="block font-extrabold tracking-tight">Aurevia <span className="text-teal-300">Care</span></span>
              <span className="block text-[11px] font-medium tracking-wide text-stone-400">QR SERVICE PASS</span>
            </span>
          </span>
          <span className="flex items-center gap-2 sm:gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-stone-200">
              <BadgeCheck size={14} className="text-teal-300" /> Genuine Aurevia product
            </span>
            <a href="tel:18004190000" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-white hover:bg-white/15 transition-colors">
              <Phone size={15} className="text-amber-300" /> 1800 419 0000
            </a>
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-7 sm:pt-9 pb-28 lg:pb-10">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-teal-dark">
            Vanakkam{unit.customer_name ? `, ${unit.customer_name}` : ""} — this is your product&apos;s service pass.
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-ink tracking-tight mt-1.5 leading-tight">{unit.model_name}</h1>
          <p className="text-sm sm:text-[15px] text-stone-500 mt-2">
            Serial <span className="font-mono font-semibold text-stone-700">{unit.serial}</span>
            {unit.purchase_date ? <> · Purchased {fmtDate(unit.purchase_date)}</> : null}
            {unit.dealer_name ? <> · {unit.dealer_name}{unit.dealer_city ? `, ${unit.dealer_city}` : ""}</> : null}
          </p>
        </div>

        <div className="mt-7">
          <CustomerQr unit={unit} claims={claims} plans={plans} token={token} />
        </div>

        <p className="text-center text-xs text-stone-400 mt-10">
          Powered by <Link href="/" className="font-bold text-stone-500 hover:underline">WarrantyOS</Link>
          {" "}· Keep this QR sticker on your product — it is your bill, warranty card and service history in one.
        </p>
      </main>
    </div>
  );
}
