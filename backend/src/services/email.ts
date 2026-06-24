export async function sendPreviewEmail(
  to: string,
  businessName: string,
  previewUrl: string
): Promise<void> {
  const key = process.env.RESEND_API_KEY
  if (!key) throw new Error('RESEND_API_KEY not set')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'LeadPeek <hello@leadpeek.io>',
      to: [to],
      subject: `Your new website is ready — ${businessName}`,
      html: buildEmailHtml(businessName, previewUrl),
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Unknown error' })) as { message: string }
    throw new Error(`Email failed: ${err.message}`)
  }
}

function buildEmailHtml(businessName: string, url: string): string {
  return `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:40px 24px;background:#f8fafc">
  <div style="background:white;border-radius:16px;padding:40px;border:1px solid #e2e8f0">
    <h1 style="color:#1e293b;font-size:22px;margin:0 0 16px">Hi ${businessName} 👋</h1>
    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 8px">
      We noticed your business doesn't have a website yet — so we went ahead and built one for you.
    </p>
    <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 28px">
      It's completely free to view. If you'd like to keep it, we can talk about next steps.
    </p>
    <a href="${url}" style="display:inline-block;background:#2563eb;color:white;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;margin-bottom:28px">
      View Your Website →
    </a>
    <p style="color:#94a3b8;font-size:13px;margin:0">Just reply to this email if you have any questions.</p>
  </div>
</div>`
}
