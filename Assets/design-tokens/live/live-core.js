// The live page's logic, with no DOM and no engine: what a colour means for the page's custom properties and for the theme JSON the
// engine checks, and how to say in words what a new accent breaks. `live.mjs` wires it to the page; Node tests run it on its own.

/** The text of each appearance a theme's colours are measured in, as a sentence reads it. */
export const APPEARANCE_LABELS = {
  light: 'light',
  lightIncreased: 'light with increased contrast',
  dark: 'dark',
  darkIncreased: 'dark with increased contrast',
};

/** The checks whose `measured` and `threshold` are WCAG contrast ratios. */
const CONTRAST_CHECKS = new Set(['textContrast', 'markContrast']);

/**
 * `#RRGGBB` or `#RGB`, either case, as `{r, g, b}`; anything else is `null`. Strict on purpose: the value goes into a custom property
 * and into a theme the engine checks, so nothing but a colour may pass.
 */
export function parseHex(text) {
  if (typeof text !== 'string') return null;
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(text);
  if (!match) return null;
  const digits = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1];
  return { r: parseInt(digits.slice(0, 2), 16), g: parseInt(digits.slice(2, 4), 16), b: parseInt(digits.slice(4, 6), 16) };
}

const normalised = ({ r, g, b }) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/**
 * The two custom properties that repaint a theme's accent, spelled as the emitter writes them (`--accent: #FF8D28;`,
 * `--accent-rgb: 255, 141, 40;`), or `null` for text that is not a colour. A CSS-only swap of these gives the stylesheet the engine
 * would emit for the same accent (measured 2026-11-27), so the paint needs no engine.
 */
export function accentProperties(text) {
  const rgb = parseHex(text);
  if (!rgb) return null;
  return { '--accent': normalised(rgb), '--accent-rgb': `${rgb.r}, ${rgb.g}, ${rgb.b}` };
}

/**
 * The theme JSON with its accent replaced, for one appearance (`light` or `dark`), and nothing else changed, as text for the engine.
 * The theme's other three accent values stay as the theme has them: they were chosen together (the increased-contrast ones are
 * darker or lighter on purpose), and a visitor editing the accent they see is not editing those. The original's `system` name (the
 * platform colour it follows) is dropped: a colour a visitor chose is not the system's.
 *
 * @throws {Error} if `hex` is not a colour, `appearance` is not `light` or `dark`, or `themeText` is not a theme with an accent
 */
export function recolour(themeText, hex, appearance) {
  const rgb = parseHex(hex);
  if (!rgb) throw new Error(`the accent ${JSON.stringify(hex)} is not a #RRGGBB colour`);
  if (appearance !== 'light' && appearance !== 'dark') throw new Error(`the appearance ${JSON.stringify(appearance)} is not light or dark`);
  let theme;
  try {
    theme = JSON.parse(themeText);
  } catch {
    throw new Error('the text is not JSON, so it is not a theme');
  }
  if (theme === null || typeof theme !== 'object' || Array.isArray(theme) || typeof theme.palette?.accent !== 'object' || theme.palette.accent === null) {
    throw new Error('not a theme: it has no palette.accent');
  }
  const accent = { ...theme.palette.accent, [appearance]: normalised(rgb) };
  delete accent.system;
  theme.palette.accent = accent;
  return JSON.stringify(theme);
}

const keyOf = (entry) => `${entry.appearance}|${entry.check}|${entry.subject}`;
const rank = { warn: 1, fail: 2 };

/** Whether `after` is a worse reading than `before` of the same check: a lower contrast, or a warning that became a failure. */
function isWorse(before, after) {
  if ((rank[after.severity] ?? 0) > (rank[before.severity] ?? 0)) return true;
  return CONTRAST_CHECKS.has(after.check) && after.measured < before.measured;
}

/**
 * What changed between two `check` reports (the `report` of a response): entries only the second has (`added`), entries both have
 * where the second reads worse (`worse`, as `{before, after}`), and entries only the first has (`fixed`). A report lists findings,
 * so an absent entry means the check passed.
 */
