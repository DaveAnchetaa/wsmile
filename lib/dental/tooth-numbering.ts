export const UPPER_PERMANENT_TOOTH_ORDER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28] as const
export const LOWER_PERMANENT_TOOTH_ORDER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38] as const
export const UPPER_PRIMARY_TOOTH_ORDER = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65] as const
export const LOWER_PRIMARY_TOOTH_ORDER = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75] as const

/** Maps a primary FDI tooth to the matching position on the permanent model. */
export function modelToothNumber(chartToothNumber: number) {
  const quadrant = Math.floor(chartToothNumber / 10)
  const position = chartToothNumber % 10
  if (quadrant >= 1 && quadrant <= 4 && position >= 1 && position <= 8) return chartToothNumber
  const primaryToPermanentQuadrant: Record<number, number> = { 5: 1, 6: 2, 7: 3, 8: 4 }
  const permanentQuadrant = primaryToPermanentQuadrant[quadrant]
  if (!permanentQuadrant || position < 1 || position > 5) return null
  return permanentQuadrant * 10 + position
}
