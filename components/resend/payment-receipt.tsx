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

type PaymentReceiptEmailProps = {
  patientName: string
  receiptNumber: string
  amountPaid: string
  paymentMethod: string
  paidAt: string
  service: string
  appointmentDate: string
}

export function PaymentReceiptEmail({
  patientName,
  receiptNumber,
  amountPaid,
  paymentMethod,
  paidAt,
  service,
  appointmentDate,
}: PaymentReceiptEmailProps) {
  const formattedReceiptNumber = receiptNumber.toLocaleUpperCase("en-PH")
  const formattedService = service ? service[0].toLocaleUpperCase("en-PH") + service.slice(1) : service

  return (
    <Html>
      <Head />
      <Preview>Payment received: {amountPaid} — White Smile Dental Clinic receipt {formattedReceiptNumber}.</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            <Text style={styles.brand}>White Smile</Text>
            <Text style={styles.brandCaption}>DENTAL CLINIC</Text>
          </Section>
          <Section style={styles.content}>
            <Text style={styles.eyebrow}>PAYMENT RECEIPT</Text>
            <Heading as="h1" style={styles.heading}>Thank you for your payment</Heading>
            <Text style={styles.intro}>Hi {patientName}, we have recorded your payment. Keep this email for your records.</Text>

            <Section style={styles.amountCard}>
              <Text style={styles.amountLabel}>AMOUNT PAID</Text>
              <Text style={styles.amount}>{amountPaid}</Text>
              <Text style={styles.paidBadge}>✓ &nbsp; PAID IN FULL</Text>
            </Section>

            <Section style={styles.details}>
              <Text style={styles.detailLabel}>RECEIPT NUMBER</Text>
              <Text style={styles.detailValue}>{formattedReceiptNumber}</Text>
              <Hr style={styles.rule} />
              <Text style={styles.detailLabel}>SERVICE</Text>
              <Text style={styles.detailValue}>{formattedService}</Text>
              <Hr style={styles.rule} />
              <Text style={styles.detailLabel}>APPOINTMENT DATE</Text>
              <Text style={styles.detailValue}>{appointmentDate}</Text>
              <Hr style={styles.rule} />
              <Text style={styles.detailLabel}>PAYMENT METHOD</Text>
              <Text style={styles.detailValue}>{paymentMethod}</Text>
              <Hr style={styles.rule} />
              <Text style={styles.detailLabel}>PAYMENT DATE</Text>
              <Text style={styles.detailValue}>{paidAt}</Text>
            </Section>

            <Text style={styles.note}>If you have questions about this receipt, please contact White Smile Dental Clinic and reference your receipt number.</Text>
          </Section>
          <Hr style={styles.footerRule} />
          <Section style={styles.footer}>
            <Text style={styles.footerBrand}>White Smile Dental Clinic</Text>
            <Text style={styles.footerText}>Thank you for trusting us with your care.</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

const styles: Record<string, CSSProperties> = {
  body: { backgroundColor: "#f3f4f6", fontFamily: "Arial, Helvetica, sans-serif", margin: 0, padding: "32px 12px" },
  container: { backgroundColor: "#ffffff", border: "1px solid #e5e7eb", borderRadius: "16px", margin: "0 auto", maxWidth: "580px", overflow: "hidden" },
  header: { backgroundColor: "#7f1d1d", padding: "26px 32px", textAlign: "center" },
  brand: { color: "#ffffff", fontSize: "23px", fontWeight: 700, letterSpacing: "-0.4px", margin: 0 },
  brandCaption: { color: "#fecaca", fontSize: "10px", fontWeight: 600, letterSpacing: "2.5px", margin: "5px 0 0" },
  content: { padding: "34px 38px 28px" },
  eyebrow: { color: "#b91c1c", fontSize: "11px", fontWeight: 700, letterSpacing: "1.5px", margin: "0 0 10px" },
  heading: { color: "#111827", fontSize: "26px", fontWeight: 700, letterSpacing: "-0.5px", lineHeight: "33px", margin: 0 },
  intro: { color: "#4b5563", fontSize: "14px", lineHeight: "23px", margin: "12px 0 24px" },
  amountCard: { backgroundColor: "#fff7f7", border: "1px solid #fecaca", borderRadius: "12px", padding: "20px 22px", textAlign: "center" },
  amountLabel: { color: "#6b7280", fontSize: "10px", fontWeight: 700, letterSpacing: "1.3px", margin: 0 },
  amount: { color: "#7f1d1d", fontSize: "32px", fontWeight: 700, lineHeight: "40px", margin: "5px 0 8px" },
  paidBadge: { backgroundColor: "#dcfce7", borderRadius: "999px", color: "#166534", display: "inline-block", fontSize: "10px", fontWeight: 700, letterSpacing: "0.8px", margin: 0, padding: "6px 10px" },
  details: { border: "1px solid #e5e7eb", borderRadius: "12px", marginTop: "18px", padding: "18px 20px" },
  detailLabel: { color: "#6b7280", fontSize: "9px", fontWeight: 700, letterSpacing: "1.1px", margin: 0 },
  detailValue: { color: "#111827", fontSize: "14px", fontWeight: 600, lineHeight: "21px", margin: "4px 0 0", overflowWrap: "anywhere" },
  rule: { borderColor: "#f3f4f6", margin: "13px 0" },
  note: { color: "#6b7280", fontSize: "12px", lineHeight: "19px", margin: "18px 0 0" },
  footerRule: { borderColor: "#f3f4f6", margin: "0 38px" },
  footer: { padding: "18px 24px 22px", textAlign: "center" },
  footerBrand: { color: "#374151", fontSize: "12px", fontWeight: 700, margin: 0 },
  footerText: { color: "#9ca3af", fontSize: "11px", margin: "5px 0 0" },
}
