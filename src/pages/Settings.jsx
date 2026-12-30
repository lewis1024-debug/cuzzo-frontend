import { useCallback, useEffect, useRef, useState } from 'react';
import userApi from '../api/userApi';
import { apiBaseUrl as API_URL } from '../apiConfig';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, LogOut, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrivacy } from '../context/PrivacyContext';
import { getProfileImage } from '../utils/avatar';
import HelpChatbot from '../components/HelpChatbot';
import UsernameSettings from '../components/UsernameSettings';
import EmailPreferences from '../components/EmailPreferences';
import { isChatSetting, loadAppSettings, mergeAccountChatSettings, saveAppSettings, toAccountChatSetting } from '../utils/appSettings';
import './Settings.css';

const REMOTE_SETTINGS = new Set([
  'whoCanMessage',
  'readReceipts',
  'messageNotifications',
  'matchNotifications',
  'sound'
]);
const WALLPAPERS = [
  { value: 'midnight', label: 'Midnight' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'forest', label: 'Forest' },
  { value: 'sunset', label: 'Sunset' },
  { value: 'lavender', label: 'Lavender' },
  { value: 'peach', label: 'Peach' },
  { value: 'galaxy', label: 'Galaxy' },
  { value: 'mono', label: 'Mono' }
];
const BUBBLE_COLORS = [
  { value: 'coral', label: 'Coral' },
  { value: 'blue', label: 'Blue' },
  { value: 'violet', label: 'Violet' },
  { value: 'green', label: 'Green' },
  { value: 'pink', label: 'Pink' },
  { value: 'gold', label: 'Gold' }
];
const FONT_SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' }
];

