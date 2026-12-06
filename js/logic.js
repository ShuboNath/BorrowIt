// Business rules and read-only selectors.
import { store, me, get, all } from './store.js';
import { CONFIG } from './config.js';
import { distanceKm, daysBetweenInclusive, todayStr, round2, fmtDate } from './util.js';

export const category = (id) => get('categories', id);
export const user = (id) => get('users', id);
export const item = (id) => get('items', id);
export const booking = (id) => get('bookings', id);

// Deterministic ids so that two devices doing the same system step never create duplicates.
export function detId(prefix8, baseId) { return `${prefix8}${baseId.slice(8)}`; }

// ---------- Deposits (tiered)
export const DEPOSIT_TIERS = [
  { min: 1000, amount: 300, label: 'Tier 3, value $1,000 and up' },
  { min: 500, amount: 200, label: 'Tier 2, value $500 to $999' },
  { min: 0, amount: 100, label: 'Tier 1, value above the category threshold' },
];
export function requiredDeposit(categoryId, value) {
  const cat = category(categoryId); const v = Number(value || 0);
  if (!cat || v < Number(cat.deposit_threshold)) return { required: false, amount: 0, tier: null, threshold: cat ? Number(cat.deposit_threshold) : 0 };
  const tier = DEPOSIT_TIERS.find((t) => v >= t.min);
  return { required: true, amount: tier.amount, tier, threshold: Number(cat.deposit_threshold) };
}
export function itemDeposit(it) { return it.deposit_required ? Number(it.deposit || 0) : 0; }

// ---------- Pricing
export function bookingCost(it, mode, days) {
  const rent = mode === 'rent' ? round2(Number(it.daily_price) * days) : 0;
  const deposit = itemDeposit(it);
  return { rent, deposit, chargedAtHandover: rent, commission: round2(rent * CONFIG.COMMISSION_RATE), payout: round2(rent * (1 - CONFIG.COMMISSION_RATE)) };
}
export function modeLabel(mode) { return mode === 'borrow' ? 'Free borrow' : mode === 'rent' ? 'Rent' : 'Free or rent'; }

// ---------- Availability
const BLOCKING = ['approved', 'active'];
export function blockingBookings(itemId, exceptId) {
  return all('bookings').filter((b) => b.item_id === itemId && b.id !== exceptId && (BLOCKING.includes(b.status) || (b.status === 'disputed' && !b.returned_at)));
}
export function isRangeFree(itemId, start, end, exceptId) {
  return !blockingBookings(itemId, exceptId).some((b) => start <= b.end_date && b.start_date <= end);
}
export function rangeProblem(it, start, end, mode) {
  if (!start || !end) return 'Choose your dates';
  if (end < start) return 'The end date is before the start date';
  if (start < todayStr()) return 'The start date is in the past';
  if (it.available_from && start < it.available_from) return `Available from ${fmtDate(it.available_from)}`;
  if (it.available_to && end > it.available_to) return `Available until ${fmtDate(it.available_to)}`;
  const days = daysBetweenInclusive(start, end);
  if (days < Number(it.min_days || 1)) return `Minimum ${it.min_days} days`;
  if (days > Number(it.max_days || 30)) return `Maximum ${it.max_days} days`;
  if (it.mode === 'both' && mode === 'borrow' && days > Number(it.free_days_max || 0)) return `Free borrowing is up to ${it.free_days_max} day${it.free_days_max == 1 ? '' : 's'}, choose Rent for longer`;
  if (!isRangeFree(it.id, start, end)) return 'Some of these dates are already booked';
  return null;
}

// ---------- Users and trust
export function isVerified(u = me()) { return !!u && u.id_status === 'verified'; }
export function hasCard(uid = store.userId) { return all('payment_accounts').some((p) => p.user_id === uid && p.kind === 'card'); }
export function hasBank(uid = store.userId) { return all('payment_accounts').some((p) => p.user_id === uid && p.kind === 'bank'); }
export function isBlocked(a, b) { return all('blocks').some((x) => (x.blocker_id === a && x.blocked_id === b) || (x.blocker_id === b && x.blocked_id === a)); }

