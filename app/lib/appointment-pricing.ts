const treatmentFees: Record<string, number> = {
  consultation: 500,
  "panoramic x-ray": 1000,
}

export function getAppointmentFee(treatment: string | null | undefined) {
  if (!treatment) return null
  return treatmentFees[treatment.trim().toLowerCase()] ?? null
}
