"use client"

import { Minus, X } from "lucide-react"
import { useEffect, useState } from "react"

type TauriWindow = {
  minimize: () => Promise<void>
  close: () => Promise<void>
}

declare global {
  interface Window {
    __TAURI__?: {
      window?: {
        getCurrentWindow: () => TauriWindow
      }
    }
  }
}

export function DesktopWindowControls() {
  const [isDesktop, setIsDesktop] = useState(false)
  const [isHoveringTop, setIsHoveringTop] = useState(false)

  useEffect(() => {
    if (!window.__TAURI__?.window) return

    setIsDesktop(true)
    const handlePointerMove = (event: PointerEvent) => {
      setIsHoveringTop(event.clientY <= 48)
    }

    window.addEventListener("pointermove", handlePointerMove)
    return () => window.removeEventListener("pointermove", handlePointerMove)
  }, [])

  if (!isDesktop) return null

  const getCurrentWindow = () => window.__TAURI__?.window?.getCurrentWindow()

  return (
    <div
      className={`fixed right-3 top-3 z-[100] flex items-center gap-1 rounded-xl border border-white/10 bg-[#191a20]/90 p-1.5 shadow-xl backdrop-blur-md transition-all duration-150 ${
        isHoveringTop
          ? "translate-y-0 opacity-100"
          : "pointer-events-none -translate-y-2 opacity-0"
      }`}
    >
      <button
        type="button"
        aria-label="Minimize window"
        title="Minimize"
        onClick={() => void getCurrentWindow()?.minimize()}
        className="flex size-9 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Exit WhiteSmile"
        title="Exit"
        onClick={() => void getCurrentWindow()?.close()}
        className="flex size-9 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-red-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
