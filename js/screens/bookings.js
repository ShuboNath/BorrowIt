import { esc, money, fmtDate } from '../util.js';
import { icon } from '../icons.js';
import { myBookings, item, user, roleIn, needsAction, displayStatus } from '../logic.js';
import { itemThumb, statusPill, empty, avatar } from '../ui.js';
import { refresh } from '../nav.js';

let tab = null;

export function bookingCard(b) {
  const it = item(b.item_id); const r = roleIn(b); const o = user(r === 'owner' ? b.borrower_id : b.owner_id);
  const act = needsAction(b);
  return `<a class="bcard" href="#/booking/${b.id}">
    ${itemThumb(it, '', 30)}
    <div class="grow">
      <div class="row between gap6"><div class="semi ellipsis">${esc(it ? it.title : 'Item')}</div></div>
      <div class="row gap6 small sub mt4">${avatar(o, 'sm')}<span class="ellipsis">${r === 'owner' ? 'Lent to' : 'From'} ${esc(o ? o.display_name : '')}</span></div>
      <div class="tiny muted mt4">${fmtDate(b.start_date)} to ${fmtDate(b.end_date)}, ${b.mode === 'rent' ? money(b.rent_total) : 'free'}${b.deposit_amt ? `, deposit ${money(b.deposit_amt)}` : ''}</div>
      <div class="row wrap gap6 mt8">${statusPill(b)}${act ? `<span class="act">${icon('alert', 14)}${esc(act)}</span>` : ''}</div>
    </div></a>`;
}

export const screen = {
  title: 'Bookings', tab: 'bookings', tick: true,
  render(params) {
    const all = myBookings();
    const borrowing = all.filter((b) => roleIn(b) === 'borrower');
    const lending = all.filter((b) => roleIn(b) === 'owner');
    if (params.query.t) tab = params.query.t;
    if (!tab) tab = lending.some((b) => needsAction(b)) && !borrowing.some((b) => needsAction(b)) ? 'lending' : 'borrowing';
    const list = tab === 'lending' ? lending : borrowing;
    const cnt = (l) => l.filter((b) => needsAction(b)).length;
    const groups = [
      ['Needs your action', list.filter((b) => needsAction(b))],
      ['Active now', list.filter((b) => !needsAction(b) && ['active', 'returned', 'disputed'].includes(b.status))],
      ['Upcoming', list.filter((b) => !needsAction(b) && ['requested', 'approved'].includes(b.status))],
      ['Past', list.filter((b) => !needsAction(b) && ['settled', 'declined', 'cancelled'].includes(b.status))],
    ];
    const sortFn = (a, b) => (a.start_date < b.start_date ? 1 : -1);
    return {
      html: `<div class="page">
        <div class="page-head"><h1>Bookings</h1></div>
        <div class="tabs"><button data-t="borrowing" class="${tab === 'borrowing' ? 'on' : ''}">${icon('search', 16)}Borrowing${cnt(borrowing) ? `<span class="count">${cnt(borrowing)}</span>` : ''}</button>
          <button data-t="lending" class="${tab === 'lending' ? 'on' : ''}">${icon('handshake', 16)}Lending${cnt(lending) ? `<span class="count">${cnt(lending)}</span>` : ''}</button></div>
        ${list.length ? groups.filter(([, l]) => l.length).map(([t, l]) => `<div class="group-title">${t}</div>${l.sort(sortFn).map(bookingCard).join('')}`).join('')
          : tab === 'borrowing' ? empty('search', 'No bookings yet', 'Find something nearby and send a request.', '<a class="btn primary" href="#/">Browse items</a>')
            : empty('handshake', 'Nothing lent yet', 'List an item and requests will appear here.', '<a class="btn primary" href="#/lend/new">List an item</a>')}
      </div>`,
    };
  },
  bind(el) { el.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; history.replaceState(null, '', '#/bookings'); refresh(); }); },
};
void displayStatus;
