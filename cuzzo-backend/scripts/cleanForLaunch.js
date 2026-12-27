import mongoose from 'mongoose';
import { open } from 'node:fs/promises';
import dns from 'node:dns';
import path from 'node:path';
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
  const users = actual.has('users')
    ? await db.collection('users').find({}, { projection: { _id: 1, email: 1, role: 1 } }).toArray()
    : [];
  const emails = users.map((user) => user.email).filter((email) => typeof email === 'string');
  const allUsers = [...users, ...previousUsers];
  const userEmails = new Set(allUsers.map((user) => user.email).filter((email) => typeof email === 'string')
    .map((email) => email.trim().toLowerCase()));
  const userIds = new Set(allUsers.map((user) => String(user._id)));
  const admins = users.filter((user) => isAdmin(user.role)).length;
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
      const related = knownUserData || hasUserReference(document, userIds) ||
        (name === 'supportcomplaints' && typeof document.email === 'string' &&
          userEmails.has(document.email.trim().toLowerCase()));
      if (related) {
        references += 1;
        if (!protectedCollection) ids.push(document._id);
      }
    }
    if (protectedCollection && (references || (/^(admins?|adminusers?|administrators?)$/i.test(name) && total))) {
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
  if (admins) blockers.push(`${admins} admin account(s) found; decide how to preserve them before cleanup.`);
  return { entries, emails, users, admins, blockers };
}

function printPlan(plan, log) {
  log('Collections found and documents that would be deleted:');
  for (const entry of plan.entries) {
    const total = entry.total === null ? 'not scanned' : `${entry.total} total`;
    log(`- ${entry.name}: ${entry.ids.length} to delete (${total}; ${entry.exists ? entry.kind : 'not present'})`);
  }
  log(`Admin accounts found: ${plan.admins}`);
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

export async function runCleanup(db, { confirm = false, log = console.log, saveBackup = writeBackup, now = new Date() } = {}) {
  const plan = await buildPlan(db);
  log(`Database: ${db.databaseName}`);
  printPlan(plan, log);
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
  if (!args.length) return false;
  if (args.length === 2 && args[0] === '--confirm' && args[1] === 'DELETE_ALL_USERS') return true;
  throw new Error('Usage: node scripts/cleanForLaunch.js [--confirm DELETE_ALL_USERS]');
}

async function main() {
  const confirm = parseArgs(process.argv.slice(2));
  dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI must be configured in the backend .env file.');
  if (process.env.MONGO_DNS_SERVER) dns.setServers([process.env.MONGO_DNS_SERVER]);
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    await runCleanup(mongoose.connection.db, { confirm });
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
