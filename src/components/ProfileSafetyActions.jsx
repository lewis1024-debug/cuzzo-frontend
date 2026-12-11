import { useState } from 'react';
import axios from 'axios';
import { Ban, Flag, X } from 'lucide-react';
import './ProfileSafetyActions.css';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
const reportReasons = ['Fake', 'Harassment', 'Inappropriate', 'Spam'];

export default function ProfileSafetyActions({ userId, onBlocked, onAction, menu = false }) {
  const [showReport, setShowReport] = useState(false);
  const [reason, setReason] = useState(reportReasons[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };

  const blockUser = async () => {
    try {
      await axios.post(`${API_URL}/api/block/${userId}`, {}, { headers });
      window.alert('User blocked');
      onAction?.();
      onBlocked?.(userId);
    } catch (err) {
      window.alert(err.response?.data?.message || 'Could not block this user. Please try again.');
    }
  };

  const submitReport = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await axios.post(`${API_URL}/api/report/${userId}`, { reason, details }, { headers });
      setShowReport(false);
      setDetails('');
      onAction?.();
      window.alert('Report submitted');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit your report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="safety-actions"
        role={menu ? 'group' : undefined}
        aria-label={menu ? 'Safety actions' : undefined}
      >
        <button type="button" role={menu ? 'menuitem' : undefined} className="safety-action-button" onClick={blockUser}>
          <Ban size={15} /> Block
        </button>
        <button type="button" role={menu ? 'menuitem' : undefined} className="safety-action-button" onClick={() => setShowReport(true)}>
          <Flag size={15} /> Report
        </button>
      </div>
      {showReport && (
        <div className="report-dialog-backdrop" onClick={() => setShowReport(false)}>
          <form
            className="report-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-dialog-title"
            onSubmit={submitReport}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="report-dialog-close"
              onClick={() => setShowReport(false)}
              aria-label="Close report dialog"
            >
              <X size={18} />
            </button>
            <h2 id="report-dialog-title">Report this user</h2>
            <label>
              Reason
              <select value={reason} onChange={(event) => setReason(event.target.value)}>
                {reportReasons.map((reportReason) => (
                  <option key={reportReason} value={reportReason}>{reportReason}</option>
                ))}
              </select>
            </label>
            <label>
              Details (optional)
              <textarea
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Share anything else that may help us review this report."
              />
            </label>
            {error && <p className="report-dialog-error" role="alert">{error}</p>}
            <button className="report-submit-button" type="submit" disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit report'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
