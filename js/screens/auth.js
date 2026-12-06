import { esc } from '../util.js';
import { icon } from '../icons.js';
import { setUser } from '../store.js';
import { findLogin, signUp, notify } from '../actions.js';
import { go } from '../nav.js';
import { toast, testLabel } from '../ui.js';

export const AREAS = [
  { label: 'H3G, Downtown (Concordia)', lat: 45.4972, lng: -73.5788 },
  { label: 'H3A, Milton Park (McGill)', lat: 45.5065, lng: -73.5762 },
  { label: 'H2X, Quartier Latin (UQAM)', lat: 45.5122, lng: -73.5636 },
  { label: 'H2T, Plateau', lat: 45.5216, lng: -73.5862 },
  { label: 'H2V, Mile End', lat: 45.5258, lng: -73.6000 },
  { label: 'H3T, Côte-des-Neiges (UdeM)', lat: 45.5005, lng: -73.6151 },
  { label: 'H4B, NDG (Loyola)', lat: 45.4583, lng: -73.6403 },
  { label: 'H3K, Pointe-Saint-Charles', lat: 45.4800, lng: -73.5600 },
];

export const login = {
  public: true, bare: true, live: false, title: 'Sign in',
  render() {
    return `<div class="auth"><div class="box">
      <img class="logo" src="assets/logo-full.png" alt="BorrowIt">
      <div class="card">
        <h2>Welcome back</h2>
        <p class="sub small mt4">Borrow and lend with verified neighbours.</p>
        <form id="f" class="mt16" autocomplete="off">
          <div class="field"><label for="u">Username</label><input class="input" id="u" autocapitalize="none" autocomplete="username" placeholder="ryan"></div>
          <div class="field"><label for="p">Password</label><input class="input" id="p" type="password" autocomplete="current-password" placeholder="Your password"></div>
          <div class="err-text hidden" id="err"></div>
          <button class="btn primary block mt8" type="submit">Sign in</button>
        </form>
        <div class="divider"></div>
        <a class="btn block soft" href="#/signup">${icon('user', 18)}Create an account</a>
      </div>
      <div class="center mt16">${testLabel('Prototype login, no email needed')}</div>
      <div class="demo-accounts" id="demo">${['ryan', 'david', 'adam', 'support'].map((n) => `<button class="chip" data-u="${n}">${n}</button>`).join('')}</div>
      <p class="center tiny muted mt8">Demo password for all accounts: 123</p>
    </div></div>`;
  },
  bind(el) {
    const f = el.querySelector('#f');
    el.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => { el.querySelector('#u').value = b.dataset.u; el.querySelector('#p').value = '123'; el.querySelector('#p').focus(); });
    f.onsubmit = (e) => {
      e.preventDefault();
      const r = findLogin(el.querySelector('#u').value, el.querySelector('#p').value);
      const err = el.querySelector('#err');
      if (r.error) { err.textContent = r.error; err.classList.remove('hidden'); return; }
      setUser(r.user.id);
      toast(`Signed in as ${r.user.display_name}`, 'teal');
      go(r.user.role === 'support' ? '#/support' : '#/', { replace: true });
    };
  },
};

export const signup = {
  public: true, bare: true, live: false, title: 'Create account',
  render() {
    return `<div class="auth"><div class="box">
      <img class="logo" src="assets/logo-full.png" alt="BorrowIt" style="width:170px">
      <div class="card">
        <h2>Create your account</h2>
        <p class="sub small mt4">One account lets you both borrow and lend.</p>
        <form id="f" class="mt16" autocomplete="off">
          <div class="field"><label for="n">Full name</label><input class="input" id="n" placeholder="Noah Tremblay"></div>
          <div class="field"><label for="u">Username</label><input class="input" id="u" autocapitalize="none" placeholder="noah"><span class="hint">Letters and numbers only</span></div>
          <div class="field"><label for="p">Password</label><input class="input" id="p" type="password" placeholder="At least 3 characters"></div>
          <div class="field"><label for="a">Your area</label><select class="input" id="a">${AREAS.map((a, i) => `<option value="${i}">${esc(a.label)}</option>`).join('')}</select><span class="hint">We only store your postal area, never your live location.</span></div>
          <label class="check small"><input type="checkbox" id="c"><span>I agree that BorrowIt collects only what is needed to run the service, and I can delete my data at any time (Quebec Law 25).</span></label>
          <div class="err-text hidden mt8" id="err"></div>
          <button class="btn primary block mt16" type="submit">Create account</button>
        </form>
        <a class="btn ghost block mt8" href="#/login">I already have an account</a>
      </div>
    </div></div>`;
  },
  bind(el) {
    el.querySelector('#f').onsubmit = async (e) => {
      e.preventDefault();
      const err = el.querySelector('#err');
      const show = (m) => { err.textContent = m; err.classList.remove('hidden'); };
      const name = el.querySelector('#n').value.trim(), uname = el.querySelector('#u').value.trim().toLowerCase(), pw = el.querySelector('#p').value;
      if (name.length < 2) return show('Enter your name');
      if (!/^[a-z0-9_]{3,20}$/.test(uname)) return show('Username needs 3 to 20 letters or numbers');
      if (pw.length < 3) return show('Password needs at least 3 characters');
      if (!el.querySelector('#c').checked) return show('Please accept the privacy consent');
      const a = AREAS[Number(el.querySelector('#a').value)];
      try {
        const u = await signUp({ username: uname, password: pw, display_name: name, area: a.label, lat: a.lat, lng: a.lng });
        setUser(u.id);
        await notify(u.id, 'Welcome to BorrowIt. Verify your ID to start borrowing and lending.', '#/verify', `welcome-${u.id}`);
        go('#/verify?welcome=1', { replace: true });
      } catch (ex) { show(ex.message); }
    };
  },
};
