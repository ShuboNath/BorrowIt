import { esc, money, fmtDate, fmtDateTime, plural, duration, addDays, timeAgo } from '../util.js';
import { icon, stars } from '../icons.js';
import { me, all, photoUrl } from '../store.js';
import {
  booking, item, user, roleIn, other, displayStatus, STATUS_LABEL, checklistOf, entriesOf, checklistFor, bookingPayments, disputeOf,
  isOverdue, overdueDays, isRangeFree, canReview, reviewVisible, userRating,
} from '../logic.js';
import { avatar, verifiedBadge, statusPill, itemThumb, notice, toast, confirmDialog, sheet, sheetHead, lightbox, empty } from '../ui.js';
import { approveBooking, declineBooking, cancelBooking, confirmCondition, requestExtension, decideExtension } from '../actions.js';
import { go } from '../nav.js';
import { CONFIG } from '../config.js';

const STEPS = [['requested', 'Request'], ['approved', 'Approved'], ['active', 'Handover'], ['returned', 'Return'], ['settled', 'Done']];
function stepsHtml(b) {
  const order = { requested: 0, approved: 1, active: 2, returned: 3, disputed: 3, settled: 4 };
  const cur = order[b.status] ?? -1;
  if (['declined', 'cancelled'].includes(b.status)) return '';
  return `<div class="steps mt16">${STEPS.map(([, l], i) => `<div class="s ${i < cur || (i === cur && b.status === 'settled') ? 'done' : i === cur ? 'cur' : ''}"><div class="b">${i < cur || b.status === 'settled' ? icon('check', 13) : ''}</div>${l}</div>`).join('')}</div>`;
}

function ring(b) {
  const start = new Date(b.active_at || b.start_date).getTime(), end = new Date(b.due_at).getTime(), now = Date.now();
  const frac = Math.max(0, Math.min(1, (end - now) / Math.max(1, end - start)));
  const late = now > end; const C = 2 * Math.PI * 36;
  return `<svg class="ring ${late ? 'late' : ''}" viewBox="0 0 86 86"><circle class="bg" cx="43" cy="43" r="36"/><circle class="fg" cx="43" cy="43" r="36" stroke-dasharray="${C}" stroke-dashoffset="${late ? 0 : C * (1 - frac)}" transform="rotate(-90 43 43)"/>
    <text x="43" y="48" text-anchor="middle" font-size="15" font-weight="900" fill="${late ? '#C23B3B' : '#085041'}" font-family="Nunito, sans-serif">${late ? 'Late' : duration(end - now).split(' ')[0]}</text></svg>`;
}

function partyRow(b, c) {
  const o = user(b.owner_id), br = user(b.borrower_id);
  return `<div class="grid2 mt12"><div class="party ${c && c.owner_ok ? 'ok' : ''}">${icon(c && c.owner_ok ? 'checkCircle' : 'clock', 18)}${esc(o.display_name.split(' ')[0])} ${c && c.owner_ok ? 'confirmed' : 'pending'}</div>
    <div class="party ${c && c.borrower_ok ? 'ok' : ''}">${icon(c && c.borrower_ok ? 'checkCircle' : 'clock', 18)}${esc(br.display_name.split(' ')[0])} ${c && c.borrower_ok ? 'confirmed' : 'pending'}</div></div>`;
}

