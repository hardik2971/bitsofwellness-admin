const MAX_SIDE = 1600
const SMALL_ENOUGH = 1024 * 1024

/**
 * Makes a photo fit for uploading: big ones are scaled down (Vercel refuses requests over 4.5 MB),
 * and types the server doesn't take (AVIF, or HEIC in Safari) become WEBP or JPG.
 */
export async function shrinkImage(file: File): Promise<File> {
  const accepted = /^image\/(jpeg|png|webp|gif)$/.test(file.type)
  if (accepted && (file.type === "image/gif" || file.size <= SMALL_ENOUGH)) return file

  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error("This photo can't be opened here. Save it as a JPG or PNG and try again.")
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85))
  let blob = await encode("image/webp")
  if (blob?.type !== "image/webp") {
    // Safari can't write WEBP. JPG has no transparency, so see-through areas become white.
    ctx.globalCompositeOperation = "destination-over"
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    blob = await encode("image/jpeg")
  }
  if (!blob) throw new Error("This photo couldn't be prepared. Save it as a JPG or PNG and try again.")
  return new File([blob], blob.type === "image/webp" ? "photo.webp" : "photo.jpg", { type: blob.type })
}
