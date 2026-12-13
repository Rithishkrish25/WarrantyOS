"use client";
import dynamic from "next/dynamic";
const FridgeViewer = dynamic(() => import("./FridgeViewer"), {
  ssr: false,
  loading: () => <div className="h-[340px] rounded-2xl bg-ink flex items-center justify-center text-stone-300 text-sm">Loading 3D service view…</div>,
});
export default function ProductViewer() {
  return (
    <div className="no-print">
      <h2 className="font-bold text-ink mb-2">3D service view</h2>
      <FridgeViewer compact />
    </div>
  );
}