function actionPanel(b) {
  const r = roleIn(b); const it = item(b.item_id); const o = other(b); const first = (o.display_name || '').split(' ')[0];
  const s = displayStatus(b);
  if (b.status === 'requested' && r === 'owner') {
    const clashes = all('bookings').filter((x) => x.id !== b.id && x.item_id === b.item_id && x.status === 'requested' && x.start_date <= b.end_date && b.start_date <= x.end_date);
    const rr = userRating(b.borrower_id);
    const free = isRangeFree(b.item_id, b.start_date, b.end_date, b.id);
    return `<div class="card"><h3>New request</h3>
      <div class="row mt12">${avatar(o)}<div class="grow"><div class="semi">${esc(o.display_name)}</div><div class="row gap6 wrap">${verifiedBadge(o)}${rr.count ? `<span class="small">${stars(rr.avg, 12)} ${rr.avg.toFixed(1)} (${rr.count})</span>` : '<span class="tiny muted">New member</span>'}</div></div></div>
      ${b.note ? `<div class="notice gray mt12">${icon('chat', 18)}<div>${esc(b.note)}</div></div>` : ''}
      ${clashes.length ? `<div class="notice amber mt12">${icon('info', 18)}<div>${plural(clashes.length, 'other request')} overlap${clashes.length === 1 ? 's' : ''} these dates. Approving this one declines ${clashes.length === 1 ? 'it' : 'them'} automatically.</div></div>` : ''}
      ${!free ? `<div class="notice red mt12">${icon('alert', 18)}<div>These dates are already booked. You can only decline.</div></div>` : ''}
      <div class="btn-row mt16"><button class="btn danger" id="decline">${icon('x', 18)}Decline</button><button class="btn primary" id="approve" ${free ? '' : 'disabled'}>${icon('check', 18)}Approve</button></div></div>`;
  }
  if (b.status === 'requested') return `<div class="card"><div class="row">${icon('clock', 26)}<div class="grow"><h3>Waiting for ${esc(first)}</h3><p class="small muted">You'll get a notification when ${esc(first)} replies.</p></div></div>
      <button class="btn danger block mt16" id="cancel">Cancel request</button></div>`;
  if (b.status === 'approved') {
    const c = checklistOf(b, 'handover');
    return `<div class="card"><h3>${icon('handshake', 20)} Meet for the handover</h3>
      <p class="small sub mt8">Meet ${esc(first)} on <b>${fmtDate(b.start_date, { weekday: true })}</b> at ${esc(it.pickup_area || 'the agreed place')}. You'll each see a 6-digit code. Swap codes in person, then do the checklist together with photos.</p>
      ${c && (c.owner_matched || c.borrower_matched) ? partyRow(b, c) : ''}
      <a class="btn primary block mt16" href="#/handover/${b.id}/handover" style="height:52px">${icon('key', 18)}Start handover</a>
      <div class="row mt8" style="justify-content:center"><button class="btn ghost sm" id="cancel">Cancel booking</button></div></div>`;
  }
  if (b.status === 'active') {
    const late = isOverdue(b); const od = overdueDays(b);
    const rc = checklistOf(b, 'return');
    const started = rc && (rc.owner_matched || rc.borrower_matched);
    let extra = '';
    if (b.ext_status === 'requested') {
      extra = r === 'owner'
        ? `<div class="notice blue mt12">${icon('calendar', 18)}<div><b>${esc(first)} asked for ${plural(b.ext_days, 'more day')}</b>, until ${fmtDate(addDays(b.end_date, b.ext_days), { weekday: true })}${b.mode === 'rent' ? `, plus ${money(b.ext_days * b.daily_price)} rent` : ''}.
            <div class="btn-row mt8"><button class="btn sm danger" id="extno">Decline</button><button class="btn sm primary" id="extyes">Approve</button></div></div></div>`
        : `<div class="notice blue mt12">${icon('clock', 18)}<div>Extension of ${plural(b.ext_days, 'day')} requested. Waiting for ${esc(first)}.</div></div>`;
    }
    const lateBox = late ? `<div class="notice red mt12">${icon('alert', 18)}<div><b>Overdue by ${plural(od, 'day')}.</b> ${b.late_fee ? `Late fee ${money(b.late_fee)}/day applies at return.` : ''}${r === 'owner' && od >= CONFIG.NON_RETURN_CLAIM_DAYS && b.deposit_amt ? ' You can now claim the deposit.' : ''}</div></div>` : '';
    return `<div class="card"><div class="countdown">${ring(b)}<div class="grow"><h3>${late ? 'Return is overdue' : 'Rental is active'}</h3>
        <div class="small sub mt4">Picked up ${fmtDateTime(b.active_at)}</div><div class="small sub">Due ${fmtDateTime(b.due_at)}</div>
        ${!late ? `<div class="small semi mt4" style="color:var(--teal-d)">${duration(new Date(b.due_at) - Date.now())} left</div>` : ''}</div></div>
      ${lateBox}${extra}
      ${started ? `<div class="notice teal mt12">${icon('refresh', 18)}<div>Return in progress.</div></div>${partyRow(b, rc)}` : ''}
      <a class="btn primary block mt16" href="#/handover/${b.id}/return" style="height:52px">${icon('key', 18)}${started ? 'Continue return' : 'Start return'}</a>
      <div class="btn-row mt8">
        ${r === 'borrower' && b.ext_status !== 'requested' ? `<button class="btn sm" id="extend">${icon('calendar', 16)}More days</button>` : ''}
        ${r === 'borrower' ? `<a class="btn sm" href="#/dispute/${b.id}?type=fault_at_pickup">${icon('flag', 16)}Report a problem</a>` : ''}
        ${r === 'owner' && late && od >= CONFIG.NON_RETURN_CLAIM_DAYS ? `<a class="btn sm danger" href="#/dispute/${b.id}?type=non_return">${icon('shield', 16)}Claim deposit</a>` : ''}
      </div></div>`;
  }
  if (b.status === 'returned') {
    if (r === 'owner') return `<div class="card"><h3>${icon('search', 20)} Check the item</h3>
      <p class="small sub mt8">Compare the return photos with the pickup photos below. If everything looks right, confirm it${b.deposit_amt ? ` and the ${money(b.deposit_amt)} deposit is released` : ''}${b.mode === 'rent' ? ', and your payout is sent' : ''}.</p>
      <button class="btn primary block mt16" id="confirm" style="height:52px">${icon('checkCircle', 18)}Confirm good condition</button>
      <a class="btn danger block mt8" href="#/dispute/${b.id}?type=damage">${icon('alert', 18)}Open a dispute</a></div>`;
    return `<div class="card"><div class="row">${icon('clock', 26)}<div class="grow"><h3>Returned, thanks!</h3><p class="small muted">${esc(first)} is checking the item.${b.deposit_amt ? ' Your deposit is released after the check.' : ''}</p></div></div></div>`;
  }
  if (b.status === 'disputed' || (disputeOf(b) && b.status === 'settled')) {
    const d = disputeOf(b);
    if (d && d.status !== 'resolved') return `<div class="card"><div class="row top">${icon('scale', 28)}<div class="grow"><h3>Dispute under review</h3>
      <p class="small sub mt4">BorrowIt support is reviewing both checklists and photos.${b.deposit_amt ? ` The ${money(b.deposit_amt)} deposit stays on hold until a decision is made.` : ''}</p></div></div>
      <div class="notice gray mt12">${icon('flag', 18)}<div><b>${esc(TYPE[d.type] || d.type)}</b>, opened by ${esc(user(d.opened_by).display_name)} ${timeAgo(d.created_at)}<br>${esc(d.description)}</div></div>
      ${d.photo_path ? `<img src="${esc(photoUrl(d.photo_path))}" data-zoom="${esc(photoUrl(d.photo_path))}" class="mt12" style="border-radius:12px;max-height:220px;cursor:zoom-in" alt="">` : ''}</div>`;
  }
  return '';
}
export const TYPE = { damage: 'Item damaged', fault_at_pickup: 'Problem at pickup', non_return: 'Item not returned', other: 'Other' };

