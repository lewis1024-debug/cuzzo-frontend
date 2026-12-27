function getConfig() {
  const { TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET, TWILIO_VERIFY_SERVICE_SID } = process.env;
  if (!/^SK[0-9a-f]{32}$/i.test(TWILIO_API_KEY_SID || '') ||
      !TWILIO_API_KEY_SECRET ||
      !/^VA[0-9a-f]{32}$/i.test(TWILIO_VERIFY_SERVICE_SID || '')) {
    throw new Error('Twilio Verify is not configured');
  }
  return {
    serviceSid: TWILIO_VERIFY_SERVICE_SID,
    authorization: `Basic ${Buffer.from(`${TWILIO_API_KEY_SID}:${TWILIO_API_KEY_SECRET}`).toString('base64')}`
  };
}

async function requestVerify(resource, parameters) {
  const { serviceSid, authorization } = getConfig();
  const response = await fetch(`https://verify.twilio.com/v2/Services/${serviceSid}/${resource}`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(parameters),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const error = new Error('Twilio Verify request failed');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export const startVerification = (phone) => requestVerify('Verifications', { To: phone, Channel: 'sms' });
export const checkVerification = (verificationSid, code) => (
  requestVerify('VerificationCheck', { VerificationSid: verificationSid, Code: code })
);
