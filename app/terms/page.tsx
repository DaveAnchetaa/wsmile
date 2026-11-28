import Link from "next/link"

export const metadata = {
  title: "Terms & Conditions | White Smile Dental Clinic",
  description: "Terms for using the White Smile patient portal.",
}

export default function TermsPage() {
  return <main className="mx-auto min-h-screen max-w-3xl px-6 py-12 text-gray-800">
    <Link href="/signup" className="text-sm font-medium text-primary hover:underline">← Back to sign up</Link>
    <h1 className="mt-8 text-3xl font-semibold tracking-tight text-gray-950">Terms &amp; Conditions</h1>
    <p className="mt-2 text-sm text-gray-500">White Smile Dental Clinic · Draft for clinic review · Version 2026-11-13 v2</p>
    <p className="mt-6 leading-7">These terms explain the basic rules for using the White Smile patient portal. The clinic should review and approve this draft before relying on it as its official terms.</p>
    <section className="mt-8 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Using your account</h2><p className="leading-7">Provide accurate account details, keep your password confidential, and tell the clinic if you believe someone else has accessed your account. Use the portal only for your own care and lawful communication with the clinic.</p></section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Appointments and care</h2><p className="leading-7">The schedule and billing panels currently contain demonstration data only. They do not book visits, record payments, or confirm clinic availability; contact the clinic directly to arrange care or discuss payment. Portal messages and information are not a substitute for emergency care or an in-person assessment. Contact emergency services for urgent or life-threatening symptoms.</p><p className="leading-7">Treatment decisions and consent are handled directly with your dental professional. Agreeing to these portal terms does not constitute consent to any dental procedure.</p></section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Your information</h2><p className="leading-7">Use of personal and health information is described in the <Link href="/privacy" className="font-medium text-primary underline">Privacy Notice</Link>. Keep your medical and contact information current and notify the clinic about changes relevant to your care.</p></section>
    <section className="mt-7 space-y-4">
      <h2 className="text-xl font-semibold text-gray-950">Health Information and Patient Responsibilities</h2>
      <div className="space-y-4">
        <div><h3 className="font-semibold text-gray-900">Your health information</h3><p className="mt-1 leading-7">Tell the clinic about health conditions, allergies, medications, pregnancy, or other changes that may affect your dental care. Please update this information when it changes.</p></div>
        <div><h3 className="font-semibold text-gray-900">Review with your dental team</h3><p className="mt-1 leading-7">Your dentist will review relevant information with you and discuss any precautions or restrictions before care. Contact the clinic if you are unsure whether something is important.</p></div>
        <div><h3 className="font-semibold text-gray-900">Accurate information</h3><p className="mt-1 leading-7">I will provide accurate contact and health information to the best of my knowledge and tell the clinic when it changes.</p></div>
        <div><h3 className="font-semibold text-gray-900">Questions and instructions</h3><p className="mt-1 leading-7">I will ask the dental team when I need clarification about my care and follow the care instructions discussed with me, or contact the clinic if I have difficulty doing so.</p></div>
        <div><h3 className="font-semibold text-gray-900">Appointments and communication</h3><p className="mt-1 leading-7">I will contact the clinic directly to arrange or change appointments, ask billing questions, or raise concerns about my care.</p></div>
      </div>
    </section>
    <section className="mt-7 space-y-3"><h2 className="text-xl font-semibold text-gray-950">Portal availability and support</h2><p className="leading-7">The clinic may update, maintain, or temporarily suspend portal features. Contact the clinic through its usual channels for help, corrections, or questions about these terms.</p></section>
  </main>
}
