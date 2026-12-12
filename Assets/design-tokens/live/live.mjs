// The live page: pick a theme and an appearance, pick an accent, and the stage repaints at once (two custom properties) while the
// engine, loaded the first time it is needed and run in a Worker, says which contrast checks the new accent breaks. What a colour
// means and how the verdict reads is in live-core.js (tested without a DOM); this file is only the wiring.
import { THEMES, appearancesFor, parseHex, accentProperties, recolour, summarise } from './live-core.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const DEBOUNCE_MS = 400;

const state = {
  id: 'swiss',
  appearance: 'light',
  themeText: '',
  theme: null,
  accent: null, // the hex the visitor has chosen, or null for the theme's own
  baseReports: new Map(), // theme id -> Promise of the `check` report of the theme as it is
  client: null,
  token: 0,
  timer: 0,
};

const themeSelect = $('theme');
for (const [id, name] of THEMES) themeSelect.append(new Option(name, id));

function say(headline, { kind = '', items = [] } = {}) {
  const line = $('verdict-headline');
  line.textContent = headline;
  if (kind) line.dataset.state = kind; else delete line.dataset.state;
  const list = $('verdict-items');
  list.replaceChildren(...items.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
}

const themeAccent = () => state.theme?.palette?.accent?.[state.appearance] ?? '#000000';

function paintAccent(hex) {
  for (const name of ['--accent', '--accent-rgb']) stage.style.removeProperty(name);
  const properties = hex ? accentProperties(hex) : null;
  if (properties) for (const [name, value] of Object.entries(properties)) stage.style.setProperty(name, value);
}

/** Shows `hex` in the colour input and, unless the visitor is typing in it, in the text field (which must not rewrite what is being typed). */
function showControls(hex, { typing = false } = {}) {
  const properties = accentProperties(hex);
  if (!properties) return;
  if (!typing) $('accent-hex').value = properties['--accent'];
  $('accent-hex').removeAttribute('aria-invalid');
  $('accent').value = properties['--accent'].toLowerCase();
}

async function loadTheme(id) {
  state.id = id;
  const response = await fetch(`../themes/${encodeURIComponent(id)}.json`);
  if (!response.ok) { say(`The theme ${id} could not be loaded (${response.status}).`, { kind: 'problem' }); return; }
  state.themeText = await response.text();
  state.theme = JSON.parse(state.themeText);
  const allowed = appearancesFor(state.theme.appearances);
  for (const radio of document.querySelectorAll('input[name="appearance"]')) radio.disabled = !allowed.includes(radio.value);
  if (!allowed.includes(state.appearance)) state.appearance = allowed[0];
  for (const radio of document.querySelectorAll('input[name="appearance"]')) radio.checked = radio.value === state.appearance;
  $('theme-css').href = `../themes/${encodeURIComponent(id)}.css`;
  stage.dataset.themeName = id;
  stage.dataset.theme = state.appearance;
  resetAccent();
}

function resetAccent() {
  clearTimeout(state.timer);
  state.token += 1;
  state.accent = null;
  paintAccent(null);
  showControls(themeAccent());
  say("Change the accent to find out which contrast checks it breaks. The page repaints at once; the check is run by the engine, which loads the first time you ask (about 4 MB).");
}

async function engine() {
  if (state.client) return state.client;
  say('Loading the engine (about 4 MB)…');
  const { createClient } = await import('../engine/design-tokens-web-client.js');
  const client = createClient();
  const info = await client.ready;
  state.client = client;
  $('engine-note').textContent = `${info.engine}, ${(info.bytes / 1e6).toFixed(1)} MB module, ready in ${Math.round(info.timings?.fetchMs + info.timings?.compileMs || 0)} ms, in ${client.mode === 'worker' ? 'a Worker' : 'the page'}.`;
  return client;
}

async function check(client, text) {
  const { response } = await client.call({ version: 1, operation: 'check', themeJSON: text }, { timeoutMs: 30_000 });
  if (response.status !== 'report') throw new Error(response.error?.message ?? `the engine answered ${response.status}`);
  return response.report;
}

async function verdict(token) {
  const { id, appearance, accent } = state;
  try {
    const client = await engine();
    if (token !== state.token) return;
    say('Checking…');
    if (!state.baseReports.has(id)) state.baseReports.set(id, check(client, state.themeText));
    const base = await state.baseReports.get(id);
    const changed = await check(client, recolour(state.themeText, accent, appearance));
    if (token !== state.token) return; // the visitor has moved on; this answer is for a colour no longer on screen
    const result = summarise(base, changed, appearance);
    say(result.headline, { kind: result.ok ? 'ok' : 'problem', items: result.items });
  } catch (error) {
    state.baseReports.delete(id);
    if (token !== state.token) return;
    say(`The engine could not run here (${error?.message ?? error}). The colours above are still live; only the check needs it.`, { kind: 'problem' });
  }
}

function accentChosen(hex, { typing = false } = {}) {
  const properties = accentProperties(hex);
  if (!properties) { $('accent-hex').setAttribute('aria-invalid', 'true'); return; }
  state.accent = properties['--accent'];
  showControls(state.accent, { typing });
  paintAccent(state.accent);
  clearTimeout(state.timer);
  state.token += 1;
  const token = state.token;
  if (state.accent === themeAccent().toUpperCase()) {
    say("That is the theme's own accent in this appearance, so it changes no check.", { kind: 'ok' });
    return;
  }
  say('Waiting for you to settle on a colour…');
  state.timer = setTimeout(() => verdict(token), DEBOUNCE_MS);
}

themeSelect.addEventListener('change', () => loadTheme(themeSelect.value));
for (const radio of document.querySelectorAll('input[name="appearance"]')) {
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    state.appearance = radio.value;
    stage.dataset.theme = radio.value;
    resetAccent();
  });
}
$('accent').addEventListener('input', (event) => accentChosen(event.target.value));
$('accent-hex').addEventListener('input', (event) => accentChosen(event.target.value.trim(), { typing: true }));
$('reset').addEventListener('click', resetAccent);

themeSelect.value = state.id;
loadTheme(state.id);
