"use client"

import { useEffect, useMemo, useState } from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmAction } from "@/components/ui/confirm-action"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Search } from "lucide-react"
import { toast } from "sonner"

type User = { id: string; name: string; email: string; role: string | null; createdAt: string }
const roles = ["dentist", "admin"]
const roleLabels: Record<string, string> = { patient: "Patient", dentist: "Dentist", admin: "Admin" }
function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U"
}

export function AdminUsers() {
  const [currentUserId, setCurrentUserId] = useState<string>()
  const [users, setUsers] = useState<User[]>([])
  const [draftRoles, setDraftRoles] = useState<Record<string, string>>({})
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/admin/users")
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "Unable to load users")
        setUsers(result.users)
        setCurrentUserId(result.currentUserId)
        setDraftRoles(Object.fromEntries(result.users.map((user: User) => [user.id, user.role ?? ""])))
      })
      .catch(() => {
        setUsers([])
        setDraftRoles({})
      })
      .finally(() => setLoading(false))
  }, [])

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return users.filter((user) => {
      const role = user.role ?? "pending approval"
      const matchesSearch = !query || `${user.name} ${user.email} ${role}`.toLowerCase().includes(query)
      const matchesRole = roleFilter === "all" || (roleFilter === "pending" ? !user.role : user.role === roleFilter)
      return matchesSearch && matchesRole
    })
  }, [roleFilter, search, users])

  async function saveRole(user: User, role: string | null) {
    if (role !== null && !roles.includes(role)) return
    setSavingId(user.id)
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to update role")
      setUsers((current) => current.map((item) => item.id === user.id ? result.user : item))
      setDraftRoles((current) => ({ ...current, [user.id]: result.user.role ?? "" }))
      toast.success(role === null ? `Access removed for ${user.name}` : `${user.name}'s role is now ${roleLabels[role]}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update role")
    } finally {
      setSavingId(null)
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-16 items-center justify-between border-b px-4 md:px-7">
          <div className="flex items-center gap-3"><SidebarTrigger /><span className="text-sm text-muted-foreground">Administration</span></div>
          <NavUser />
        </header>
        <main className="mx-auto w-full max-w-7xl space-y-5 p-4 md:p-7">
          <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="mb-1 text-sm text-muted-foreground">Administration / Users</p>
              <h1 className="text-2xl font-semibold tracking-tight">User roles</h1>
              <p className="mt-1 text-sm text-muted-foreground">Change an account’s role and access.</p>
            </div>
            <p className="text-sm text-muted-foreground">{users.length} {users.length === 1 ? "account" : "accounts"}</p>
          </section>

          <Card className="gap-0 py-0">
            <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between md:px-5 md:py-4">
              <h2 className="font-medium">All users</h2>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative sm:w-64"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search users" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" className="pl-9" /></div>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger aria-label="Filter by role" className="sm:w-36"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">All accounts</SelectItem><SelectItem value="pending">Awaiting approval</SelectItem>{roles.map((role) => <SelectItem key={role} value={role}>{roleLabels[role]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <Table>
              <TableHeader><TableRow className="bg-muted/30 hover:bg-muted/30"><TableHead className="h-11 pl-5">Account</TableHead><TableHead className="h-11">Approval status / role</TableHead><TableHead className="h-11">Assign role</TableHead><TableHead className="h-11 pr-5 text-right"> </TableHead></TableRow></TableHeader>
              <TableBody>
                {loading ? <TableRow><TableCell colSpan={4} className="py-14 text-center text-muted-foreground">Loading accounts…</TableCell></TableRow>
                  : filteredUsers.length === 0 ? <TableRow><TableCell colSpan={4} className="py-14 text-center"><div className="font-medium">No matching accounts</div><p className="mt-1 text-sm text-muted-foreground">Try another search or role filter.</p></TableCell></TableRow>
                    : filteredUsers.map((user) => {
                      const currentRole = user.role ?? ""
                      const draftRole = draftRoles[user.id] ?? currentRole
                      const changed = draftRole !== currentRole
                      return <TableRow key={user.id} className={changed ? "bg-amber-50/50 dark:bg-amber-950/20" : ""}>
                        <TableCell className="py-2.5 pl-5"><div className="flex items-center gap-2.5"><Avatar className="size-9 rounded-lg"><AvatarFallback className="rounded-lg bg-muted text-xs font-semibold">{initials(user.name)}</AvatarFallback></Avatar><div className="min-w-0"><p className="truncate font-medium">{user.name}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p></div></div></TableCell>
                        <TableCell>{currentRole ? <Badge variant="secondary">{roleLabels[currentRole] ?? currentRole}</Badge> : <Badge variant="outline" className="border-amber-300 text-amber-800 dark:text-amber-300">Awaiting approval</Badge>}</TableCell>
                        <TableCell><Select value={draftRole} onValueChange={(value) => setDraftRoles((current) => ({ ...current, [user.id]: value }))}>
                          <SelectTrigger aria-label={`Assign role for ${user.name}`} className="w-40 bg-background"><SelectValue placeholder="Assign a role" /></SelectTrigger>
                          <SelectContent>{roles.map((role) => <SelectItem key={role} value={role}>{roleLabels[role]}</SelectItem>)}</SelectContent>
                        </Select></TableCell>
                        <TableCell className="pr-5 text-right">
                          {currentRole && user.id !== currentUserId && (
                            <ConfirmAction
                              title="Remove account access?"
                              description={`${user.name} (${user.email}) will be signed out on all devices. Their account will return to Awaiting approval, and their records will be kept.`}
                              action="Remove access"
                              onConfirm={() => saveRole(user, null)}
                            >
                              <Button type="button" size="sm" variant="ghost" className="mr-2 text-destructive hover:text-destructive"
                                disabled={savingId !== null}>Remove access</Button>
                            </ConfirmAction>
                          )}
                          <Button size="sm" disabled={!changed || !roles.includes(draftRole) || savingId !== null} onClick={() => saveRole(user, draftRole)}>
                            {savingId === user.id ? "Saving…" : currentRole ? "Save" : "Approve"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    })}
              </TableBody>
            </Table>
            <div className="flex flex-col gap-1.5 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between md:px-5">
              <span>Showing {filteredUsers.length} of {users.length} accounts</span>
              {roleFilter !== "all" && <button className="text-left font-medium text-primary hover:underline" onClick={() => setRoleFilter("all")}>Clear role filter</button>}
            </div>
          </Card>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
