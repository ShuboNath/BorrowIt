import { esc, money, timeAgo, compressImage, pickFile } from '../util.js';
import { icon } from '../icons.js';
import { all, store, photoUrl, uploadPhoto } from '../store.js';
import { booking, item, user, roleIn, other, canReview, checklistOf } from '../logic.js';
import { empty, toast, notice, itemThumb, avatar } from '../ui.js';
import { openDispute, submitReview, markNotificationsRead } from '../actions.js';
import { go } from '../nav.js';
import { TYPE } from './booking.js';

export const notifications = {
  title: 'Notifications', back: true, tab: 'notifications',
  render() {
    const list = all('notifications').filter((n) => n.user_id === store.userId).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    return {
      html: `<div class="page"><div class="page-head"><h1 class="desktop-only">Notifications</h1>${list.some((n) => !n.read) ? '<button class="btn ghost sm right" id="all">Mark all as read</button>' : ''}</div>
        ${list.length ? `<div class="list">${list.map((n) => `<a class="li" href="${esc(n.link || '#/')}" data-id="${n.id}" style="${n.read ? '' : 'background:#F3FBF8'}">
          <span class="avatar" style="background:${n.read ? 'var(--bg)' : 'var(--teal-l)'}">${icon(/dispute|resolved/i.test(n.text) ? 'scale' : /review/i.test(n.text) ? 'star' : /request|extension|asked/i.test(n.text) ? 'calendar' : /verified|identity/i.test(n.text) ? 'shieldCheck' : /overdue|reminder/i.test(n.text) ? 'clock' : 'bell', 20)}</span>
          <div class="grow"><div class="small ${n.read ? 'sub' : 'semi'}">${esc(n.text)}</div><div class="tiny muted">${timeAgo(n.created_at)}</div></div>${n.read ? '' : '<span style="width:9px;height:9px;border-radius:50%;background:var(--orange);flex:none"></span>'}</a>`).join('')}</div>`
          : `<div class="card">${empty('bell', 'You are all caught up', 'Requests, approvals and reminders show up here.')}</div>`}</div>`,
    };
  },
  bind(el) {
    const a = el.querySelector('#all'); if (a) a.onclick = () => markNotificationsRead();
    el.querySelectorAll('[data-id]').forEach((x) => x.addEventListener('click', () => { const n = all('notifications').find((y) => y.id === x.dataset.id); if (n && !n.read) import('../store.js').then(({ update }) => update('notifications', n.id, { read: true })); }));
  },
};

