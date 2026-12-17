import { CONFIG } from './config.js';
import { initGlass, attachMenu } from './glass.js';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const $ = id => document.getElementById(id);
const configured = !CONFIG.supabaseUrl.startsWith('__');
const sb = configured ? createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey) : null;
const params = new URLSearchParams(location.search);
const launch = new Date(CONFIG.launchDate).getTime();
let launched = Date.now() >= launch || params.has('launch'); // ?launch=1 para previsualizar

/* Tema y splash */
const root = document.documentElement;
root.dataset.theme = localStorage.getItem('theme') || 'dark';
$('themeBtn').onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', root.dataset.theme);
  document.querySelector('meta[name=theme-color]').content = root.dataset.theme === 'dark' ? '#000' : '#f5f5f7'; };
setTimeout(() => $('splash').classList.add('done'), 3600);
$('discord').href = CONFIG.discord;

/* Reveal al hacer scroll */
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: .15 });
document.querySelectorAll('.reveal').forEach(n => io.observe(n));

/* Cuenta atrás */
const pad = n => String(n).padStart(2, '0');
function tick() {
  const ms = launch - Date.now();
  if (ms <= 0 || params.has('launch')) { setLaunched(); return; }
  const s = Math.floor(ms / 1000);
  $('cd-d').textContent = pad(Math.floor(s / 86400)); $('cd-h').textContent = pad(Math.floor(s % 86400 / 3600));
  $('cd-m').textContent = pad(Math.floor(s % 3600 / 60)); $('cd-s').textContent = pad(s % 60);
}
function setLaunched() {
  if (document.body.classList.contains('launched')) return;
  clearInterval(timer); launched = true; document.body.classList.add('launched');
  if (Notification?.permission === 'granted') new Notification('Nali ya está disponible', { icon: 'assets/nali-logo.png' });
  loadReleases();
}
const timer = setInterval(tick, 1000); tick();

/* Contador de registrados en tiempo real */
let shown = 0;
function setCount(n) { const from = shown, t0 = performance.now(); shown = n;
  const f = t => { const p = Math.min(1, (t - t0) / 700); $('registered').textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - p, 3))).toLocaleString('es'); p < 1 && requestAnimationFrame(f); };
  requestAnimationFrame(f); }
if (sb) {
  sb.from('stats').select('registered').eq('id', 1).single().then(({ data }) => data && setCount(data.registered));
  sb.channel('stats').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'stats' }, p => setCount(p.new.registered)).subscribe();
}

/* Registro de aviso + boletín */
$('notifyForm').onsubmit = async e => {
  e.preventDefault(); const msg = $('nMsg'); msg.textContent = '';
  if (!sb) return msg.textContent = 'Configura Supabase en js/config.js';
  let push = $('nPush').checked;
  if (push && 'Notification' in window) push = (await Notification.requestPermission()) === 'granted';
  const { error } = await sb.from('subscribers').insert({ email: $('nEmail').value.trim(), notify_push: push, newsletter: $('nNews').checked });
  msg.textContent = !error || error.code === '23505' ? '¡Listo! Te avisaremos.' : 'No se pudo registrar. Inténtalo de nuevo.';
  if (!error) e.target.reset();
};

