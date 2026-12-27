import mongoose from 'mongoose';
import { open, readFile, readlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import dns from 'node:dns';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.dirname(scriptDir);
const userCollections = [
  'authsessions', 'blocks', 'chatdocuments', 'chats', 'conversations', 'emaillogs',
  'emailnotifications', 'emailpreferences', 'emailqueues', 'likes', 'matches',
  'messages', 'otps', 'passwordresets', 'passwordresettokens',
  'profileviews', 'reports', 'swipes', 'users', 'vibematches'
];
const userFields = new Set([
  'userid', 'senderid', 'receiverid', 'viewerid', 'matcheduserid', 'recipientid',
  'ownerid', 'reporterid', 'reporteduserid', 'participantid', 'swiperid', 'swipedid'
]);
const referenceFields = new Set([
  'user', 'users', 'sender', 'receiver', 'viewer', 'recipient', 'owner', 'participants',
  'reporter', 'reporteduser', 'swiper', 'swiped', 'subjectuser'
]);
const protectedName = /admin|config|setting|migration|^system\./i;
const adminCollection = /^(admins?|adminusers?|administrators?|adminlogs|adminsessions)$/i;
const execFileAsync = promisify(execFile);

function matchesUser(value, userIds) {
  if (Array.isArray(value)) return value.some((item) => matchesUser(item, userIds));
  return value !== null && value !== undefined && userIds.has(String(value));
}

function hasUserReference(value, userIds) {
  if (Array.isArray(value)) return value.some((item) => hasUserReference(item, userIds));
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return false;
  return Object.entries(value).some(([key, child]) =>
    (userFields.has(key.toLowerCase()) && child !== null && child !== undefined &&
      child !== '' && (!Array.isArray(child) || child.length > 0)) ||
    (referenceFields.has(key.toLowerCase()) && matchesUser(child, userIds)) ||
    hasUserReference(child, userIds)
  );
}

function idKey(id) {
  return JSON.stringify(id);
}

function isAdmin(role) {
  if (Array.isArray(role)) return role.some(isAdmin);
  return typeof role === 'string' && role.trim().toLowerCase() === 'admin';
}

export async function buildPlan(db, previousUsers = []) {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const actual = new Map(collections.map(({ name, type }) => [name, type]));
  const allCurrentUsers = actual.has('users')
    ? await db.collection('users').find({}, { projection: { _id: 1, email: 1, role: 1 } }).toArray()
    : [];
  const users = allCurrentUsers.filter((user) => !isAdmin(user.role));
  const adminUserIds = new Set(allCurrentUsers.filter((user) => isAdmin(user.role)).map((user) => String(user._id)));
  const emails = users.map((user) => user.email).filter((email) => typeof email === 'string');
  const allUsers = [...users, ...previousUsers];
  const userEmails = new Set(allUsers.map((user) => user.email).filter((email) => typeof email === 'string')
    .map((email) => email.trim().toLowerCase()));
  const userIds = new Set(allUsers.map((user) => String(user._id)));
  const admins = adminUserIds.size;
  const names = [...new Set([...actual.keys(), ...userCollections])].sort();
  const entries = [];
  const blockers = [];

  for (const name of names) {
    const type = actual.get(name);
    if (!type) {
      entries.push({ name, total: 0, ids: [], kind: 'user data', exists: false });
      continue;
    }
    if (type !== 'collection' || name.startsWith('system.')) {
      entries.push({ name, total: null, ids: [], kind: 'preserved view/system collection', exists: true });
      continue;
    }
    const knownUserData = userCollections.includes(name);
    const protectedCollection = protectedName.test(name);
    const cursor = db.collection(name).find({}, knownUserData ? { projection: { _id: 1 } } : {});
    const ids = [];
    let total = 0;
    let references = 0;
    for await (const document of cursor) {
      total += 1;
      if (name === 'users' && adminUserIds.has(String(document._id))) continue;
      const related = knownUserData || hasUserReference(document, userIds) ||
        (name === 'supportcomplaints' && typeof document.email === 'string' &&
          userEmails.has(document.email.trim().toLowerCase()));
      if (related) {
        references += 1;
        if (!protectedCollection) ids.push(document._id);
      }
    }
    if (protectedCollection && !adminCollection.test(name) && references) {
      blockers.push(`Protected collection "${name}" contains possible user or admin data.`);
    }
    if (name === 'notifications' && total > references) {
      blockers.push('Some notifications have no identifiable user reference; review them before cleanup.');
    }
    entries.push({
      name, total, ids, exists: true,
      kind: protectedCollection ? 'protected' : knownUserData ? 'user data' : 'inspected'
    });
  }
  return { entries, emails, users, admins, blockers };
}

function printPlan(plan, log) {
  log('Collections found and documents that would be deleted:');
  for (const entry of plan.entries) {
    const total = entry.total === null ? 'not scanned' : `${entry.total} total`;
    log(`- ${entry.name}: ${entry.ids.length} to delete (${total}; ${entry.exists ? entry.kind : 'not present'})`);
  }
  const separateAdmins = plan.entries.find((entry) => entry.name === 'admins')?.total || 0;
  log(`Admin accounts preserved: ${plan.admins + separateAdmins}`);
  for (const blocker of plan.blockers) log(`BLOCKED: ${blocker}`);
}

function samePlan(first, second) {
  if (first.blockers.length || second.blockers.length) return false;
  if (JSON.stringify([...first.emails].sort()) !== JSON.stringify([...second.emails].sort())) return false;
  if (first.entries.length !== second.entries.length) return false;
  return first.entries.every((entry, index) => {
    const other = second.entries[index];
    return entry.name === other.name && entry.total === other.total && entry.exists === other.exists &&
      JSON.stringify(entry.ids.map(idKey).sort()) === JSON.stringify(other.ids.map(idKey).sort());
  });
}

async function writeBackup(filename, data) {
  const file = await open(filename, 'wx', 0o600);
  try {
    await file.writeFile(JSON.stringify(data, null, 2), 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
}

function isLocalApi(port) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: '/', timeout: 1500 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024) response.destroy();
      });
      response.on('end', () => resolve(response.statusCode === 200 && body === 'Cuzzo API is running 🔥'));
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(Object.assign(new Error('Local API check timed out'), { code: 'ETIMEDOUT' })));
    request.on('error', (error) => {
      if (['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT'].includes(error.code)) resolve(false);
      else reject(error);
    });
  });
}

