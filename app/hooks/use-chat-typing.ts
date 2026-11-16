"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export function useChatTyping(otherUserId: string | null) {
  const [isTyping, setIsTyping] = useState(false)
  const [remoteIsTyping, setRemoteIsTyping] = useState(false)
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stopTyping = useCallback(() => {
    if (stopTimer.current) clearTimeout(stopTimer.current)
    stopTimer.current = null
    setIsTyping(false)
  }, [])

  const notifyTyping = useCallback(() => {
    setIsTyping(true)
    if (stopTimer.current) clearTimeout(stopTimer.current)
    stopTimer.current = setTimeout(() => setIsTyping(false), 1600)
  }, [])

  useEffect(() => {
    setRemoteIsTyping(false)
    if (!otherUserId) return
    const publish = (typing: boolean) => fetch("/api/chat/typing", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ otherUserId, isTyping: typing }), keepalive: !typing,
    }).catch((error) => console.error("Unable to publish chat typing status", error))
    if (!isTyping) return
    void publish(true)
    const heartbeat = window.setInterval(() => void publish(true), 1000)
    return () => {
      window.clearInterval(heartbeat)
      void publish(false)
    }
  }, [isTyping, otherUserId])

  useEffect(() => {
    if (!otherUserId) return
    let stopped = false
    let inFlight = false
    const poll = async () => {
      if (stopped || inFlight) return
      inFlight = true
      try {
        const response = await fetch(`/api/chat/typing?otherUserId=${encodeURIComponent(otherUserId)}`, { cache: "no-store" })
        if (!response.ok) throw new Error(`Typing status request failed (${response.status})`)
        const data = await response.json()
        if (!stopped) setRemoteIsTyping(Boolean(data.isTyping))
      } catch (error) {
        if (!stopped) console.error("Unable to poll chat typing status", error)
      } finally { inFlight = false }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 800)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [otherUserId])

  useEffect(() => () => { if (stopTimer.current) clearTimeout(stopTimer.current) }, [])

  return { remoteIsTyping, notifyTyping, stopTyping }
}
