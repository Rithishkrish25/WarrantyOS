"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { Modal, Toast, api, useBusy } from "./ui";
import { ISSUE_CATEGORIES } from "@/lib/domain";

export default function RaiseClaim({ unitId, disabled }: { unitId: number; disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { busy, msg, kind, run } = useBusy();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await run(async () => {
      const res = await api("/api/claims", {
        unitId, category: String(fd.get("category")), description: String(fd.get("description")),
        preferredTime: String(fd.get("preferredTime")), priority: String(fd.get("priority")),
      });
      setOpen(false); router.push(`/app/claims/${res.id}`); router.refresh();
      return `Claim ${res.code} created.`;
    });
  }
  return (
    <>
      <button className="btn btn-primary" disabled={disabled} onClick={() => setOpen(true)}>
        <Wrench size={16} /> Raise service claim
      </button>
      {msg && !open && <div className="mt-3"><Toast msg={msg} kind={kind} /></div>}
      {open && (
        <Modal title="Raise service claim" onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-3">
            <div><label className="lbl" htmlFor="category">Issue category</label>
              <select id="category" name="category" className="input" required>
                {ISSUE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select></div>
            <div><label className="lbl" htmlFor="description">Describe the issue</label>
              <textarea id="description" name="description" className="input" rows={4} required minLength={10}
                placeholder="What is happening? Since when? Any error code on the display?" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="lbl" htmlFor="preferredTime">Preferred time</label>
                <select id="preferredTime" name="preferredTime" className="input">
                  <option>Morning (9 AM – 12 PM)</option><option>Afternoon (12 – 4 PM)</option><option>Evening (4 – 7 PM)</option>
                </select></div>
              <div><label className="lbl" htmlFor="priority">Priority</label>
                <select id="priority" name="priority" className="input">
                  <option>Normal</option><option>High</option><option>Urgent</option>
                </select></div>
            </div>
            <Toast msg={msg} kind={kind} />
            <button className="btn btn-primary w-full justify-center" disabled={busy}>
              {busy ? "Creating…" : "Create claim (duplicate-checked)"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