function resolutionCard(b) {
  const d = disputeOf(b);
  if (!d || d.status !== 'resolved') return '';
  return `<div class="card"><div class="row top">${icon('scale', 26)}<div class="grow"><h3>Dispute resolved</h3><p class="small sub mt4">${esc(d.resolution_note || '')}</p>
    <div class="kv mt8"><span>To ${esc(user(b.owner_id).display_name)}</span><b>${money(d.owner_amount)}</b></div><div class="kv"><span>Refunded to ${esc(user(b.borrower_id).display_name)}</span><b>${money(d.borrower_refund)}</b></div></div></div></div>`;
}

function reviewsCard(b) {
  if (b.status !== 'settled') return '';
  const mine = all('reviews').find((r) => r.booking_id === b.id && r.author_id === me().id);
  const theirs = all('reviews').find((r) => r.booking_id === b.id && r.author_id !== me().id);
  const o = other(b);
  let html = '<div class="card"><h3>Reviews</h3>';
  if (canReview(b)) html += `<div class="notice amber mt12">${icon('star', 18)}<div>How was it with ${esc(o.display_name.split(' ')[0])}? Reviews stay hidden until you both submit, or after ${CONFIG.REVIEW_WINDOW_DAYS} days.</div></div><a class="btn primary block mt12" href="#/review/${b.id}">${icon('star', 18)}Write a review</a>`;
  if (mine) html += `<div class="mt12"><div class="tiny muted semi">Your review</div><div class="mt4">${stars(mine.stars)}</div><p class="small mt4">${esc(mine.body)}</p></div>`;
  if (theirs) html += reviewVisible(theirs) ? `<div class="mt12"><div class="tiny muted semi">${esc(o.display_name)}'s review of you</div><div class="mt4">${stars(theirs.stars)}</div><p class="small mt4">${esc(theirs.body)}</p></div>`
    : `<div class="notice gray mt12">${icon('lock', 18)}<div>${esc(o.display_name.split(' ')[0])} left a review. You'll see it after you write yours.</div></div>`;
  if (!mine && !theirs && !canReview(b)) html += '<p class="small muted mt8">The review window has closed.</p>';
  return html + '</div>';
}

