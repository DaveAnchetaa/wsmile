const CLINIC_TIME_ZONE = "Asia/Manila"

/** Clinic appointment start times are allowed from 7:00 AM through 7:00 PM Manila time. */
export function isWithinClinicAppointmentHours(value: unknown) {
  if (typeof value !== "string") return false
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return false

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CLINIC_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ""
  const minutes = Number(part("hour")) * 60 + Number(part("minute"))

  return minutes >= 7 * 60 && minutes <= 19 * 60
}