export function reviewVisible(r) {
  const b = booking(r.booking_id);
  if (!b) return false;
  if (all('disputes').some((d) => d.booking_id === b.id && d.status !== 'resolved')) return false;
  const both = all('reviews').filter((x) => x.booking_id === b.id).length >= 2;
  const closed = b.returned_at && Date.now() - new Date(b.returned_at).getTime() > CONFIG.REVIEW_WINDOW_DAYS * 86400000;
  return both || closed;
}
export function userReviews(uid) {
  return all('reviews').filter((r) => r.target_id === uid && reviewVisible(r)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}
export function userRating(uid) {
  const rs = userReviews(uid);
  if (!rs.length) return { avg: 0, count: 0 };
  return { avg: rs.reduce((s, r) => s + Number(r.stars), 0) / rs.length, count: rs.length };
}
export function canReview(b, uid = store.userId) {
  if (!b || b.status !== 'settled' || !b.returned_at) return false;
  if (all('reviews').some((r) => r.booking_id === b.id && r.author_id === uid)) return false;
  return Date.now() - new Date(b.returned_at).getTime() <= CONFIG.REVIEW_WINDOW_DAYS * 86400000;
}

// ---------- Items
export function itemPhotos(itemId) {
  return all('item_photos').filter((p) => p.item_id === itemId).sort((a, b) => a.position - b.position || (a.created_at < b.created_at ? -1 : 1));
}
export function distanceTo(it, u = me()) { return u ? distanceKm(u, it) : null; }
export function visibleItems(u = me()) {
  return all('items').filter((it) => {
    if (it.status !== 'active') return false;
    const owner = user(it.owner_id);
    if (!owner || owner.deleted) return false;
    if (u && it.owner_id === u.id) return false;
    if (u && isBlocked(u.id, it.owner_id)) return false;
    const d = distanceTo(it, u);
    if (u && d != null && it.radius_km && d > Number(it.radius_km)) return false;
    return true;
  });
}
export function checklistFor(it) {
  if (it.checklist && it.checklist.length) return it.checklist;
  const cat = category(it.category_id);
  return (cat ? cat.checklist_template : []).map((label, i) => ({ key: `c${i + 1}`, label }));
}

// ---------- Bookings
export function roleIn(b, uid = store.userId) { return b.owner_id === uid ? 'owner' : b.borrower_id === uid ? 'borrower' : null; }
export function other(b, uid = store.userId) { return user(b.owner_id === uid ? b.borrower_id : b.owner_id); }
export function isOverdue(b) { return b.status === 'active' && b.due_at && Date.now() > new Date(b.due_at).getTime(); }
export function overdueDays(b) {
  if (!b.due_at) return 0;
  const ms = Date.now() - new Date(b.due_at).getTime();
  return ms > 0 ? Math.ceil(ms / 86400000) : 0;
}
export function displayStatus(b) {
  if (isOverdue(b)) return 'overdue';
  return b.status;
}
export const STATUS_LABEL = {
  requested: 'Requested', approved: 'Approved, ready for handover', active: 'Active', overdue: 'Overdue', returned: 'Returned, awaiting owner check',
  settled: 'Completed', declined: 'Declined', cancelled: 'Cancelled', disputed: 'Dispute under review',
};
export const STATUS_TONE = {
  requested: 'amber', approved: 'teal', active: 'teal', overdue: 'red', returned: 'amber', settled: 'gray', declined: 'gray', cancelled: 'gray', disputed: 'red',
};
export function checklistOf(b, phase) { return all('checklists').find((c) => c.booking_id === b.id && c.phase === phase); }
export function entriesOf(checklist) {
  if (!checklist) return {};
  const latest = {};
  all('checklist_entries').filter((e) => e.checklist_id === checklist.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
    .forEach((e) => {
      const prev = latest[e.item_key] || {};
      const next = { ...prev };
      Object.keys(e).forEach((k) => { if (e[k] !== null && e[k] !== undefined) next[k] = e[k]; });
      latest[e.item_key] = next;
    });
  return latest;
}
export function checklistComplete(b, phase) {
  const c = checklistOf(b, phase); const it = item(b.item_id); if (!c || !it) return { ok: false, missing: [] };
  const ent = entriesOf(c);
  const missing = checklistFor(it).filter((x) => !ent[x.key] || !ent[x.key].condition || (x.photo !== false && !ent[x.key].photo_path));
  return { ok: missing.length === 0, missing };
}
export function bookingPayments(b) { return all('payments').filter((p) => p.booking_id === b.id).sort((a, c) => (a.created_at < c.created_at ? -1 : 1)); }
export function disputeOf(b) { return all('disputes').filter((d) => d.booking_id === b.id).sort((a, c) => (a.created_at < c.created_at ? 1 : -1))[0]; }

export function myBookings(uid = store.userId) {
  return all('bookings').filter((b) => b.owner_id === uid || b.borrower_id === uid);
}
export function needsAction(b, uid = store.userId) {
  const r = roleIn(b, uid);
  if (b.status === 'requested' && r === 'owner') return 'Approve or decline';
  if (b.status === 'approved') return 'Meet for handover';
  if (b.status === 'active' && b.ext_status === 'requested' && r === 'owner') return 'Extension request';
  if (b.status === 'active' && isOverdue(b)) return r === 'borrower' ? 'Return now, overdue' : 'Item overdue';
  if (b.status === 'returned' && r === 'owner') return 'Check condition';
  if (canReview(b, uid)) return 'Leave a review';
  return null;
}

// ---------- Chat
export function threadKey(m) { return `${m.item_id}|${m.other_id}`; }
export function myThreads(uid = store.userId) {
  const map = new Map();
  all('messages').filter((m) => m.owner_id === uid || m.other_id === uid).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
    .forEach((m) => { map.set(threadKey(m), m); });
  return [...map.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}
export function unreadMessages(uid = store.userId) {
  return all('messages').filter((m) => (m.owner_id === uid || m.other_id === uid) && m.from_id !== uid && !m.read_at).length;
}
export function unreadNotifications(uid = store.userId) { return all('notifications').filter((n) => n.user_id === uid && !n.read).length; }
