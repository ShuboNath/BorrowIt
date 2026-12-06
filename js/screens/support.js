import { esc, money, timeAgo, fmtDate, fmtDateTime } from '../util.js';
import { icon } from '../icons.js';
import { all, me, photoUrl } from '../store.js';
import { booking, item, user, checklistOf, entriesOf, checklistFor, bookingPayments } from '../logic.js';
import { empty, avatar, verifiedBadge, itemThumb, toast, confirmDialog, lightbox, pill, ratingInline } from '../ui.js';
import { resolveDispute, resolveReport } from '../actions.js';
import { go, refresh } from '../nav.js';
import { TYPE, COND } from './booking.js';

const guard = () => (me().role !== 'support' ? { redirect: '#/' } : null);
let tab = 'open';

export const list = {
  title: 'Disputes', tab: 'support',
  render() {
    const g = guard(); if (g) return g;
    const ds = all('disputes').slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const open = ds.filter((d) => d.status !== 'resolved'), done = ds.filter((d) => d.status === 'resolved');
    const show = tab === 'open' ? open : done;
    const held = open.reduce((s, d) => s + Number((booking(d.booking_id) || {}).deposit_amt || 0), 0);
    return {
      html: `<div class="page wide">
        <div class="page-head"><h1>Dispute resolution</h1><span class="pill amber">${icon('shield', 14)}Support console</span></div>
        <div class="stats"><div class="stat"><div class="v">${open.length}</div><div class="l">Open cases</div></div><div class="stat"><div class="v">${money(held)}</div><div class="l">Deposits on hold</div></div><div class="stat"><div class="v">${done.length}</div><div class="l">Resolved</div></div></div>
        <div class="tabs mt16"><button data-t="open" class="${tab === 'open' ? 'on' : ''}">Open${open.length ? `<span class="count">${open.length}</span>` : ''}</button><button data-t="done" class="${tab === 'done' ? 'on' : ''}">Resolved</button></div>
        ${show.length ? show.map((d) => { const b = booking(d.booking_id); const it = b && item(b.item_id); return `
          <a class="bcard" href="#/support/${d.id}">${itemThumb(it, '', 28)}<div class="grow"><div class="row between"><span class="semi">${esc(TYPE[d.type] || d.type)}</span><span class="tiny muted">${timeAgo(d.created_at)}</span></div>
            <div class="small sub">${esc(it ? it.title : '')}, ${esc(user(b.owner_id).display_name)} and ${esc(user(b.borrower_id).display_name)}</div>
            <div class="small mt4 ellipsis">${esc(d.description)}</div>
            <div class="row gap6 mt8">${d.status === 'resolved' ? pill('Resolved', 'teal', 'sm') : pill('Needs decision', 'red', 'sm')}${b.deposit_amt ? pill(`Deposit ${money(b.deposit_amt)}`, 'amber', 'sm') : ''}</div></div></a>`; }).join('')
          : `<div class="card">${empty('scale', tab === 'open' ? 'No open disputes' : 'Nothing resolved yet', tab === 'open' ? 'When a member opens a dispute, it shows up here.' : '')}</div>`}
      </div>`,
    };
  },
  bind(el) { el.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; refresh(); }); },
};

function party(u, role) {
  return `<div class="card flat"><div class="tiny muted semi">${role}</div><div class="row mt8">${avatar(u)}<div class="grow"><div class="semi">${esc(u.display_name)}</div>${verifiedBadge(u)}<div class="mt4">${ratingInline(u.id)}</div></div></div></div>`;
}