/* Compatibilidad Android */
let recArch = 'universal';
(async function detect() {
  const ua = navigator.userAgent, box = $('compat'), set = (c, t, i) => { box.classList.add(c); $('compatTitle').textContent = t; $('compatInfo').textContent = i; };
  const m = ua.match(/Android\s([\d.]+)/);
  if (!m) return set('warn', 'No estás en Android', 'Usa la versión Web el 24 de diciembre o abre esta página desde tu teléfono Android.');
  const ver = parseFloat(m[1]); let bits = null, arch = '';
  try { const h = await navigator.userAgentData?.getHighEntropyValues(['architecture', 'bitness']); arch = h?.architecture || ''; bits = h?.bitness; } catch {}
  const plat = (navigator.platform || '').toLowerCase();
  if (/aarch64|arm64/.test(plat) || (arch === 'arm' && bits === '64')) recArch = 'arm64-v8a';
  else if (/armv7|armv8l/.test(plat) || (arch === 'arm' && bits === '32')) recArch = 'armeabi-v7a';
  else if (/x86_64/.test(plat) || arch === 'x86') recArch = 'x86_64';
  const archTxt = recArch === 'universal' ? 'arquitectura no detectada (usa Universal)' : recArch;
  ver >= 8 ? set('ok', 'Compatible', `Android ${ver} · ${archTxt}`) : set('warn', 'Dispositivo con restricciones', `Nali requiere Android 8 o superior (tienes Android ${ver}).`);
  document.querySelector(`[data-arch="${recArch}"]`)?.classList.add('rec');
})();

/* Releases de GitHub */
let releases = [];
const archOf = n => /universal/i.test(n) ? 'universal' : /armeabi-v7a|armv7/i.test(n) ? 'armeabi-v7a' : /arm64-v8a|arm64/i.test(n) ? 'arm64-v8a' : /x86_64/i.test(n) ? 'x86_64' : null;
const verOk = t => { const v = (t.match(/(\d+)\.(\d+)/) || []).slice(1).map(Number); return v.length && (v[0] > CONFIG.minVersion[0] || (v[0] === CONFIG.minVersion[0] && v[1] >= CONFIG.minVersion[1])); };
async function loadReleases() {
  if (!launched && !params.has('launch')) return;
  const st = $('dlStatus');
  try {
    const r = await fetch(`https://api.github.com/repos/${CONFIG.repo}/releases`); if (!r.ok) throw 0;
    releases = (await r.json()).filter(x => !x.draft && verOk(x.tag_name));
    if (!releases.length) { st.textContent = 'Aún no hay builds publicadas.'; return; }
    const sel = $('verSel'); sel.disabled = false;
    sel.innerHTML = releases.map((x, i) => `<option value="${i}">${x.tag_name}${i === 0 ? ' · más reciente' : ''}</option>`).join('');
    sel.onchange = renderArchs; st.textContent = 'Elige versión y arquitectura.'; renderArchs();
  } catch { st.textContent = 'No se pudieron cargar las versiones.'; }
}
function renderArchs() {
  const rel = releases[$('verSel').value];
  document.querySelectorAll('.arch').forEach(b => {
    const a = rel.assets.find(x => /\.apk$/i.test(x.name) && archOf(x.name) === b.dataset.arch);
    b.disabled = !a; b.dataset.url = a?.browser_download_url || '';
    b.onclick = () => a && (location.href = a.browser_download_url);
  });
}
if (launched) loadReleases();

/* Menús contextuales */
const copy = t => navigator.clipboard?.writeText(t);
const M = {
  count: [{ label: 'Avisarme', action: () => $('nEmail').focus() }, { label: 'Copiar fecha', action: () => copy('24 de diciembre · Nali') }],
  plat: [{ label: 'Avisarme', action: () => location.hash = '#avisame' }, { label: 'Ir a descargas', action: () => location.hash = '#descargas' }],
  arch: [{ label: 'Descargar', action: el => el.click() }, { label: 'Copiar enlace', action: el => copy(el.dataset.url || '') }]
};
document.querySelectorAll('[data-menu]').forEach(el => attachMenu(el, M[el.dataset.menu]));
initGlass();

/* Cuenta */
let session = null, signup = false;
const authDlg = $('authDlg'), setMode = s => { signup = s; $('authTitle').textContent = s ? 'Crear cuenta' : 'Iniciar sesión'; $('aUser').hidden = !s; $('aUser').required = s;
  $('aSubmit').textContent = s ? 'Registrarme' : 'Entrar'; $('aSwitch').textContent = s ? 'Ya tengo cuenta' : 'Crear cuenta'; $('aPass').autocomplete = s ? 'new-password' : 'current-password'; };
