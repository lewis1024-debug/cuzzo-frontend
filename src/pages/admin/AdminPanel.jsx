import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import adminApi from '../../api/adminApi';
import './admin.css';

const errorMessage = (error) => error?.response?.data?.message || 'Something went wrong. Please try again.';
const invalidAdminSession = (error) => [401, 403].includes(error.response?.status) ||
  (error.response?.status === 503 && error.response?.data?.maintenanceMode === true);
const date = (value) => value ? new Date(value).toLocaleDateString() : '—';
const status = (report) => report.status === 'resolved'
  ? (report.resolution === 'dismiss' ? 'dismissed' : 'actioned')
  : (report.status || 'pending').toLowerCase();
const seenTypes = { '/admin/users': 'users', '/admin/reports': 'reports', '/admin/support': 'support' };

export function useResource(url) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    setData(null);
    adminApi.get(url).then(({ data: result }) => { if (active) setData(result); })
      .catch((err) => { if (active) setError(errorMessage(err)); });
    return () => { active = false; };
  }, [url, version]);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  return { data, error, refresh };
}

export function Feedback({ error, data }) {
  if (error) return <p className="admin-error" role="alert">{error}</p>;
  if (!data) return <p role="status">Loading…</p>;
  return null;
}

export function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await adminApi.post('/admin/login', { email: email.trim(), password });
      sessionStorage.setItem('adminToken', data.token);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return <main className="admin-login">
    <form className="admin-login-card" onSubmit={submit}>
      <img src="/cuzzo-logo.png" alt="" width="42" height="42" />
      <h1>Cuzzo Admin</h1><p>Sign in to your dashboard.</p>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
      <button className="admin-primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </main>;
}

