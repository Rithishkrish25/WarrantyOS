"use client";
import { Printer } from "lucide-react";
export default function PrintButton({ label }: { label: string }) {
  return <button className="btn btn-ghost !py-2" onClick={() => window.print()}><Printer size={15} /> {label}</button>;
}
