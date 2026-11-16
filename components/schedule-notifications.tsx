"use client"

import { useCallback, useEffect, useState } from "react"
import { Bell, CalendarDays, Clock } from "lucide-react"
import { format } from "date-fns"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type AppNotification = {
  id: string
  title: string
  message: string
  appointment_date: string
  scheduled_for: string
  created_at: string
  read_at: string | null
}

export function ScheduleNotificationBell() {
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const unreadCount = notifications.filter((notification) => !notification.read_at).length

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to load notifications")
      setNotifications(data.notifications ?? [])
      setError("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load notifications")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const interval = window.setInterval(() => void refresh(), 30_000)
    return () => window.clearInterval(interval)
  }, [refresh])

  async function markAllRead() {
    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      setError(data.error ?? "Unable to update notifications")
      return
    }
    setNotifications((current) => current.map((notification) => ({ ...notification, read_at: notification.read_at ?? new Date().toISOString() })))
  }

  return <>
    <Button type="button" variant="ghost" size="icon" aria-label={`View notifications${unreadCount ? ` (${unreadCount} unread)` : ""}`} className="relative text-gray-600" onClick={() => { setOpen(true); void refresh() }}>
      <Bell className="size-5" />
      {unreadCount ? <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-semibold text-white">{unreadCount > 9 ? "9+" : unreadCount}</span> : null}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle>Notifications</DialogTitle>
              <DialogDescription>Appointment reminders are created automatically for the day before each visit.</DialogDescription>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={!unreadCount} onClick={() => void markAllRead()}>Mark all read</Button>
          </div>
        </DialogHeader>
        {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        {loading ? <p className="py-8 text-center text-sm text-gray-500">Loading notifications...</p> : notifications.length ? <div className="space-y-3">
          {notifications.map((notification) => <article key={notification.id} className={`flex gap-3 rounded-xl border p-4 ${notification.read_at ? "border-gray-200 bg-white" : "border-red-200 bg-red-50/40"}`}>
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${notification.read_at ? "bg-gray-100 text-gray-500" : "bg-red-100 text-red-600"}`}><Bell className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold text-gray-900">{notification.title}</h3>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-600">{format(new Date(notification.scheduled_for), "MMM d, yyyy")}</span>
              </div>
              <p className="mt-1 text-sm capitalize text-gray-600">{notification.message}</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-500">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" />Appointment: {format(new Date(notification.appointment_date), "EEE, MMM d, yyyy")}</span>
                <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" />{format(new Date(notification.appointment_date), "h:mm a")}</span>
              </div>
            </div>
          </article>)}
        </div> : <div className="rounded-xl border border-dashed border-gray-300 px-5 py-12 text-center"><Bell className="mx-auto size-8 text-gray-300" /><p className="mt-3 font-medium text-gray-900">No notifications yet</p><p className="mt-1 text-sm text-gray-500">Appointment reminders will appear here the day before a visit.</p></div>}
      </DialogContent>
    </Dialog>
  </>
}
