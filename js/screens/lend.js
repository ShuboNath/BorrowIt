import { esc, money, fmtDate } from '../util.js';
import { icon } from '../icons.js';
import { me, all } from '../store.js';
import { isVerified, itemDeposit } from '../logic.js';
import { itemThumb, empty, modePill, priceText, pill, confirmDialog, toast, sheet, sheetHead } from '../ui.js';
import { setItemStatus } from '../actions.js';
import { refresh, go } from '../nav.js';

const F = { sort: 'date', mode: 'all', status: 'all' };

export const screen = {
  title: 'Lend', tab: 'lend',
  render() {
    const u = me();
    const mine = all('items').filter((it) => it.owner_id === u.id && it.status !== 'deleted');
    const bookings = all('bookings').filter((b) => b.owner_id === u.id);
    const earned = all('payments').filter((p) => p.user_id === u.id && (p.kind === 'payout' || p.kind === 'compensation')).reduce((s, p) => s + Number(p.amount), 0);
    const lentCount = bookings.filter((b) => ['active', 'returned', 'settled', 'disputed'].includes(b.status)).length;
    let list = mine.filter((it) => (F.mode === 'all' || it.mode === F.mode) && (F.status === 'all' || it.status === F.status));
    if (F.sort === 'date') list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    if (F.sort === 'price') list.sort((a, b) => Number(b.daily_price) - Number(a.daily_price));
    if (F.sort === 'name') list.sort((a, b) => a.title.localeCompare(b.title));
    const activeB = (it) => bookings.filter((b) => b.item_id === it.id && ['requested', 'approved', 'active'].includes(b.status));
    return {
      html: `<div class="page wide">
        <div class="page-head"><h1>Your listings</h1><a class="btn primary sm" href="#/lend/new">${icon('plus', 16)}List an item</a></div>
        ${!isVerified(u) ? `<div class="notice amber">${icon('shield', 18)}<div><b>Verify your ID to start lending.</b> <a href="#/verify">Verify now</a></div></div>` : ''}
        <div class="stats mt12">
          <div class="stat"><div class="v">${mine.filter((i) => i.status === 'active').length}</div><div class="l">Active listings</div></div>
          <div class="stat"><div class="v">${lentCount}</div><div class="l">Times lent</div></div>
          <div class="stat"><div class="v">${money(earned)}</div><div class="l">Earned</div></div>
        </div>
        ${mine.length ? `
        <div class="row wrap mt16 gap6">
          <div class="chips grow">${[['all', 'All'], ['borrow', 'Free'], ['rent', 'Rent'], ['both', 'Free or rent']].map(([k, l]) => `<button class="chip ${F.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}
            <button class="chip ${F.status === 'paused' ? 'on' : ''}" data-status="paused">${icon('pause', 14)}Paused</button></div>
          <select class="input" id="sort" style="width:auto;height:38px">${[['date', 'Newest'], ['price', 'Price, high to low'], ['name', 'Name']].map(([k, l]) => `<option value="${k}" ${F.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="list mt12">${list.map((it) => {
          const ab = activeB(it);
          return `<div class="li" data-open="${it.id}">${itemThumb(it, 'r', 28).replace('class="thumb r"', 'class="thumb r" style="width:60px;height:60px"')}
            <div class="grow"><div class="semi ellipsis">${esc(it.title)}</div>
              <div class="small">${priceText(it)}${itemDeposit(it) ? `<span class="tiny muted">, deposit ${money(itemDeposit(it))}</span>` : ''}</div>
              <div class="row wrap gap6 mt4">${modePill(it)}${it.status === 'paused' ? pill('Paused', 'amber', 'sm') : ''}${ab.length ? pill(`${ab.length} open booking${ab.length > 1 ? 's' : ''}`, 'teal', 'sm') : ''}<span class="tiny muted">Listed ${fmtDate(it.created_at)}</span></div></div>
            <button class="iconbtn" data-menu="${it.id}" aria-label="More">${icon('more', 22)}</button></div>`;
        }).join('') || '<div class="li muted">No listings match these filters.</div>'}</div>`
        : `<div class="card mt16">${empty('box', 'Share something you rarely use', 'A drill, a projector, a suit for interviews. Lend it for free or earn a little, and keep it out of a landfill.', '<a class="btn primary" href="#/lend/new">List your first item</a>')}</div>`}
      </div>`,
    };
  },
  bind(el) {
    el.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { F.mode = b.dataset.mode; F.status = 'all'; refresh(); });
    el.querySelectorAll('[data-status]').forEach((b) => b.onclick = () => { F.status = F.status === 'paused' ? 'all' : 'paused'; refresh(); });
    const sort = el.querySelector('#sort'); if (sort) sort.onchange = () => { F.sort = sort.value; refresh(); };
    el.querySelectorAll('[data-open]').forEach((li) => li.onclick = (e) => { if (e.target.closest('[data-menu]')) return; go(`#/item/${li.dataset.open}`); });
    el.querySelectorAll('[data-menu]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); menu(b.dataset.menu); });
  },
};

function menu(id) {
  const it = all('items').find((x) => x.id === id);
  const open = all('bookings').filter((b) => b.item_id === id && ['approved', 'active', 'returned', 'disputed'].includes(b.status));
  sheet(`${sheetHead(it.title)}
    <div class="list">
      <a class="li" href="#/lend/edit/${id}" data-close>${icon('edit', 20)}<span class="grow semi">Edit listing</span></a>
      <div class="li" id="pz">${icon(it.status === 'paused' ? 'play' : 'pause', 20)}<span class="grow semi">${it.status === 'paused' ? 'Resume listing' : 'Pause listing'}</span><span class="tiny muted">${it.status === 'paused' ? 'Show in search again' : 'Hide from search'}</span></div>
      <a class="li" href="#/item/${id}" data-close>${icon('eye', 20)}<span class="grow semi">View as listing</span></a>
      <div class="li" id="del" style="color:var(--red)">${icon('trash', 20)}<span class="grow semi">Delete listing</span></div>
    </div>`, {
    onMount: (s, close) => {
      s.querySelector('#pz').onclick = async () => { close(); await setItemStatus(id, it.status === 'paused' ? 'active' : 'paused'); toast(it.status === 'paused' ? 'Listing paused' : 'Listing resumed', 'teal'); };
      s.querySelector('#del').onclick = async () => {
        close();
        if (open.length) { toast('This item has an ongoing booking. Finish it before deleting.', 'amber'); return; }
        if (await confirmDialog({ title: 'Delete this listing?', body: 'It disappears from search. Past bookings stay in your history.', ok: 'Delete', tone: 'danger solid' })) { await setItemStatus(id, 'deleted'); toast('Listing deleted'); }
      };
    },
  });
}
void sheetHead;
