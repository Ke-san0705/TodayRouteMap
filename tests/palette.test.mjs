import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const design = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8');
const colors = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+): #(\p{ASCII_Hex_Digit}{6});/gu)]
    .map(([, token, hex]) => [token, hex]),
);

function luminance(hex) {
  const channels = hex.match(/../g).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

test('the palette has the documented tokens and exact railway colors', () => {
  assert.deepEqual(Object.keys(colors).sort(), [
    'accent', 'bg', 'border', 'error', 'info', 'muted', 'primary', 'route-1', 'route-2', 'route-3', 'success', 'surface', 'text', 'warning',
  ]);
  assert.equal(colors.primary, '80C241');
  assert.equal(colors.accent, 'F15A22');
  assert.equal(colors['route-1'], '80C241');
  assert.equal(colors['route-2'], 'F15A22');
  assert.equal(colors['route-3'], '00B2E5');
  for (const [token, hex] of Object.entries(colors)) {
    const row = design.split('\n').find((line) => line.includes('`--color-' + token + '`'));
    assert.ok(row?.includes('`#' + hex + '`'), token);
  }
});

test('text pairs meet the 4.5:1 contrast target', () => {
  const pairs = [
    ['text', 'bg'], ['muted', 'bg'], ['text', 'surface'], ['bg', 'primary'], ['bg', 'accent'],
    ['bg', 'route-1'], ['bg', 'route-2'], ['bg', 'route-3'],
  ];
  for (const [foreground, background] of pairs) {
    const [dark, light] = [luminance(colors[foreground]), luminance(colors[background])].sort((a, b) => a - b);
    assert.ok((light + 0.05) / (dark + 0.05) >= 4.5, foreground + ' on ' + background);
  }
});
