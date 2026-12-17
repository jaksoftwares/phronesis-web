import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// WCAG 2 contrast for every text/background pair the design system uses, in light and dark mode,
// computed from src/styles/tokens.css so a token change can't silently break AA.

const css = readFileSync(resolve(__dirname, '../../src/styles/tokens.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1]!, m[2]!])
  );
}

const light = block(':root');
const dark = { ...light, ...block("[data-theme='dark']") };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// [text token, background token]; all must reach 4.5:1 (AA, normal text).
const pairs: [string, string][] = [
  ['brand-ink', 'paper'],
  ['brand-ink', 'parchment'],
  ['brand-ink', 'parchment-2'],
  ['ink-2', 'paper'],
  ['ink-2', 'parchment'],
  ['ink-3', 'paper'],
  ['ink-3', 'parchment'],
  ['brand-crimson', 'paper'],
  ['brand-crimson', 'parchment'],
  ['brand-crimson-deep', 'brand-crimson-soft'],
  ['on-crimson', 'brand-crimson'],
  ['on-danger', 'danger'],
  ['brand-gold-text', 'paper'],
  ['brand-gold-text', 'brand-gold-soft'],
  ['success', 'success-soft'],
  ['warning', 'warning-soft'],
  ['danger', 'danger-soft'],
  ['info', 'info-soft'],
  ['danger', 'paper'],
];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme contrast', (_name, tokens) => {
  it.each(pairs)('%s on %s meets AA (4.5:1)', (text, background) => {
    expect(tokens[text], `missing --${text}`).toBeDefined();
    expect(tokens[background], `missing --${background}`).toBeDefined();
    expect(ratio(tokens[text]!, tokens[background]!)).toBeGreaterThanOrEqual(4.5);
  });
});