export function AdminLayout() {
  const [admin, setAdmin] = useState(null);
  const [error, setError] = useState('');
  const [counts, setCounts] = useState(null);
  const [countsError, setCountsError] = useState('');
  const [markError, setMarkError] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const countsRequest = useRef(0);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const clearSession = useCallback(() => {
    sessionStorage.removeItem('adminToken');
    navigate('/admin/login', { replace: true });
  }, [navigate]);
  useEffect(() => {
    if (!sessionStorage.getItem('adminToken')) { clearSession(); return undefined; }
    let active = true;
    adminApi.get('/admin/me').then(({ data }) => { if (active) setAdmin(data.admin); }).catch((err) => {
      if (!active) return;
      if (invalidAdminSession(err)) clearSession();
      else setError(errorMessage(err));
    });
    return () => { active = false; };
  }, [clearSession]);
  useEffect(() => {
    const interceptor = adminApi.interceptors.response.use(undefined, (err) => {
      if (invalidAdminSession(err)) clearSession();
      return Promise.reject(err);
    });
    return () => adminApi.interceptors.response.eject(interceptor);
  }, [clearSession]);
  const refreshCounts = useCallback(async () => {
    const request = ++countsRequest.current;
    try {
      const { data } = await adminApi.get('/admin/notifications/counts');
      if (request === countsRequest.current) { setCounts(data); setCountsError(''); }
    } catch (err) {
      console.error('Could not load admin notification counts:', err);
      if (request === countsRequest.current) setCountsError('Could not load notification counts. They may be out of date.');
    }
  }, []);
  useEffect(() => {
    if (!admin) return undefined;
    refreshCounts();
    const interval = window.setInterval(refreshCounts, 30000);
    window.addEventListener('focus', refreshCounts);
    return () => {
      countsRequest.current++;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshCounts);
    };
  }, [admin, refreshCounts]);
  const markSeen = useCallback(async (type, isActive = () => true) => {
    setMarkError('');
    try {
      await adminApi.post('/admin/notifications/mark-seen', { type });
      if (isActive()) refreshCounts();
    } catch (err) {
      console.error('Could not mark admin notifications as seen:', err);
      if (isActive()) setMarkError('Could not clear the notification badge. Please try reopening the page.');
    }
  }, [refreshCounts]);
  useEffect(() => {
    if (!admin) return undefined;
    const type = seenTypes[pathname];
    if (!type) { setMarkError(''); return undefined; }
    let active = true;
    markSeen(type, () => active);
    return () => { active = false; };
  }, [admin, pathname, markSeen]);
  const logout = async () => {
    try { await adminApi.post('/admin/logout'); clearSession(); }
    catch (err) { if (![401, 403].includes(err.response?.status)) toast.error('Could not sign out. Please try again.'); }
  };
  if (!sessionStorage.getItem('adminToken')) return <Navigate to="/admin/login" replace />;
  if (!admin) return <main className="admin-loading"><Feedback data={admin} error={error} /></main>;
  const links = [['/admin', 'Overview'], ['/admin/users', 'Users'], ['/admin/reports', 'Reports'], ['/admin/support', 'Support'], ['/admin/analytics', 'Analytics'], ['/admin/safety', 'Safety'], ['/admin/broadcast', 'Broadcast'], ['/admin/email-logs', 'Email Logs'], ['/admin/settings', 'Settings']];
  const badges = { Users: counts?.unreadUsersToday, Reports: counts?.unreadReports, Support: counts?.unreadSupport, Safety: counts?.autoFlagged };
  const total = counts ? counts.pendingReports + counts.openSupport + counts.newUsersToday : 0;
  const bubble = (count, label, orange = false) => count > 0 && <span className={`admin-notification-badge${orange ? ' orange' : ''}`} aria-label={`${count} ${label}`}>{count > 99 ? '99+' : count}</span>;
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link to="/admin" className="admin-brand"><img src="/cuzzo-logo.png" alt="" /> <span>Cuzzo <small>Admin</small></span></Link>
      <nav aria-label="Admin navigation">{links.map(([href, label]) => <NavLink key={href} to={href} end={href === '/admin'} onClick={() => { if (pathname === href && seenTypes[href]) markSeen(seenTypes[href]); }}><span>{label}</span>{bubble(badges[label], label === 'Safety' ? 'auto-flagged reports' : 'unseen', label === 'Safety')}</NavLink>)}</nav>
    </aside>
    <div className="admin-main">
      <header className="admin-topbar">
        <div className="admin-notifications" onKeyDown={(event) => { if (event.key === 'Escape') setNotificationsOpen(false); }}>
          <button type="button" className="admin-notification-toggle" aria-label={`Notifications, ${total} total`} aria-expanded={notificationsOpen} aria-controls="admin-notifications-list" onClick={() => setNotificationsOpen((open) => !open)}>
            <Bell size={20} aria-hidden="true" />{bubble(total, 'total notifications')}
          </button>
          {notificationsOpen && <div id="admin-notifications-list" className="admin-notification-menu">
            <strong>Notifications</strong>
            {counts ? <>
              {[['/admin/reports', `${counts.pendingReports} pending reports`], ['/admin/support', `${counts.openSupport} open support tickets`], ['/admin/users', `${counts.newUsersToday} new users today`]].map(([href, label]) =>
                <Link key={href} to={href} onClick={() => { setNotificationsOpen(false); if (pathname === href) markSeen(seenTypes[href]); }}>{label}</Link>
              )}
            </> : <p>{countsError || 'Loading notifications…'}</p>}
          </div>}
        </div>
        <span className="admin-topbar-email">{admin.email}</span><button type="button" onClick={logout}>Logout</button>
      </header>
      {(countsError || markError) && <p className="admin-notification-error" role="alert">{markError || countsError}</p>}
      <main className="admin-content"><Outlet /></main>
    </div>
    <ToastContainer position="bottom-right" autoClose={3000} />
  </div>;
}

export function SectionTitle({ title, description }) {
  return <div className="admin-heading"><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}