export async function findLocalServers() {
  if (process.platform === 'win32') {
    const script = `$ErrorActionPreference = 'Stop'
      $nodes = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -match '(?i)(^|[\\\\/"\\s])server\\.js(?=["\\s]|$)' })
      if ($nodes.Count -eq 0) { '[]'; exit }
      $listeners = @(Get-NetTCPConnection -State Listen)
      $result = @($nodes | ForEach-Object { $pidValue = $_.ProcessId; [pscustomobject]@{ pid = $pidValue; ports = @($listeners | Where-Object { $_.OwningProcess -eq $pidValue } | Select-Object -ExpandProperty LocalPort -Unique) } })
      ConvertTo-Json -InputObject $result -Compress`;
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 30000 });
    const candidates = JSON.parse(stdout);
    const found = [];
    for (const candidate of candidates) {
      for (const port of candidate.ports) {
        if (await isLocalApi(port)) { found.push(candidate.pid); break; }
      }
    }
    return found;
  }
  if (process.platform !== 'linux') throw new Error('Local server detection is unavailable on this operating system; inspect processes manually or use --force.');
  const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,args=']);
  const found = [];
  for (const line of stdout.split('\n')) {
    const match = line.trim().match(/^(\d+)\s+.*(?:^|[\/\s])server\.js(?:\s|$)/);
    if (!match) continue;
    const pid = Number(match[1]);
    try {
      const args = (await readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0');
      if (!/^node(?:js)?$/.test(path.basename(args[0]))) continue;
      const cwd = await readlink(`/proc/${pid}/cwd`);
      if (args.slice(1).some((arg) => path.resolve(cwd, arg) === path.join(backendDir, 'server.js'))) found.push(pid);
    } catch (error) {
      if (!['ENOENT', 'ESRCH'].includes(error.code)) throw error;
    }
  }
  return found;
}

