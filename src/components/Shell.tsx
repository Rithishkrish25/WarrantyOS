"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Package, ClipboardList, BarChart3, ShieldCheck, Bell,
  ScrollText, Cog, IndianRupee, LogOut, QrCode, Menu, X,
} from "lucide-react";
import { useState } from "react";
import { api } from "./ui";
import type { SessionUser } from "@/lib/auth";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "dealer", "centre", "technician"] },
  { href: "/app/products", label: "Product registry", icon: Package, roles: ["admin", "dealer", "centre", "technician"] },
  { href: "/app/claims", label: "Claims", icon: ClipboardList, roles: ["admin", "dealer", "centre", "technician"] },
  { href: "/app/analytics", label: "Analytics", icon: BarChart3, roles: ["admin", "centre", "dealer"] },
  { href: "/app/amc", label: "AMC & renewals", icon: ShieldCheck, roles: ["admin", "dealer", "centre"] },
  { href: "/app/parts", label: "Spare parts", icon: Cog, roles: ["admin", "centre", "technician"] },
  { href: "/app/payouts", label: "Payouts", icon: IndianRupee, roles: ["admin", "centre"] },
  { href: "/app/notifications", label: "Notifications", icon: Bell, roles: ["admin", "dealer", "centre", "technician"] },
  { href: "/app/audit", label: "Audit log", icon: ScrollText, roles: ["admin", "centre"] },
];
const ROLE_LABEL: Record<string, string> = {
  admin: "Brand Admin", dealer: "Dealer", centre: "Service Centre Manager", technician: "Technician",
};

export default function Shell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => n.roles.includes(user.role));
  async function logout() { await api("/api/auth/logout", {}); router.push("/login"); router.refresh(); }

  const sidebar = (
    <div className="flex flex-col h-full">
      <Link href="/" className="flex items-center gap-2.5 px-5 h-16 border-b border-white/10 shrink-0">
        <span className="w-9 h-9 rounded-xl bg-white/10 text-amber-300 flex items-center justify-center"><QrCode size={20} /></span>
        <span className="font-extrabold text-lg text-white">Warranty<span className="text-teal-300">OS</span></span>
      </Link>
      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
          return (
            <Link key={href} href={href} onClick={() => setOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${active ? "bg-teal-brand text-white" : "text-stone-300 hover:bg-white/[0.07] hover:text-white"}`}>
              <Icon size={18} /> {label}
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-white/10 shrink-0">
        <p className="text-sm font-bold text-white leading-tight">{user.name}</p>
        <p className="text-xs text-teal-300 font-semibold mt-0.5">{ROLE_LABEL[user.role]}</p>
        <p className="text-xs text-stone-400">{user.email}</p>
        <button onClick={logout} className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-stone-300 hover:text-white">
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden lg:block bg-ink sticky top-0 h-screen no-print">{sidebar}</aside>
      <div className="lg:hidden sticky top-0 z-40 bg-ink text-white flex items-center justify-between px-4 h-14 no-print">
        <span className="font-extrabold">Warranty<span className="text-teal-300">OS</span>
          <span className="ml-2 text-xs font-semibold text-teal-300">{ROLE_LABEL[user.role]}</span></span>
        <button onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open} className="p-2">
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && <div className="lg:hidden fixed inset-0 top-14 z-40 bg-ink no-print">{sidebar}</div>}
      <main className="min-w-0 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">{children}</main>
    </div>
  );
}
