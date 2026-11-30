import { OtpEmail } from "./otp-email"

interface EmailTemplateProps {
  firstName: string
  otp: string
}

export function EmailTemplate({ firstName, otp }: EmailTemplateProps) {
  return <OtpEmail firstName={firstName} otp={otp} purpose="verification" />
}
