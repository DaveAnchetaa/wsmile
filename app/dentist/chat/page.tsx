"use client"

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { format } from "date-fns"
import { Search, Video, MoreHorizontal, Plus, Smile, Send, X, Images, ChevronUp, ChevronDown, Pencil, Trash2, Ellipsis, Check, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { AppNavbar } from "@/components/nav-menu"
import { ChatMessage, useChatStore } from "@/app/state/use-chat-store"
import { ChatCallBubble } from "@/components/chat-call-bubble"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Message, MessageContent, MessageFooter, MessageGroup } from "@/components/ui/message"
import { Bubble, BubbleContent, BubbleReactions } from "@/components/ui/bubble"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Marker, MarkerContent } from "@/components/ui/marker"
import { useChatTyping } from "@/app/hooks/use-chat-typing"
import { CONSENT_FORM_MESSAGE_CONTENT, VIDEO_CALL_MESSAGE_CONTENT } from "@/lib/chat-message"

type ChatPatient = {
  id: string
  name: string
  email: string
  image: string | null
  role?: "dentist" | "admin"
  status: string
  latestAppointment: string | null
  conversationId: string | null
  lastMessage: string
  lastMessageAt: string | null
  lastMessageFromDoctor: boolean
  lastMessageSenderName?: string | null
}

type ChatPageProps = {
  mode?: "dentist" | "admin"
  adminId?: string
  adminName?: string
}

const EMPTY_MESSAGES: ChatMessage[] = []
const DENTIST_ACTIVE_CHAT_STORAGE_KEY = "whitesmile:dentist:active-chat"
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"]
const CHAT_EMOJIS = ["😀", "😂", "😊", "😍", "🥰", "👍", "❤️", "🎉", "🙏", "🦷", "✨", "😢", "😮", "👏", "😁", "🤗"]
const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🎉"]

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()
}

function PatientAvatar({ name, image, className = "" }: { name: string; image: string | null; className?: string }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showImage = Boolean(image) && !imageFailed

  return (
    <span className={cn("relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-gray-700", className)}>
      {showImage ? <img src={image!} alt={name} className="absolute inset-0 size-full object-cover" onError={() => setImageFailed(true)} /> : null}
      {!showImage ? <span aria-hidden="true">{initials(name)}</span> : null}
    </span>
  )
}

function messageTime(value: string | null) {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : format(date, "h:mm a")
}

