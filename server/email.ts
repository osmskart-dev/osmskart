import nodemailer from 'nodemailer';

export type EmailProvider = 'resend' | 'smtp' | 'webhook' | 'none';

export interface EmailSendResult {
  sent: boolean;
  provider: EmailProvider;
  error?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderControls(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ').trim();
}

export function getEmailProviderStatus(): { configured: boolean; provider: EmailProvider } {
  if (process.env.RESEND_API_KEY?.trim()) {
    return { configured: true, provider: 'resend' };
  }
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return { configured: true, provider: 'smtp' };
  }
  if (process.env.NOTIFICATION_WEBHOOK_URL?.trim()) {
    return { configured: true, provider: 'webhook' };
  }
  return { configured: false, provider: 'none' };
}

export async function sendContactEmailToAdmin(params: {
  to: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  subject: string;
  message: string;
  messageId: string;
  createdAt: string;
}): Promise<EmailSendResult> {
  const safeSubject = stripHeaderControls(`[OSMSKART Contact Us] ${params.subject || params.customerName}`);
  const safeReplyTo = stripHeaderControls(params.customerEmail);
  const safeTo = stripHeaderControls(params.to || 'osmskart@gmail.com');

  const textBody = [
    'New customer query received via OSMSKART Contact Us form.',
    '',
    `Reference ID: ${params.messageId}`,
    `Submitted At: ${params.createdAt}`,
    `Customer Name: ${params.customerName}`,
    `Customer Email: ${params.customerEmail}`,
    params.customerPhone ? `Phone / WhatsApp: ${params.customerPhone}` : '',
    `Subject: ${params.subject || 'Customer Query'}`,
    '',
    'Message:',
    params.message,
  ]
    .filter((line, idx) => line !== '' || idx === 1 || idx === 7)
    .join('\n');

  const phoneRow = params.customerPhone
    ? `<tr>
            <td style="padding: 6px 0; color: #64748b;"><strong>Phone</strong></td>
            <td style="padding: 6px 0; color: #0f172a;">${escapeHtml(params.customerPhone)}</td>
          </tr>`
    : '';

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0f172a; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">New Contact Us Customer Query</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">OSMSKART Admin Alert &bull; Ref: ${escapeHtml(params.messageId)}</p>
      </div>
      <div style="padding: 24px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px;">
          <tr>
            <td style="padding: 6px 0; color: #64748b; width: 120px;"><strong>From</strong></td>
            <td style="padding: 6px 0; color: #0f172a;">${escapeHtml(params.customerName)}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #64748b;"><strong>Reply-To</strong></td>
            <td style="padding: 6px 0;"><a href="mailto:${escapeHtml(params.customerEmail)}" style="color: #1d4ed8;">${escapeHtml(params.customerEmail)}</a></td>
          </tr>
          ${phoneRow}
          <tr>
            <td style="padding: 6px 0; color: #64748b;"><strong>Subject</strong></td>
            <td style="padding: 6px 0; color: #0f172a;">${escapeHtml(params.subject || 'Customer Query')}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #64748b;"><strong>Time</strong></td>
            <td style="padding: 6px 0; color: #475569;">${escapeHtml(params.createdAt)}</td>
          </tr>
        </table>
        <div style="border-top: 1px solid #e2e8f0; padding-top: 16px;">
          <p style="margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Message</p>
          <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #1e293b; white-space: pre-wrap;">${escapeHtml(params.message)}</p>
        </div>
      </div>
    </div>
  `.trim();

  // Option 1: Resend HTTPS API (recommended for Vercel serverless)
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from = process.env.RESEND_FROM?.trim() || 'OSMSKART Support <onboarding@resend.dev>';
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [safeTo],
          reply_to: safeReplyTo,
          subject: safeSubject,
          text: textBody,
          html: htmlBody,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        console.error('Resend email dispatch failed:', resp.status, errBody.slice(0, 300));
        return { sent: false, provider: 'resend', error: `Resend HTTP ${resp.status}` };
      }
      return { sent: true, provider: 'resend' };
    } catch (err) {
      console.error('Resend email dispatch error:', err instanceof Error ? err.message : err);
      return { sent: false, provider: 'resend', error: 'Resend request failed' };
    }
  }

  // Option 2: SMTP via nodemailer (works directly with Gmail App Password)
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    const inferredHost = smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '';
    const smtpHost = process.env.SMTP_HOST?.trim() || inferredHost;
    const smtpPort = Number(process.env.SMTP_PORT || 465);
    const smtpFrom = process.env.SMTP_FROM?.trim() || `OSMSKART Support <${smtpUser}>`;

    if (!smtpHost) {
      return { sent: false, provider: 'smtp', error: 'SMTP_HOST missing' };
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      });

      await transporter.sendMail({
        from: smtpFrom,
        to: safeTo,
        replyTo: safeReplyTo,
        subject: safeSubject,
        text: textBody,
        html: htmlBody,
      });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      console.error('SMTP email dispatch error:', err instanceof Error ? err.message : err);
      return { sent: false, provider: 'smtp', error: 'SMTP delivery failed' };
    }
  }

  return { sent: false, provider: 'none' };
}
