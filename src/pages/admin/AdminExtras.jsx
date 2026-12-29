import { useState } from 'react';
import { toast } from 'react-toastify';
import adminApi from '../../api/adminApi';
import { Feedback, SectionTitle, useResource } from './AdminPanel';

const errorText = (error) => error?.response?.data?.message || 'Something went wrong. Please try again.';
const date = (value) => value ? new Date(value).toLocaleString() : '—';

export function AdminSupport() {
  const [status, setStatus] = useState('Open');
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, error, refresh } = useResource(`/admin/support?status=${encodeURIComponent(status)}`);
  const act = async (action) => {
    setBusy(true);
    try {
      await adminApi.post(`/admin/support/${selected._id}/${action}`, action === 'reply' ? { reply } : {});
      toast.success(action === 'reply' ? 'Reply sent' : 'Ticket resolved');
      setSelected(null); setReply(''); refresh();
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  };
  return <><SectionTitle title="Support" description="Review and respond to support requests." />
    <div className="admin-actions">{['Open', 'In Progress', 'Resolved'].map((value) => <button key={value} type="button" aria-pressed={status === value} onClick={() => { setStatus(value); setSelected(null); }}>{value}</button>)}</div>
    <Feedback data={data} error={error} />
    {data && <div className="admin-report-cards">{data.tickets.map((ticket) => <button className="admin-card admin-ticket" type="button" key={ticket._id} onClick={() => { setSelected(ticket); setReply(''); }}>
      <strong>{ticket.category}</strong><span>{ticket.userId?.name || ticket.email || 'Anonymous'} · {date(ticket.createdAt)}</span><span>{ticket.message}</span>
    </button>)}{!data.tickets.length && <p>No tickets found.</p>}</div>}
    {selected && <section className="admin-section"><h2>{selected.category}</h2><p>{selected.message}</p><p>{selected.userId ? 'Reply will be sent in the app.' : selected.email ? 'Reply will be sent by email.' : 'No reply address is available.'}</p>
      {selected.adminReply && <p><strong>Previous reply:</strong> {selected.adminReply}</p>}
      <label>Reply<textarea maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} /></label>
      <div className="admin-actions"><button type="button" disabled={busy || !reply.trim()} onClick={() => act('reply')}>Reply</button><button type="button" disabled={busy || selected.status === 'Resolved'} onClick={() => act('resolve')}>Mark resolved</button></div>
    </section>}
  </>;
}

function LineChart({ title, data, field }) {
  const max = Math.max(1, ...data.map((row) => row[field]));
  const points = data.map((row, i) => `${20 + i * 360 / Math.max(data.length - 1, 1)},${110 - row[field] * 90 / max}`).join(' ');
  return <section className="admin-card admin-chart"><h2>{title}</h2><svg viewBox="0 0 400 130" role="img" aria-label={`${title} over time`}>
    <line x1="20" y1="110" x2="380" y2="110" stroke="#cbd5e1" /><polyline points={points} fill="none" stroke="#e65d70" strokeWidth="3" />
  </svg><p>{data[0]?.date} – {data.at(-1)?.date} · max {max === 1 && data.every((item) => item[field] === 0) ? 0 : max}</p>
    <details><summary>Daily values</summary><ul>{data.map((item) => <li key={item.date}>{item.date}: {item[field]}</li>)}</ul></details></section>;
}

