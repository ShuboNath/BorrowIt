import { esc, timeAgo, fmtTime, fmtDate } from '../util.js';
import { icon } from '../icons.js';
import { me, all, store } from '../store.js';
import { myThreads, item, user, isVerified, isBlocked } from '../logic.js';
import { avatar, itemThumb, empty, verifiedBadge, toast } from '../ui.js';
import { sendMessage, markThreadRead } from '../actions.js';

export const inbox = {
  title: 'Messages', tab: 'messages',
  render() {
    const threads = myThreads();
    return {
      html: `<div class="page"><div class="page-head"><h1>Messages</h1></div>
        ${threads.length ? `<div class="list">${threads.map((m) => {
          const it = item(m.item_id); const otherId = m.owner_id === store.userId ? m.other_id : m.owner_id; const o = user(otherId);
          const unread = all('messages').filter((x) => x.item_id === m.item_id && x.other_id === m.other_id && x.from_id !== store.userId && !x.read_at).length;
          return `<a class="li" href="#/chat/${m.item_id}/${m.other_id}">${avatar(o)}<div class="grow"><div class="row between"><span class="semi ellipsis">${esc(o ? o.display_name : '')}</span><span class="tiny muted">${timeAgo(m.created_at)}</span></div>
            <div class="tiny muted ellipsis">${esc(it ? it.title : '')}</div><div class="small ellipsis ${unread ? 'semi' : 'sub'}">${m.from_id === store.userId ? 'You: ' : ''}${esc(m.body)}</div></div>
            ${unread ? `<span class="pill solid sm">${unread}</span>` : ''}</a>`;
        }).join('')}</div>` : `<div class="card">${empty('chat', 'No messages yet', 'Ask an owner a question from any listing.', '<a class="btn primary" href="#/">Browse items</a>')}</div>`}
      </div>`,
    };
  },
};

export const thread = {
  title: 'Chat', back: '#/messages', tab: 'messages',
  render({ itemId, otherId }) {
    const it = item(itemId); const u = me();
    if (!it) return { html: `<div class="page">${empty('chat', 'Conversation not found', '')}</div>` };
    const counterpartId = it.owner_id === u.id ? otherId : it.owner_id;
    if (it.owner_id !== u.id && otherId !== u.id) return { html: `<div class="page">${empty('lock', 'Private conversation', '')}</div>` };
    const o = user(counterpartId);
    const msgs = all('messages').filter((m) => m.item_id === itemId && m.other_id === otherId).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    let lastDay = '';
    const blocked = isBlocked(u.id, counterpartId);
    return {
      title: o ? o.display_name : 'Chat',
      html: `<div class="page" style="padding-bottom:0">
        <a class="card row" href="#/item/${it.id}" style="color:inherit;padding:10px 12px">${itemThumb(it, 'r', 22).replace('class="thumb r"', 'class="thumb r" style="width:44px;height:44px"')}<div class="grow"><div class="semi small ellipsis">${esc(it.title)}</div><div class="row gap6 tiny">${esc(o.display_name)} ${verifiedBadge(o, '')}</div></div>${icon('right', 18, 'chev')}</a>
        <div class="chat" id="chat">${msgs.length ? msgs.map((m) => {
          const day = fmtDate(m.created_at, { weekday: true });
          const sep = day !== lastDay ? `<div class="center tiny muted semi mt8">${day}</div>` : ''; lastDay = day;
          return `${sep}<div class="bubble ${m.from_id === u.id ? 'me' : 'them'}">${esc(m.body)}<div class="t">${fmtTime(m.created_at)}${m.from_id === u.id && m.read_at ? ', seen' : ''}</div></div>`;
        }).join('') : `<div class="center small muted mt16">Say hi to ${esc(o.display_name.split(' ')[0])}. Keep payments inside BorrowIt so you stay protected.</div>`}</div>
        ${blocked ? `<div class="notice gray">${icon('slash', 18)}<div>You can't message this person.</div></div>` : !isVerified(u) ? `<div class="notice amber">${icon('shield', 18)}<div>Verify your ID to send messages. <a href="#/verify">Verify now</a></div></div>`
          : `<form class="chat-input" id="cf"><input class="input" id="msg" placeholder="Write a message" autocomplete="off" enterkeyhint="send"><button class="btn primary" aria-label="Send">${icon('send', 20)}</button></form>`}
      </div>`,
    };
  },
  bind(el, { itemId, otherId }, { fresh }) {
    const chat = el.querySelector('#chat');
    if (chat) { requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight)); }
    markThreadRead(itemId, otherId).catch(() => {});
    const f = el.querySelector('#cf');
    if (f) {
      if (fresh && window.innerWidth > 960) el.querySelector('#msg').focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const inp = el.querySelector('#msg'); const body = inp.value.trim(); if (!body) return;
        inp.value = '';
        try { await sendMessage(itemId, otherId, body); } catch (err) { toast(err.message, 'red'); inp.value = body; }
        inp.focus();
      };
    }
  },
};
