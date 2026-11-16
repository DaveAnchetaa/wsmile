import { create } from "zustand"

export type ChatMessage = {
  id: string
  clientMessageId?: string | null
  senderId?: string | null
  senderName?: string | null
  from: "patient" | "doctor"
  text: string
  createdAt: string
  imageUrl?: string | null
  attachmentName?: string | null
  attachmentFile?: File
  hasAttachment?: boolean
  delivery?: "sending" | "failed"
  reactions?: { emoji: string; reacted: boolean; count: number }[]
  isDeleted?: boolean
  editedAt?: string | null
  isVideoCall?: boolean
  isVideoCallEnded?: boolean
  isConsentForm?: boolean
}

type ChatState = {
  messagesByPatient: Record<string, ChatMessage[]>
  setMessages: (patientId: string, messages: ChatMessage[]) => void
  addOptimisticMessage: (patientId: string, message: ChatMessage) => void
  addServerMessage: (patientId: string, message: ChatMessage) => void
  confirmMessage: (patientId: string, optimisticId: string, message: ChatMessage) => void
  markMessageFailed: (patientId: string, optimisticId: string) => void
  retryMessage: (patientId: string, optimisticId: string) => void
}

export const useChatStore = create<ChatState>((set) => ({
  messagesByPatient: {},

  setMessages: (patientId, messages) => set((state) => {
    const current = state.messagesByPatient[patientId] ?? []
    const localMessages = current
      .filter((message) => message.delivery === "sending" || message.delivery === "failed")
      .filter((message) => !messages.some((serverMessage) => serverMessage.id === message.id || (message.clientMessageId && serverMessage.clientMessageId === message.clientMessageId)))
    const staleConfirmedMessages = current.filter((message) => message.clientMessageId && !message.delivery
      && Date.now() - new Date(message.createdAt).getTime() < 30000
      && !messages.some((serverMessage) => serverMessage.id === message.id || serverMessage.clientMessageId === message.clientMessageId))
    return { messagesByPatient: { ...state.messagesByPatient, [patientId]: [...messages, ...localMessages, ...staleConfirmedMessages] } }
  }),

  addOptimisticMessage: (patientId, message) => set((state) => ({
    messagesByPatient: {
      ...state.messagesByPatient,
      [patientId]: [...(state.messagesByPatient[patientId] ?? []), message],
    },
  })),

  addServerMessage: (patientId, message) => set((state) => {
    const current = state.messagesByPatient[patientId] ?? []
    if (current.some((item) => item.id === message.id)) return state
    const optimistic = current.find((item) => message.clientMessageId && item.clientMessageId === message.clientMessageId)
    if (optimistic?.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(optimistic.imageUrl)
    const next = current.filter((item) => item.id !== message.id && !(message.clientMessageId && item.clientMessageId === message.clientMessageId))
    return { messagesByPatient: { ...state.messagesByPatient, [patientId]: [...next, message] } }
  }),

  confirmMessage: (patientId, optimisticId, message) => set((state) => {
    const current = state.messagesByPatient[patientId] ?? []
    const optimisticMessage = current.find((item) => item.id === optimisticId)
    if (optimisticMessage?.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(optimisticMessage.imageUrl)
    const withoutOptimistic = current.filter((item) => item.id !== optimisticId && item.id !== message.id && !(message.clientMessageId && item.clientMessageId === message.clientMessageId))
    return { messagesByPatient: { ...state.messagesByPatient, [patientId]: [...withoutOptimistic, message] } }
  }),

  markMessageFailed: (patientId, optimisticId) => set((state) => ({
    messagesByPatient: {
      ...state.messagesByPatient,
      [patientId]: (state.messagesByPatient[patientId] ?? []).map((message) =>
        message.id === optimisticId ? { ...message, delivery: "failed" } : message
      ),
    },
  })),

  retryMessage: (patientId, optimisticId) => set((state) => ({
    messagesByPatient: {
      ...state.messagesByPatient,
      [patientId]: (state.messagesByPatient[patientId] ?? []).map((message) =>
        message.id === optimisticId ? { ...message, delivery: "sending" } : message
      ),
    },
  })),
}))