export function AdminAnalytics() {
  const [range, setRange] = useState('7d');
  const { data, error } = useResource(`/admin/analytics?range=${range}`);
  return <><SectionTitle title="Analytics" description="Real activity, grouped by UTC day." />
    <label className="admin-filter-label">Range <select value={range} onChange={(e) => setRange(e.target.value)}><option value="7d">7 days</option><option value="30d">30 days</option></select></label>
    <Feedback data={data} error={error} />
    {data && <><div className="admin-stats">{[['Total Users', data.totalUsers], ['Active Today', data.activeToday], ['Matches Today', data.matchesToday], ['Messages Today', data.messagesToday]].map(([label, count]) => <div className="admin-card" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div>
      <div className="admin-report-cards">{[['Signups', 'signups'], ['Matches', 'matches'], ['Messages', 'messages'], ['Swipes', 'swipes']].map(([label, field]) => <LineChart key={field} title={label} data={data.daily} field={field} />)}</div>
      <section className="admin-section"><h2>Login activity and next-day retention</h2><p>Login activity is collected from deployment onward; earlier history is unavailable.</p><div className="admin-table-scroll"><table><thead><tr><th>Date (UTC)</th><th>Active users</th><th>Returned next day</th></tr></thead><tbody>{data.daily.map((row) => <tr key={row.date}><td>{row.date}</td><td>{row.activeUsers}</td><td>{row.retention === null ? '—' : `${row.retention}%`}</td></tr>)}</tbody></table></div></section>
    </>}
  </>;
}

export function AdminSafety() {
  const [word, setWord] = useState('');
  const { data, error, refresh } = useResource('/admin/blocked-words');
  const logs = useResource('/admin/audit-logs');
  const add = async (event) => {
    event.preventDefault();
    try { await adminApi.post('/admin/blocked-words', { word }); setWord(''); toast.success('Word added'); refresh(); logs.refresh(); }
    catch (err) { toast.error(errorText(err)); }
  };
  const remove = async (id) => {
    if (!window.confirm('Remove this blocked word?')) return;
    try { await adminApi.delete(`/admin/blocked-words/${id}`); toast.success('Word removed'); refresh(); logs.refresh(); }
    catch (err) { toast.error(errorText(err)); }
  };
  return <><SectionTitle title="Safety" description="Flag matching profile and message content for review." />
    <section className="admin-section"><form className="admin-filters" onSubmit={add}><label>Blocked word<input maxLength={80} required value={word} onChange={(e) => setWord(e.target.value)} /></label><button type="submit">Add word</button></form>
      <Feedback data={data} error={error} />{data && <ul>{data.words.map((item) => <li key={item._id}>{item.word} <button type="button" onClick={() => remove(item._id)}>Delete</button></li>)}</ul>}
    </section>
    <section className="admin-section"><h2>Admin activity</h2><Feedback data={logs.data} error={logs.error} />{logs.data && <div className="admin-table-scroll"><table><thead><tr><th>Admin</th><th>Action</th><th>Reason</th><th>When</th></tr></thead><tbody>{logs.data.logs.map((log) => <tr key={log._id}><td>{log.adminEmail || log.adminId?.email || 'Unavailable'}</td><td>{log.action}</td><td>{log.reason || log.note || '—'}</td><td>{date(log.createdAt)}</td></tr>)}</tbody></table></div>}</section>
  </>;
}

export function AdminBroadcast() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState('all');
  const [userId, setUserId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const history = useResource('/admin/broadcast');
  const audience = useResource('/admin/broadcast/audience');
  const users = useResource(`/admin/users?${new URLSearchParams({ page, search, status: 'all' })}`);
  const send = async (event) => {
    event.preventDefault();
    if (target === 'all' && !audience.data) { toast.error('Audience count is unavailable'); return; }
    if (target === 'single' && !userId) { toast.error('Choose a user'); return; }
    const count = target === 'all' ? audience.data.count : 1;
    if (!window.confirm(`Send to ${count} users?`)) return;
    setBusy(true);
    try { const result = await adminApi.post('/admin/broadcast', { title, message, target: target === 'all' ? 'all' : userId }); toast.success(`Sent to ${result.data.recipients} users`); setTitle(''); setMessage(''); history.refresh(); }
    catch (err) { toast.error(errorText(err)); history.refresh(); }
    finally { setBusy(false); }
  };
  return <><SectionTitle title="Broadcast" description="Send an in-app notice to members." /><section className="admin-section"><form onSubmit={send} className="admin-form-stack">
    <label>Title<input maxLength={120} required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label>Message<textarea maxLength={2000} required value={message} onChange={(e) => setMessage(e.target.value)} /></label>
    <fieldset><legend>Audience</legend><label><input type="radio" name="audience" checked={target === 'all'} onChange={() => setTarget('all')} /> All users</label><label><input type="radio" name="audience" checked={target === 'single'} onChange={() => setTarget('single')} /> Single user</label></fieldset>
    {target === 'single' && <><label>Search users<input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); setUserId(''); }} /></label><Feedback data={users.data} error={users.error} />
      {users.data && <><label>User<select value={userId} required onChange={(e) => setUserId(e.target.value)}><option value="">Select a user</option>{users.data.users.filter((user) => !user.isBanned).map((user) => <option value={user.id} key={user.id}>{user.name} ({user.email})</option>)}</select></label><div className="admin-actions"><button type="button" disabled={page <= 1} onClick={() => { setPage(page - 1); setUserId(''); }}>Previous</button><span>Page {page}</span><button type="button" disabled={page >= users.data.pages} onClick={() => { setPage(page + 1); setUserId(''); }}>Next</button></div></>}
    </>}
    {target === 'all' && <Feedback data={audience.data} error={audience.error} />}
    <button className="admin-primary" type="submit" disabled={busy}>Send</button>
  </form></section>
    <section className="admin-section"><h2>Recent broadcasts</h2><Feedback data={history.data} error={history.error} />{history.data && <div className="admin-table-scroll"><table><thead><tr><th>Title</th><th>Target</th><th>Recipients</th><th>Status</th><th>Date</th></tr></thead><tbody>{history.data.broadcasts.map((item) => <tr key={item._id}><td>{item.title}</td><td>{item.target}</td><td>{item.recipients}</td><td>{item.status}</td><td>{date(item.createdAt)}</td></tr>)}</tbody></table></div>}</section>
  </>;
}
