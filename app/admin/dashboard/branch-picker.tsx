"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2 } from "lucide-react"
import { DEFAULT_ADMIN_BRANCH } from "@/app/lib/admin-branch"
import { toast } from "sonner"
import { useBranches } from "@/app/lib/branch-provider"
import { Button } from "@/components/ui/button"
import { ConfirmAction } from "@/components/ui/confirm-action"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export function BranchPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const branches = useBranches()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState<{ label: string; value: string }[]>([])
  const options = [...branches, ...created.filter(item => !branches.some(branch => branch.value === item.value))]
  const selected = options.find(item => item.value === value)

  async function deleteBranch() {
    if (!selected || saving) return
    setSaving(true)
    try {
      const response = await fetch(`/api/admin/branches?value=${encodeURIComponent(value)}`, { method: "DELETE" })
      const result = await response.json()
      if (!response.ok) return toast.error(result.error || "Unable to delete branch.")
      setCreated(previous => previous.filter(item => item.value !== value))
      onChange(DEFAULT_ADMIN_BRANCH)
      router.refresh()
      toast.success(`${selected.label} deleted. Switched to SM Branch.`)
    } catch {
      toast.error("Unable to delete branch. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  async function addBranch(form: HTMLFormElement) {
    setSaving(true)
    try {
      const response = await fetch("/api/admin/branches", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: new FormData(form).get("label") }),
      })
      const result = await response.json()
      if (!response.ok) return toast.error(result.error || "Unable to add branch.")
      setCreated(previous => [...previous, result])
      onChange(result.value)
      setOpen(false)
      router.refresh()
      toast.success("Branch added and selected.")
    } catch {
      toast.error("Unable to add branch. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={value} onValueChange={onChange} disabled={saving}>
        <SelectTrigger className="w-44 bg-card" aria-label="Clinic branch"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Dialog open={open} onOpenChange={next => { if (!saving) setOpen(next) }}>
        <DialogTrigger asChild><Button disabled={saving} variant="outline"><Plus />Add branch</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add branch</DialogTitle>
            <DialogDescription>The new branch will be available to all administrators. SM Branch and Gateway 1 remain built in.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={event => { event.preventDefault(); void addBranch(event.currentTarget) }}>
            <label className="grid gap-2 text-sm font-medium">Branch name
              <Input name="label" required maxLength={60} placeholder="Enter branch name" disabled={saving} />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
              <Button disabled={saving} type="submit">{saving ? "Adding..." : "Add branch"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {selected?.value.startsWith("branch-") && (
        <ConfirmAction
          key={selected.value}
          title="Delete branch?"
          description={`Deleting “${selected.label}” removes it for all administrators and deletes its reminder template. Only empty branches can be deleted. This cannot be undone.`}
          action="Delete branch"
          onConfirm={deleteBranch}
        >
          <Button type="button" variant="outline" className="text-destructive hover:text-destructive" disabled={saving}>
            <Trash2 />Delete branch
          </Button>
        </ConfirmAction>
      )}
    </div>
  )
}