function UserIdentity({ user }) {
  const photo = user?.photo || user?.profilePic;
  return <span className="admin-identity">{photo && <img src={photo} alt="" />}<span>{user?.name || 'Unknown'}</span></span>;
}

function UserTable({ users, onAction, compact = false }) {
  return <div className="admin-table-scroll"><table><thead><tr><th>Photo & name</th><th>Email</th><th>City</th><th>Verified</th><th>Banned</th><th>Joined</th><th>Actions</th></tr></thead>
    <tbody>{users.map((user) => <tr key={user.id || user._id}>
      <td><UserIdentity user={user} /></td><td>{user.email}</td><td>{user.city || user.location || '—'}</td>
      <td><span className={`admin-badge ${(user.verified ?? user.isVerified) ? 'good' : ''}`}>{(user.verified ?? user.isVerified) ? 'Verified' : 'Unverified'}</span></td>
      <td><span className={`admin-badge ${user.isBanned ? 'bad' : ''}`}>{user.isBanned ? 'Banned' : 'Active'}</span></td><td>{date(user.createdAt)}</td>
      <td><div className="admin-actions"><Link to={`/admin/users/${user.id || user._id}`}>View</Link>{!compact && <>
        <button type="button" onClick={() => onAction(user, 'verify')}>{(user.verified ?? user.isVerified) ? 'Unverify' : 'Verify'}</button>
        <button type="button" onClick={() => onAction(user, user.isBanned ? 'unban' : 'ban')}>{user.isBanned ? 'Unban' : 'Ban'}</button>
        <button type="button" onClick={() => onAction(user, user.isShadowBanned ? 'unshadowban' : 'shadowban')}>{user.isShadowBanned ? 'Remove shadow-ban' : 'Shadow-ban'}</button>
        <button className="danger" type="button" onClick={() => onAction(user, 'delete')}>Delete</button>
      </>}</div></td>
    </tr>)}</tbody></table>{!users.length && <p className="admin-empty">No users found.</p>}</div>;
}