export function recordHtml(b, phase) {
  const c = checklistOf(b, phase); const it = item(b.item_id);
  if (!c) return '';
  const ent = entriesOf(c);
  const done = c.owner_ok && c.borrower_ok;
  const hasAny = Object.keys(ent).length;
  if (!hasAny) return '';
  return `<details class="card" ${b.status === 'returned' && phase === 'return' ? 'open' : ''}><summary class="row between" style="cursor:pointer;list-style:none"><h3>${phase === 'handover' ? 'Pickup' : 'Return'} checklist</h3>${done ? `<span class="pill teal sm">${icon('check', 12)}Both confirmed</span>` : '<span class="pill amber sm">In progress</span>'}</summary>
    <div class="col mt12">${checklistFor(it).map((x) => { const e = ent[x.key] || {}; const pre = phase === 'return' ? (entriesOf(checklistOf(b, 'handover'))[x.key] || {}) : null; return `
      <div class="row top"><div class="grow"><div class="semi small">${esc(x.label)}</div><div class="tiny ${e.condition === 'damaged' ? '' : 'muted'}" style="${e.condition === 'damaged' ? 'color:var(--red)' : ''}">${e.condition ? COND[e.condition] : 'Not checked'}${e.note ? `, ${esc(e.note)}` : ''}</div></div>
        ${pre && pre.photo_path ? `<div class="thumb r" style="width:56px;height:56px" title="Pickup"><img src="${esc(photoUrl(pre.photo_path))}" data-zoom="${esc(photoUrl(pre.photo_path))}" alt=""></div>` : ''}
        ${e.photo_path ? `<div class="thumb r" style="width:56px;height:56px"><img src="${esc(photoUrl(e.photo_path))}" data-zoom="${esc(photoUrl(e.photo_path))}" alt=""></div>` : ''}</div>`; }).join('')}</div>
    ${c.owner_ok_at || c.borrower_ok_at ? `<p class="tiny muted mt12">Confirmed ${c.owner_ok_at ? `by owner ${fmtDateTime(c.owner_ok_at)}` : ''}${c.owner_ok_at && c.borrower_ok_at ? ' and ' : ''}${c.borrower_ok_at ? `by borrower ${fmtDateTime(c.borrower_ok_at)}` : ''}</p>` : ''}</details>`;
}
export const COND = { good: 'Good', minor: 'Minor wear', damaged: 'Damaged' };

