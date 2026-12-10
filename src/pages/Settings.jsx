import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { getProfileImage } from '../utils/avatar';
import { useAuth } from '../context/AuthContext';
import './Settings.css';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

export default function Settings() {
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const navigate = useNavigate();
  const { logout } = useAuth();

  const fetchBlockedUsers = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/api/blocked`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setBlockedUsers(Array.isArray(response.data) ? response.data : []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load blocked users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBlockedUsers();
  }, [fetchBlockedUsers]);

  const unblockUser = async (userId) => {
    try {
      await axios.post(`${API_URL}/api/unblock/${userId}`, {}, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setBlockedUsers((users) => users.filter((user) => user._id !== userId));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not unblock this user.');
    }
  };

  const deleteAccount = async () => {
    if (deleteConfirmation !== 'DELETE' || deletingAccount) return;

    setDeletingAccount(true);
    setDeleteError('');
    try {
      await axios.delete(`${API_URL}/api/users/me`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      logout();
      navigate('/register', { replace: true, state: { accountDeleted: true } });
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'Could not delete your account. Please try again.');
      setDeletingAccount(false);
    }
  };

  const closeDeleteConfirmation = () => {
    if (deletingAccount) return;
    setShowDeleteConfirmation(false);
    setDeleteConfirmation('');
    setDeleteError('');
  };

  return (
    <main className="settings-page">
      <section className="settings-card">
        <button type="button" className="settings-back-button" onClick={() => navigate('/profile')}>
          Back to profile
        </button>
        <h1>Settings</h1>
        <section className="blocked-users-section" aria-labelledby="blocked-users-heading">
          <h2 id="blocked-users-heading">Blocked users</h2>
          <p>People you block won’t appear in your swipe deck, matches, or chats.</p>
          {error && <div className="settings-error" role="alert">{error}</div>}
          {loading ? (
            <p className="settings-empty">Loading blocked users…</p>
          ) : blockedUsers.length === 0 ? (
            <p className="settings-empty">You haven’t blocked anyone.</p>
          ) : (
            <ul className="blocked-users-list">
              {blockedUsers.map((user) => (
                <li className="blocked-user-row" key={user._id}>
                  <img src={getProfileImage(user.profilePic, user.name)} alt="" />
                  <span>{user.name || 'Cuzzo user'}</span>
                  <button type="button" onClick={() => unblockUser(user._id)}>Unblock</button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="delete-account-section" aria-labelledby="delete-account-heading">
          <h2 id="delete-account-heading">Delete Account</h2>
          <p>Permanently delete your account and its associated data.</p>
          <button
            type="button"
            className="delete-account-button"
            onClick={() => setShowDeleteConfirmation(true)}
          >
            Delete Account
          </button>
        </section>
      </section>
      {showDeleteConfirmation && (
        <div className="delete-account-overlay">
          <section
            className="delete-account-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-dialog-heading"
          >
            <h2 id="delete-account-dialog-heading">Delete Account</h2>
            <p>Are you sure? This cannot be undone.</p>
            <label htmlFor="delete-account-confirmation">Type DELETE to confirm</label>
            <input
              id="delete-account-confirmation"
              type="text"
              autoComplete="off"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              disabled={deletingAccount}
            />
            {deleteError && <div className="settings-error" role="alert">{deleteError}</div>}
            <div className="delete-account-dialog-actions">
              <button type="button" onClick={closeDeleteConfirmation} disabled={deletingAccount}>
                Cancel
              </button>
              <button
                type="button"
                className="delete-account-button"
                onClick={deleteAccount}
                disabled={deleteConfirmation !== 'DELETE' || deletingAccount}
              >
                {deletingAccount ? 'Deleting…' : 'Delete Account'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