function ReportTable({ reports, showResolve = false }) {
  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState('dismiss');
  const [note, setNote] = useState('');
  const [contentType, setContentType] = useState('bio');
  const [photoUrl, setPhotoUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const resolve = async (event) => {
    event.preventDefault();
    if (['ban', 'delete_content'].includes(action) && !window.confirm(action === 'ban' ? 'Ban this user?' : 'Delete the selected profile content?')) return;
    setBusy(true);
    try {
      await adminApi.post(`/admin/reports/${selected._id}/action`, { action, note, contentType, photoUrl });
      toast.success('Report resolved');
      setSelected(null);
      window.dispatchEvent(new Event('admin-refresh-reports'));
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };
  return <>
    {!showResolve ? <div className="admin-table-scroll"><table><thead><tr><th>Reporter</th><th>Reported user</th><th>Reason</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{reports.map((report) => <tr key={report._id}>
        <td>{report.reporter?.name || 'Unavailable'}</td><td>{report.reportedUser?.name || 'Unavailable'}</td><td>{report.reason}</td><td>{date(report.createdAt)}</td>
        <td><span className="admin-badge">{status(report)}</span></td><td><button type="button" onClick={() => { setSelected(report); setNote(''); setAction('dismiss'); setContentType('bio'); setPhotoUrl(''); }}>View{showResolve && status(report) === 'pending' ? ' / Resolve' : ''}</button></td>
      </tr>)}</tbody></table>{!reports.length && <p className="admin-empty">No reports found.</p>}</div> :
      <div className="admin-report-cards">{reports.map((report) => <article className="admin-card" key={report._id}>
        <strong>{report.reportedUser?.name || 'Unavailable'}</strong>
        <p>Reported by {report.reporter?.name || 'Automatic flag'} · {date(report.createdAt)}</p>
        <p>{report.reason} · {status(report)}</p>
        {report.reportedUser?.bio && <p className="admin-content-preview">{report.reportedUser.bio}</p>}
        {report.reportedUser?.profilePic && <img className="admin-selected-photo" src={report.reportedUser.profilePic} alt="Reported profile" />}
        <div className="admin-actions">{['pending', 'reviewed'].includes(status(report)) && <>
          {status(report) === 'pending' && <button type="button" onClick={async () => { try { await adminApi.post(`/admin/reports/${report._id}/review`); window.dispatchEvent(new Event('admin-refresh-reports')); } catch (err) { toast.error(errorMessage(err)); } }}>Mark reviewed</button>}
          {[['warn', 'Warn'], ['delete_content', 'Delete content'], ['ban', 'Ban user'], ['dismiss', 'Dismiss']].map(([value, label]) => <button key={value} type="button" onClick={() => { setSelected(report); setNote(''); setAction(value); setContentType('bio'); setPhotoUrl(''); }}>{label}</button>)}
        </>}<button type="button" onClick={() => { setSelected(report); setNote(''); setAction('dismiss'); }}>View</button></div>
      </article>)}{!reports.length && <p className="admin-empty">No reports found.</p>}</div>}
    {selected && <div className="admin-modal-backdrop" onClick={() => setSelected(null)}><section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="report-title" onClick={(event) => event.stopPropagation()}>
      <h2 id="report-title">Report details</h2>
      <p><strong>Reporter:</strong> {selected.reporter?.name || 'Unavailable'} ({selected.reporter?.email || '—'})</p>
      <p><strong>Reported:</strong> {selected.reportedUser?.name || 'Unavailable'} ({selected.reportedUser?.email || '—'})</p>
      <p><strong>Reason:</strong> {selected.reason}</p><p><strong>Details:</strong> {selected.details || '—'}</p>
      {selected.reportedUser?._id && <Link to={`/admin/users/${selected.reportedUser._id}`}>View profile</Link>}
      {showResolve && ['pending', 'reviewed'].includes(status(selected)) && <form onSubmit={resolve}>
        <label>Action<select value={action} onChange={(e) => setAction(e.target.value)}><option value="warn">Warn</option><option value="dismiss">Dismiss</option><option value="ban">Ban user</option><option value="delete_content">Delete profile content</option></select></label>
        {action === 'delete_content' && <>
          <label>Content<select value={contentType} onChange={(e) => setContentType(e.target.value)}><option value="bio">Bio</option><option value="aboutMe">About me</option><option value="photo">Specific photo</option></select></label>
          {contentType === 'photo' && <label>Photo<select value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} required><option value="">Select a photo</option>{[...new Set([selected.reportedUser?.profilePic, ...(selected.reportedUser?.photos || [])].filter(Boolean))].map((url, index) => <option key={url} value={url}>Photo {index + 1}: {url}</option>)}</select>{photoUrl && <img className="admin-selected-photo" src={photoUrl} alt="Selected profile content" />}</label>}
          {contentType !== 'photo' && <p className="admin-content-preview">{selected.reportedUser?.[contentType] || 'No content'}</p>}
        </>}
        <label>Note{action === 'ban' ? ' (required)' : ''}<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} required={action === 'ban'} /></label>
        <button className="admin-primary" disabled={busy} type="submit">Resolve report</button>
      </form>}
      <button type="button" onClick={() => setSelected(null)}>Close</button>
    </section></div>}
  </>;
}

