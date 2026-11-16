import { Video } from "lucide-react"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"

export function ChatCallBubble({ callerName, isIncoming, isEnded = false, joinUrl }: { callerName: string; isIncoming: boolean; isEnded?: boolean; joinUrl?: string }) {
  return <Bubble variant="outline" className="max-w-[min(75vw,22rem)]">
    <BubbleContent className="flex w-full items-center gap-3 border-gray-200 bg-white px-4 py-3 text-gray-900">
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${isEnded ? "bg-gray-100 text-gray-500" : "bg-red-50 text-red-600"}`}><Video className="size-5" /></span>
      <span className="min-w-0 flex-1"><span className="block font-semibold">{isEnded ? "Call ended" : isIncoming ? `${callerName} is calling` : "You started a video call"}</span><span className="block text-xs text-gray-500">{isEnded ? `Call with ${callerName} has ended` : isIncoming ? "Join the call when you are ready" : "Call invite sent"}</span></span>
      {!isEnded && isIncoming && joinUrl ? <Button type="button" size="sm" className="shrink-0" onClick={() => window.open(joinUrl, "DentalVideoCall", "popup,width=1100,height=760,resizable=yes,scrollbars=yes")}>Join the call</Button> : null}
    </BubbleContent>
  </Bubble>
}
