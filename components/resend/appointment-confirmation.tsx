import type { CSSProperties } from "react"
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components"

type AppointmentConfirmationEmailProps = {
  patientName: string
  appointmentDate: string
  branch: string
  treatment: string
}

const formatDisplayName = (value: string) =>
  value
    .trim()
    .split(/(\s+|-|\/)/)
    .map((part) => {
      if (!part || /^(\s+|-|\/)$/.test(part)) return part
      if (part.length <= 3 && part === part.toUpperCase()) return part
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
    })
    .join("")

export function AppointmentConfirmationEmail({
  patientName,
  appointmentDate,
  branch,
  treatment,
}: AppointmentConfirmationEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Your appointment at White Smile is confirmed for {appointmentDate}.</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            <Text style={styles.brand}>White Smile</Text>
            <Text style={styles.brandCaption}>DENTAL CLINIC</Text>
          </Section>

          <Section style={styles.content}>
            <Text style={styles.eyebrow}>APPOINTMENT UPDATE</Text>
            <Heading as="h1" style={styles.heading}>You’re confirmed!</Heading>
            <Text style={styles.intro}>Hi {patientName}, your appointment is booked. We look forward to seeing you.</Text>

            <Section style={styles.details}>
              <Text style={styles.detailLabel}>DATE &amp; TIME</Text>
              <Text style={styles.date}>{appointmentDate}</Text>
              <Hr style={styles.rule} />
              <Text style={styles.detailLabel}>BRANCH</Text>
              <Text style={styles.detailValue}>{formatDisplayName(branch)}</Text>
              <Hr style={styles.rule} />
              <Text style={styles.detailLabel}>APPOINTMENT</Text>
              <Text style={styles.detailValue}>{formatDisplayName(treatment)}</Text>
            </Section>

            <Text style={styles.note}>Please arrive a few minutes early. If you have questions about your visit, contact the clinic.</Text>
          </Section>

          <Hr style={styles.footerRule} />
          <Section style={styles.footer}>
            <Text style={styles.footerBrand}>White Smile Dental Clinic</Text>
            <Text style={styles.footerText}>We’re here to help you smile with confidence.</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

const styles: Record<string, CSSProperties> = {
  body: { backgroundColor: "#f3f4f6", fontFamily: "Arial, Helvetica, sans-serif", margin: 0, padding: "32px 12px" },
  container: { backgroundColor: "#ffffff", border: "1px solid #e5e7eb", borderRadius: "16px", margin: "0 auto", maxWidth: "560px", overflow: "hidden" },
  header: { backgroundColor: "#dc2626", padding: "28px 32px", textAlign: "center" },
  brand: { color: "#ffffff", fontSize: "23px", fontWeight: 700, letterSpacing: "-0.4px", margin: 0 },
  brandCaption: { color: "#fee2e2", fontSize: "10px", fontWeight: 600, letterSpacing: "2.5px", margin: "5px 0 0" },
  content: { padding: "36px 40px 28px" },
  eyebrow: { color: "#dc2626", fontSize: "11px", fontWeight: 700, letterSpacing: "1.5px", margin: "0 0 10px" },
  heading: { color: "#111827", fontSize: "28px", fontWeight: 700, letterSpacing: "-0.6px", lineHeight: "34px", margin: 0 },
  intro: { color: "#4b5563", fontSize: "15px", lineHeight: "24px", margin: "12px 0 24px" },
  details: { backgroundColor: "#fff7f7", border: "1px solid #fecaca", borderRadius: "12px", padding: "20px 22px" },
  detailLabel: { color: "#6b7280", fontSize: "10px", fontWeight: 700, letterSpacing: "1.2px", margin: 0 },
  date: { color: "#991b1b", fontSize: "18px", fontWeight: 700, lineHeight: "26px", margin: "6px 0 0" },
  detailValue: { color: "#111827", fontSize: "15px", fontWeight: 600, lineHeight: "22px", margin: "5px 0 0" },
  rule: { borderColor: "#fee2e2", margin: "16px 0" },
  note: { color: "#6b7280", fontSize: "13px", lineHeight: "20px", margin: "20px 0 0" },
  footerRule: { borderColor: "#f3f4f6", margin: "0 40px" },
  footer: { padding: "20px 24px 24px", textAlign: "center" },
  footerBrand: { color: "#374151", fontSize: "12px", fontWeight: 700, margin: 0 },
  footerText: { color: "#9ca3af", fontSize: "11px", margin: "5px 0 0" },
}
