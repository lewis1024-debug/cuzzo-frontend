import { useEffect, useState } from 'react';
import api from '../api/userApi';
import './PhoneVerification.css';

export default function PhoneVerification({ phone, phoneVerified, onVerified, disabled = false }) {
  const [number, setNumber] = useState(phone || '');
  const [code, setCode] = useState('');
  const [sentPhone, setSentPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setNumber(phone || '');
  }, [phone]);

  const sendCode = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const submittedPhone = number.trim();
      const response = await api.post('/phone-verification/send', { phone: submittedPhone });
      setSentPhone(submittedPhone);
      setCode('');
      setMessage(response.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send a verification code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await api.post('/phone-verification/check', { code: code.trim() });
      onVerified(response.data);
      setSentPhone('');
      setCode('');
      setMessage('Phone number verified.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not verify the code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phone-verification">
      <label htmlFor="phone-verification-number">Phone number</label>
      <p>Enter your number with its country code, for example +2348012345678. Your profile is incomplete until your phone is verified.</p>
      {phoneVerified && <p role="status">Verified number: {phone}</p>}
      <div className="phone-verification-row">
        <input
          id="phone-verification-number"
          type="tel"
          autoComplete="tel"
          value={number}
          placeholder="+2348012345678"
          disabled={busy || disabled}
          onChange={(event) => {
            setNumber(event.target.value);
            setSentPhone('');
            setCode('');
            setError('');
            setMessage('');
          }}
        />
        <button type="button" onClick={sendCode} disabled={busy || disabled || !number.trim()}>
          {busy ? 'Please wait...' : sentPhone ? 'Resend code' : 'Send code'}
        </button>
      </div>
      {sentPhone && (
        <>
          <label htmlFor="phone-verification-code">Code sent to {sentPhone}</label>
          <div className="phone-verification-row">
            <input id="phone-verification-code" type="text" inputMode="numeric"
              autoComplete="one-time-code" value={code} maxLength={10}
              onChange={(event) => setCode(event.target.value)} disabled={busy || disabled} />
            <button type="button" onClick={verifyCode} disabled={busy || disabled || !code.trim()}>
              {busy ? 'Please wait...' : 'Verify code'}
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p className="phone-verification-error" role="alert">{error}</p>}
      <p>You can continue without verifying. Changes to your number are saved only after verification.</p>
    </div>
  );
}
