/**
 * QuazLink Official Outbound Email Service (powered by Resend REST API)
 * Sends branded HTML emails from `QuazLink Support <support@quazlink.site>`.
 */

const RESEND_API_URL = 'https://api.resend.com/emails';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SendSupportReplyParams {
  to: string;
  customerName?: string | null;
  ticketId: string;
  subject: string;
  replyText: string;
  originalMessage?: string | null;
  repliedBy?: string | null;
}

export async function sendEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn('[EmailService] RESEND_API_KEY not configured — skipping outbound email.');
    return { ok: false, error: 'RESEND_API_KEY not configured' };
  }

  const from = params.from || process.env.EMAIL_FROM || 'QuazLink Support <support@quazlink.site>';
  const replyTo = params.replyTo || process.env.EMAIL_REPLY_TO || 'support@quazlink.site';

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(params.to) ? params.to : [params.to],
        subject: params.subject,
        html: params.html,
        ...(params.text ? { text: params.text } : {}),
        reply_to: replyTo,
      }),
    });

    const body = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      const msg = body?.message || body?.error || `HTTP ${res.status}`;
      console.warn(`[EmailService] Resend send failed (${res.status}): ${msg}`);
      return { ok: false, error: msg };
    }

    console.log(`📧 [EmailService] Sent email to ${params.to} (id: ${body?.id})`);
    return { ok: true, id: body?.id };
  } catch (err: any) {
    console.error('[EmailService] Network error:', err?.message || err);
    return { ok: false, error: err?.message || 'Network error' };
  }
}

