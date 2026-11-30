import * as React from "react"
import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "@react-email/components"

export function OtpEmail({ firstName, otp, purpose }: { firstName: string; otp: string; purpose: "sign-in" | "verification" }) {
  const isSignIn = purpose === "sign-in"
  const heading = isSignIn ? "Your sign-in code" : "Confirm your email"
  const preview = isSignIn ? "Your White Smile sign-in code is ready." : "Your White Smile email verification code is ready."

  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ margin: 0, backgroundColor: "#f6f1f2", color: "#291b20", fontFamily: "Arial, Helvetica, sans-serif", padding: "36px 16px" }}>
        <Container style={{ width: "100%", maxWidth: 560, margin: "0 auto", overflow: "hidden", backgroundColor: "#ffffff", border: "1px solid #eadfe2", borderRadius: 18 }}>
          <Section style={{ backgroundColor: "#6b1f35", padding: "25px 32px" }}>
            <Text style={{ margin: 0, color: "#ffffff", fontSize: 20, fontWeight: 700, letterSpacing: "-0.4px" }}>White Smile</Text>
            <Text style={{ margin: "5px 0 0", color: "#edcfd8", fontSize: 12 }}>Dental Clinic</Text>
          </Section>
          <Section style={{ padding: "34px 36px 10px" }}>
            <Text style={{ margin: 0, color: "#8a5365", fontSize: 13 }}>SECURE ACCOUNT ACCESS</Text>
            <Heading as="h1" style={{ margin: "11px 0 0", color: "#291b20", fontSize: 26, lineHeight: "34px", letterSpacing: "-0.5px" }}>{heading}</Heading>
            <Text style={{ margin: "16px 0 0", color: "#65585d", fontSize: 15, lineHeight: "24px" }}>
              Hi {firstName}, {isSignIn ? "use this one-time code to sign in to your account." : "enter this code to finish setting up your account."}
            </Text>
          </Section>
          <Section style={{ padding: "18px 36px 8px" }}>
            <Section style={{ border: "1px solid #eadfe2", borderRadius: 14, backgroundColor: "#fbf7f8", padding: "21px 18px 17px", textAlign: "center" }}>
              <Text style={{ margin: 0, color: "#8a5365", fontSize: 11, fontWeight: 700, letterSpacing: "1.8px" }}>YOUR SIX-DIGIT CODE</Text>
              <Text style={{ userSelect: "all", WebkitUserSelect: "all", cursor: "text", margin: "9px 0 0", color: "#6b1f35", fontFamily: "'Courier New', Courier, monospace", fontSize: 36, fontWeight: 700, letterSpacing: "9px", lineHeight: "46px" }}>{otp}</Text>
              <Text style={{ margin: "6px 0 0", color: "#887980", fontSize: 12, lineHeight: "18px" }}>Tap and hold the code to copy it.</Text>
            </Section>
          </Section>
          <Section style={{ padding: "12px 36px 28px" }}>
            <Text style={{ margin: 0, color: "#65585d", fontSize: 13, lineHeight: "21px" }}>For your security, never share this code. White Smile staff will never ask you for it.</Text>
            <Hr style={{ margin: "23px 0 16px", borderColor: "#eee7e9" }} />
            <Text style={{ margin: 0, color: "#978b90", fontSize: 12, lineHeight: "18px" }}>If you didn’t request this, you can ignore this message.</Text>
          </Section>
        </Container>
        <Text style={{ margin: "18px auto 0", color: "#978b90", fontSize: 11, lineHeight: "18px", textAlign: "center" }}>White Smile Dental Clinic · {new Date().getFullYear()}</Text>
      </Body>
    </Html>
  )
}
