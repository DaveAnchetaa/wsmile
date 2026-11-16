"use client"

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react"
import { createPortal } from "react-dom"
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client"
import { Camera, CameraOff, Grip, Maximize, Maximize2, Mic, MicOff, Minimize, MonitorUp, Phone, PictureInPicture, X } from "lucide-react"

type Tile = { id: string; name: string; track?: Track; local?: boolean; screen?: boolean }

type CallPictureInPictureWindow = Window & { documentPictureInPicture?: { requestWindow(options?: { width?: number; height?: number }): Promise<Window>; window: Window | null } }

function VideoTile({
  tile,
  muted,
  className = "",
}: {
  tile: Tile
  muted?: boolean
  className?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = videoRef.current
    if (!element || !tile.track || tile.track.kind !== Track.Kind.Video) return
    tile.track.attach(element)
    return () => { tile.track?.detach(element) }
  }, [tile.track])

  return (
    <div className={`relative flex min-h-0 items-center justify-center overflow-hidden bg-[#202632] ${className}`}>
      {tile.track ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className={`size-full ${tile.screen ? "object-contain" : "object-cover"} ${tile.local && !tile.screen ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex size-full items-center justify-center bg-gradient-to-br from-[#344152] to-[#202632]">
          <div className="flex size-16 items-center justify-center rounded-full bg-white/10 text-xl font-semibold text-white">
            {tile.name.slice(0, 1).toUpperCase()}
          </div>
        </div>
      )}
    </div>
  )
}

export default function VideoCall({ patientId, dentistId }: { patientId: string; dentistId?: string }) {
  const [room, setRoom] = useState<Room | null>(null)
  const [tiles, setTiles] = useState<Tile[]>([])
  const [status, setStatus] = useState("Connecting to your appointment…")
  const [error, setError] = useState("")
  const [callPeerName, setCallPeerName] = useState("the other person")
  const callEndRecordedRef = useRef(false)
  const [micOn, setMicOn] = useState(true)
  const [cameraOn, setCameraOn] = useState(true)
  const [sharingScreen, setSharingScreen] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [pipPosition, setPipPosition] = useState<{ x: number; y: number } | null>(null)
  const [pipLarge, setPipLarge] = useState(false)
  const [callPipSupported, setCallPipSupported] = useState(false)
  const [callPipWindow, setCallPipWindow] = useState<Window | null>(null)
  const pipRef = useRef<HTMLDivElement>(null)
  const pipDragOffset = useRef<{ x: number; y: number } | null>(null)

  const recordCallEnded = useCallback(async (keepalive = false) => {
    if (callEndRecordedRef.current) return
    callEndRecordedRef.current = true
    try {
      const response = await fetch("/api/video/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId, ...(dentistId ? { dentistId } : {}) }),
        keepalive,
      })
      if (!response.ok) callEndRecordedRef.current = false
    } catch { callEndRecordedRef.current = false }
  }, [patientId, dentistId])

  useEffect(() => {
    let disposed = false
    let activeRoom: Room | null = null
    const syncTiles = (connected: Room) => {
      const local = connected.localParticipant
      const next: Tile[] = []
      const localScreen = local.getTrackPublication(Track.Source.ScreenShare)?.track
      const localVideo = localScreen ?? local.getTrackPublication(Track.Source.Camera)?.track
      next.push({ id: local.identity, name: local.name || "You", track: localVideo, local: true, screen: Boolean(localScreen) })
      setSharingScreen(Boolean(localScreen))
      for (const participant of connected.remoteParticipants.values()) {
        const screen = participant.getTrackPublication(Track.Source.ScreenShare)?.track
        const video = screen ?? participant.getTrackPublication(Track.Source.Camera)?.track
        next.push({ id: participant.identity, name: participant.name || "Guest", track: video, screen: Boolean(screen) })
      }
      setTiles(next)
    }
    async function connect() {
      try {
        const peerName = new URLSearchParams(window.location.search).get("name")?.trim() || "the other person"
        setCallPeerName(peerName)
        const response = await fetch("/api/video/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId, ...(dentistId ? { dentistId } : {}) }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? "Unable to start video call.")
        if (disposed) return
        activeRoom = new Room({ adaptiveStream: true, dynacast: true })
        const update = () => activeRoom && syncTiles(activeRoom)
        activeRoom.on(RoomEvent.TrackSubscribed, update)
        activeRoom.on(RoomEvent.TrackUnsubscribed, update)
        activeRoom.on(RoomEvent.TrackPublished, update)
        activeRoom.on(RoomEvent.TrackUnpublished, update)
        activeRoom.on(RoomEvent.ParticipantConnected, () => { setStatus("Connected"); update() })
        activeRoom.on(RoomEvent.ParticipantDisconnected, () => {
          update()
          if (activeRoom?.remoteParticipants.size === 0) {
            void recordCallEnded()
            setStatus("Call ended")
            setRoom(null)
            setTiles([])
            setError("")
            void activeRoom?.disconnect()
          }
        })
        activeRoom.on(RoomEvent.LocalTrackPublished, update)
        activeRoom.on(RoomEvent.LocalTrackUnpublished, update)
        activeRoom.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => setStatus(state === ConnectionState.Connected ? (activeRoom?.remoteParticipants.size ? "Connected" : `Waiting for ${peerName} to join`) : "Reconnecting…"))
        activeRoom.on(RoomEvent.Disconnected, () => { setStatus("Call ended"); setRoom(null) })
        await activeRoom.connect(data.url, data.token)
        if (disposed) { await activeRoom.disconnect(); return }
        setRoom(activeRoom)
        setStatus(activeRoom.remoteParticipants.size ? "Connected" : `Waiting for ${peerName} to join`)
        const mediaResults = await Promise.allSettled([
          activeRoom.localParticipant.setMicrophoneEnabled(true),
          activeRoom.localParticipant.setCameraEnabled(true),
        ])
        if (mediaResults.some((result) => result.status === "rejected")) {
          setError("The call connected, but a camera or microphone could not start. Check browser permissions and use the controls to retry.")
          setMicOn(mediaResults[0].status === "fulfilled")
          setCameraOn(mediaResults[1].status === "fulfilled")
        }
        update()
      } catch (callError) {
        if (!disposed) { setError(callError instanceof Error ? callError.message : "Unable to connect to the call."); setStatus("Not connected") }
      }
    }
    void connect()
    return () => {
      disposed = true
      void activeRoom?.disconnect()
    }
  }, [patientId, dentistId, recordCallEnded])

  useEffect(() => {
    const handlePageHide = () => { void recordCallEnded(true) }
    window.addEventListener("pagehide", handlePageHide)
    return () => window.removeEventListener("pagehide", handlePageHide)
  }, [recordCallEnded])

  useEffect(() => {
    if (!room) return
    const interval = window.setInterval(() => setElapsed((time) => time + 1), 1000)
    return () => window.clearInterval(interval)
  }, [room])

  useEffect(() => {
    const handleChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener("fullscreenchange", handleChange)
    return () => document.removeEventListener("fullscreenchange", handleChange)
  }, [])

  useEffect(() => {
    setCallPipSupported(Boolean((window as CallPictureInPictureWindow).documentPictureInPicture))
  }, [])

  useEffect(() => {
    if (!callPipWindow) return
    const head = callPipWindow.document.head
    const viewport = callPipWindow.document.createElement("meta")
    viewport.name = "viewport"
    viewport.content = "width=device-width, initial-scale=1"
    head.appendChild(viewport)
    callPipWindow.document.title = "Dental call"
    callPipWindow.document.body.style.cssText = "margin:0;background:#11151c;color:white;overflow:hidden"
    document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((styleNode) => {
      head.appendChild(styleNode.cloneNode(true))
    })
    const onPageHide = () => setCallPipWindow(null)
    callPipWindow.addEventListener("pagehide", onPageHide)
    return () => {
      callPipWindow.removeEventListener("pagehide", onPageHide)
      callPipWindow.close()
    }
  }, [callPipWindow])

  async function toggleMic() {
    if (!room) return
    const enabled = !micOn
    try {
      await room.localParticipant.setMicrophoneEnabled(enabled)
      setMicOn(enabled)
      setError("")
    } catch (mediaError) {
      setError(mediaError instanceof Error ? mediaError.message : "Unable to change microphone settings.")
    }
  }
  async function toggleCamera() {
    if (!room) return
    const enabled = !cameraOn
    try {
      await room.localParticipant.setCameraEnabled(enabled)
      setCameraOn(enabled)
      setTiles((current) => current.map((tile) => tile.local ? { ...tile, track: room.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track ?? (enabled ? room.localParticipant.getTrackPublication(Track.Source.Camera)?.track : undefined) } : tile))
      setError("")
    } catch (mediaError) {
      setError(mediaError instanceof Error ? mediaError.message : "Unable to change camera settings.")
    }
  }
  async function toggleScreenShare() {
    if (!room) return
    try {
      await room.localParticipant.setScreenShareEnabled(!sharingScreen)
      setSharingScreen(!sharingScreen)
    } catch (shareError) {
      setError(shareError instanceof Error ? shareError.message : "Unable to share your screen.")
    }
  }
  async function leaveCall() {
    void recordCallEnded()
    await room?.disconnect()
    setRoom(null)
    setStatus("Call ended")
    setTiles([])
  }
  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
    } else {
      await document.documentElement.requestFullscreen()
    }
  }
  async function toggleCallPip() {
    if (callPipWindow) {
      callPipWindow.close()
      setCallPipWindow(null)
      return
    }
    const pipApi = (window as CallPictureInPictureWindow).documentPictureInPicture
    if (!pipApi) return
    try {
      setCallPipWindow(await pipApi.requestWindow({ width: 480, height: 320 }))
    } catch (pipError) {
      setError(pipError instanceof Error ? pipError.message : "Unable to open the floating call window.")
    }
  }
  function startPipDrag(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return
    const pip = pipRef.current
    if (!pip) return
    const bounds = pip.getBoundingClientRect()
    pipDragOffset.current = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function movePip(event: PointerEvent<HTMLDivElement>) {
    if (!pipDragOffset.current || !pipRef.current) return
    const parent = pipRef.current.parentElement?.getBoundingClientRect()
    if (!parent) return
    const { width, height } = pipRef.current.getBoundingClientRect()
    const x = Math.max(8, Math.min(event.clientX - parent.left - pipDragOffset.current.x, parent.width - width - 8))
    const y = Math.max(8, Math.min(event.clientY - parent.top - pipDragOffset.current.y, parent.height - height - 90))
    setPipPosition({ x, y })
  }
  function stopPipDrag() {
    pipDragOffset.current = null
  }

  const time = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`

  const remoteTile = tiles.find((t) => !t.local)
  const localTile = tiles.find((t) => t.local)
  const mainTile = remoteTile ?? localTile

  const callEnded = status === "Call ended"

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#11151c] text-white">
      {error ? (
        <div role="alert" className="absolute left-4 right-4 top-4 z-30 mx-auto flex max-w-2xl items-start gap-3 rounded-xl border border-red-400/30 bg-[#251b20]/95 px-4 py-3 text-sm text-red-100 shadow-xl">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss call message" className="rounded p-1 text-red-100/70 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
        </div>
      ) : null}

      {/* Main video fills the screen */}
      <div className="absolute inset-0">
        {callEnded ? (
          <div className="flex size-full flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-white/10"><Phone className="size-7 rotate-[135deg] text-white/70" /></div>
            <h1 className="text-2xl font-semibold">Call ended</h1>
            <p className="max-w-sm text-sm text-white/60">Your call with {callPeerName} has ended.</p>
            <a href={dentistId ? "/patient/chat" : "/dentist/chat"} className="mt-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-900 transition hover:bg-gray-200">Back to chat</a>
          </div>
        ) : mainTile ? (
          <VideoTile tile={mainTile} muted={mainTile.local} className="size-full" />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-white/60">
            {status === "Not connected" ? <div className="text-center"><p>Could not join the call</p><p className="mt-1 text-xs text-white/50">{callPeerName}</p></div> : status}
          </div>
        )}
      </div>

      {/* Name + timer overlay, top-left */}
      {mainTile && (
        <div className="absolute left-4 top-4 z-10 rounded-lg bg-black/40 px-3 py-2">
          <p className="text-sm font-semibold leading-tight">{mainTile.name}{mainTile.local ? " (You)" : ""}{mainTile.screen ? " · Screen" : ""}</p>
          <p className="text-xs text-white/70 leading-tight">{room ? `${status} · ${time}` : status}</p>
        </div>
      )}

      {/* Picture-in-picture local video, bottom-right */}
      {remoteTile && localTile && (
        <div
          ref={pipRef}
          style={pipPosition ? { left: pipPosition.x, top: pipPosition.y, right: "auto", bottom: "auto" } : undefined}
          className={`absolute z-10 aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-white/15 shadow-2xl transition-[width] ${pipPosition ? "" : "bottom-24 right-4"} ${pipLarge ? "w-64 sm:w-80" : "w-36 sm:w-48"}`}
        >
          <VideoTile tile={localTile} muted className="size-full" />
          <div
            onPointerDown={startPipDrag}
            onPointerMove={movePip}
            onPointerUp={stopPipDrag}
            onPointerCancel={stopPipDrag}
            className="absolute inset-x-0 top-0 flex h-10 cursor-grab touch-none items-center justify-between bg-gradient-to-b from-black/65 to-transparent px-2 active:cursor-grabbing"
          >
            <span className="flex items-center gap-1.5 text-xs font-medium text-white"><Grip className="size-4" /> You</span>
            <button
              type="button"
              onClick={() => setPipLarge((large) => !large)}
              aria-label={pipLarge ? "Make self-view smaller" : "Make self-view larger"}
              title={pipLarge ? "Make smaller" : "Make larger"}
              className="flex size-7 items-center justify-center rounded-md bg-black/30 text-white hover:bg-black/60"
            ><Maximize2 className="size-3.5" /></button>
          </div>
        </div>
      )}

      {/* Floating control pill, bottom-center */}
      {!callEnded ? <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/50 backdrop-blur px-3 py-2">
        <button
          type="button"
          onClick={() => void leaveCall()}
          disabled={!room}
          aria-label="Leave call"
          className="flex size-11 items-center justify-center rounded-full bg-red-600 transition hover:bg-red-700 disabled:opacity-40"
        >
          <Phone className="size-4 rotate-[135deg]" />
        </button>
        <button
          type="button"
          onClick={() => void toggleCamera()}
          disabled={!room}
          aria-label={cameraOn ? "Turn off camera" : "Turn on camera"}
          className={`flex size-11 items-center justify-center rounded-full transition disabled:opacity-40 ${cameraOn ? "bg-white/90 text-gray-900 hover:bg-white" : "bg-white/20 text-white"}`}
        >
          {cameraOn ? <Camera className="size-4" /> : <CameraOff className="size-4" />}
        </button>
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={!room}
          aria-label={micOn ? "Mute microphone" : "Turn on microphone"}
          className={`flex size-11 items-center justify-center rounded-full transition disabled:opacity-40 ${micOn ? "bg-white/90 text-gray-900 hover:bg-white" : "bg-white/20 text-white"}`}
        >
          {micOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}
        </button>
        <button
          type="button"
          onClick={() => void toggleScreenShare()}
          disabled={!room}
          aria-label={sharingScreen ? "Stop sharing screen" : "Share screen"}
          title={sharingScreen ? "Stop sharing screen" : "Share screen"}
          className={`flex size-11 items-center justify-center rounded-full transition disabled:opacity-40 ${sharingScreen ? "bg-sky-600 text-white hover:bg-sky-700" : "bg-white/90 text-gray-900 hover:bg-white"}`}
        >
          <MonitorUp className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          className="flex size-11 items-center justify-center rounded-full bg-white/90 text-gray-900 transition hover:bg-white"
        >
          {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </button>
        {callPipSupported ? (
          <button
            type="button"
            onClick={() => void toggleCallPip()}
            aria-label={callPipWindow ? "Close floating call window" : "Show the whole call in a floating window"}
            title={callPipWindow ? "Close floating call window" : "Keep all participants and shared content visible"}
            className={`flex size-11 items-center justify-center rounded-full transition ${callPipWindow ? "bg-sky-600 text-white hover:bg-sky-700" : "bg-white/90 text-gray-900 hover:bg-white"}`}
          >
            <PictureInPicture className="size-4" />
          </button>
        ) : null}
      </div> : null}
      {callPipWindow ? createPortal(
        <div className="flex h-screen flex-col bg-[#11151c] text-white">
          <header className="flex h-10 shrink-0 items-center justify-between border-b border-white/10 px-3">
            <span className="truncate text-xs font-semibold">Dental visit · {status}{room ? ` · ${time}` : ""}</span>
            <button type="button" onClick={() => { callPipWindow.close(); setCallPipWindow(null) }} aria-label="Close mini-player" className="rounded px-2 py-1 text-xs text-white/70 hover:bg-white/10">Close</button>
          </header>
          <div className={`grid min-h-0 flex-1 gap-1.5 p-1.5 ${tiles.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
            {tiles.map((tile) => (
              <div key={`pip-${tile.id}`} className="relative min-h-0 overflow-hidden rounded-lg bg-[#202632]">
                <VideoTile tile={tile} muted={tile.local} className="size-full" />
                <span className="absolute bottom-1.5 left-1.5 rounded bg-black/55 px-2 py-1 text-[10px] text-white">{tile.name}{tile.local ? " (You)" : ""}{tile.screen ? " · Screen" : ""}</span>
              </div>
            ))}
            {!tiles.length ? <div className="flex items-center justify-center text-xs text-white/60">{status}</div> : null}
          </div>
          <footer className="flex h-12 shrink-0 items-center justify-center gap-2 border-t border-white/10">
            <button type="button" onClick={() => void toggleMic()} aria-label={micOn ? "Mute microphone" : "Turn on microphone"} className={`rounded-full px-3 py-1.5 text-xs ${micOn ? "bg-white/10" : "bg-red-600"}`}>{micOn ? "Mute" : "Unmute"}</button>
            <button type="button" onClick={() => void toggleCamera()} aria-label={cameraOn ? "Turn off camera" : "Turn on camera"} className={`rounded-full px-3 py-1.5 text-xs ${cameraOn ? "bg-white/10" : "bg-red-600"}`}>{cameraOn ? "Camera off" : "Camera on"}</button>
            <button type="button" onClick={() => void toggleScreenShare()} aria-label={sharingScreen ? "Stop sharing screen" : "Share screen"} className={`rounded-full px-3 py-1.5 text-xs ${sharingScreen ? "bg-sky-600" : "bg-white/10"}`}>{sharingScreen ? "Stop share" : "Share"}</button>
            <button type="button" onClick={() => void leaveCall()} aria-label="Leave call" className="rounded-full bg-red-600 px-3 py-1.5 text-xs">Leave</button>
          </footer>
        </div>,
        callPipWindow.document.body,
      ) : null}
    </main>
  )
}