$('authBtn').onclick = () => { setMode(false); $('aMsg').textContent = ''; authDlg.showModal(); };
$('aSwitch').onclick = () => setMode(!signup);
$('authForm').onsubmit = async e => {
  e.preventDefault(); if (!sb) return;
  const email = $('aEmail').value.trim(), password = $('aPass').value, msg = $('aMsg');
  const { error } = signup ? await sb.auth.signUp({ email, password, options: { data: { username: $('aUser').value.trim() } } }) : await sb.auth.signInWithPassword({ email, password });
  if (error) return msg.textContent = error.message;
  msg.textContent = signup ? 'Revisa tu correo para confirmar la cuenta.' : ''; if (!signup) authDlg.close();
};
$('aOut').onclick = async () => { await sb.auth.signOut(); authDlg.close(); };
async function onSession(s) {
  session = s; const u = s?.user;
  $('authBtn').textContent = u ? 'Mi cuenta' : 'Cuenta';
  $('authBtn').onclick = u ? () => { $('aOut').hidden = false; $('aMsg').textContent = u.email; $('aSubmit').hidden = $('aSwitch').hidden = true; $('aEmail').hidden = $('aPass').hidden = true; $('aEmail').required = $('aPass').required = false; $('authTitle').textContent = 'Tu cuenta'; authDlg.showModal(); }
    : () => { ['aSubmit', 'aSwitch', 'aEmail', 'aPass'].forEach(i => $(i).hidden = false); $('aEmail').required = $('aPass').required = true; $('aOut').hidden = true; setMode(false); authDlg.showModal(); };
  $('adminLink').hidden = !(u && u.email?.toLowerCase() === CONFIG.adminEmail.toLowerCase());
  const b = $('betaBadge'); b.hidden = true;
  if (u) { const { data } = await sb.from('profiles').select('beta,early_access').eq('id', u.id).single();
    if (data?.beta || data?.early_access) { b.hidden = false; b.textContent = data.beta ? 'Beta activa' : 'Early Access activo'; } }
}
if (sb) { sb.auth.getSession().then(({ data }) => onSession(data.session)); sb.auth.onAuthStateChange((_e, s) => onSession(s)); }

/* Panel admin (PIN verificado en la base de datos) */
$('adminLink').onclick = e => { e.preventDefault(); $('adMsg').textContent = ''; adminDlg.showModal(); };
$('pinBtn').onclick = async () => {
  const { data, error } = await sb.rpc('admin_unlock', { p_pin: $('pin').value }); $('pin').value = '';
  if (error) return $('adMsg').textContent = error.message === 'locked' ? 'Demasiados intentos. Espera 15 min.' : 'Error';
  if (!data) return $('adMsg').textContent = 'PIN incorrecto';
  $('pinStep').hidden = true; $('adminStep').hidden = false; $('adMsg').textContent = '';
};
$('qBtn').onclick = async () => {
  const { data, error } = await sb.rpc('admin_search', { q: $('q').value.trim() });
  if (error) return $('adMsg').textContent = 'Sesión admin expirada. Vuelve a verificar el PIN.';
  $('results').innerHTML = '';
  data.forEach(p => { const li = document.createElement('li'); li.innerHTML = `<span>${esc(p.username)}<br><small>${esc(p.email)}</small></span><div></div>`;
    [['beta', 'Beta'], ['early_access', 'Early']].forEach(([k, l]) => { const b = document.createElement('button'); b.textContent = l; b.className = p[k] ? 'on' : '';
      b.onclick = async () => { p[k] = !p[k]; const { error } = await sb.rpc('admin_set_access', { p_user: p.id, p_beta: p.beta, p_early: p.early_access });
        if (error) { p[k] = !p[k]; return; } b.className = p[k] ? 'on' : ''; };
      li.lastChild.appendChild(b); });
    $('results').appendChild(li); });
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
