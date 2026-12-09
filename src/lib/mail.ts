import "server-only"

import nodemailer, { type Transporter } from "nodemailer"

/** Email goes out through any SMTP server (Gmail/Workspace, Zoho, Brevo, SES…) set in the environment. */
export const mailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)

let transport: Transporter | null = null

export async function sendMail(msg: {
  to: string
  subject: string
  text: string
  attachments?: { filename: string; content: Buffer; contentType: string }[]
}) {
  if (!mailConfigured()) throw new Error("SMTP is not configured")
  const port = Number(process.env.SMTP_PORT) || 587
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  })
  await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, ...msg })
}
