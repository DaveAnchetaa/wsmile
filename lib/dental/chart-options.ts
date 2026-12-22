export const DENTAL_CHART_TOOTH_NUMBERS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48,
  51, 52, 53, 54, 55, 61, 62, 63, 64, 65, 71, 72, 73, 74, 75, 81, 82, 83, 84, 85,
])

export const DENTAL_CHART_SURFACES = [
  "mesial",
  "distal",
  "buccal",
  "lingual",
  "occlusal",
] as const

export type DentalChartSurface = (typeof DENTAL_CHART_SURFACES)[number]

export const DENTAL_CHART_CONDITIONS = [
  { key: "decayed", label: "Decayed / Urgent", color: "#dc2626" },
  { key: "missing", label: "Missing Tooth", color: "#9ca3af" },
  { key: "bridge", label: "Bridge Pontic", color: "#86efac" },
  { key: "reset", label: "Reset Action", color: "#fca5a5" },
  { key: "attrition", label: "Attrition", color: "#9333ea" },
  { key: "mobile", label: "Mobile", color: "#b45309" },
  { key: "partial", label: "Partially Impacted", color: "#d6b98c" },
  { key: "extraction", label: "For Extraction", color: "#f59e0b" },
  { key: "caries", label: "Recurrent Caries", color: "#991b1b" },
  { key: "filled", label: "Filled / Composite", color: "#1d4ed8" },
  { key: "implant", label: "Implant", color: "#0d9488" },
  { key: "abutment", label: "Abutment", color: "#166534" },
  { key: "abrasion", label: "Abrasion", color: "#f87171" },
  { key: "abfraction", label: "Abfraction", color: "#7f1d1d" },
  { key: "impacted", label: "Impacted", color: "#92400e" },
  { key: "unerupted", label: "Unerupted", color: "#fde68a" },
  { key: "rct", label: "RCT Treated", color: "#14b8a6" },
  { key: "healthy", label: "Healthy / Sound", color: "#e5e7eb" },
] as const

export type DentalChartCondition = (typeof DENTAL_CHART_CONDITIONS)[number]["key"] | `custom:${string}`

// Keep saved surfaces readable even in browsers without the local palette.
export function customCondition(key: unknown) {
  if (typeof key !== "string") return null
  const match = /^custom:(#[0-9a-f]{6}):([\p{L}\p{N}][\p{L}\p{M}\p{N} /&().,'+\-]{0,47})$/u.exec(key)
  if (!match) return null
  const [, color, label] = match
  if (label !== label.trim() || DENTAL_CHART_CONDITIONS.some(item => item.label.toLowerCase() === label.toLowerCase())) return null
  return { key: key as DentalChartCondition, color, label }
}