export function compareReports(base, changed) {
  const before = new Map((base?.entries ?? []).map((entry) => [keyOf(entry), entry]));
  const after = new Map((changed?.entries ?? []).map((entry) => [keyOf(entry), entry]));
  const added = [];
  const worse = [];
  for (const [key, entry] of after) {
    const earlier = before.get(key);
    if (!earlier) added.push(entry);
    else if (isWorse(earlier, entry)) worse.push({ before: earlier, after: entry });
  }
  const fixed = [...before].filter(([key]) => !after.has(key)).map(([, entry]) => entry);
  return { added, worse, fixed };
}

/** The findings of one appearance (`light`, `dark`, `lightIncreased`, `darkIncreased`) from a report, as a report. */
export function inAppearance(report, appearance) {
  return { ...report, entries: (report?.entries ?? []).filter((entry) => entry.appearance === appearance) };
}

/** One finding as a sentence fragment: `onAccent on accent, light: 3.22:1, needs 4.5:1`. */
export function describeEntry(entry) {
  const where = APPEARANCE_LABELS[entry.appearance] ?? entry.appearance;
  if (CONTRAST_CHECKS.has(entry.check)) return `${entry.subject}, ${where}: ${entry.measured}:1, needs ${entry.threshold}:1`;
  if (entry.check === 'lightnessBand') return `${entry.subject}, ${where}: lightness ${entry.measured}, outside the limit ${entry.threshold}`;
  return `${entry.subject}, ${where}: ${entry.check} ${entry.measured} against ${entry.threshold}`;
}

/**
 * The verdict on a new accent, for the appearance a visitor is looking at: whether it is acceptable (`ok`), one sentence, and one
 * line for each finding that is new, worse or cleared. Findings in the theme's other appearances are not the visitor's concern here.
 *
 * @param {{entries: object[]}} base the `check` report of the theme as it is
 * @param {{entries: object[]}} changed the `check` report with the new accent
 * @param {'light'|'dark'} appearance
 * @returns {{ok: boolean, headline: string, items: string[]}}
 */
export function summarise(base, changed, appearance) {
  const { added, worse, fixed } = compareReports(inAppearance(base, appearance), inAppearance(changed, appearance));
  const where = APPEARANCE_LABELS[appearance] ?? appearance;
  const broken = added.length + worse.length;
  const items = [
    ...added.map(describeEntry),
    ...worse.map(({ before, after }) => `${describeEntry(after)} (it was ${CONTRAST_CHECKS.has(before.check) ? `${before.measured}:1` : before.measured})`),
    ...fixed.map((entry) => `cleared: ${describeEntry(entry)}`),
  ];
  if (broken === 0) {
    const cleared = fixed.length === 0 ? '.' : `, and clears ${fixed.length} that it did.`;
    return { ok: true, headline: `This accent fails no check that the theme does not already fail, in ${where}${cleared}`, items };
  }
  const what = broken === 1 ? '1 check newly fails or gets worse' : `${broken} checks newly fail or get worse`;
  const cleared = fixed.length === 0 ? '' : `, and ${fixed.length} ${fixed.length === 1 ? 'is' : 'are'} cleared`;
  return { ok: false, headline: `${what} in ${where}${cleared}:`, items };
}

/** The themes the page offers, in the engine's registry order, with the name each is shown under. A test checks this against the staged theme files. */
export const THEMES = [
  ['swiss', 'Swiss'], ['house', 'House'], ['princeton', 'Princeton'], ['princeton2000', 'Princeton 2000'], ['ft', 'Financial Times'],
  ['economist', 'Economist'], ['legacy-default', 'Legacy Default'], ['legacy-dark', 'Legacy Dark'], ['legacy-financial', 'Legacy Financial'],
  ['legacy-accessible', 'Legacy Accessible'], ['console', 'Console'], ['system7', 'System 7 (1-bit)'], ['platinum', 'Platinum (Mac OS 8)'],
  ['openstep', 'OPENSTEP 4.2'], ['water', 'Water (Mac OS X 10.0)'], ['liquid-glass', 'Liquid Glass (macOS 27)'],
];

/**
 * The appearances a theme can be viewed in, from the `appearances` its JSON declares: `both`, `lightOnly` or `fixedDark`.
 * The first is the one to start in.
 */
export function appearancesFor(declared) {
  if (declared === 'lightOnly') return ['light'];
  if (declared === 'fixedDark') return ['dark'];
  return ['light', 'dark'];
}