export function AdminOverview() {
  const { data, error } = useResource('/admin/overview');
  if (!data || error) return <Feedback data={data} error={error} />;
  const cards = [['Total Users', data.totalUsers], ['New Today', data.newUsersToday], ['Messages', data.totalMessages], ['Matches', data.totalMatches], ['Pending Reports', data.totalReportsPending], ['Online Now', data.usersOnlineNow]];
  return <><SectionTitle title="Overview" description="A quick look at Cuzzo today." /><div className="admin-stats">{cards.map(([label, count]) => <div className="admin-card" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div>
    <section className="admin-section"><h2>Latest signups</h2><UserTable users={data.latestSignups} compact /></section>
    <section className="admin-section"><h2>Latest reports</h2><ReportTable reports={data.latestReports} /></section>
  </>;
}

function useUserActions(refresh, afterDelete) {
  return async (user, action) => {
    const id = user.id || user._id;
    let reason;
    if (action === 'ban') {
      reason = window.prompt('Reason for this ban:');
      if (reason === null) return;
      if (!reason.trim()) { toast.error('A ban reason is required'); return; }
    }
    if (['ban', 'unban', 'delete', 'shadowban', 'unshadowban'].includes(action) && !window.confirm(action === 'delete' ? 'Are you sure? This deletes all their data.' : `${action} this user?`)) return;
    try {
      if (action === 'delete') await adminApi.delete(`/admin/users/${id}`, { data: { confirm: true } });
      else if (action === 'verify') await adminApi.put(`/admin/users/${id}/verify`, { verified: !(user.verified ?? user.isVerified) });
      else if (['shadowban', 'unshadowban'].includes(action)) await adminApi.post(`/admin/users/${id}/${action}`);
      else await adminApi.put(`/admin/users/${id}/${action}`, action === 'ban' ? { reason, confirm: true } : {});
      toast.success(action === 'delete' ? 'User deleted; unverified files need manual cleanup.' : 'User updated');
      if (action === 'delete' && afterDelete) afterDelete(); else refresh();
    } catch (err) { toast.error(errorMessage(err)); }
  };
}

function Pagination({ page, pages, onChange }) {
  return <div className="admin-pagination"><button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><span>Page {page} of {Math.max(pages, 1)}</span><button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button></div>;
}

export function AdminUsers() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page, search, status: filter });
  const { data, error, refresh } = useResource(`/admin/users?${query}`);
  const onAction = useUserActions(refresh);
  return <><SectionTitle title="Users" description="Search and manage member accounts." />
    <form className="admin-filters" onSubmit={(event) => { event.preventDefault(); setSearch(input); setPage(1); }}>
      <label>Search<input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Name or email" /></label>
      <label>Status<select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }}><option value="all">All</option><option value="verified">Verified</option><option value="banned">Banned</option></select></label><button type="submit">Search</button>
    </form><Feedback data={data} error={error} />
    {data && <section className="admin-section"><UserTable users={data.users} onAction={onAction} /><Pagination page={page} pages={data.pages} onChange={setPage} /></section>}
  </>;
}

