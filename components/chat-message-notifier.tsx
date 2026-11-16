"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { ArrowUpRight, MessageCircle, X } from "lucide-react"
import { toast } from "sonner"

type ChatContact = { id: string; name: string; conversationId: string | null }
type IncomingMessage = { id: string; from: "patient" | "doctor"; text: string; isVideoCall?: boolean; isVideoCallEnded?: boolean; changed?: boolean; hasAttachment?: boolean }
export function ChatMessageNotifier({ role }: { role: "patient" | "dentist" }) {
  const router = useRouter()

  useEffect(() => {
    let disposed = false
    const sources = new Map<string, EventSource>()
    const seen = new Set<string>()
    const callAlerts = new Map<string, { toastId: string | number; interval: number }>()
    let audioContext: AudioContext | null = null
    const getAudioContext = () => {
      if (!audioContext) audioContext = new window.AudioContext()
      return audioContext
    }
    const unlockAudio = () => {
      const context = getAudioContext()
      if (context.state === "suspended") void context.resume().catch(() => {})
    }
    const playTone = (frequency: number, startAfter = 0, duration = 0.22, type: OscillatorType = "triangle") => {
      try {
        const context = getAudioContext()
        if (context.state !== "running") void context.resume().catch(() => {})
        const start = context.currentTime + startAfter
        const playLayer = (pitch: number, volume: number, waveform: OscillatorType) => {
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          oscillator.type = waveform
          oscillator.frequency.setValueAtTime(pitch, start)
          gain.gain.setValueAtTime(0.0001, start)
          gain.gain.exponentialRampToValueAtTime(volume, start + 0.018)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
          oscillator.connect(gain)
          gain.connect(context.destination)
          oscillator.start(start)
          oscillator.stop(start + duration)
        }
        playLayer(frequency, 0.11, type)
        playLayer(frequency * 2, 0.025, "sine")
      } catch { /* Sound is optional when audio is unavailable or blocked. */ }
    }
    const playMessageSound = () => {
      playTone(880, 0, 0.13)
      playTone(1175, 0.09, 0.24)
    }
    const playCallSound = () => {
      playTone(740, 0, 0.24)
      playTone(988, 0.2, 0.24)
      playTone(740, 0.56, 0.24)
      playTone(988, 0.76, 0.38)
    }
    const stopCallSound = (interval: number) => window.clearInterval(interval)
    const chatPath = `/${role}/chat`
    document.addEventListener("pointerdown", unlockAudio)
    document.addEventListener("keydown", unlockAudio)

    const syncConversations = async () => {
      try {
        const response = await fetch(`/api/${role}/chat`, { cache: "no-store" })
        if (!response.ok) return
        const data = await response.json()
        const contacts = (role === "patient" ? data.dentists : data.patients) as ChatContact[]
        if (disposed) return
        for (const contact of contacts) {
          if (!contact.conversationId || sources.has(contact.id)) continue
          const source = new EventSource(`/api/${role}/chat/${encodeURIComponent(contact.id)}/events`)
          sources.set(contact.id, source)
          source.addEventListener("message", (event) => {
            if (disposed) return
            try {
              const message = JSON.parse((event as MessageEvent<string>).data) as IncomingMessage
              if (message.isVideoCallEnded && message.id) {
                const alert = callAlerts.get(message.id)
                if (alert) {
                  stopCallSound(alert.interval)
                  toast.dismiss(alert.toastId)
                  callAlerts.delete(message.id)
                }
                return
              }
              if (message.changed) return
              const incomingFrom = role === "patient" ? "doctor" : "patient"
              if (!message.id || message.from !== incomingFrom || seen.has(message.id)) return
              seen.add(message.id)
              const isCall = Boolean(message.isVideoCall)
              const text = isCall ? `${contact.name} is calling you` : message.text || (message.hasAttachment ? "Sent an image" : "New message")
              if (isCall) playCallSound()
              else playMessageSound()
              if (!isCall && window.location.pathname.startsWith(chatPath)) return
              const callRing = isCall ? window.setInterval(playCallSound, 3200) : null
              const initials = contact.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()
              const destination = isCall ? `/${role}/call/${encodeURIComponent(contact.id)}?name=${encodeURIComponent(contact.name)}` : chatPath
              const toastId = toast.custom((id) => (
                <div className="w-[min(420px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_60px_-18px_rgba(15,23,42,0.35)] ring-1 ring-black/[0.03]">
                  <div className="flex items-center gap-3 px-4 pb-3 pt-4">
                    <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-100 to-red-200 text-sm font-semibold text-red-800 ring-1 ring-red-200/70">
                      {initials || <MessageCircle className="size-5" />}
                      <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-950">{contact.name}</p>
                        <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700">{isCall ? "Incoming call" : "New message"}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{role === "patient" ? "Your dentist" : "Your patient"} · just now</p>
                    </div>
                    <button type="button" aria-label="Dismiss notification" onClick={() => toast.dismiss(id)} className="-mr-1 -mt-2 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="mx-4 rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-100">
                    <p className="line-clamp-2 break-words text-sm leading-5 text-slate-700">{text}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="flex items-center gap-1.5 text-xs text-slate-500"><MessageCircle className="size-3.5 text-red-500" />WhiteSmile chat</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (callRing !== null) stopCallSound(callRing)
                        toast.dismiss(id)
                        if (isCall) window.open(destination, "DentalVideoCall", "popup,width=1100,height=760,resizable=yes,scrollbars=yes")
                        else router.push(destination)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                    >{isCall ? "Join call" : "Open chat"}<ArrowUpRight className="size-3.5" /></button>
                  </div>
                </div>
              ), {
                duration: isCall ? 30000 : 6500,
                ...(callRing !== null ? {
                  onDismiss: () => { stopCallSound(callRing); callAlerts.delete(message.id) },
                  onAutoClose: () => { stopCallSound(callRing); callAlerts.delete(message.id) },
                } : {}),
              })
              if (isCall && callRing !== null) callAlerts.set(message.id, { toastId, interval: callRing })
            } catch (error) {
              console.error("Unable to read chat notification event", error)
            }
          })
        }
      } catch (error) {
        console.error("Unable to sync chat notification subscriptions", error)
      }
    }

    void syncConversations()
    const interval = window.setInterval(() => void syncConversations(), 10000)

    return () => {
      disposed = true
      window.clearInterval(interval)
      document.removeEventListener("pointerdown", unlockAudio)
      document.removeEventListener("keydown", unlockAudio)
      sources.forEach((source) => source.close())
      callAlerts.forEach((alert) => { stopCallSound(alert.interval); toast.dismiss(alert.toastId) })
      callAlerts.clear()
      if (audioContext) void audioContext.close().catch(() => {})
    }
  }, [role, router])

  return null
}
