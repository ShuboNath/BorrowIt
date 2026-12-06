// All write operations (business actions). Every one goes through the store,
// so it works offline (queued) and shows up live on the other device.
import { store, insert, update, me, get, all } from './store.js';
import { CONFIG } from './config.js';
import { uuid, nowIso, code6, daysBetweenInclusive, dueAt, addDays, round2, money, fmtDate } from './util.js';
import {
  item, user, booking, detId, bookingCost, checklistOf, checklistComplete, overdueDays, isOverdue, itemDeposit, checklistFor,
} from './logic.js';

const name = (uid) => (user(uid) || {}).display_name || 'Someone';

export async function notify(userId, text, link, key) {
  if (!userId) return;
  const id = key ? uuidFromKey(key) : uuid();
  if (key && get('notifications', id)) return;
  return insert('notifications', { id, user_id: userId, kind: 'info', text, link, key: key || null, read: false, created_at: nowIso() });
}
// stable pseudo-uuid from a key string
function uuidFromKey(s) {
  let h1 = 0x811c9dc5, h2 = 0x1234567, h3 = 0x9e3779b9, h4 = 0x85ebca6b;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; h3 = Math.imul(h3 ^ c, 3266489917) >>> 0; h4 = Math.imul(h4 ^ c, 668265263) >>> 0; }
  const hex = [h1, h2, h3, h4].map((x) => x.toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// ---------- Auth
export function findLogin(username, password) {
  const u = all('users').find((x) => x.username.toLowerCase() === username.trim().toLowerCase() && !x.deleted);
  if (!u) return { error: 'No account with that username' };
  if (String(u.password) !== String(password)) return { error: 'Wrong password' };
  return { user: u };
}
export async function signUp({ username, password, display_name, area, lat, lng }) {
  const uname = username.trim().toLowerCase();
  if (all('users').some((x) => x.username.toLowerCase() === uname)) throw new Error('That username is taken');
  const row = { id: uuid(), username: uname, password, display_name: display_name.trim(), role: 'user', bio: '', area, lat, lng, id_status: 'none', id_verified_at: null, created_at: nowIso(), deleted: false };
  await insert('users', row);
  return row;
}

// ---------- Identity (only the result is stored, never the images)
export async function completeVerification(documentType) {
  const u = me();
  await insert('identity_checks', { id: uuid(), user_id: u.id, provider: 'BorrowIt demo check', document_type: documentType, status: 'verified', created_at: nowIso() });
  await update('users', u.id, { id_status: 'verified', id_verified_at: nowIso() });
  await notify(u.id, 'Your identity is verified. You can now list, borrow and chat.', '#/profile', `verified-${u.id}`);
}

export async function addPaymentAccount(kind, { brand, last4, holder }) {
  return insert('payment_accounts', { id: uuid(), user_id: store.userId, kind, brand, last4, holder, created_at: nowIso() });
}
export async function removePaymentAccount(id) { const { remove } = await import('./store.js'); return remove('payment_accounts', id); }

// ---------- Listings
export async function saveItem(data, photos /* array of paths in order */) {
  const isNew = !data.id;
  const id = data.id || uuid();
  const row = { ...data, id, owner_id: data.owner_id || store.userId, updated_at: nowIso() };
  if (isNew) { row.created_at = nowIso(); row.status = 'active'; await insert('items', row); }
  else await update('items', id, row);
  // photos: replace set
  const existing = all('item_photos').filter((p) => p.item_id === id);
  const { remove } = await import('./store.js');
  for (const p of existing) if (!photos.includes(p.path)) await remove('item_photos', p.id);
  for (let i = 0; i < photos.length; i++) {
    const ex = existing.find((p) => p.path === photos[i]);
    if (ex) { if (ex.position !== i) await update('item_photos', ex.id, { position: i }); }
    else await insert('item_photos', { id: uuid(), item_id: id, path: photos[i], position: i, created_at: nowIso() });
  }
  return id;
}
export const setItemStatus = (id, status) => update('items', id, { status, updated_at: nowIso() });

// ---------- Booking requests
export async function requestBooking(it, { mode, start, end, note }) {
  const days = daysBetweenInclusive(start, end);
  const cost = bookingCost(it, mode, days);
  const row = {
    id: uuid(), item_id: it.id, owner_id: it.owner_id, borrower_id: store.userId, mode, start_date: start, end_date: end, days,
    daily_price: mode === 'rent' ? Number(it.daily_price) : 0, rent_total: cost.rent, deposit_amt: cost.deposit, late_fee: mode === 'rent' ? Number(it.late_fee || 0) : 0,
    note: note || '', status: 'requested', created_at: nowIso(), ext_days: 0, ext_status: null,
  };
  await insert('bookings', row);
  await notify(it.owner_id, `${name(store.userId)} requested your ${it.title}`, `#/booking/${row.id}`, `req-${row.id}`);
  return row;
}

export async function approveBooking(b) {
  const patch = {
    status: 'approved', approved_at: nowIso(),
    handover_owner_code: code6(), handover_borrower_code: code6(), return_owner_code: code6(), return_borrower_code: code6(),
  };
  await update('bookings', b.id, patch); // the database blocks overlaps (exclusion constraint)
  await insert('checklists', [
    { id: detId('c0000001', b.id), booking_id: b.id, phase: 'handover', owner_matched: false, borrower_matched: false, owner_ok: false, borrower_ok: false, created_at: nowIso() },
    { id: detId('c0000002', b.id), booking_id: b.id, phase: 'return', owner_matched: false, borrower_matched: false, owner_ok: false, borrower_ok: false, created_at: nowIso() },
  ]);
  const it = item(b.item_id);
  await notify(b.borrower_id, `${name(b.owner_id)} approved your request for ${it.title}`, `#/booking/${b.id}`, `appr-${b.id}`);
  // auto-decline overlapping open requests
  const clashes = all('bookings').filter((x) => x.id !== b.id && x.item_id === b.item_id && x.status === 'requested' && x.start_date <= b.end_date && b.start_date <= x.end_date);
  for (const x of clashes) {
    await update('bookings', x.id, { status: 'declined', decided_at: nowIso(), note: x.note, cancelled_by: 'auto' });
    await notify(x.borrower_id, `Your request for ${it.title} was declined because the dates were booked by someone else`, `#/booking/${x.id}`, `autodecl-${x.id}`);
  }
  return clashes.length;
}
export async function declineBooking(b) {
  await update('bookings', b.id, { status: 'declined', decided_at: nowIso(), cancelled_by: b.owner_id });
  await notify(b.borrower_id, `${name(b.owner_id)} declined your request for ${item(b.item_id).title}`, `#/booking/${b.id}`, `decl-${b.id}`);
}
export async function cancelBooking(b) {
  await update('bookings', b.id, { status: 'cancelled', cancelled_by: store.userId, decided_at: nowIso() });
  const to = b.owner_id === store.userId ? b.borrower_id : b.owner_id;
  await notify(to, `${name(store.userId)} cancelled the booking for ${item(b.item_id).title}`, `#/booking/${b.id}`, `canc-${b.id}`);
}

// ---------- Handover and return (code swap + checklist)
export function codesFor(b, phase, role) {
  const mine = phase === 'handover' ? (role === 'owner' ? b.handover_owner_code : b.handover_borrower_code) : (role === 'owner' ? b.return_owner_code : b.return_borrower_code);
  const theirs = phase === 'handover' ? (role === 'owner' ? b.handover_borrower_code : b.handover_owner_code) : (role === 'owner' ? b.return_borrower_code : b.return_owner_code);
  return { mine, theirs };
}
export async function matchCode(b, phase, role, typed) {
  const { theirs } = codesFor(b, phase, role);
  if (String(typed) !== String(theirs)) return false; // checked on the phone, works offline
  const c = checklistOf(b, phase);
  await update('checklists', c.id, role === 'owner' ? { owner_matched: true } : { borrower_matched: true });
  return true;
}
export async function setEntry(b, phase, key, patch) {
  const c = checklistOf(b, phase);
  const it = item(b.item_id);
  const label = (checklistFor(it).find((x) => x.key === key) || {}).label || key;
  // append-only entries with a client UUID, so a resent offline entry is saved once
  return insert('checklist_entries', { id: uuid(), checklist_id: c.id, booking_id: b.id, phase, item_key: key, label, condition: patch.condition ?? null, note: patch.note ?? null, photo_path: patch.photo_path ?? null, author_id: store.userId, created_at: nowIso() });
}
export async function confirmChecklist(b, phase, role) {
  const c = checklistOf(b, phase);
  const done = checklistComplete(b, phase);
  if (!done.ok) throw new Error('Finish every check first');
  await update('checklists', c.id, role === 'owner' ? { owner_ok: true, owner_ok_at: nowIso() } : { borrower_ok: true, borrower_ok_at: nowIso() });
  await reconcile();
}

// The owner's device performs the system steps once both sides have confirmed.
let reconciling = false;
export async function reconcile() {
  if (reconciling || !store.userId) return;
  reconciling = true;
  try {
    for (const b of all('bookings')) {
      if (b.owner_id !== store.userId) continue;
      const hc = checklistOf(b, 'handover');
      if (b.status === 'approved' && hc && hc.owner_ok && hc.borrower_ok) await activate(b);
      const rc = checklistOf(b, 'return');
      if (b.status === 'active' && rc && rc.owner_ok && rc.borrower_ok) await markReturned(b);
    }
    await reminders();
  } finally { reconciling = false; }
}

async function activate(b) {
  const it = item(b.item_id);
  await update('bookings', b.id, { status: 'active', active_at: nowIso(), due_at: dueAt(b.end_date) });
  if (b.rent_total > 0) await insert('payments', { id: detId('f0000001', b.id), booking_id: b.id, user_id: b.borrower_id, kind: 'rent', amount: b.rent_total, status: 'paid', label: `Rent, ${b.days} day${b.days > 1 ? 's' : ''}`, created_at: nowIso() });
  if (b.deposit_amt > 0) await insert('payments', { id: detId('f0000002', b.id), booking_id: b.id, user_id: b.borrower_id, kind: 'deposit_hold', amount: b.deposit_amt, status: 'held', label: 'Deposit hold', created_at: nowIso() });
  await notify(b.borrower_id, `Handover complete. Enjoy the ${it.title}. Due back ${fmtDate(b.end_date, { weekday: true })}.`, `#/booking/${b.id}`, `act-b-${b.id}`);
  await notify(b.owner_id, `Handover complete for ${it.title}. The rental is now active.`, `#/booking/${b.id}`, `act-o-${b.id}`);
}

async function markReturned(b) {
  const late = isOverdue(b) || (b.due_at && Date.now() > new Date(b.due_at).getTime()) ? overdueDays(b) : 0;
  await update('bookings', b.id, { status: 'returned', returned_at: nowIso(), late_days: late });
  if (late > 0 && b.late_fee > 0) {
    await insert('payments', { id: detId('f0000003', b.id), booking_id: b.id, user_id: b.borrower_id, kind: 'late_fee', amount: round2(late * b.late_fee), status: 'paid', label: `Late fee, ${late} day${late > 1 ? 's' : ''}`, created_at: nowIso() });
  }
  await notify(b.owner_id, `${item(b.item_id).title} is back. Confirm the condition or open a dispute.`, `#/booking/${b.id}`, `ret-o-${b.id}`);
}

function lateFeesOf(b) { return all('payments').filter((p) => p.booking_id === b.id && p.kind === 'late_fee').reduce((s, p) => s + Number(p.amount), 0); }
function extensionsOf(b) { return all('payments').filter((p) => p.booking_id === b.id && p.kind === 'extension').reduce((s, p) => s + Number(p.amount), 0); }

async function payOut(b) {
  const gross = Number(b.rent_total || 0) + lateFeesOf(b);
  if (gross <= 0) return;
  const commission = round2(gross * CONFIG.COMMISSION_RATE);
  await insert('payments', { id: detId('f0000004', b.id), booking_id: b.id, user_id: b.owner_id, kind: 'payout', amount: round2(gross - commission), status: 'paid', label: `Payout after ${Math.round(CONFIG.COMMISSION_RATE * 100)}% commission (${money(commission, { cents: true })})`, created_at: nowIso() });
}
void extensionsOf;

export async function confirmCondition(b) {
  if (b.deposit_amt > 0) {
    await insert('payments', { id: detId('f0000005', b.id), booking_id: b.id, user_id: b.borrower_id, kind: 'deposit_release', amount: b.deposit_amt, status: 'paid', label: 'Deposit released', created_at: nowIso() });
    const hold = all('payments').find((p) => p.booking_id === b.id && p.kind === 'deposit_hold');
    if (hold) await update('payments', hold.id, { status: 'released' });
  }
  await payOut(b);
  await update('bookings', b.id, { status: 'settled', settled_at: nowIso() });
  const it = item(b.item_id);
  await notify(b.borrower_id, `${name(b.owner_id)} confirmed ${it.title} is in good condition.${b.deposit_amt > 0 ? ` Your ${money(b.deposit_amt)} deposit is released.` : ''} Leave a review.`, `#/booking/${b.id}`, `settle-b-${b.id}`);
}

// ---------- Extensions
export async function requestExtension(b, days) {
  await update('bookings', b.id, { ext_days: days, ext_status: 'requested', ext_requested_at: nowIso() });
  await notify(b.owner_id, `${name(b.borrower_id)} asked to keep ${item(b.item_id).title} ${days} more day${days > 1 ? 's' : ''}`, `#/booking/${b.id}`, `ext-${b.id}-${Date.now()}`);
}
export async function decideExtension(b, approve) {
  if (!approve) {
    await update('bookings', b.id, { ext_status: 'declined' });
    await notify(b.borrower_id, `Extension declined for ${item(b.item_id).title}`, `#/booking/${b.id}`, `extd-${b.id}-${Date.now()}`);
    return;
  }
  const n = Number(b.ext_days || 0);
  const end = addDays(b.end_date, n);
  const extra = round2(n * Number(b.daily_price || 0));
  await update('bookings', b.id, { end_date: end, days: b.days + n, rent_total: round2(Number(b.rent_total) + extra), due_at: dueAt(end), ext_status: 'approved' });
  if (extra > 0) await insert('payments', { id: uuid(), booking_id: b.id, user_id: b.borrower_id, kind: 'extension', amount: extra, status: 'paid', label: `Extension, ${n} day${n > 1 ? 's' : ''}`, created_at: nowIso() });
  await notify(b.borrower_id, `Extension approved. ${item(b.item_id).title} is now due ${fmtDate(end, { weekday: true })}.`, `#/booking/${b.id}`, `exta-${b.id}-${end}`);
}

// ---------- Disputes
export async function openDispute(b, { type, description, photo_path }) {
  const id = uuid();
  await insert('disputes', { id, booking_id: b.id, opened_by: store.userId, type, description, photo_path: photo_path || null, status: 'open', created_at: nowIso() });
  await update('bookings', b.id, { status: 'disputed' });
  const to = b.owner_id === store.userId ? b.borrower_id : b.owner_id;
  await notify(to, `${name(store.userId)} opened a dispute about ${item(b.item_id).title}. The deposit stays on hold while BorrowIt support reviews it.`, `#/booking/${b.id}`, `disp-${id}`);
  for (const s of all('users').filter((u) => u.role === 'support')) await notify(s.id, `New dispute: ${item(b.item_id).title}`, `#/support/${id}`, `disp-s-${id}-${s.id}`);
  return id;
}
export async function resolveDispute(d, { ownerAmount, note }) {
  const b = booking(d.booking_id);
  const dep = Number(b.deposit_amt || 0);
  const toOwner = Math.max(0, Math.min(dep, round2(ownerAmount)));
  const refund = round2(dep - toOwner);
  await update('disputes', d.id, { status: 'resolved', owner_amount: toOwner, borrower_refund: refund, resolution_note: note, resolved_by: store.userId, resolved_at: nowIso() });
  const hold = all('payments').find((p) => p.booking_id === b.id && p.kind === 'deposit_hold');
  if (hold) await update('payments', hold.id, { status: toOwner > 0 ? 'captured' : 'released' });
  if (toOwner > 0) {
    await insert('payments', { id: detId('f0000006', b.id), booking_id: b.id, user_id: b.borrower_id, kind: 'deposit_capture', amount: toOwner, status: 'paid', label: 'Deposit kept for damage', created_at: nowIso() });
    await insert('payments', { id: detId('f0000007', b.id), booking_id: b.id, user_id: b.owner_id, kind: 'compensation', amount: toOwner, status: 'paid', label: 'Compensation from deposit', created_at: nowIso() });
  }
  if (refund > 0) await insert('payments', { id: detId('f0000005', b.id), booking_id: b.id, user_id: b.borrower_id, kind: 'deposit_release', amount: refund, status: 'paid', label: toOwner > 0 ? 'Deposit partly refunded' : 'Deposit released', created_at: nowIso() });
  await payOut(b);
  await update('bookings', b.id, { status: 'settled', settled_at: nowIso(), returned_at: b.returned_at || nowIso() });
  const it = item(b.item_id);
  const msg = `BorrowIt support resolved the dispute about ${it.title}: ${money(toOwner)} to ${name(b.owner_id)}, ${money(refund)} refunded to ${name(b.borrower_id)}.`;
  await notify(b.owner_id, msg, `#/booking/${b.id}`, `res-o-${d.id}`);
  await notify(b.borrower_id, msg, `#/booking/${b.id}`, `res-b-${d.id}`);
}

// ---------- Reviews, chat, reports, blocks
export async function submitReview(b, stars, body) {
  const target = b.owner_id === store.userId ? b.borrower_id : b.owner_id;
  await insert('reviews', { id: uuid(), booking_id: b.id, author_id: store.userId, target_id: target, stars, body, reported: false, created_at: nowIso() });
  await notify(target, `${name(store.userId)} left you a review. It appears once you review too, or after 7 days.`, `#/booking/${b.id}`, `rev-${b.id}-${store.userId}`);
}
export async function sendMessage(itemId, otherId, body) {
  const it = item(itemId);
  const row = { id: uuid(), item_id: itemId, owner_id: it.owner_id, other_id: otherId, from_id: store.userId, body, created_at: nowIso(), read_at: null };
  await insert('messages', row);
}
export async function markThreadRead(itemId, otherId) {
  const mine = all('messages').filter((m) => m.item_id === itemId && m.other_id === otherId && m.from_id !== store.userId && !m.read_at);
  for (const m of mine) await update('messages', m.id, { read_at: nowIso() });
}
export async function report(target_type, target_id, reason, details) {
  await insert('reports', { id: uuid(), reporter_id: store.userId, target_type, target_id, reason, details: details || '', status: 'open', created_at: nowIso() });
  if (target_type === 'review') await update('reviews', target_id, { reported: true });
}
export async function block(uid) { return insert('blocks', { id: uuid(), blocker_id: store.userId, blocked_id: uid, created_at: nowIso() }); }
export async function unblock(id) { const { remove } = await import('./store.js'); return remove('blocks', id); }
export async function markNotificationsRead() {
  for (const n of all('notifications').filter((x) => x.user_id === store.userId && !x.read)) await update('notifications', n.id, { read: true });
}
export async function updateProfile(patch) { return update('users', store.userId, patch); }
export async function deleteAccount() {
  const u = me();
  for (const it of all('items').filter((x) => x.owner_id === u.id && x.status !== 'deleted')) await update('items', it.id, { status: 'deleted' });
  for (const p of all('payment_accounts').filter((x) => x.user_id === u.id)) { const { remove } = await import('./store.js'); await remove('payment_accounts', p.id); }
  await update('users', u.id, { deleted: true, display_name: 'Deleted user', bio: '', username: `deleted-${u.id.slice(0, 8)}`, password: uuid() });
}
export async function resolveReport(r, status) { return update('reports', r.id, { status }); }

// ---------- Reminders (return soon, overdue)
async function reminders() {
  const now = Date.now();
  for (const b of all('bookings').filter((x) => x.status === 'active' && x.due_at && (x.borrower_id === store.userId || x.owner_id === store.userId))) {
    const ms = new Date(b.due_at).getTime() - now;
    const it = item(b.item_id); if (!it) continue;
    if (b.borrower_id === store.userId && ms > 0 && ms < 24 * 3600000) await notify(b.borrower_id, `Reminder: ${it.title} is due back today or tomorrow by ${CONFIG.DUE_HOUR - 12} PM`, `#/booking/${b.id}`, `due-${b.id}-${b.due_at}`);
    if (ms < 0) {
      await notify(store.userId, b.borrower_id === store.userId ? `${it.title} is overdue. Please return it as soon as possible. A late fee may apply.` : `${it.title} is overdue. You can claim the deposit after ${CONFIG.NON_RETURN_CLAIM_DAYS} days.`, `#/booking/${b.id}`, `over-${b.id}-${store.userId}-${b.due_at}`);
    }
  }
}

export { itemDeposit, get };
