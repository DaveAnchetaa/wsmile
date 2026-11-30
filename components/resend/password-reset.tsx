import * as React from "react"
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "@react-email/components"

export function PasswordResetEmail({ firstName, resetUrl }: { firstName: string; resetUrl: string }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Your secure White Smile password reset link</Preview>
      <Body style={{ margin: 0, backgroundColor: "#f6f1f2", color: "#291b20", fontFamily: "Arial, Helvetica, sans-serif", padding: "36px 16px" }}>
        <Container style={{ width: "100%", maxWidth: 560, margin: "0 auto", overflow: "hidden", backgroundColor: "#ffffff", border: "1px solid #eadfe2", borderRadius: 18 }}>
          <Section style={{ backgroundColor: "#6b1f35", padding: "25px 32px" }}>
            <Text style={{ margin: 0, color: "#ffffff", fontSize: 20, fontWeight: 700, letterSpacing: "-0.4px" }}>White Smile</Text>
            <Text style={{ margin: "5px 0 0", color: "#edcfd8", fontSize: 12 }}>Dental Clinic</Text>
          </Section>
          <Section style={{ padding: "34px 36px 28px" }}>
            <Text style={{ margin: 0, color: "#8a5365", fontSize: 13 }}>ACCOUNT SECURITY</Text>
            <Heading as="h1" style={{ margin: "11px 0 0", color: "#291b20", fontSize: 26, lineHeight: "34px", letterSpacing: "-0.5px" }}>Choose a new password</Heading>
            <Text style={{ margin: "16px 0 0", color: "#65585d", fontSize: 15, lineHeight: "24px" }}>Hi {firstName}, we received a request to reset your White Smile password. Use the secure link below to choose a new one.</Text>
            <Button href={resetUrl} style={{ display: "inline-block", margin: "23px 0 8px", borderRadius: 9, backgroundColor: "#6b1f35", color: "#ffffff", fontSize: 14, fontWeight: 700, padding: "14px 21px", textDecoration: "none" }}>Reset password</Button>
            <Text style={{ margin: "12px 0 0", color: "#887980", fontSize: 13, lineHeight: "21px" }}>This link expires in one hour and can only be used once.</Text>
            <Hr style={{ margin: "24px 0 18px", borderColor: "#eee7e9" }} />
            <Text style={{ margin: 0, color: "#65585d", fontSize: 13, lineHeight: "21px" }}>If the button doesn’t open, copy this address into your browser:</Text>
            <Text style={{ margin: "7px 0 0", color: "#6b1f35", fontSize: 12, lineHeight: "19px", overflowWrap: "anywhere" }}>{resetUrl}</Text>
            <Text style={{ margin: "23px 0 0", color: "#887980", fontSize: 13, lineHeight: "21px" }}>If you didn’t request a reset, ignore this email. Your password will stay the same.</Text>
          </Section>
        </Container>
        <Text style={{ margin: "18px auto 0", color: "#978b90", fontSize: 11, lineHeight: "18px", textAlign: "center" }}>White Smile Dental Clinic · {new Date().getFullYear()}</Text>
      </Body>
    </Html>
  )
}
