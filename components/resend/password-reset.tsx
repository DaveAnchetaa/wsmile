import * as React from "react"
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components"

export function PasswordResetEmail({ firstName, resetUrl }: { firstName: string; resetUrl: string }) {
  return <Html>
    <Head />
    <Preview>Reset your White Smile account password</Preview>
    <Body style={{ backgroundColor: "#f7f8fa", fontFamily: "Arial, sans-serif", padding: "32px 12px" }}>
      <Container style={{ maxWidth: 560, margin: "0 auto", backgroundColor: "#ffffff", borderRadius: 16, overflow: "hidden" }}>
        <Section style={{ backgroundColor: "#dc2626", padding: "28px", textAlign: "center" }}>
          <Text style={{ color: "#ffffff", fontSize: 20, fontWeight: 700, margin: 0 }}>White Smile</Text>
          <Text style={{ color: "#fee2e2", fontSize: 11, letterSpacing: 2, margin: "6px 0 0" }}>DENTAL CLINIC</Text>
        </Section>
        <Section style={{ padding: "36px 36px 16px" }}>
          <Heading style={{ color: "#111827", fontSize: 23, margin: "0 0 16px" }}>Reset your password</Heading>
          <Text style={{ color: "#4b5563", fontSize: 15, lineHeight: "24px" }}>Hi {firstName}, we received a request to reset your White Smile account password. Use the secure link below to choose a new password. It expires in one hour and can only be used once.</Text>
          <Button href={resetUrl} style={{ backgroundColor: "#dc2626", borderRadius: 10, color: "#ffffff", display: "inline-block", fontSize: 15, fontWeight: 600, margin: "14px 0 20px", padding: "13px 22px", textDecoration: "none" }}>Reset password</Button>
          <Text style={{ color: "#6b7280", fontSize: 13, lineHeight: "21px" }}>If the button does not work, copy and paste this link into your browser:</Text>
          <Text style={{ color: "#b91c1c", fontSize: 12, lineHeight: "20px", overflowWrap: "anywhere" }}>{resetUrl}</Text>
          <Text style={{ color: "#6b7280", fontSize: 13, lineHeight: "21px", marginTop: 24 }}>If you did not request a password reset, you can ignore this email. Your password will not change.</Text>
        </Section>
        <Section style={{ padding: "18px 36px 28px", textAlign: "center" }}>
          <Text style={{ color: "#9ca3af", fontSize: 12, margin: 0 }}>White Smile Dental Clinic · {new Date().getFullYear()}</Text>
        </Section>
      </Container>
    </Body>
  </Html>
}