export async function sendSupportReplyEmail(params: SendSupportReplyParams) {
  const shortTicket = params.ticketId.slice(0, 8);
  const safeName = escapeHtml(params.customerName || 'Customer');
  const safeSubject = escapeHtml(params.subject || 'Support Inquiry');
  const safeReply = escapeHtml(params.replyText).replace(/\n/g, '<br/>');
  const safeOriginal = params.originalMessage
    ? escapeHtml(params.originalMessage).replace(/\n/g, '<br/>')
    : '';
  const hasArabic = /[\u0600-\u06FF]/.test(`${params.subject} ${params.replyText}`);
  const dir = hasArabic ? 'rtl' : 'ltr';
  const align = hasArabic ? 'right' : 'left';

  const html = `<!DOCTYPE html>
<html lang="${hasArabic ? 'ar' : 'en'}" dir="${dir}">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#05080F;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#E5E7EB;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#05080F;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#0B1220;border:1px solid #1F2937;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #1F2937;background:linear-gradient(135deg,#082F49 0%,#0B1220 100%);text-align:${align};">
              <div style="font-size:18px;font-weight:800;color:#FFFFFF;letter-spacing:-0.3px;">QuazLink <span style="color:#22D3EE;">Support</span></div>
              <div style="font-size:12px;color:#9CA3AF;margin-top:4px;font-family:monospace;">Ticket #${shortTicket}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;text-align:${align};">
              <p style="margin:0 0 16px;font-size:14px;color:#D1D5DB;">
                ${hasArabic ? `مرحباً ${safeName}،` : `Hello ${safeName},`}
              </p>
              <p style="margin:0 0 18px;font-size:13px;color:#9CA3AF;">
                ${hasArabic ? `رد جديد من فريق دعم QuazLink على تذكرتك بخصوص: <strong style="color:#FFFFFF;">${safeSubject}</strong>` : `New reply from QuazLink Support regarding: <strong style="color:#FFFFFF;">${safeSubject}</strong>`}
              </p>
              <div style="background-color:#070B14;border:1px solid #0E7490;border-radius:12px;padding:18px 20px;font-size:14px;line-height:1.7;color:#F3F4F6;margin-bottom:22px;">
                ${safeReply}
              </div>
              ${
                safeOriginal
                  ? `<div style="border-top:1px solid #1F2937;padding-top:14px;margin-top:14px;">
                      <div style="font-size:11px;color:#6B7280;margin-bottom:6px;">${hasArabic ? 'رسالتك الأصلية:' : 'Your original message:'}</div>
                      <div style="font-size:12px;color:#9CA3AF;line-height:1.6;">${safeOriginal}</div>
                    </div>`
                  : ''
              }
              <div style="margin-top:26px;text-align:center;">
                <a href="https://app.quazlink.site/contact" style="display:inline-block;padding:12px 24px;border-radius:10px;background-color:#06B6D4;color:#05080F;font-weight:700;font-size:13px;text-decoration:none;">
                  ${hasArabic ? 'عرض التذكرة على المنصة' : 'View Ticket on QuazLink'}
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;border-top:1px solid #1F2937;background-color:#070B14;font-size:11px;color:#6B7280;text-align:center;">
              ${hasArabic ? 'يمكنك الرد مباشرة على هذا الإيميل وسيتلقى فريق الدعم ردك فوراً.' : 'You can reply directly to this email and our support team will receive it immediately.'}
              <br/>QuazLink Platform • support@quazlink.site
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const emailSubject = `[QuazLink #${shortTicket}] Re: ${params.subject || 'Support Inquiry'}`;
  const text = `${hasArabic ? `مرحباً ${params.customerName || ''}` : `Hello ${params.customerName || ''}`},\n\n${params.replyText}\n\n---\nQuazLink Support (support@quazlink.site)\nTicket #${shortTicket}`;

  return sendEmail({
    to: params.to,
    subject: emailSubject,
    html,
    text,
  });
}

export async function sendVerificationCodeEmail(params: {
  to: string;
  name?: string | null;
  code: string;
}) {
  const safeName = escapeHtml(params.name || 'there');
  const safeCode = escapeHtml(params.code);

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#05080F;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#E5E7EB;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#05080F;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#0B1220;border:1px solid #1F2937;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #1F2937;background:linear-gradient(135deg,#082F49 0%,#0B1220 100%);text-align:center;">
              <div style="font-size:20px;font-weight:800;color:#FFFFFF;letter-spacing:-0.3px;">QuazLink <span style="color:#22D3EE;">Verification</span></div>
              <div style="font-size:12px;color:#9CA3AF;margin-top:4px;">Confirm your email address</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px;text-align:center;">
              <p style="margin:0 0 12px;font-size:14px;color:#D1D5DB;">
                Hello ${safeName}, / مرحباً ${safeName}
              </p>
              <p style="margin:0 0 24px;font-size:13px;color:#9CA3AF;line-height:1.6;">
                Enter this 6-digit verification code on QuazLink to activate your account:<br/>
                أدخل كود التحقق المكون من 6 أرقام لتفعيل حسابك على منصة QuazLink:
              </p>
              <div style="display:inline-block;background-color:#070B14;border:1px solid #06B6D4;border-radius:14px;padding:18px 34px;margin-bottom:24px;">
                <span style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#22D3EE;">${safeCode}</span>
              </div>
              <p style="margin:0;font-size:12px;color:#6B7280;line-height:1.6;">
                This code expires in <strong style="color:#D1D5DB;">15 minutes</strong>. If you didn&apos;t request this, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px;border-top:1px solid #1F2937;background-color:#070B14;font-size:11px;color:#6B7280;text-align:center;">
              QuazLink Platform • support@quazlink.site
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendEmail({
    to: params.to,
    subject: `${params.code} is your QuazLink verification code`,
    html,
    text: `Your QuazLink verification code is: ${params.code}\n\nThis code expires in 15 minutes.`,
    from: process.env.EMAIL_FROM || 'QuazLink Support <support@quazlink.site>',
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name?: string | null;
  resetUrl: string;
}) {
  const safeName = escapeHtml(params.name || 'there');
  const safeUrl = escapeHtml(params.resetUrl);

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#05080F;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#E5E7EB;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#05080F;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#0B1220;border:1px solid #1F2937;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #1F2937;background:linear-gradient(135deg,#082F49 0%,#0B1220 100%);text-align:center;">
              <div style="font-size:20px;font-weight:800;color:#FFFFFF;letter-spacing:-0.3px;">QuazLink <span style="color:#22D3EE;">Security</span></div>
              <div style="font-size:12px;color:#9CA3AF;margin-top:4px;">Password Reset Request</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px;text-align:center;">
              <p style="margin:0 0 12px;font-size:14px;color:#D1D5DB;">
                Hello ${safeName}, / مرحباً ${safeName}
              </p>
              <p style="margin:0 0 24px;font-size:13px;color:#9CA3AF;line-height:1.6;">
                We received a request to reset your QuazLink password. Click the button below to choose a new password:<br/>
                تلقينا طلباً لإعادة تعيين كلمة المرور لحسابك. اضغط على الزر بالأسفل لاختيار كلمة مرور جديدة:
              </p>
              <a href="${safeUrl}" style="display:inline-block;background:linear-gradient(135deg,#06B6D4 0%,#10B981 100%);color:#020617;text-decoration:none;font-size:14px;font-weight:800;padding:14px 32px;border-radius:12px;margin-bottom:24px;">
                Reset Password →
              </a>
              <p style="margin:0 0 10px;font-size:11px;color:#6B7280;word-break:break-all;">
                Or open this link:<br/>
                <a href="${safeUrl}" style="color:#22D3EE;">${safeUrl}</a>
              </p>
              <p style="margin:12px 0 0;font-size:12px;color:#6B7280;line-height:1.6;">
                This link expires in <strong style="color:#D1D5DB;">30 minutes</strong> and can only be used once. If you didn&apos;t request this, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px;border-top:1px solid #1F2937;background-color:#070B14;font-size:11px;color:#6B7280;text-align:center;">
              QuazLink Platform • support@quazlink.site
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendEmail({
    to: params.to,
    subject: 'Reset your QuazLink password',
    html,
    text: `Reset your QuazLink password using this link (expires in 30 minutes):\n${params.resetUrl}\n\nIf you didn't request this, ignore this email.`,
    from: process.env.EMAIL_FROM || 'QuazLink Support <support@quazlink.site>',
  });
}
