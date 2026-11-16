import * as React from "react"
import {
  Html,
  Head,
  Body,
  Container,
  Heading,
  Text,
  Section,
  Hr,
  Preview,
  Tailwind,
} from "@react-email/components"

interface EmailTemplateProps {
  firstName: string
  otp: string
}

export default function EmailTemplate({ firstName, otp }: EmailTemplateProps) {
  return (
    <Html>
      <Head>
        <style>{`
          @media only screen and (max-width: 600px) {
            .container-responsive { width: 100% !important; border-radius: 0 !important; }
            .px-responsive { padding-left: 24px !important; padding-right: 24px !important; }
            .header-responsive { padding-top: 28px !important; padding-bottom: 28px !important; }
            .heading-responsive { font-size: 19px !important; }
            .otp-box-responsive { max-width: 260px !important; padding-left: 20px !important; padding-right: 20px !important; }
            .otp-code-responsive { font-size: 30px !important; letter-spacing: 6px !important; }
          }
        `}</style>
      </Head>
      <Preview>Your White Smile verification code is {otp}</Preview>

      <Tailwind>
        <Body className="bg-slate-100 py-12 font-sans">
          <Container
            className="container-responsive mx-auto w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-sm"
          >

            {/* Header */}
            <Section className="header-responsive bg-red-600 px-10 py-9 text-center">
              <Text className="m-0 text-xl font-semibold tracking-tight text-white">
                White Smile
              </Text>
              <Text className="m-0 text-[11px] font-medium uppercase tracking-widest text-red-100">
                Dental Clinic
              </Text>
            </Section>

            {/* Content */}
            <Section className="px-responsive px-10 pb-2 pt-10 text-center">
              <Heading className="heading-responsive m-0 text-[22px] font-semibold text-slate-900">
                Verify your email address
              </Heading>

              <Text className="mx-auto mt-3 max-w-[380px] text-[15px] leading-6 text-slate-500">
                Hi {firstName}, use the code below to finish verifying your
                account.
              </Text>

              {/* OTP Box */}
              <Section className="otp-box-responsive mx-auto my-8 max-w-[300px] rounded-xl border-2 border-dashed border-red-300 bg-red-50 px-6 py-6">
                <Text className="m-0 text-[11px] font-semibold uppercase tracking-[3px] text-red-600">
                  Verification Code
                </Text>
                <Text className="otp-code-responsive m-0 mt-3 text-[36px] font-bold tracking-[8px] text-red-600">
                  {otp}
                </Text>
              </Section>

              <Text className="mx-auto max-w-[380px] text-[13px] leading-5 text-slate-400">
                Didn&apos;t request this code? You can safely ignore this
                email — your account is still secure.
              </Text>
            </Section>

            <Hr className="mx-responsive mx-10 my-8 border-slate-200" />

            {/* Security Notice */}
            <Section>
              <Text className="mx-auto max-w-[380px] text-center text-[12px] leading-5 text-slate-500">
                For your security, never share this code with anyone.
                White Smile staff will never ask you for your verification
                code by phone, or text.
              </Text>
            </Section>

            <Hr className="mx-responsive mx-10 my-8 border-slate-200" />

            {/* Footer */}
            <Section className="px-responsive border-slate-100 px-10 py-7 text-center">
              <Text className="m-0 text-[12px] text-slate-400">
                White Smile Dental Clinic
              </Text>
              <Text className="m-0 mt-1 text-[12px] text-slate-400">
                © {new Date().getFullYear()} White Smile. All rights reserved.
              </Text>
            </Section>

          </Container>
        </Body>
      </Tailwind>
    </Html>
  )
}