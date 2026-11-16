export const VIDEO_CALL_MESSAGE_CONTENT = "[[dental-video-call]]"
export const VIDEO_CALL_MESSAGE_TEXT = "Video call"
export const VIDEO_CALL_ENDED_MESSAGE_CONTENT = "[[dental-video-call-ended]]"
export const VIDEO_CALL_ENDED_MESSAGE_TEXT = "Video call ended"
export const CONSENT_FORM_MESSAGE_CONTENT = "[[dental-treatment-consent-form]]"

export function isVideoCallMessage(content: string) {
  return content === VIDEO_CALL_MESSAGE_CONTENT
}

export function isVideoCallEndedMessage(content: string) {
  return content === VIDEO_CALL_ENDED_MESSAGE_CONTENT
}