export default function ChatPage({ mode = "dentist", adminId = "", adminName = "Admin" }: ChatPageProps) {
  const isAdmin = mode === "admin"
  const chatApiPath = isAdmin ? "/api/admin/chat" : "/api/dentist/chat"
  const activeChatStorageKey = isAdmin ? "whitesmile:admin:active-chat" : DENTIST_ACTIVE_CHAT_STORAGE_KEY
  const [chatSearch, setChatSearch] = useState("")
  const [chats, setChats] = useState<ChatPatient[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null)
  const { remoteIsTyping, notifyTyping, stopTyping } = useChatTyping(activeChatId)
  const messages = useChatStore((state) => state.messagesByPatient[activeChatId ?? ""] ?? EMPTY_MESSAGES)
  const setChatMessages = useChatStore((state) => state.setMessages)
  const addOptimisticMessage = useChatStore((state) => state.addOptimisticMessage)
  const addServerMessage = useChatStore((state) => state.addServerMessage)
  const confirmMessage = useChatStore((state) => state.confirmMessage)
  const markMessageFailed = useChatStore((state) => state.markMessageFailed)
  const retryMessage = useChatStore((state) => state.retryMessage)
  const [draft, setDraft] = useState("")
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false)
  const [loadingChats, setLoadingChats] = useState(true)
  const [chatsLoaded, setChatsLoaded] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [error, setError] = useState("")
  const [selectedAttachment, setSelectedAttachment] = useState<{ file: File; preview: string } | null>(null)
  const [messageSearchOpen, setMessageSearchOpen] = useState(false)
  const [messageSearch, setMessageSearch] = useState("")
  const [searchResultIndex, setSearchResultIndex] = useState(0)
  const [imagesOpen, setImagesOpen] = useState(false)
  const [recordingCall, setRecordingCall] = useState(false)
  const messageElements = useRef(new Map<string, HTMLDivElement>())
  const attachmentInputRef = useRef<HTMLInputElement>(null)
  const messageInputRef = useRef<HTMLTextAreaElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const reactionRequests = useRef(new Set<string>())

  const loadChats = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(chatApiPath, { signal, cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to load chats")
      const nextChats: ChatPatient[] = data.patients ?? []
      setChats(nextChats)
      setChatsLoaded(true)
      let savedChatId: string | null = null
      try { savedChatId = window.localStorage.getItem(activeChatStorageKey) } catch { /* Storage can be unavailable in private browsing. */ }
      setActiveChatId((current) => current && nextChats.some((patient) => patient.id === current)
        ? current
        : savedChatId && nextChats.some((patient) => patient.id === savedChatId)
          ? savedChatId
          : nextChats[0]?.id ?? null)
      setError("")
    } catch (loadError) {
      if (signal?.aborted) return
      setError(loadError instanceof Error ? loadError.message : "Unable to load chats")
    } finally {
      if (!signal?.aborted) setLoadingChats(false)
    }
  }, [activeChatStorageKey, chatApiPath])

  const activeConversationId = chats.find((chat) => chat.id === activeChatId)?.conversationId ?? null
  const isAdminGroup = chats.some((chat) => chat.id === activeChatId && chat.role === "admin")

  useEffect(() => {
    const controller = new AbortController()
    void loadChats(controller.signal)
    return () => controller.abort()
  }, [loadChats])

  useEffect(() => {
    if (loadingChats || !chatsLoaded) return
    try {
      if (activeChatId) window.localStorage.setItem(activeChatStorageKey, activeChatId)
      else window.localStorage.removeItem(activeChatStorageKey)
    } catch { /* Storage is only a convenience; chat remains usable without it. */ }
  }, [activeChatId, activeChatStorageKey, chatsLoaded, loadingChats])

  useEffect(() => {
    if (!activeChatId) {
      setLoadingMessages(false)
      return
    }

    const patientId = activeChatId
    let stopped = false
    let requestInFlight = false
    let refreshAgain = false
    const url = `${chatApiPath}/${encodeURIComponent(patientId)}/messages`

    async function refreshMessages(initial = false) {
      if (stopped) return
      if (requestInFlight) {
        refreshAgain = true
        return
      }
      requestInFlight = true
      if (initial) setLoadingMessages(true)
      try {
        const response = await fetch(url, { cache: "no-store" })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? "Unable to load messages")
        if (!stopped) setChatMessages(patientId, data.messages ?? [])
      } catch (loadError) {
        if (!stopped) setError(loadError instanceof Error ? loadError.message : "Unable to load messages")
      } finally {
        requestInFlight = false
        if (initial && !stopped) setLoadingMessages(false)
        if (refreshAgain && !stopped) {
          refreshAgain = false
          void refreshMessages()
        }
      }
    }

    void refreshMessages(true)
    const live = activeConversationId ? new EventSource(`${chatApiPath}/${encodeURIComponent(patientId)}/events`) : null
    live?.addEventListener("message", (rawEvent) => {
      try {
        const event = rawEvent as MessageEvent<string>
        const message = JSON.parse(event.data) as ChatMessage & { changed?: boolean }
        const matchingOptimistic = message.from === "doctor" && message.clientMessageId
          ? useChatStore.getState().messagesByPatient[patientId]?.some((localMessage) =>
            localMessage.delivery === "sending" && localMessage.clientMessageId === message.clientMessageId
          )
          : false
        if (matchingOptimistic) return
        if (message.id && (message.hasAttachment || message.changed || isAdminGroup)) {
          void refreshMessages()
        } else if (message.id) {
          addServerMessage(patientId, message)
        }
      } catch (liveError) {
        console.error("Unable to read live chat event", liveError)
      }
    })
    live?.addEventListener("reaction", (rawEvent) => {
      try {
        const event = rawEvent as MessageEvent<string>
        const update = JSON.parse(event.data) as { id: string; reactions: NonNullable<ChatMessage["reactions"]> }
        useChatStore.setState((state) => ({
          messagesByPatient: {
            ...state.messagesByPatient,
            [patientId]: (state.messagesByPatient[patientId] ?? []).map((message) => message.id === update.id ? { ...message, reactions: update.reactions } : message),
          },
        }))
      } catch (liveError) {
        console.error("Unable to read live chat reaction", liveError)
      }
    })
    live?.addEventListener("ready", () => { void refreshMessages() })
    live?.addEventListener("unavailable", () => {
      live.close()
      void refreshMessages()
    })
    if (live) live.onerror = () => { void refreshMessages() }
    const interval = window.setInterval(() => { void refreshMessages() }, 30000)
    return () => {
      stopped = true
      live?.close()
      window.clearInterval(interval)
    }
  }, [activeChatId, activeConversationId, addServerMessage, chatApiPath, isAdmin, isAdminGroup, setChatMessages])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages.length, remoteIsTyping])


  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null
  const activeChatLabel = activeChat?.name ?? ""
  const sharedImages = useMemo(() => messages.filter((message) => message.imageUrl && !message.isDeleted), [messages])
  const searchMatches = useMemo(() => {
    const query = messageSearch.trim().toLowerCase()
    return query ? messages.filter((message) => `${message.text} ${message.attachmentName ?? ""}`.toLowerCase().includes(query)) : []
  }, [messages, messageSearch])
  const visibleMessages = messageSearch.trim() ? searchMatches : messages
  const filteredChats = chats.filter((chat) =>
    `${chat.name} ${chat.email}`.toLowerCase().includes(chatSearch.trim().toLowerCase())
  )

  useEffect(() => {
    stopTyping()
    setMessageSearch("")
    setMessageSearchOpen(false)
    setSearchResultIndex(0)
    setImagesOpen(false)
    setDraft("")
    setEditingMessageId(null)
    setEmojiPickerOpen(false)
    setSelectedAttachment((current) => {
      if (current) URL.revokeObjectURL(current.preview)
      return null
    })
  }, [activeChatId, stopTyping])

  useEffect(() => {
    if (searchMatches.length === 0) return
    const index = Math.min(searchResultIndex, searchMatches.length - 1)
    if (index !== searchResultIndex) setSearchResultIndex(index)
    messageElements.current.get(searchMatches[index].id)?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [searchMatches, searchResultIndex])

  useEffect(() => {
    const textarea = messageInputRef.current
    if (!textarea) return
    textarea.style.height = "auto"
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`
  }, [draft])

  async function deliverMessage(patientId: string, optimisticMessage: ChatMessage) {
    try {
      const formData = new FormData()
      formData.set("content", optimisticMessage.text)
      formData.set("clientMessageId", optimisticMessage.clientMessageId ?? optimisticMessage.id)
      if (optimisticMessage.attachmentFile) formData.set("file", optimisticMessage.attachmentFile)
      const response = await fetch(`${chatApiPath}/${encodeURIComponent(patientId)}/messages`, {
        method: "POST",
        body: formData,
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to send message")
      confirmMessage(patientId, optimisticMessage.id, data.message)
      void loadChats()
    } catch {
      markMessageFailed(patientId, optimisticMessage.id)
    }
  }

  function handleSend(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const draftContent = draft.trim()
    const sendConsentForm = !isAdmin && /^@consent\s+form$/i.test(draftContent)
    const content = sendConsentForm ? CONSENT_FORM_MESSAGE_CONTENT : draftContent
    if ((!content && !selectedAttachment) || !activeChat) return
    stopTyping()
    if (editingMessageId) {
      void updateMessage(editingMessageId, "edit", content)
      return
    }
    const optimisticId = `optimistic-${crypto.randomUUID()}`
    const optimisticMessage: ChatMessage = {
      id: optimisticId,
      clientMessageId: optimisticId,
      from: "doctor",
      text: content,
      createdAt: new Date().toISOString(),
      imageUrl: selectedAttachment?.preview ?? null,
      attachmentName: selectedAttachment?.file.name ?? null,
      attachmentFile: selectedAttachment?.file,
      delivery: "sending",
    }
    addOptimisticMessage(activeChat.id, optimisticMessage)
    setDraft("")
    if (messageInputRef.current) messageInputRef.current.style.height = ""
    setEditingMessageId(null)
    setSelectedAttachment(null)
    setError("")
    void deliverMessage(activeChat.id, optimisticMessage)
  }

  function openVideoCall() {
    if (!activeChat || recordingCall) return
    const chatId = activeChat.id
    const callWindow = window.open("about:blank", "DentalVideoCall", "popup,width=1100,height=760,resizable=yes,scrollbars=yes")
    if (!callWindow) { setError("Allow pop-ups for this site to start the video call."); return }
    setRecordingCall(true)
    void fetch(`${chatApiPath}/${encodeURIComponent(chatId)}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: VIDEO_CALL_MESSAGE_CONTENT, clientMessageId: crypto.randomUUID() }),
    }).then(async (response) => {
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to record video call")
      addServerMessage(chatId, { ...data.message, isVideoCall: true })
      if (!callWindow.closed) callWindow.location.replace(`/dentist/call/${encodeURIComponent(chatId)}?name=${encodeURIComponent(activeChat.name)}`)
      void loadChats()
      setError("")
    }).catch((callError) => {
      callWindow.close()
      setError(callError instanceof Error ? callError.message : "Unable to record video call")
    }).finally(() => setRecordingCall(false))
  }

  function chooseAttachment(file: File | undefined) {
    if (!file) return
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Choose a JPEG, PNG, or WebP image up to 10 MB.")
      return
    }
    setError("")
    if (selectedAttachment) URL.revokeObjectURL(selectedAttachment.preview)
    setSelectedAttachment({ file, preview: URL.createObjectURL(file) })
  }

  function removeAttachment() {
    if (selectedAttachment) URL.revokeObjectURL(selectedAttachment.preview)
    setSelectedAttachment(null)
    if (attachmentInputRef.current) attachmentInputRef.current.value = ""
  }

  function handleRetry(message: ChatMessage) {
    if (!activeChat) return
    retryMessage(activeChat.id, message.id)
    void deliverMessage(activeChat.id, message)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      void handleSend()
    }
  }

  function insertEmoji(emoji: string) {
    setDraft((current) => `${current}${emoji}`)
    setEmojiPickerOpen(false)
    messageInputRef.current?.focus()
  }

  async function updateMessage(messageId: string, action: "edit" | "delete", text?: string) {
    if (!activeChat) return
    try {
      const response = await fetch(`${chatApiPath}/${encodeURIComponent(activeChat.id)}/messages/${encodeURIComponent(messageId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, text }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to update message")
      const updated = data.message as { id: string; text: string; isDeleted: boolean; editedAt: string | null }
      useChatStore.setState((state) => ({ messagesByPatient: {
        ...state.messagesByPatient,
        [activeChat.id]: (state.messagesByPatient[activeChat.id] ?? []).map((message) => message.id === updated.id
          ? { ...message, text: updated.text, isDeleted: updated.isDeleted, editedAt: updated.editedAt, reactions: updated.isDeleted ? [] : message.reactions }
          : message),
      } }))
      setDraft("")
      setEditingMessageId(null)
      if (messageInputRef.current) messageInputRef.current.style.height = ""
      setError("")
      void loadChats()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update message")
    }
  }

  function startEditing(message: ChatMessage) {
    setEditingMessageId(message.id)
    setDraft(message.text)
    if (selectedAttachment) URL.revokeObjectURL(selectedAttachment.preview)
    setSelectedAttachment(null)
    messageInputRef.current?.focus()
  }

  function renderMessageActions(message: ChatMessage) {
    if (message.isDeleted || message.isVideoCall || message.delivery === "sending" || message.delivery === "failed") return null
    return <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100">
      <Popover>
        <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="React to message" title="Add reaction" className="size-8 rounded-full text-gray-500"><Smile className="size-4" /></Button></PopoverTrigger>
        <PopoverContent align={message.from === "doctor" ? "end" : "start"} side="top" className="w-auto rounded-full p-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="Choose a reaction">{REACTION_EMOJIS.map((emoji) => <Button key={emoji} type="button" variant="ghost" size="icon" aria-label={`React ${emoji}`} onClick={() => void toggleReaction(message, emoji)} className="size-9 rounded-full text-xl hover:scale-110">{emoji}</Button>)}</div>
        </PopoverContent>
      </Popover>
      {message.from === "doctor" && (!isAdmin || message.senderId === adminId) ? <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="Message options" title="Message options" className="size-8 rounded-full text-gray-500"><Ellipsis className="size-4" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          {!message.imageUrl ? <DropdownMenuItem onSelect={() => startEditing(message)}><Pencil />Edit message</DropdownMenuItem> : null}
          <DropdownMenuItem variant="destructive" onSelect={() => void updateMessage(message.id, "delete")}><Trash2 />Delete message</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu> : null}
    </div>
  }

  async function toggleReaction(message: ChatMessage, emoji: string) {
    if (!activeChat) return
    if (reactionRequests.current.has(message.id)) return
    reactionRequests.current.add(message.id)
    const current = useChatStore.getState().messagesByPatient[activeChat.id]?.find((item) => item.id === message.id)
    const previous = current?.reactions ?? []
    const selected = previous.find((reaction) => reaction.reacted)
    const optimistic = previous.flatMap((source) => {
      const reaction = { ...source }
      if (reaction.emoji !== selected?.emoji || reaction.emoji === emoji) return [reaction]
      return reaction.count > 1 ? [{ ...reaction, count: reaction.count - 1, reacted: false }] : []
    })
    if (selected?.emoji !== emoji) {
      const target = optimistic.find((reaction) => reaction.emoji === emoji)
      if (target) { target.count += 1; target.reacted = true }
      else optimistic.push({ emoji, count: 1, reacted: true })
    } else if (selected) {
      const target = optimistic.find((reaction) => reaction.emoji === emoji)
      if (target?.count === 1) optimistic.splice(optimistic.indexOf(target), 1)
      else if (target) { target.count -= 1; target.reacted = false }
    }
    const applyReactions = (reactions: NonNullable<ChatMessage["reactions"]>) => useChatStore.setState((state) => ({
      messagesByPatient: {
        ...state.messagesByPatient,
        [activeChat.id]: (state.messagesByPatient[activeChat.id] ?? []).map((item) => item.id === message.id ? { ...item, reactions } : item),
      },
    }))
    applyReactions(optimistic)
    try {
      const response = await fetch(`${chatApiPath}/${encodeURIComponent(activeChat.id)}/messages/${encodeURIComponent(message.id)}/reaction`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ emoji }),
      })
      const data = await response.json() as { error?: string; reactions?: NonNullable<ChatMessage["reactions"]> }
      if (!response.ok || !data.reactions) throw new Error(data.error ?? "Unable to save reaction")
      applyReactions(data.reactions)
      setError("")
    } catch (reactionError) {
      applyReactions(previous)
      setError(reactionError instanceof Error ? reactionError.message : "Unable to save reaction")
    } finally {
      reactionRequests.current.delete(message.id)
    }
  }

  return (
    <div className={cn("flex h-screen flex-col bg-[#f6f7f9]", isAdmin && "h-full min-h-0")}>
      {!isAdmin ? <AppNavbar /> : null}

      <div className="flex min-h-0 flex-1">
        <aside className={cn("flex w-full shrink-0 flex-col border-r border-gray-200 bg-white md:w-[320px]", activeChat && "hidden md:flex")}>
          <div className="px-6 pb-4 pt-6"><h1 className="text-xl font-semibold tracking-tight text-gray-950">Patient chats</h1><p className="mt-1 text-xs text-gray-500">{isAdmin ? "Chat with patients who have appointments" : "Your conversations with patients"}</p></div>
          <div className="px-6 pb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
              <Input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder="Search your patients..." className="h-10 rounded-xl border-gray-200 bg-gray-50 pl-9 shadow-none focus-visible:border-red-300 focus-visible:bg-white focus-visible:ring-red-100" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loadingChats ? <div className="space-y-1 px-3 py-2">{Array.from({ length: 6 }, (_, index) => <div key={index} className="flex items-center gap-3 px-2 py-3"><Skeleton className="size-11 rounded-full" /><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-full" /></div></div>)}</div> : null}
            {!loadingChats && filteredChats.map((chat) => (
              <button
                key={chat.id}
                type="button"
                onClick={() => { setActiveChatId(chat.id); setError("") }}
                className={cn("mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-xl border-l-2 px-3.5 py-3.5 text-left transition-colors", chat.id === activeChatId ? "border-l-red-600 bg-red-50/80" : "border-l-transparent hover:bg-gray-50")}
              >
                <PatientAvatar key={chat.id} name={chat.name} image={chat.image} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold capitalize text-gray-900">{chat.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-gray-500">{isAdmin ? chat.lastMessageFromDoctor ? `${chat.lastMessageSenderName ?? "Admin"}: ` : "" : chat.lastMessageFromDoctor ? "You: " : ""}{chat.lastMessage}</span>
                </span>
                <span className="shrink-0 self-start pt-1 text-[11px] text-gray-400">{chat.conversationId ? messageTime(chat.lastMessageAt) : ""}</span>
              </button>
            ))}
            {!loadingChats && filteredChats.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                {chats.length ? "No patients match your search." : isAdmin ? "No patients with appointments are available." : "No patients are assigned to you yet."}
              </p>
            ) : null}
          </div>
        </aside>

        <main className={cn("flex min-w-0 flex-1 flex-col", !activeChat && "hidden md:flex")}>
          {activeChat ? <>
            <header className="z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3.5 shadow-sm">
              <div className="flex min-w-0 items-center gap-3">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to patient chats" className="md:hidden" onClick={() => setActiveChatId(null)}><ArrowLeft className="size-4" /></Button>
                <PatientAvatar key={activeChat.id} name={activeChat.name} image={activeChat.image} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold capitalize text-gray-950">{activeChatLabel}</p>
                  <p className="truncate text-xs text-gray-500">{activeChat.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 text-gray-700">
                {!isAdmin ? <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Start a video call with ${activeChat.name}`}
                  title="Open video call in a new window"
                  onClick={openVideoCall}
                  disabled={recordingCall}
                ><Video className="size-5" /></Button> : null}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="More chat options" title="More chat options"><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onSelect={() => { setMessageSearchOpen(true); window.setTimeout(() => document.getElementById("chat-message-search")?.focus(), 0) }}><Search className="size-4" />Search messages</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setImagesOpen(true)}><Images className="size-4" />Shared images <span className="ml-auto text-xs text-muted-foreground">{sharedImages.length}</span></DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>

            {messageSearchOpen ? <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-6 py-3">
              <Search className="size-4 shrink-0 text-gray-400" />
              <Input id="chat-message-search" value={messageSearch} onChange={(event) => { setMessageSearch(event.target.value); setSearchResultIndex(0) }} placeholder={`Search messages with ${activeChatLabel}...`} className="h-9 flex-1 border-0 bg-gray-50 shadow-none focus-visible:ring-1" />
              <span className="shrink-0 text-xs text-gray-500">{messageSearch.trim() ? `${searchMatches.length ? searchResultIndex + 1 : 0} of ${searchMatches.length}` : `${messages.length} messages`}</span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous search result" disabled={searchMatches.length < 2} onClick={() => setSearchResultIndex((index) => (index - 1 + searchMatches.length) % searchMatches.length)}><ChevronUp className="size-4" /></Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Next search result" disabled={searchMatches.length < 2} onClick={() => setSearchResultIndex((index) => (index + 1) % searchMatches.length)}><ChevronDown className="size-4" /></Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close message search" onClick={() => { setMessageSearchOpen(false); setMessageSearch("") }}><X className="size-4" /></Button>
            </div> : null}

            {error ? <p role="alert" className="border-b border-red-100 bg-red-50 px-6 py-2 text-sm text-red-700">{error}</p> : null}

            <div className="flex flex-1 flex-col gap-5 overflow-y-auto bg-slate-50 p-4 sm:p-6">
              {loadingMessages ? <div role="status" aria-label="Loading messages" className="flex flex-1 flex-col justify-end gap-5">
                {[
                  { side: "left", width: "w-[62%]", lines: ["w-3/4", "w-1/2"] },
                  { side: "right", width: "w-[48%]", lines: ["w-full", "w-2/3"] },
                  { side: "left", width: "w-[54%]", lines: ["w-2/3"] },
                  { side: "right", width: "w-[58%]", lines: ["w-full", "w-3/5"] },
                  { side: "left", width: "w-[42%]", lines: ["w-4/5"] },
                ].map((message, index) => <div key={index} className={cn("flex", message.side === "left" ? "justify-start" : "justify-end")}>
                  <div className={cn("space-y-2 rounded-2xl px-5 py-4", message.width, message.side === "left" ? "rounded-bl-md bg-white" : "rounded-br-md bg-red-100")}>
                    {message.lines.map((width, lineIndex) => <Skeleton key={lineIndex} className={cn("h-3", width, message.side === "right" && "bg-red-200/70")} />)}
                    <Skeleton className={cn("ml-auto h-2 w-10", message.side === "right" && "bg-red-200/70")} />
                  </div>
                </div>)}
                <span className="sr-only">Loading conversation…</span>
              </div> : null}
              {!loadingMessages && messages.length === 0 ? <div className="flex flex-1 items-center justify-center text-center text-sm text-muted-foreground">No messages yet. Send a message to start the conversation with {activeChatLabel}.</div> : null}
              {!loadingMessages && messageSearch.trim() && searchMatches.length === 0 ? <div className="flex flex-1 items-center justify-center text-center text-sm text-muted-foreground">No messages match “{messageSearch}”.</div> : null}
              {!loadingMessages ? <MessageGroup className="gap-7">
                {visibleMessages.map((message, index) => {
                  const isLastInGroup = visibleMessages[index + 1]?.from !== message.from
                  const isCallMessage = Boolean(message.isVideoCall || message.isVideoCallEnded)
                  const incomingCall = message.from !== "doctor"
                  const callJoinUrl = !isAdmin && activeChat ? `/dentist/call/${encodeURIComponent(activeChat.id)}?name=${encodeURIComponent(activeChat.name)}` : undefined
                  const bubble = message.isDeleted ? <Bubble variant="muted"><BubbleContent className="border-dashed border-gray-300 bg-gray-100 text-sm italic text-gray-500">This message was deleted</BubbleContent></Bubble> : message.isVideoCall || message.isVideoCallEnded ? <ChatCallBubble callerName={message.isVideoCallEnded || incomingCall ? activeChat?.name ?? "Your patient" : "You"} isIncoming={incomingCall && !message.isVideoCallEnded} isEnded={message.isVideoCallEnded} joinUrl={callJoinUrl} /> : <Bubble variant={message.from === "doctor" ? "default" : "muted"} className={cn("max-w-[min(75vw,36rem)]", messageSearch.trim() && searchMatches[searchResultIndex]?.id === message.id && "ring-2 ring-amber-400 ring-offset-2")}>
                    <BubbleContent className={cn("px-4 py-3", message.from === "doctor" ? "!border-red-600 !bg-red-600 !text-white" : "!border-gray-200 !bg-white !text-gray-900")}>
                      {message.imageUrl && !message.isDeleted ? <a href={message.imageUrl} target="_blank" rel="noreferrer"><img src={message.imageUrl} alt={message.attachmentName ?? "Chat attachment"} className="mb-2 max-h-80 max-w-full rounded-lg object-contain" /></a> : null}
                      {message.text === CONSENT_FORM_MESSAGE_CONTENT ? <div><p className="mb-2 text-sm font-medium">Treatment consent form</p><p className="text-xs opacity-85">Sent to the patient</p></div> : message.text.trim() || !message.imageUrl ? <p className="whitespace-pre-wrap break-words">{message.text}</p> : null}
                    </BubbleContent>
                    {!isCallMessage && message.delivery !== "sending" && message.delivery !== "failed" && !message.isDeleted && (message.reactions?.length ?? 0) > 0 ? <BubbleReactions align={message.from === "doctor" ? "end" : "start"} aria-label="Message reactions">
                      {message.reactions?.map((reaction) => <Button key={reaction.emoji} type="button" variant="ghost" size="xs" aria-pressed={reaction.reacted} onClick={() => void toggleReaction(message, reaction.emoji)} className={cn("h-6 rounded-full px-1.5 text-xs", reaction.reacted && "bg-red-50 text-red-700 hover:bg-red-100")}>{reaction.emoji}<span>{reaction.count}</span></Button>)}
                    </BubbleReactions> : null}
                  </Bubble>
                  return <Message key={message.id} align={message.from === "doctor" ? "end" : "start"} ref={(element) => { if (element) messageElements.current.set(message.id, element); else messageElements.current.delete(message.id) }} className={cn("group group/message items-center gap-1.5", !isLastInGroup && "-mb-2")}>
                  <MessageContent className="w-fit max-w-full flex-none gap-1.5">
                    <div
                      data-reaction-side={message.from === "doctor" ? "left" : "right"}
                      className={cn("flex items-center gap-1.5", message.from === "doctor" ? "flex-row-reverse" : "flex-row")}
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>{bubble}</TooltipTrigger>
                        <TooltipContent side="top" className="text-xs">Sent {format(new Date(message.createdAt), "PPpp")}{message.editedAt ? " · edited" : ""}</TooltipContent>
                      </Tooltip>
                      {!isCallMessage ? renderMessageActions(message) : null}
                    </div>
                    <MessageFooter className={cn("px-1 text-[10px]", message.from === "doctor" && "justify-end")}>
                      {isAdmin && message.from === "doctor" ? <span className="mr-2 font-semibold">{message.senderName ?? adminName}</span> : null}
                      {message.delivery === "sending" ? <span>Sending…</span> : null}
                      {message.delivery === "failed" ? <button type="button" onClick={() => handleRetry(message)} className="font-medium text-red-600 underline">Failed to send · Retry</button> : null}
                    </MessageFooter>
                  </MessageContent>
                </Message>
                })}
              </MessageGroup> : null}
              {remoteIsTyping ? <Marker role="status" className="ml-10 w-fit rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-sm">
                <span aria-hidden="true" className="flex items-center gap-0.5"><i className="size-1 rounded-full bg-gray-400 animate-bounce" /><i className="size-1 rounded-full bg-gray-400 animate-bounce [animation-delay:120ms]" /><i className="size-1 rounded-full bg-gray-400 animate-bounce [animation-delay:240ms]" /></span>
                <MarkerContent>{activeChatLabel} is typing…</MarkerContent>
              </Marker> : null}
              <div ref={messagesEndRef} />
            </div>

            <form className="border-t border-gray-200 bg-white p-4" onSubmit={(event) => void handleSend(event)}>
              {editingMessageId ? <div className="mb-2 flex items-center justify-between rounded-lg bg-gray-100 px-3 py-2 text-xs text-gray-600"><span>Editing message</span><Button type="button" variant="ghost" size="sm" onClick={() => { setEditingMessageId(null); setDraft(""); if (messageInputRef.current) messageInputRef.current.style.height = "" }}>Cancel</Button></div> : null}
              {selectedAttachment ? <div className="mb-2 flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-2">
                <img src={selectedAttachment.preview} alt="Selected image preview" className="size-12 rounded-md object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm text-gray-700">{selectedAttachment.file.name}</span>
                <Button type="button" variant="ghost" size="icon" onClick={removeAttachment} aria-label="Remove attached image"><X className="size-4" /></Button>
              </div> : null}
              <div className="flex items-end gap-2 rounded-xl border border-gray-200 bg-white px-2 py-2 shadow-sm transition focus-within:border-red-300 focus-within:ring-2 focus-within:ring-red-50">
                <input ref={attachmentInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { chooseAttachment(event.target.files?.[0]); event.currentTarget.value = "" }} />
                {!editingMessageId ? <Button type="button" variant="ghost" size="icon" className="shrink-0 text-gray-500" title="Attach an image" aria-label="Attach an image" onClick={() => attachmentInputRef.current?.click()}><Plus className="size-5" /></Button> : null}
                {!editingMessageId ? <Popover open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
                  <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" className="shrink-0 text-gray-500" title="Add emoji" aria-label="Add emoji"><Smile className="size-5" /></Button></PopoverTrigger>
                  <PopoverContent align="start" side="top" className="w-56 p-2">
                    <div role="group" aria-label="Choose an emoji" className="grid grid-cols-4 gap-1">{CHAT_EMOJIS.map((emoji) => <Button key={emoji} type="button" variant="ghost" size="icon" onClick={() => insertEmoji(emoji)} aria-label={`Insert ${emoji}`} className="size-10 text-xl">{emoji}</Button>)}</div>
                  </PopoverContent>
                </Popover> : null}
                <Textarea
                  ref={messageInputRef}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value)
                    if (event.target.value.trim()) notifyTyping()
                    else stopTyping()
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={`Message ${activeChatLabel}...`}
                  maxLength={4000}
                  rows={1}
                  className="max-h-32 min-h-9 flex-1 resize-none border-0 bg-transparent px-0 py-2 text-sm leading-5 shadow-none outline-none placeholder:text-gray-400 focus-visible:border-0 focus-visible:ring-0 md:text-sm"
                />
                <Button type="submit" size="icon" className="shrink-0 rounded-lg bg-red-600 hover:bg-red-700" disabled={!draft.trim() && !selectedAttachment} aria-label={editingMessageId ? "Save message" : "Send message"}>
                  {editingMessageId ? <Check className="size-4" /> : <Send className="size-4" />}
                </Button>
              </div>
              <p className="mt-2 px-1 text-[11px] text-muted-foreground">Enter to send <span aria-hidden="true">·</span> Shift+Enter for a new line{!isAdmin ? <><span aria-hidden="true"> · </span>Type <span className="font-medium">@consent form</span> to send the treatment consent form</> : null}</p>
            </form>
          </> : (
            <div className="flex flex-1 items-center justify-center px-8 text-center text-muted-foreground">
              {loadingChats ? <div className="w-full max-w-md space-y-4"><Skeleton className="mx-auto size-14 rounded-full" /><Skeleton className="mx-auto h-5 w-1/2" /><Skeleton className="mx-auto h-4 w-2/3" /></div> : error ? error : chats.length === 0 ? "No patients are assigned to you yet." : "Select one of your assigned patients to start a conversation."}
            </div>
          )}
        </main>
      </div>
      <Dialog open={imagesOpen} onOpenChange={setImagesOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Shared images</DialogTitle>
            <DialogDescription>Images shared in your conversation with {activeChat?.name}.</DialogDescription>
          </DialogHeader>
          {sharedImages.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {sharedImages.map((message) => <a key={message.id} href={message.imageUrl!} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-lg border bg-gray-50 transition hover:border-gray-300">
              <img src={message.imageUrl!} alt={message.attachmentName ?? "Shared chat image"} className="aspect-square w-full object-cover transition group-hover:scale-[1.02]" />
              <span className="block truncate px-3 py-2 text-xs text-gray-600">{message.attachmentName || format(new Date(message.createdAt), "MMM d, yyyy h:mm a")}</span>
            </a>)}
          </div> : <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No images have been shared in this conversation yet.</p>}
        </DialogContent>
      </Dialog>
    </div>
  )
}
