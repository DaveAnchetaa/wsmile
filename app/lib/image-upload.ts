export const MAX_IMAGE_UPLOAD_BYTES = 100 * 1024

const MAX_IMAGE_DIMENSION = 2400

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error("Unable to compress this image."))
    }, "image/jpeg", quality)
  })
}

export async function compressImageToUploadLimit(file: File) {
  if (file.size <= MAX_IMAGE_UPLOAD_BYTES) return file
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file to upload.")

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("This image could not be opened for compression.")
  }

  try {
    const initialScale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height))
    let width = Math.max(1, Math.round(bitmap.width * initialScale))
    let height = Math.max(1, Math.round(bitmap.height * initialScale))
    const canvas = document.createElement("canvas")
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Image compression is unavailable in this browser.")

    for (let resizeAttempt = 0; resizeAttempt < 14; resizeAttempt++) {
      canvas.width = width
      canvas.height = height
      context.fillStyle = "#ffffff"
      context.fillRect(0, 0, width, height)
      context.drawImage(bitmap, 0, 0, width, height)

      for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42, 0.32, 0.22, 0.14]) {
        const compressed = await canvasToJpeg(canvas, quality)
        if (compressed.size <= MAX_IMAGE_UPLOAD_BYTES) {
          const name = file.name.replace(/\.[^.]+$/, "") || "image"
          return new File([compressed], `${name}.jpg`, {
            type: "image/jpeg",
            lastModified: file.lastModified,
          })
        }
      }

      if (width <= 128 || height <= 128) break
      width = Math.max(128, Math.round(width * 0.8))
      height = Math.max(128, Math.round(height * 0.8))
    }
  } finally {
    bitmap.close()
  }

  throw new Error("This image could not be reduced to 100 KB. Choose a smaller image and try again.")
}