export const detail = {
  title: 'Dispute', back: '#/support', tab: 'support',
  render({ id }) {
    const g = guard(); if (g) return g;
    const d = all('disputes').find((x) => x.id === id);
    if (!d) return { html: `<div class="page">${empty('scale', 'Case not found', '')}</div>` };
    const b = booking(d.booking_id); const it = item(b.item_id);
    const owner = user(b.owner_id), br = user(b.borrower_id), opener = user(d.opened_by);
    const hc = entriesOf(checklistOf(b, 'handover')), rc = entriesOf(checklistOf(b, 'return'));
    const resolved = d.status === 'resolved';
    const dep = Number(b.deposit_amt || 0);
    const msgs = all('messages').filter((m) => m.item_id === it.id && m.other_id === b.borrower_id).sort((a, c) => (a.created_at < c.created_at ? -1 : 1));
    return {
      title: 'Dispute case',
      html: `<div class="page wide"><div class="detail"><div>
        <div class="card"><div class="row">${itemThumb(it, 'r', 28).replace('class="thumb r"', 'class="thumb r" style="width:60px;height:60px"')}<div class="grow"><div class="tiny muted semi">CASE ${esc(d.id.slice(0, 8).toUpperCase())}</div><h2>${esc(TYPE[d.type] || d.type)}</h2><div class="small sub">${esc(it.title)}, declared value ${money(it.declared_value)}</div></div>${resolved ? pill('Resolved', 'teal') : pill('Open', 'red')}</div>
          <div class="notice gray mt12">${icon('chat', 18)}<div><b>${esc(opener.display_name)}</b> wrote ${timeAgo(d.created_at)}:<br>${esc(d.description)}</div></div>
          ${d.photo_path ? `<img src="${esc(photoUrl(d.photo_path))}" data-zoom="${esc(photoUrl(d.photo_path))}" alt="" class="mt12" style="max-height:240px;border-radius:12px;cursor:zoom-in">` : ''}</div>
        <div class="card"><h3>Checklist evidence</h3><p class="tiny muted mt4">Pickup photo on the left, return photo on the right. Tap to zoom.</p>
          ${checklistFor(it).map((x) => { const p = hc[x.key] || {}, r = rc[x.key] || {}; return `<div class="mt16"><div class="row between"><b class="small">${esc(x.label)}</b><span class="tiny">${p.condition ? COND[p.condition] : 'No pickup check'} to <b style="color:${r.condition === 'damaged' ? 'var(--red)' : r.condition === 'minor' ? 'var(--orange-d)' : 'inherit'}">${r.condition ? COND[r.condition] : 'no return check'}</b></span></div>
            <div class="compare mt8"><div class="p">${p.photo_path ? `<img src="${esc(photoUrl(p.photo_path))}" data-zoom="${esc(photoUrl(p.photo_path))}" alt="">` : 'No pickup photo'}</div><div class="p">${r.photo_path ? `<img src="${esc(photoUrl(r.photo_path))}" data-zoom="${esc(photoUrl(r.photo_path))}" alt="">` : 'No return photo'}</div></div>
            ${p.note || r.note ? `<div class="tiny muted mt4">${p.note ? `Pickup note: ${esc(p.note)}. ` : ''}${r.note ? `Return note: ${esc(r.note)}` : ''}</div>` : ''}</div>`; }).join('')}</div>
        <div class="card"><h3>Timeline</h3><div class="col mt8 small">
          ${[['Requested', b.created_at], ['Approved', b.approved_at], ['Handover confirmed', b.active_at], ['Due', b.due_at], ['Returned', b.returned_at], ['Dispute opened', d.created_at], ['Resolved', d.resolved_at]].filter(([, t]) => t).map(([l, t]) => `<div class="kv"><span>${l}</span><b>${fmtDateTime(t)}</b></div>`).join('')}</div></div>
        ${msgs.length ? `<div class="card"><h3>Messages</h3><div class="chat mt8">${msgs.map((m) => `<div class="bubble ${m.from_id === b.owner_id ? 'them' : 'me'}"><b class="tiny">${esc(user(m.from_id).display_name)}</b><br>${esc(m.body)}</div>`).join('')}</div></div>` : ''}
      </div><div class="side">
        <div class="grid2">${party(owner, 'Owner')}${party(br, 'Borrower')}</div>
        <div class="card mt12"><h3>Money</h3>${bookingPayments(b).map((p) => `<div class="kv small"><span>${esc(p.label)} <span class="tiny muted">(${esc(user(p.user_id).display_name.split(' ')[0])})</span></span><b>${money(p.amount)}</b></div>`).join('') || '<p class="small muted mt8">No payments.</p>'}</div>
        ${resolved ? `<div class="card mt12"><h3>Decision</h3><div class="kv mt8"><span>To ${esc(owner.display_name)}</span><b>${money(d.owner_amount)}</b></div><div class="kv"><span>Refund to ${esc(br.display_name)}</span><b>${money(d.borrower_refund)}</b></div>
          <p class="small sub mt8">${esc(d.resolution_note || '')}</p><p class="tiny muted mt8">Resolved by ${esc((user(d.resolved_by) || {}).display_name || '')}, ${fmtDateTime(d.resolved_at)}</p></div>`
          : `<div class="card mt12"><h3>Decision</h3>
          ${dep ? `<p class="small sub mt4">Split the ${money(dep)} deposit.</p>
            <div class="row between mt12 small"><span>To owner <b id="o">${money(0)}</b></span><span>Refund <b id="r">${money(dep)}</b></span></div>
            <div class="split mt8"><div class="o" id="so" style="width:0%"></div><div class="b" id="sb" style="width:100%"></div></div>
            <input type="range" id="amt" min="0" max="${dep}" step="5" value="0" class="mt12">
            <div class="chips mt8">${[[0, 'Full refund'], [Math.round(dep / 4), '25%'], [Math.round(dep / 2), '50%'], [dep, 'Full deposit to owner']].map(([v, l]) => `<button class="chip" data-v="${v}">${l}</button>`).join('')}</div>`
            : `<p class="small sub mt4">This booking has no deposit. Record a decision so both members are informed.</p><input type="hidden" id="amt" value="0">`}
          <div class="field mt16"><label for="note">Decision note (both members see it)</label><textarea class="input" id="note" placeholder="The return photo shows a new scratch on the lens. $80 covers a professional cleaning and polish."></textarea></div>
          <button class="btn primary block" id="resolve">${icon('scale', 18)}Resolve dispute</button></div>`}
      </div></div></div>`,
    };
  },
  bind(el, { id }) {
    el.querySelectorAll('[data-zoom]').forEach((im) => im.onclick = () => lightbox(im.dataset.zoom));
    const d = all('disputes').find((x) => x.id === id); if (!d || d.status === 'resolved') return;
    const b = booking(d.booking_id); const dep = Number(b.deposit_amt || 0);
    const amt = el.querySelector('#amt');
    const paint = () => {
      if (!dep) return; const v = Number(amt.value);
      el.querySelector('#o').textContent = money(v); el.querySelector('#r').textContent = money(dep - v);
      el.querySelector('#so').style.width = `${(v / dep) * 100}%`; el.querySelector('#sb').style.width = `${100 - (v / dep) * 100}%`;
    };
    if (dep) { amt.oninput = paint; el.querySelectorAll('[data-v]').forEach((c) => c.onclick = () => { amt.value = c.dataset.v; paint(); }); paint(); }
    el.querySelector('#resolve').onclick = async () => {
      const note = el.querySelector('#note').value.trim();
      if (note.length < 10) { toast('Explain the decision in a sentence', 'red'); el.querySelector('#note').focus(); return; }
      const v = Number(amt.value);
      if (!(await confirmDialog({ title: 'Resolve this dispute?', body: dep ? `${money(v)} goes to ${esc(user(b.owner_id).display_name)} and ${money(dep - v)} is refunded to ${esc(user(b.borrower_id).display_name)}. Both are notified.` : 'Both members are notified.', ok: 'Resolve' }))) return;
      await resolveDispute(d, { ownerAmount: v, note });
      toast('Dispute resolved', 'teal');
    };
  },
};

