export const DAILY_APPOINTMENT_LIMIT = 70
export const DAILY_APPOINTMENT_LIMIT_ERROR = "APPOINTMENT_DAILY_LIMIT_REACHED"

export function isDailyAppointmentLimitError(error: unknown) {
  return typeof error === "object"
    && error !== null
    && "message" in error
    && typeof error.message === "string"
    && error.message.includes(DAILY_APPOINTMENT_LIMIT_ERROR)
}
