export function TreatmentConsentContent({ procedureName }: { procedureName: string }) {
  const procedure = procedureName || "the procedure"

  return <div className="space-y-6 text-sm leading-7 text-slate-700">
    <section>
      <h2 className="font-semibold text-slate-900">Procedure and purpose</h2>
      <p className="mt-1">Your dentist should explain why {procedure} is recommended and what it is intended to address. Ask your dentist to explain anything that is unclear or specific to your case.</p>
    </section>
    <section>
      <h2 className="font-semibold text-slate-900">Benefits, material risks, and alternatives</h2>
      <p className="mt-1">Your dentist should explain the expected benefits, material risks and limitations, reasonable alternatives (including no treatment where appropriate), and answer your questions before you decide. Ask your dentist to discuss details specific to your case.</p>
    </section>
    <section>
      <h2 className="font-semibold text-slate-900">Your decision</h2>
      <p className="mt-1">You may ask questions and should have time to consider the information. Tell your dentist if you do not understand, need more information, or do not wish to proceed. The clinic should document any procedure-specific discussion and consent in the approved clinical record.</p>
    </section>
  </div>
}