const dst = { photo: null, bid: null };
export const disputeForm = {
  title: 'Open a dispute', back: true, tab: 'bookings', live: false,
  render({ id, query }) {
    const b = booking(id); const r = b && roleIn(b);
    if (!b || !r) return { html: `<div class="page">${empty('calendar', 'Booking not found', '')}</div>` };
    if (dst.bid !== id) Object.assign(dst, { photo: null, bid: id });
    const it = item(b.item_id); const o = other(b);
    const types = r === 'owner' ? ['damage', 'non_return', 'other'] : ['fault_at_pickup', 'other'];
    const type = types.includes(query.type) ? query.type : types[0];
    const hc = checklistOf(b, 'handover'), rc = checklistOf(b, 'return');
    return {
      html: `<div class="page">
        <div class="card row">${itemThumb(it, 'r', 24).replace('class="thumb r"', 'class="thumb r" style="width:52px;height:52px"')}<div class="grow"><div class="semi">${esc(it.title)}</div><div class="row gap6 small">${avatar(o, 'sm')}${esc(o.display_name)}</div></div></div>
        <div class="card"><h3>What happened?</h3>
          <div class="col mt12">${types.map((t) => `<label class="check"><input type="radio" name="t" value="${t}" ${t === type ? 'checked' : ''}><span><b>${TYPE[t]}</b><br><span class="tiny muted">${{ damage: 'The item came back damaged or with missing parts.', non_return: 'The borrower has not returned the item.', fault_at_pickup: 'Something was already wrong when you picked it up.', other: 'Anything else that needs support.' }[t]}</span></span></label>`).join('')}</div>
          <div class="field mt16"><label for="desc">Describe the problem</label><textarea class="input" id="desc" placeholder="The lens has a new scratch that was not in the pickup photo."></textarea></div>
          <div class="field" style="margin:0"><label>Photo (optional)</label>
            <div class="row">${dst.photo ? `<div class="thumb r" style="width:90px;height:90px"><img src="${esc(photoUrl(dst.photo))}" alt=""></div>` : ''}<button class="btn soft sm" id="ph">${icon('camera', 16)}${dst.photo ? 'Retake' : 'Add photo'}</button></div></div>
        </div>
        <div class="card"><h3>Attached automatically</h3><div class="col mt8 small">
          <div class="row">${icon(hc && hc.owner_ok ? 'checkCircle' : 'info', 18)}Pickup checklist with photos</div>
          <div class="row">${icon(rc && rc.owner_ok && rc.borrower_ok ? 'checkCircle' : 'info', 18)}Return checklist${rc && rc.owner_ok && rc.borrower_ok ? ' with photos' : ', not completed yet'}</div>
          <div class="row">${icon('chat', 18)}Your messages about this item</div></div>
          ${b.deposit_amt ? `<div class="mt12">${notice('amber', 'shield', `The ${money(b.deposit_amt)} deposit stays on hold until BorrowIt support decides.`)}</div>` : ''}</div>
        <button class="btn danger solid block mt16" id="send" style="height:52px">${icon('flag', 18)}Open dispute</button>
      </div>`,
    };
  },
  bind(el, { id }) {
    const b = booking(id); if (!b) return;
    const ph = el.querySelector('#ph');
    if (ph) ph.onclick = async () => {
      const [f] = await pickFile({ capture: 'environment' }); if (!f) return;
      dst.photo = await uploadPhoto(await compressImage(f), `disputes/${b.id}`);
      const desc = el.querySelector('#desc').value; const t = el.querySelector('input[name=t]:checked').value;
      go(`#/dispute/${id}?type=${t}`, { replace: true }); el.querySelector('#desc').value = desc;
    };
    el.querySelector('#send').onclick = async () => {
      const desc = el.querySelector('#desc').value.trim();
      if (desc.length < 10) { toast('Describe the problem in a sentence or two', 'red'); el.querySelector('#desc').focus(); return; }
      const type = el.querySelector('input[name=t]:checked').value;
      el.querySelector('#send').disabled = true;
      await openDispute(b, { type, description: desc, photo_path: dst.photo });
      dst.bid = null;
      toast('Dispute opened. BorrowIt support will review it.', 'teal');
      go(`#/booking/${b.id}`, { replace: true });
    };
  },
};

export const reviewForm = {
  title: 'Write a review', back: true, tab: 'bookings', live: false,
  render({ id }) {
    const b = booking(id);
    if (!b || !roleIn(b)) return { html: `<div class="page">${empty('star', 'Booking not found', '')}</div>` };
    if (!canReview(b)) return { redirect: `#/booking/${id}` };
    const o = other(b); const it = item(b.item_id);
    return {
      html: `<div class="page"><div class="card center">${avatar(o, 'lg').replace('class="avatar lg"', 'class="avatar lg" style="margin:0 auto"')}
        <h2 class="mt8">How was ${esc(roleIn(b) === 'owner' ? 'lending to' : 'borrowing from')} ${esc(o.display_name.split(' ')[0])}?</h2><p class="small muted mt4">${esc(it.title)}</p>
        <div class="row mt16" id="stars" style="justify-content:center;gap:6px">${[1, 2, 3, 4, 5].map((n) => `<button class="iconbtn" data-s="${n}" style="width:48px;height:48px" aria-label="${n} stars"><svg width="38" height="38" viewBox="0 0 24 24"><path fill="#DCE3E0" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg></button>`).join('')}</div>
        <div class="field mt16" style="text-align:left"><label for="body">Your review</label><textarea class="input" id="body" placeholder="${roleIn(b) === 'owner' ? 'Was the item returned on time and in good condition?' : 'Was the item as described? Was the handover smooth?'}"></textarea></div>
        <p class="tiny muted">Reviews can't be edited later. ${esc(o.display_name.split(' ')[0])} sees yours after writing theirs, or after 7 days.</p>
        <button class="btn primary block mt16" id="send">Post review</button></div></div>`,
    };
  },
  bind(el, { id }) {
    const b = booking(id); if (!b) return;
    let n = 0;
    const paint = () => el.querySelectorAll('[data-s] path').forEach((p, i) => p.setAttribute('fill', i < n ? '#F2930C' : '#DCE3E0'));
    el.querySelectorAll('[data-s]').forEach((s) => s.onclick = () => { n = Number(s.dataset.s); paint(); });
    el.querySelector('#send').onclick = async () => {
      if (!n) return toast('Choose a star rating', 'amber');
      const body = el.querySelector('#body').value.trim(); if (body.length < 5) return toast('Write a few words', 'amber');
      await submitReview(b, n, body); toast('Review posted', 'teal'); go(`#/booking/${b.id}`, { replace: true });
    };
  },
};
void user;
