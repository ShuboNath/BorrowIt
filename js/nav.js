let renderer = () => {};
export function setRenderer(fn) { renderer = fn; }
export function go(hash, { replace = false } = {}) {
  if (!hash.startsWith('#')) hash = '#' + hash;
  if (replace) { history.replaceState(null, '', hash); renderer(true); }
  else if (location.hash === hash) renderer(true);
  else location.hash = hash;
}
export function refresh() { renderer(false); }
