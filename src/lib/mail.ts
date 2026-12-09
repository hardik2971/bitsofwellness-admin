import "server-only"

import nodemailer, { type Transporter } from "nodemailer"

// Email goes out through any SMTP server (Gmail/Workspace, Zoho, Brevo, SES…) set in the environment.
// Either naming works: SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/MAIL_FROM, or the Laravel-style
// MAIL_HOST/MAIL_PORT/MAIL_USERNAME/MAIL_PASSWORD/MAIL_FROM_ADDRESS (+ MAIL_SCHEME smtp|smtps).
const env = (...keys: string[]) => keys.map((k) => process.env[k]?.trim()).find(Boolean) ?? ""

const config = () => ({
  host: env("SMTP_HOST", "MAIL_HOST"),
  port: Number(env("SMTP_PORT", "MAIL_PORT")) || 587,
  user: env("SMTP_USER", "MAIL_USERNAME"),
  // Gmail shows app passwords in groups of four ("abcd efgh ..."); the spaces aren't part of it.
  pass: env("SMTP_PASS", "MAIL_PASSWORD").replace(/\s+/g, ""),
  from: env("MAIL_FROM", "MAIL_FROM_ADDRESS"),
  scheme: env("MAIL_SCHEME").toLowerCase(),
})

export const mailConfigured = () => {
  const c = config()
  return Boolean(c.host && c.user && c.pass)
}

let transport: Transporter | null = null

export async function sendMail(msg: {
  to: string
  subject: string
  text: string
  attachments?: { filename: string; content: Buffer; contentType: string }[]
}) {
  if (!mailConfigured()) throw new Error("SMTP is not configured")
  const c = config()
  transport ??= nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.port === 465 || c.scheme === "smtps",
    auth: { user: c.user, pass: c.pass },
  })
  await transport.sendMail({ from: c.from ? `Bitsofwellness <${c.from}>` : c.user, ...msg })
}
