import axe from 'axe-core';
import { expect } from 'vitest';

/** Fails the test with a readable list when axe finds WCAG 2.2 A/AA violations in `container`. */
export async function expectNoA11yViolations(container: Element): Promise<void> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    // Colour contrast needs real CSS (jsdom has none); it is checked in Playwright against the built app.
    rules: { 'color-contrast': { enabled: false } },
  });
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length} node(s))`);
  expect(summary).toEqual([]);
}