export const reports = {
  title: 'Reports', tab: 'reports',
  render() {
    const g = guard(); if (g) return g;
    const rs = all('reports').slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const target = (r) => {
      if (r.target_type === 'item') { const it = item(r.target_id); return it ? `<a href="#/item/${it.id}">Listing: ${esc(it.title)}</a>` : 'Listing'; }
      if (r.target_type === 'user') { const u = user(r.target_id); return u ? `Member: ${esc(u.display_name)}` : 'Member'; }
      const rv = all('reviews').find((x) => x.id === r.target_id); return rv ? `Review: "${esc(rv.body)}"` : 'Review';
    };
    return {
      html: `<div class="page wide"><div class="page-head"><h1>Reports</h1></div>
        ${rs.length ? `<div class="list">${rs.map((r) => `<div class="li" style="cursor:default">${icon('flag', 20)}<div class="grow"><div class="semi small">${esc(r.reason)}</div><div class="small">${target(r)}</div>
          ${r.details ? `<div class="tiny muted">${esc(r.details)}</div>` : ''}<div class="tiny muted">By ${esc((user(r.reporter_id) || {}).display_name || '')}, ${timeAgo(r.created_at)}</div></div>
          ${r.status === 'open' ? `<div class="col gap6"><button class="btn sm" data-r="${r.id}" data-s="dismissed">Dismiss</button><button class="btn sm primary" data-r="${r.id}" data-s="actioned">Take action</button></div>` : pill(r.status === 'actioned' ? 'Actioned' : 'Dismissed', r.status === 'actioned' ? 'teal' : 'gray', 'sm')}</div>`).join('')}</div>`
          : `<div class="card">${empty('flag', 'No reports', 'Reports about listings, members and reviews appear here.')}</div>`}</div>`,
    };
  },
  bind(el) {
    el.querySelectorAll('[data-r]').forEach((b) => b.onclick = async () => {
      const r = all('reports').find((x) => x.id === b.dataset.r);
      if (b.dataset.s === 'actioned' && r.target_type === 'item') { const { setItemStatus } = await import('../actions.js'); await setItemStatus(r.target_id, 'paused'); }
      await resolveReport(r, b.dataset.s); toast(b.dataset.s === 'actioned' ? (r.target_type === 'item' ? 'Listing paused and report closed' : 'Report closed') : 'Report dismissed', 'teal');
    });
  },
};
void go; void fmtDate;
