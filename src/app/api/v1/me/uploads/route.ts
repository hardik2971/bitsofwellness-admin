import { badRequest, handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { saveUpload } from "@/lib/storage"

/** Meal photos, chat photos and medical reports (images or PDF). */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  await sessionUser(req)
  const form = await req.formData().catch(() => badRequest("Send the file as multipart form data"))
  const file = form.get("file")
  if (!(file instanceof File)) badRequest("No file uploaded")
  try {
    return Response.json({ url: absoluteUrl(req, await saveUpload(file, { allowPdf: true })) }, { status: 201 })
  } catch (e) {
    badRequest(e instanceof Error ? e.message : "Upload failed")
  }
})