export async function runCleanup(db, { confirm = false, force = false, log = console.log, saveBackup = writeBackup, now = new Date(), findServers = findLocalServers } = {}) {
  const plan = await buildPlan(db);
  log(`Database: ${db.databaseName}`);
  printPlan(plan, log);
  const checkServer = async () => {
    if (force) { log('WARNING: --force bypasses the local server check.'); return; }
    const pids = await findServers();
    if (pids.length) {
      log(`Local Cuzzo server running (PID: ${pids.join(', ')}).`);
      if (confirm) throw new Error('Stop the local server or use --force; no documents were deleted.');
    } else log('No local Cuzzo server detected.');
  };
  await checkServer();
  log('Stop the app and workers during cleanup. Uploaded files and cloud media are not removed.');
  log('The backup contains counts and email addresses only; it cannot restore deleted records.');
  if (!confirm) {
    log('DRY RUN: nothing was deleted. Review the counts and take a full database backup before proceeding.');
    return { plan, deleted: false };
  }
  if (plan.blockers.length) throw new Error('Cleanup blocked; no documents were deleted.');

  const timestamp = now.toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(scriptDir, `backup-before-cleanup-${timestamp}.json`);
  await saveBackup(backupPath, {
    createdAt: now.toISOString(),
    collections: plan.entries.map(({ name, total, ids }) => ({ name, total, toDelete: ids.length })),
    userEmails: plan.emails
  });
  log(`Backup written: ${backupPath}`);
  const rechecked = await buildPlan(db);
  if (!samePlan(plan, rechecked)) throw new Error('Database changed after backup; no documents were deleted. Run the dry run again.');
  if (!force) await checkServer();

  for (const entry of plan.entries.filter((item) => item.name !== 'users')) {
    for (let offset = 0; offset < entry.ids.length; offset += 500) {
      const ids = entry.ids.slice(offset, offset + 500);
      const result = await db.collection(entry.name).deleteMany({ _id: { $in: ids } });
      if (result.deletedCount !== ids.length) throw new Error(`Cleanup stopped: ${entry.name} changed during deletion; cleanup may be incomplete.`);
    }
  }
  const userEntry = plan.entries.find((entry) => entry.name === 'users');
  for (let offset = 0; offset < userEntry.ids.length; offset += 500) {
    const ids = userEntry.ids.slice(offset, offset + 500);
    const result = await db.collection('users').deleteMany({
      _id: { $in: ids },
      role: { $not: /^\s*admin\s*$/i }
    });
    if (result.deletedCount !== ids.length) throw new Error('Cleanup stopped: users changed or an admin appeared; cleanup may be incomplete.');
  }

  const remaining = await buildPlan(db, plan.users);
  log('Verification:');
  for (const entry of remaining.entries) {
    const name = entry.name[0].toUpperCase() + entry.name.slice(1);
    log(`- ${name} remaining: ${entry.ids.length} user-related documents`);
  }
  if (remaining.blockers.length || remaining.entries.some((entry) => entry.ids.length)) {
    throw new Error('Cleanup is incomplete. Some user-related records remain; inspect the database before launch.');
  }
  log('Database is empty and ready for launch ✅');
  log('Non-user data and protected collections were preserved.');
  return { plan, deleted: true, backupPath };
}

export function parseArgs(args) {
  const force = args.includes('--force');
  const rest = args.filter((arg) => arg !== '--force');
  if (args.filter((arg) => arg === '--force').length > 1 ||
      (rest.length && (rest.length !== 2 || rest[0] !== '--confirm' || rest[1] !== 'DELETE_ALL_USERS'))) {
    throw new Error('Usage: node scripts/cleanForLaunch.js [--confirm DELETE_ALL_USERS] [--force]');
  }
  return { confirm: rest.length === 2, force };
}

export function getCleanupMongoUri(env = process.env) {
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI must be configured in the backend .env file.');
  return env.MONGODB_URI;
}

async function main() {
  const { confirm, force } = parseArgs(process.argv.slice(2));
  dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });
  const uri = getCleanupMongoUri();
  if (process.env.MONGO_DNS_SERVER) dns.setServers([process.env.MONGO_DNS_SERVER]);
  try {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    } catch (error) {
      if (error.code === 'ECONNREFUSED' && error.syscall === 'querySrv') {
        throw new Error('MongoDB SRV DNS lookup was refused. Set MONGO_DNS_SERVER to a trusted resolver.');
      }
      throw error;
    }
    await runCleanup(mongoose.connection.db, { confirm, force });
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`Cleanup failed: ${error.message}`);
    process.exitCode = 1;
  });
}
