import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { expireOldWins, publicWin, spin } from "@/lib/spin"

/**
 * Spins the wheel for the signed-in user. The prize is drawn here, with the odds set in the
 * admin panel, and saved straight away. `rewards` is the wheel to show, `win.rewardId` where it
 * stops. Spinning again too soon returns the earlier prize with isNew: false.
 */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const body = (await req.json().catch(() => null)) as { label?: unknown } | null
  // Old app builds picked the prize on the phone and sent it here.
  if (body?.label) throw new HttpError(410, "Please update the Bitsofwellness app to use Spin & Win.")
  const user = await sessionUser(req)
  const { win, isNew, nextSpinAt, rewards } = await spin(user)
  return Response.json({ win: publicWin(win), isNew, nextSpinAt, rewards }, { status: isNew ? 201 : 200 })
})

/** The signed-in user's prizes and whether each code can still be used. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone } = await sessionUser(req)
  await expireOldWins()
  const wins = await prisma.spinWin.findMany({ where: { phone }, orderBy: { id: "desc" }, take: 50 })
  return Response.json(wins.map(publicWin))
})
