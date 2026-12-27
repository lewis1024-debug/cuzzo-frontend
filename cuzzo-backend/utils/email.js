export const sendEmailViaResend = async ({ to, subject, html, text, replyTo }) => {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY must be configured to send emails');
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.FROM_EMAIL || 'onboarding@resend.dev',
      to: [to],
      subject,
      html,
      text,
      ...(replyTo && { reply_to: replyTo }),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Resend failed to send email');
  }
  return data;
};
