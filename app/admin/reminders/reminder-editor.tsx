"use client"

import { useState } from "react"
import { Pencil } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { defaultReminder, parseReminder, patientReminderEmailHtml, reminderFields, type ReminderTemplate } from "@/lib/reminder-template"

const sample = [{ treatment: "Dental cleaning", appointment_date: "2027-01-12T10:00:00+08:00", dentist: { name: "Dr. Santos" } }]

export function ReminderEditor({ disabled, branch, label }: { disabled: boolean; branch: string; label: string }) {
  const endpoint = `/api/admin/reminders?template&branch=${encodeURIComponent(branch)}`
  const [draft, setDraft] = useState<ReminderTemplate | null>(null)
  const [busy, setBusy] = useState(false)

  async function edit() {
    setBusy(true)
    try {
      const response = await fetch(endpoint, { cache: "no-store" })
      const template = response.ok && parseReminder(await response.json())
      if (!template) throw new Error()
      setDraft(template)
    } catch {
      toast.error("Could not load the email template. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const template = parseReminder(draft)
    if (!template) return toast.error("Complete all email fields.")
    setBusy(true)
    try {
      const response = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(template),
      })
      if (!response.ok) throw new Error()
      setDraft(null)
      toast.success(`Reminder template saved for ${label}.`)
    } catch {
      toast.error("Could not save the template. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!draft} onOpenChange={open => { if (!open && !busy) setDraft(null) }}>
      <Button variant="outline" disabled={busy || disabled} onClick={edit}><Pencil />Edit email</Button>
      {draft && (
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Edit appointment reminder · {label}</DialogTitle>
            <DialogDescription>Changes apply only to manual and automatic reminders for {label}. Patient names and visit details are added automatically.</DialogDescription>
          </DialogHeader>
          <form onSubmit={event => { event.preventDefault(); void save() }}>
            <div className="grid gap-5 md:grid-cols-2">
              <fieldset disabled={busy} className="min-w-0 space-y-3">
                {reminderFields.map(([key, label, limit]) => {
                  const Field = key === "message" || key === "closing" ? Textarea : Input
                  return (
                    <label key={key} className="grid gap-1.5 text-sm font-medium">
                      {label}
                      <Field required maxLength={limit} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
                    </label>
                  )
                })}
              </fieldset>
              <div className="min-w-0 space-y-2">
                <p className="text-xs text-muted-foreground">Preview with sample appointment</p>
                <p className="break-words text-sm font-medium">{draft.subject}</p>
                <iframe title="Reminder email preview" sandbox="" className="h-96 w-full rounded-lg border" srcDoc={patientReminderEmailHtml("Alex", sample, draft)} />
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" className="mr-auto" disabled={busy} onClick={() => setDraft(defaultReminder)}>Restore defaults</Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save template"}</Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}