function moneyCard(b) {
  const r = roleIn(b);
  const pays = bookingPayments(b).filter((p) => p.user_id === me().id);
  const lines = [];
  lines.push(`<div class="kv"><span>${b.mode === 'rent' ? `Rent, ${plural(b.days, 'day')} x ${money(b.daily_price)}` : 'Free borrow'}</span><b>${b.mode === 'rent' ? money(b.rent_total) : '$0'}</b></div>`);
  if (b.deposit_amt) lines.push(`<div class="kv"><span>Deposit hold</span><b style="color:var(--orange-d)">${money(b.deposit_amt)}</b></div>`);
  if (r === 'owner' && b.mode === 'rent') lines.push(`<div class="kv"><span>Commission (${Math.round(CONFIG.COMMISSION_RATE * 100)}%)</span><b>-${money(b.rent_total * CONFIG.COMMISSION_RATE, { cents: 'auto' })}</b></div><div class="kv total"><span>Your payout</span><span>${money(b.rent_total * (1 - CONFIG.COMMISSION_RATE))}</span></div>`);
  const KIND = { rent: 'Charged', deposit_hold: 'Hold placed', deposit_release: 'Refunded', payout: 'Paid out', late_fee: 'Charged', extension: 'Charged', deposit_capture: 'Kept from deposit', compensation: 'Received' };
  return `<div class="card"><h3>Payment</h3><div class="mt8">${lines.join('')}</div>
    ${pays.length ? `<div class="divider"></div><div class="tiny muted semi">Activity</div>${pays.map((p) => `<div class="kv small"><span>${esc(p.label)}<br><span class="tiny muted">${KIND[p.kind] || ''}${p.status === 'held' ? ', on hold' : p.status === 'released' ? ', released' : p.status === 'captured' ? ', used' : ''}, ${fmtDate(p.created_at)}</span></span><b>${['deposit_release', 'payout', 'compensation'].includes(p.kind) ? '+' : ''}${money(p.amount)}</b></div>`).join('')}` : ''}
    <div class="mt8"><span class="test-label">${icon('info', 13)}Prototype: no real money moves</span></div></div>`;
}

export const screen = {
  title: 'Booking', back: '#/bookings', tab: 'bookings', tick: true,
  render({ id }) {
    const b = booking(id);
    if (!b || !roleIn(b)) return { html: `<div class="page">${empty('calendar', 'Booking not found', 'It may have been removed.')}</div>` };
    const it = item(b.item_id); const o = other(b); const r = roleIn(b);
    const s = displayStatus(b);
    return {
      title: it ? it.title : 'Booking',
      html: `<div class="page wide"><div class="detail"><div>
        <div class="card">
          <a class="row" href="#/item/${it.id}" style="color:inherit">${itemThumb(it, 'r', 28).replace('class="thumb r"', 'class="thumb r" style="width:60px;height:60px"')}<div class="grow"><div class="semi">${esc(it.title)}</div><div class="small muted">${r === 'owner' ? 'You are lending' : 'You are borrowing'}, ${b.mode === 'rent' ? 'rent' : 'free borrow'}</div><div class="mt4">${statusPill(b)}</div></div></a>
          ${stepsHtml(b)}
        </div>
        ${['declined', 'cancelled'].includes(b.status) ? `<div class="card">${notice('gray', 'x', b.status === 'declined' ? (b.cancelled_by === 'auto' ? 'Declined automatically, the dates were booked by another member.' : `${esc(user(b.owner_id).display_name)} declined this request.`) : `Cancelled by ${esc((user(b.cancelled_by) || {}).display_name || 'a member')}.`)}${r === 'borrower' ? `<a class="btn soft block mt12" href="#/item/${it.id}">Try other dates</a>` : ''}</div>` : ''}
        ${actionPanel(b)}
        ${resolutionCard(b)}
        ${reviewsCard(b)}
        ${recordHtml(b, 'return')}
        ${recordHtml(b, 'handover')}
      </div><div class="side">
        <div class="card"><div class="row">${avatar(o)}<div class="grow"><div class="tiny muted semi">${r === 'owner' ? 'Borrower' : 'Owner'}</div><div class="semi">${esc(o.display_name)}</div>${verifiedBadge(o)}</div>
          <a class="btn soft sm" href="#/chat/${it.id}/${b.borrower_id}">${icon('chat', 16)}Chat</a></div></div>
        <div class="card"><h3>Details</h3>
          <div class="kv mt8"><span>Pickup</span><b>${fmtDate(b.start_date, { weekday: true })}</b></div>
          <div class="kv"><span>Return by</span><b>${fmtDate(b.end_date, { weekday: true })}, ${CONFIG.DUE_HOUR - 12} PM</b></div>
          <div class="kv"><span>Where</span><b class="right" style="text-align:right">${esc(it.pickup_area || 'In chat')}</b></div>
          ${b.note && !(b.status === 'requested' && r === 'owner') ? `<div class="notice gray mt8">${icon('chat', 16)}<div class="small">${esc(b.note)}</div></div>` : ''}
          <p class="tiny muted mt8">Requested ${fmtDateTime(b.created_at)}</p></div>
        ${moneyCard(b)}
      </div></div></div>`,
    };
  },
  bind(el, { id }) {
    const b = booking(id); if (!b) return;
    const on = (sel, fn) => { const x = el.querySelector(sel); if (x) x.onclick = fn; };
    el.querySelectorAll('[data-zoom]').forEach((im) => { im.style.cursor = 'zoom-in'; im.onclick = (e) => { e.preventDefault(); lightbox(im.dataset.zoom); }; });
    on('#approve', async (e) => {
      e.target.disabled = true;
      try { const n = await approveBooking(b); toast(n ? `Approved. ${plural(n, 'overlapping request')} declined automatically.` : 'Approved. You can meet for the handover now.', 'teal'); } catch (err) {
        e.target.disabled = false;
        toast(err.code === '23P01' ? 'Those dates were just booked by another request. Double booking is blocked.' : err.message, 'red');
      }
    });
    on('#decline', async () => { if (await confirmDialog({ title: 'Decline this request?', body: 'The borrower will be notified.', ok: 'Decline', tone: 'danger solid' })) { await declineBooking(b); toast('Request declined'); } });
    on('#cancel', async () => { if (await confirmDialog({ title: 'Cancel this booking?', body: 'The other person will be notified. Nothing is charged.', ok: 'Cancel booking', tone: 'danger solid', cancel: 'Keep it' })) { await cancelBooking(b); toast('Booking cancelled'); } });
    on('#confirm', async () => {
      if (await confirmDialog({ title: 'Confirm good condition?', body: `${b.deposit_amt ? `The ${money(b.deposit_amt)} deposit hold is released to the borrower. ` : ''}${b.mode === 'rent' ? 'Your payout is sent to your bank account. ' : ''}This closes the booking.`, ok: 'Confirm' })) {
        await confirmCondition(b); toast('Booking completed. Leave a review!', 'teal');
      }
    });
    on('#extyes', async () => { try { await decideExtension(b, true); toast('Extension approved', 'teal'); } catch (err) { toast(err.code === '23P01' ? 'Those extra days are already booked by someone else' : err.message, 'red'); } });
    on('#extno', async () => { await decideExtension(b, false); toast('Extension declined'); });
    on('#extend', () => extendSheet(b));
  },
};