function ToggleRow({ title, description, checked, onChange }) {
  return (
    <div className="settings-row">
      <div className="settings-row-copy">
        <strong>{title}</strong>
        {description && <span>{description}</span>}
      </div>
      <button
        type="button"
        className={`settings-toggle ${checked ? 'is-on' : ''}`}
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function ChoiceButtons({ label, value, options, onChange }) {
  return (
    <div className="settings-choice-group" role="group" aria-label={label}>
      <span className="settings-control-label">{label}</span>
      <div className="settings-choice-buttons">
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            className={value === option.value ? 'is-selected' : ''}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Settings() {
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [settings, setSettings] = useState(() => loadAppSettings());
  const [toast, setToast] = useState('');
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [showDeactivateConfirmation, setShowDeactivateConfirmation] = useState(false);
  const [deactivationReasons, setDeactivationReasons] = useState([]);
  const [deactivationReason, setDeactivationReason] = useState('');
  const [loadingReasons, setLoadingReasons] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const pendingChat = useRef({});
  const chatSaveTimer = useRef(null);
  // Captured at first render, so a tap made before the request starts still counts as a change.
  const settingsAtMount = useRef(settings);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const userId = user?._id || user?.id;
  const { openPreferences } = usePrivacy();
  const token = localStorage.getItem('token');
  const email = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null')?.email || user?.email || '';
    } catch {
      return user?.email || '';
    }
  })();

  const fetchBlockedUsers = useCallback(async () => {
    try {
      const response = await userApi.get(`${API_URL}/blocked`, {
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

  useEffect(() => {
    let active = true;
    const fetchSettings = async () => {
      try {
        const response = await userApi.get(`${API_URL}/profile/settings`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!active) return;
        const current = loadAppSettings(userId);
        const nextSettings = { ...mergeAccountChatSettings(current, settingsAtMount.current, response.data), ...response.data };
        setSettings(nextSettings);
        saveAppSettings(nextSettings, userId);
        setSettingsError('');
      } catch (err) {
        if (active) {
          setSettingsError(err.response?.data?.message || 'Could not load account preferences.');
        }
      }
    };
    if (token) fetchSettings();
    return () => { active = false; };
  }, [token, userId]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateOnlineStatus = async (value) => {
    const apply = (showOnlineStatus) => setSettings((current) => {
      const next = { ...current, showOnlineStatus };
      saveAppSettings(next, userId);
      return next;
    });
    apply(value);
    setSettingsError('');
    setToast('');
    try {
      await userApi.patch(
        `${API_URL}/users/me`,
        { showOnlineStatus: value },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setToast(value ? 'Online status visible' : 'Online status hidden');
    } catch (err) {
      apply(!value);
      setSettingsError(err.response?.data?.message || 'Could not save this account preference.');
    }
  };

  // Debounced so quick taps send one request. The timer is left running if the page is closed.
  const queueChatSave = (change) => {
    pendingChat.current = { ...pendingChat.current, ...change };
    window.clearTimeout(chatSaveTimer.current);
    chatSaveTimer.current = window.setTimeout(async () => {
      const changes = pendingChat.current;
      pendingChat.current = {};
      try {
        await userApi.patch(`${API_URL}/profile/settings`, changes, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } catch (err) {
        setSettingsError(err.response?.data?.message || 'Could not save your chat style.');
      }
    }, 300);
  };

  const updateSetting = async (key, value) => {
    const nextSettings = { ...settings, [key]: value };
    setSettings(nextSettings);
    saveAppSettings(nextSettings, userId);
    setSettingsError('');

    if (isChatSetting(key)) {
      queueChatSave(toAccountChatSetting(key, value));
      return;
    }
    if (!REMOTE_SETTINGS.has(key)) return;
    try {
      await userApi.patch(
        `${API_URL}/profile/settings`,
        { [key]: value },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (err) {
      setSettingsError(err.response?.data?.message || 'Could not save this account preference.');
    }
  };

  const unblockUser = async (userId) => {
    try {
      await userApi.post(`${API_URL}/unblock/${userId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setBlockedUsers((users) => users.filter((userItem) => userItem._id !== userId));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not unblock this user.');
    }
  };

  const deleteAccount = async () => {
    if (deleteConfirmation !== 'DELETE' || deletingAccount) return;

    setDeletingAccount(true);
    setDeleteError('');
    try {
      await userApi.delete(`${API_URL}/users/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      logout();
      navigate('/register', { replace: true, state: { accountDeleted: true } });
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'Could not delete your account. Please try again.');
      setDeletingAccount(false);
    }
  };

  const loadDeactivationReasons = async () => {
    setLoadingReasons(true);
    setDeleteError('');
    setDeactivationReasons([]);
    try {
      const response = await userApi.get(`${API_URL}/users/me/deactivation-reasons`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDeactivationReasons(response.data);
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'Could not load reasons. Please try again.');
    } finally {
      setLoadingReasons(false);
    }
  };

  const handleDeactivate = async () => {
    if (deletingAccount || !deactivationReason) return;
    setDeletingAccount(true);
    setDeleteError('');
    try {
      await userApi.post(`${API_URL}/users/me/deactivate`, { reason: deactivationReason }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      logout();
      navigate('/login', { replace: true, state: { message: 'Account deactivated. Log in anytime to reactivate.' } });
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'Could not deactivate your account. Please try again.');
      setDeletingAccount(false);
    }
  };

  const closeDeactivateConfirmation = () => {
    if (deletingAccount) return;
    setShowDeactivateConfirmation(false);
    setDeactivationReason('');
    setDeleteError('');
  };

  const closeDeleteConfirmation = () => {
    if (deletingAccount) return;
    setShowDeleteConfirmation(false);
    setDeleteConfirmation('');
    setDeleteError('');
  };

  const confirmLogout = () => {
    setShowLogoutConfirmation(false);
    logout();
    navigate('/', { replace: true });
  };

  const openHelp = (eventName) => {
    window.dispatchEvent(new Event(eventName));
  };

  return (
    <main className="settings-page">
      <div className="settings-shell">
        <header className="settings-page-header">
          <button type="button" className="settings-back-button" onClick={() => navigate('/profile')}>
            <ArrowLeft size={18} aria-hidden="true" />
            Back
          </button>
          <p>YOUR SPACE, YOUR WAY</p>
          <h1>Settings</h1>
        </header>

        {(settingsError || error) && (
          <div className="settings-error" role="alert">{settingsError || error}</div>
        )}

        <section className="settings-section" aria-labelledby="appearance-heading">
          <div className="settings-section-heading">
            <span>01</span>
            <div>
              <h2 id="appearance-heading">Appearance</h2>
              <p>Make Cuzzo feel like yours.</p>
            </div>
          </div>
          <div className="settings-row">
            <div className="settings-row-copy">
              <strong>Theme</strong>
              <span>Applied across the app immediately.</span>
            </div>
            <div className="settings-choice-buttons">
              {['dark', 'light'].map((theme) => (
                <button
                  type="button"
                  key={theme}
                  className={settings.theme === theme ? 'is-selected' : ''}
                  aria-pressed={settings.theme === theme}
                  onClick={() => updateSetting('theme', theme)}
                >
                  {theme === 'dark' ? 'Dark' : 'Light'}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="account-heading">
          <div className="settings-section-heading">
            <span>02</span>
            <div>
              <h2 id="account-heading">Account</h2>
              <p>Keep your account details up to date.</p>
            </div>
          </div>
          <UsernameSettings />
          <button type="button" className="settings-link-row" onClick={() => navigate('/profile')}>
            <span><strong>Edit profile</strong><small>Update your details and photos</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className="settings-link-row" onClick={() => navigate('/forgot-password', { state: { email } })}>
            <span><strong>Change password</strong><small>Send yourself a password reset link</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <div className="settings-row">
            <div className="settings-row-copy">
              <strong>Email</strong>
              <span>{email || 'Email address not available'}</span>
            </div>
            <span className="settings-readonly">Account email</span>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="privacy-heading">
          <div className="settings-section-heading">
            <span>03</span>
            <div>
              <h2 id="privacy-heading">Privacy &amp; safety</h2>
              <p>Choose what you share and who can reach you.</p>
            </div>
          </div>
          <div className="settings-row">
            <div className="settings-row-copy">
              <strong>Who can message me?</strong>
              <span>Chat is limited to people you’ve matched with.</span>
            </div>
            <select
              aria-label="Who can message me?"
              value={settings.whoCanMessage}
              onChange={(event) => updateSetting('whoCanMessage', event.target.value)}
            >
              <option value="matches">My matches</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>
          <ToggleRow
            title="Show my online status"
            description="Let others see when you’re active."
            checked={settings.showOnlineStatus}
            onChange={updateOnlineStatus}
          />
          {toast && <p className="settings-toast" role="status">{toast}</p>}
          <ToggleRow
            title="Read receipts"
            description="Let matches know when you’ve read their messages."
            checked={settings.readReceipts}
            onChange={(value) => updateSetting('readReceipts', value)}
          />
          <button type="button" className="settings-link-row" onClick={openPreferences}>
            <span><strong>Cookie &amp; privacy choices</strong><small>Accept or reject optional content and review your choice</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <div className="settings-subsection">
            <h3>Blocked users</h3>
            <p>People you block won’t appear in your swipe deck, matches, or chats.</p>
            {loading ? (
              <p className="settings-empty">Loading blocked users…</p>
            ) : blockedUsers.length === 0 ? (
              <p className="settings-empty">You haven’t blocked anyone.</p>
            ) : (
              <ul className="blocked-users-list">
                {blockedUsers.map((blockedUser) => (
                  <li className="blocked-user-row" key={blockedUser._id}>
                    <img src={getProfileImage(blockedUser.profilePic, blockedUser.name)} alt="" />
                    <span>{blockedUser.name || 'Cuzzo user'}</span>
                    <button type="button" onClick={() => unblockUser(blockedUser._id)}>Unblock</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="settings-section" aria-labelledby="notifications-heading">
          <div className="settings-section-heading">
            <span>04</span>
            <div>
              <h2 id="notifications-heading">Notifications</h2>
              <p>Choose what you want to hear about.</p>
            </div>
          </div>
          <ToggleRow
            title="Message notifications"
            description="Get notified about new messages."
            checked={settings.messageNotifications}
            onChange={(value) => updateSetting('messageNotifications', value)}
          />
          <ToggleRow
            title="Match notifications"
            description="Get notified when you make a new connection."
            checked={settings.matchNotifications}
            onChange={(value) => updateSetting('matchNotifications', value)}
          />
          <ToggleRow
            title="Message sound"
            description="Play a pop for new messages when message notifications are on. Your browser may require a tap first."
            checked={settings.sound}
            onChange={(value) => updateSetting('sound', value)}
          />
          <EmailPreferences />
        </section>

        <section className="settings-section" aria-labelledby="chat-settings-heading">
          <div className="settings-section-heading">
            <span>05</span>
            <div>
              <h2 id="chat-settings-heading">Chat</h2>
              <p>Personalize your conversation view.</p>
            </div>
          </div>
          <ChoiceButtons
            label="Chat wallpaper"
            value={settings.wallpaper}
            options={WALLPAPERS}
            onChange={(value) => updateSetting('wallpaper', value)}
          />
          <div className="settings-choice-group">
            <span className="settings-control-label">Bubble color</span>
            <div className="settings-color-options">
              {BUBBLE_COLORS.map((color) => (
                <button
                  type="button"
                  key={color.value}
                  className={`settings-color-choice ${settings.bubbleColor === color.value ? 'is-selected' : ''}`}
                  data-color={color.value}
                  onClick={() => updateSetting('bubbleColor', color.value)}
                  aria-label={`${color.label} message bubbles`}
                  aria-pressed={settings.bubbleColor === color.value}
                >
                  <span />
                  {color.label}
                </button>
              ))}
            </div>
          </div>
          <ChoiceButtons
            label="Font size"
            value={settings.fontSize}
            options={FONT_SIZES}
            onChange={(value) => updateSetting('fontSize', value)}
          />
        </section>

        <section className="settings-section" aria-labelledby="support-heading">
          <div className="settings-section-heading">
            <span>06</span>
            <div>
              <h2 id="support-heading">Support</h2>
              <p>We’re here if you need a hand.</p>
            </div>
          </div>
          <button type="button" className="settings-link-row" onClick={() => openHelp('cuzzo:open-help')}>
            <span><strong>Help / FAQ</strong><small>Ask the Cuzzo Guide</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className="settings-link-row" onClick={() => openHelp('cuzzo:open-complaint')}>
            <span><strong>Report a problem</strong><small>Send feedback to the Cuzzo team</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <div className="settings-legal-links">
            <Link to="/terms">Terms of Service</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/cookies">Cookie Policy</Link>
          </div>
        </section>

        <section className="settings-section settings-danger-section" aria-labelledby="danger-heading">
          <div className="settings-section-heading">
            <span>07</span>
            <div>
              <h2 id="danger-heading">Danger zone</h2>
              <p>These actions affect your account.</p>
            </div>
          </div>
          <div className="settings-danger-actions">
            <button type="button" className="settings-logout-button" onClick={() => setShowLogoutConfirmation(true)}>
              <LogOut size={17} aria-hidden="true" />
              Log out
            </button>
            <button
              type="button"
              className="settings-deactivate-button"
              onClick={() => {
                setShowDeactivateConfirmation(true);
                loadDeactivationReasons();
              }}
              disabled={deletingAccount}
            >
              Deactivate account
            </button>
            <button
              type="button"
              className="settings-delete-button"
              onClick={() => setShowDeleteConfirmation(true)}
            >
              <Trash2 size={17} aria-hidden="true" />
              Delete account
            </button>
          </div>
        </section>
      </div>

      {showLogoutConfirmation && (
        <div className="settings-dialog-backdrop" onClick={() => setShowLogoutConfirmation(false)}>
          <section
            className="settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirmation-heading"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="logout-confirmation-heading">Log out?</h2>
            <p>Are you sure you want to log out?</p>
            <div className="settings-dialog-actions">
              <button type="button" onClick={() => setShowLogoutConfirmation(false)}>Cancel</button>
              <button type="button" className="settings-logout-button" onClick={confirmLogout}>Log out</button>
            </div>
          </section>
        </div>
      )}

      {showDeleteConfirmation && (
        <div className="settings-dialog-backdrop" onClick={closeDeleteConfirmation}>
          <section
            className="settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-heading"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="delete-account-heading">Delete account?</h2>
            <p>This permanently deletes your account and its associated data.</p>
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
            <div className="settings-dialog-actions">
              <button type="button" onClick={closeDeleteConfirmation} disabled={deletingAccount}>Cancel</button>
              <button
                type="button"
                className="settings-delete-button"
                onClick={deleteAccount}
                disabled={deleteConfirmation !== 'DELETE' || deletingAccount}
              >
                {deletingAccount ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </section>
        </div>
      )}
      {showDeactivateConfirmation && (
        <div className="settings-dialog-backdrop" onClick={closeDeactivateConfirmation}>
          <section className="settings-dialog" role="dialog" aria-modal="true"
            aria-labelledby="deactivate-account-heading" onClick={(event) => event.stopPropagation()}>
            <h2 id="deactivate-account-heading">Deactivate account?</h2>
            <p>Your profile will be hidden from Swipe. Log back in anytime to reactivate it; nothing will be deleted.</p>
            <label htmlFor="deactivation-reason">Why are you deactivating your account?</label>
            <select id="deactivation-reason" value={deactivationReason}
              onChange={(event) => setDeactivationReason(event.target.value)}
              disabled={loadingReasons || deletingAccount}>
              <option value="">{loadingReasons ? 'Loading reasons...' : 'Select a reason'}</option>
              {deactivationReasons.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {deleteError && <div className="settings-error" role="alert">{deleteError}</div>}
            {!loadingReasons && !deactivationReasons.length && (
              <button type="button" onClick={loadDeactivationReasons}>Retry loading reasons</button>
            )}
            <div className="settings-dialog-actions">
              <button type="button" onClick={closeDeactivateConfirmation} disabled={deletingAccount}>Cancel</button>
              <button type="button" className="settings-deactivate-button" onClick={handleDeactivate}
                disabled={!deactivationReason || deletingAccount}>
                {deletingAccount ? 'Deactivating...' : 'Yes, deactivate'}
              </button>
            </div>
          </section>
        </div>
      )}

      <HelpChatbot />
    </main>
  );
}
