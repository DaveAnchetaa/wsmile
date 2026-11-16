import Link from "next/link"

export const metadata = {
  title: "Privacy Notice | White Smile Dental Clinic",
  description: "How White Smile Dental Clinic handles personal and dental health information.",
}

export default function PrivacyPage() {
  return <main className="mx-auto min-h-screen max-w-3xl px-6 py-12 text-gray-800">
    <Link href="/" className="text-sm font-medium text-red-700 hover:underline">← Back to White Smile</Link>
    <h1 className="mt-8 text-3xl font-semibold tracking-tight text-gray-950">Privacy Notice</h1>
    <p className="mt-2 text-sm text-gray-500">White Smile Dental Clinic · Effective October 6, 2026</p>
    <p className="mt-6 leading-7">This notice explains how White Smile Dental Clinic collects and uses personal information in this application. Dental and medical details are sensitive personal information under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173). We handle them for legitimate clinic operations and your care, with access limited to people who need them for those purposes.</p>

    <section className="mt-8 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Information we handle</h2><p className="leading-7">Depending on how you use the service, this includes your name, email address, birthdate and profile image; symptoms, medical alerts, dental charts, X-rays, risk assessments, care notes and recommendations; and messages with clinic staff. Authentication and security records may include session identifiers, IP address and browser details. The schedule, billing, inventory, analytics, and audit panels show demonstration data and do not write live records. Previously stored records are removed when the database migration for these panels is applied.</p></section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Why we use it</h2><p className="leading-7">We use information to create and secure accounts, provide and document dental care, communicate with you, and protect the service. Appointment and billing actions shown in demo panels are not submitted or confirmed; contact the clinic directly for scheduling or payment questions. We do not use patient health information for advertising. Information is shared only with authorized clinic personnel and service providers needed to operate the application, subject to appropriate safeguards.</p></section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Storage and protection</h2><p className="leading-7">The application stores account and clinic records in its database and may store profile images and X-rays with its file-storage provider. We use authenticated access controls, but no online service can guarantee absolute security. Please use a unique password and sign out on shared devices.</p></section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Retention</h2><p className="leading-7">We retain information while needed for care, clinic operations, security, and applicable legal or professional recordkeeping duties. Retention periods depend on the record type. When information is no longer needed, it should be securely deleted or de-identified in accordance with the clinic’s retention procedures.</p></section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Your rights and requests</h2><p className="leading-7">Subject to the Data Privacy Act and other applicable requirements, you may ask to access or correct your information, object to or restrict certain processing, request erasure or blocking where applicable, and raise a concern with the National Privacy Commission. Requests may require identity verification. Some records may need to be retained for legal, clinical, or safety reasons; the clinic will explain the outcome of a request.</p><p className="leading-7">To make a request or ask a privacy question, contact the clinic directly through the contact details provided by your White Smile clinic. Please do not send passwords or detailed medical information through ordinary email.</p></section>
  </main>
}