function extendSheet(b) {
  const opts = [1, 2, 3].map((n) => ({ n, end: addDays(b.end_date, n), free: isRangeFree(b.item_id, addDays(b.end_date, 1), addDays(b.end_date, n), b.id) }));
  sheet(`${sheetHead('Keep it longer')}
    <p class="small sub">Ask ${esc(user(b.owner_id).display_name.split(' ')[0])} for more days. ${b.mode === 'rent' ? `Extra days cost ${money(b.daily_price)}/day.` : 'It stays free.'}</p>
    <div class="list mt16">${opts.map((o) => `<label class="li" style="${o.free ? '' : 'opacity:.5'}"><input type="radio" name="ext" value="${o.n}" ${o.free ? '' : 'disabled'} style="accent-color:var(--teal);width:20px;height:20px"><div class="grow"><div class="semi">${plural(o.n, 'more day')}</div><div class="tiny muted">Until ${fmtDate(o.end, { weekday: true })}${o.free ? '' : ', already booked'}</div></div>${b.mode === 'rent' ? `<b>+${money(o.n * b.daily_price)}</b>` : ''}</label>`).join('')}</div>
    <button class="btn primary block mt16" id="ask">Send request</button>`, {
    onMount: (s, close) => {
      s.querySelector('#ask').onclick = async () => {
        const v = s.querySelector('input[name=ext]:checked'); if (!v) return toast('Choose how many days', 'amber');
        await requestExtension(b, Number(v.value)); close(); toast('Extension requested', 'teal');
      };
    },
  });
}
void go; void STATUS_LABEL; void displayStatus;