export function AdminUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, error, refresh } = useResource(`/admin/users/${id}`);
  const onAction = useUserActions(refresh, () => navigate('/admin/users'));
  if (!data || error) return <Feedback data={data} error={error} />;
  const { user, reports, messagesCount, matchesCount } = data;
  const removeContent = async (contentType, photoUrl) => {
    if (!window.confirm(`Delete this ${contentType}?`)) return;
    try { await adminApi.post(`/admin/users/${id}/content`, { contentType, photoUrl, confirm: true }); toast.success('Profile content removed'); refresh(); }
    catch (err) { toast.error(errorMessage(err)); }
  };
  return <><Link to="/admin/users">← Back to users</Link><SectionTitle title={user.name} description={user.email} />
    <section className="admin-section"><UserIdentity user={user} /><div className="admin-actions admin-detail-actions">
      <button type="button" onClick={() => onAction(user, 'verify')}>{user.isVerified ? 'Unverify' : 'Verify'}</button>
      <button type="button" onClick={() => onAction(user, user.isBanned ? 'unban' : 'ban')}>{user.isBanned ? 'Unban' : 'Ban'}</button>
      <button type="button" onClick={() => onAction(user, user.isShadowBanned ? 'unshadowban' : 'shadowban')}>{user.isShadowBanned ? 'Remove shadow-ban' : 'Shadow-ban'}</button>
      <button className="danger" type="button" onClick={() => onAction(user, 'delete')}>Delete</button></div>
      <dl className="admin-details">{[['Username', user.username], ['City', user.location], ['Country', user.country], ['Age', user.age], ['Gender', user.gender], ['Bio', user.bio], ['Verified', user.isVerified ? 'Yes' : 'No'], ['Banned', user.isBanned ? 'Yes' : 'No'], ['Joined', date(user.createdAt)], ['Last seen', date(user.lastSeenAt)], ['Messages', messagesCount], ['Matches', matchesCount]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
      {user.bio && <button type="button" onClick={() => removeContent('bio')}>Delete bio</button>}
      <div className="admin-report-cards">{[...new Set([user.profilePic, ...(user.photos || [])].filter(Boolean))].map((photo) => <div key={photo}><img className="admin-selected-photo" src={photo} alt="Profile" /><button type="button" onClick={() => removeContent('photo', photo)}>Delete this photo</button></div>)}</div>
    </section><section className="admin-section"><h2>Reports against this user</h2><ReportTable reports={reports} /></section>
  </>;
}

export function AdminReports() {
  const [filter, setFilter] = useState('Pending');
  const { data, error, refresh } = useResource(`/admin/reports?status=${filter}`);
  useEffect(() => {
    window.addEventListener('admin-refresh-reports', refresh);
    return () => window.removeEventListener('admin-refresh-reports', refresh);
  }, [refresh]);
  return <><SectionTitle title="Reports" description="Review member safety reports." /><div className="admin-actions" aria-label="Report status">{['Pending', 'Reviewed', 'Actioned', 'Dismissed'].map((value) => <button type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} key={value}>{value}</button>)}</div><Feedback data={data} error={error} />
    {data && <section className="admin-section"><ReportTable reports={data.reports} showResolve /></section>}
  </>;
}

export function AdminEmailLogs() {
  const [page, setPage] = useState(1);
  const { data, error, refresh } = useResource(`/admin/email-logs?page=${page}`);
  const resend = async (log) => {
    if (!window.confirm('Resend this verification email?')) return;
    try { await adminApi.post(`/admin/email-logs/${log._id}/resend`); toast.success('Verification email sent'); refresh(); }
    catch (err) { toast.error(errorMessage(err)); }
  };
  return <><SectionTitle title="Email Logs" description="Delivery status for Cuzzo emails." /><Feedback data={data} error={error} />
    {data && <section className="admin-section"><div className="admin-table-scroll"><table><thead><tr><th>To</th><th>Type</th><th>Subject</th><th>Status</th><th>Date</th><th>Action</th></tr></thead><tbody>
      {data.logs.map((log) => <tr key={log._id}><td>{log.to || 'Unavailable'}</td><td>{log.type}</td><td>{log.subject || '—'}</td><td>{log.status}</td><td>{date(log.createdAt)}</td><td>{log.type === 'VERIFICATION' && log.status === 'failed' && <button type="button" onClick={() => resend(log)}>Resend</button>}</td></tr>)}
    </tbody></table>{!data.logs.length && <p className="admin-empty">No emails logged.</p>}</div><Pagination page={page} pages={data.pages} onChange={setPage} /></section>}
  </>;
}

