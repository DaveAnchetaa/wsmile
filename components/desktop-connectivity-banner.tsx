"use client"

import { Wifi, WifiOff } from "lucide-react"
import { useEffect, useRef, useState } from "react"

export function DesktopConnectivityBanner() {
  const [isOffline, setIsOffline] = useState<boolean | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const previousOffline = useRef<boolean | null>(null)
  const onlineHideTimer = useRef<number | null>(null)

  useEffect(() => {
    let isMounted = true
    let checkInProgress = false

    const updateStatus = (offline: boolean) => {
      const wasOffline = previousOffline.current
      previousOffline.current = offline
      setIsOffline(offline)

      if (offline) {
        if (onlineHideTimer.current !== null) {
          window.clearTimeout(onlineHideTimer.current)
          onlineHideTimer.current = null
        }
        setIsVisible(true)
        return
      }

      if (wasOffline !== false) {
        if (onlineHideTimer.current !== null) window.clearTimeout(onlineHideTimer.current)
        setIsVisible(true)
        onlineHideTimer.current = window.setTimeout(() => {
          setIsVisible(false)
          onlineHideTimer.current = null
        }, 3_000)
      }
    }

    const checkInternet = async () => {
      if (checkInProgress) return
      if (!navigator.onLine) {
        updateStatus(true)
        return
      }

      checkInProgress = true
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 2000)

      try {
        await fetch("https://connectivitycheck.gstatic.com/generate_204", {
          cache: "no-store",
          mode: "no-cors",
          signal: controller.signal,
        })
        if (isMounted) updateStatus(false)
      } catch {
        if (isMounted) updateStatus(true)
      } finally {
        window.clearTimeout(timeout)
        checkInProgress = false
      }
    }

    const handleOffline = () => updateStatus(true)
    const handleOnline = () => void checkInternet()

    void checkInternet()
    const interval = window.setInterval(() => void checkInternet(), 3_000)
    window.addEventListener("offline", handleOffline)
    window.addEventListener("online", handleOnline)

    return () => {
      isMounted = false
      window.clearInterval(interval)
      if (onlineHideTimer.current !== null) window.clearTimeout(onlineHideTimer.current)
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("online", handleOnline)
    }
  }, [])

  if (isOffline === null || !isVisible) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex h-9 w-full flex-none items-center justify-center gap-2 border-b px-4 text-sm font-medium ${
        isOffline
          ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
          : "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"
      }`}
    >
      {isOffline ? (
        <>
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          <span>Offline mode. Changes may not sync.</span>
        </>
      ) : (
        <>
          <Wifi className="size-4 shrink-0" aria-hidden="true" />
          <span>Online</span>
        </>
      )}
    </div>
  )
}
