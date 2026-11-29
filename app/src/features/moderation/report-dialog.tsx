"use client";
import { useState, useTransition } from "react";
import type { ReportTargetType } from "@/application/moderation";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/feedback";
import { TextAreaField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { submitReportAction } from "./actions";

export function ReportDialog({ targetType, targetId, targetLabel }: { targetType: ReportTargetType; targetId: string; targetLabel: string }) {
  const [open, setOpen] = useState(false); const [reason, setReason] = useState(""); const [message, setMessage] = useState<string | null>(null); const [done, setDone] = useState(false); const [pending, startTransition] = useTransition();
  const submit = () => startTransition(async () => { const result = await submitReportAction(targetType, targetId, reason); if (result.ok) { setDone(true); setMessage("Thanks. Your report was sent to the administrators."); } else setMessage(result.message); });
  return <>
    <Button variant="ghost" size="sm" onClick={() => { setMessage(null); setDone(false); setReason(""); setOpen(true); }}><Icon name="flag" /> Report</Button>
    <Dialog open={open} onClose={() => setOpen(false)} title={`Report ${targetLabel}`} description="Reports are private and reviewed by Bronco Pickup administrators.">
      {message ? <Notice tone={done ? "success" : "error"} title={done ? "Report submitted" : "Report not submitted"}><p>{message}</p></Notice> : null}
      {!done ? <div className="mt-4"><TextAreaField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} help={`${reason.length}/1000 characters`} /><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={submit} pending={pending} pendingLabel="Submitting…">Submit report</Button></div></div> : <div className="mt-5 flex justify-end"><Button onClick={() => setOpen(false)}>Done</Button></div>}
    </Dialog>
  </>;
}