export function AdminSettings() {
  const { data, error } = useResource('/admin/settings');
  const [values, setValues] = useState(null);
  const [busy, setBusy] = useState(false);
  const [turnstileBusy, setTurnstileBusy] = useState(false);
  useEffect(() => { if (data) setValues(data); }, [data]);
  const toggleTurnstile = async (enabled) => {
    const change = enabled ? 'ON' : 'OFF';
    const description = enabled
      ? 'Users will need to complete Cloudflare verification again.'
      : 'Login, signup, and password reset will proceed without Cloudflare verification.';
    if (!window.confirm(`Turn Cloudflare Turnstile ${change}? ${description}`)) return;
    setTurnstileBusy(true);
    try {
      const { data: result } = await adminApi.put('/admin/settings/turnstile', { enabled });
      setValues((current) => ({ ...current, turnstileEnabled: result.turnstileEnabled }));
      toast.success(`Cloudflare Turnstile is ${result.turnstileEnabled ? 'ON' : 'OFF'}`);
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setTurnstileBusy(false); }
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    const { turnstileEnabled: _turnstileEnabled, ...settingsToSave } = values;
    try { const result = await adminApi.put('/admin/settings', settingsToSave); setValues((current) => ({ ...current, ...result.data })); window.dispatchEvent(new Event('cuzzo-maintenance-changed')); toast.success('Settings saved'); }
    catch (err) { window.dispatchEvent(new Event('cuzzo-maintenance-changed')); toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };
  return <><SectionTitle title="Settings" description="Control app-wide availability." /><Feedback data={data} error={error} />
    {values && <form className="admin-section admin-settings" onSubmit={save}>
      <label><span><strong>Maintenance mode</strong><small>Pause access for non-admins.</small></span><input type="checkbox" checked={values.maintenanceMode} onChange={(e) => setValues({ ...values, maintenanceMode: e.target.checked })} /></label>
      <label className="admin-maintenance-message"><span><strong>Maintenance message</strong><small>Shown to visitors while maintenance mode is on.</small></span><input type="text" maxLength={500} value={values.maintenanceMessage} onChange={(e) => setValues({ ...values, maintenanceMessage: e.target.value })} /></label>
      <fieldset>
        <legend>Announcement Banner</legend>
        <label className="admin-maintenance-message"><span><strong>Announcement text</strong><small>Shown at the top of the app to signed-in users.</small></span><input type="text" maxLength={500} value={values.announcementText} onChange={(e) => setValues({ ...values, announcementText: e.target.value })} /></label>
        <label><span><strong>Show announcement</strong><small>Nothing is shown while the text is empty.</small></span><input type="checkbox" checked={values.announcementEnabled} onChange={(e) => setValues({ ...values, announcementEnabled: e.target.checked })} /></label>
        <label><span><strong>Banner type</strong></span><select value={values.announcementType} onChange={(e) => setValues({ ...values, announcementType: e.target.value })}>
          <option value="info">Info (blue)</option>
          <option value="warning">Warning (yellow)</option>
          <option value="success">Success (green)</option>
        </select></label>
      </fieldset>
      <label><span><strong>Allow new signups</strong><small>When OFF, new users cannot register. Existing users can still login and use the app.</small></span><input type="checkbox" checked={values.signupsEnabled} onChange={(e) => {
        if (!e.target.checked && !window.confirm("Pause signups? New users will see 'Signups are paused'. Existing users will not be affected.")) return;
        setValues({ ...values, signupsEnabled: e.target.checked });
      }} /></label>
      <label><span><strong>Cloudflare Turnstile: {values.turnstileEnabled ? 'ON' : 'OFF'}</strong><small>Turn verification off immediately for login, signup, and password reset.</small></span><input type="checkbox" checked={values.turnstileEnabled} disabled={busy || turnstileBusy} onChange={(e) => toggleTurnstile(e.target.checked)} /></label>
      <label><span><strong>Allow email notifications</strong><small>Pause notification emails without affecting verification or password resets.</small></span><input type="checkbox" checked={values.notificationsEnabled} onChange={(e) => setValues({ ...values, notificationsEnabled: e.target.checked })} /></label>
      <label><span><strong>Allow login alerts</strong><small>Send security alerts for new logins.</small></span><input type="checkbox" checked={values.allowLoginAlerts} onChange={(e) => setValues({ ...values, allowLoginAlerts: e.target.checked })} /></label>
      <button className="admin-primary" type="submit" disabled={busy || turnstileBusy}>Save settings</button>
    </form>}
  </>;
}
