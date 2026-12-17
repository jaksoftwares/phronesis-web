#!/usr/bin/env node
// Draws the picture shown when a page is shared (WhatsApp, Facebook, X): public/brand/web/share.png.
// Re-run after the emblem or the wording changes:  node scripts/share-image.mjs
// Needs the internet once, for the brand fonts as TrueType files (the site itself serves its own copies).
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { ImageResponse } from 'next/og.js';
import sharp from 'sharp';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '../public/brand/web');

// Brand colours (src/styles/tokens.css).
const INK = '#1f1e1c';
const INK_2 = '#4a4640';
const CRIMSON = '#c01b22';
const GOLD = '#bc8d3f';
const PARCHMENT = '#faf7f2';

async function font(family, weight) {
  // An old browser's name makes Google Fonts offer TrueType, which the drawing library reads.
  const css = await (
    await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}`, {
      headers: { 'User-Agent': 'Mozilla/4.0' },
    })
  ).text();
  const url = /src: url\(([^)]+)\) format\('truetype'\)/.exec(css)?.[1];
  if (!url) throw new Error(`No TrueType file for ${family}`);
  return (await fetch(url)).arrayBuffer();
}

const [cinzel, garamond, sans] = await Promise.all([
  font('Cinzel', 700),
  font('EB+Garamond', 600),
  font('Source+Sans+3', 400),
]);
const emblem = await sharp(resolve(web, 'emblem-512.webp')).png().toBuffer();

const column = { display: 'flex', flexDirection: 'column' };
const picture = h(
  'div',
  {
    style: {
      display: 'flex',
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 72px',
      background: PARCHMENT,
      borderBottom: `14px solid ${CRIMSON}`,
    },
  },
  h(
    'div',
    { style: { ...column, width: 640 } },
    h(
      'div',
      { style: { fontFamily: 'Cinzel', fontSize: 46, letterSpacing: 5, color: INK } },
      'PHRONESIS'
    ),
    h(
      'div',
      { style: { fontFamily: 'Cinzel', fontSize: 21, letterSpacing: 9, color: CRIMSON } },
      'HOMESCHOOL'
    ),
    h('div', { style: { width: 120, height: 3, background: GOLD, margin: '34px 0 30px' } }),
    h(
      'div',
      { style: { fontFamily: 'Garamond', fontSize: 76, lineHeight: 1.06, color: INK } },
      'Inspiring greatness, changing lives'
    ),
    h(
      'div',
      { style: { fontFamily: 'Sans', fontSize: 32, color: INK_2, marginTop: 28 } },
      'Online learning for Grades 7 to 12 in Kenya'
    )
  ),
  h('img', {
    src: `data:image/png;base64,${emblem.toString('base64')}`,
    width: 360,
    height: 360,
    style: { borderRadius: 16 },
  })
);

const response = new ImageResponse(picture, {
  width: 1200,
  height: 630,
  fonts: [
    { name: 'Cinzel', data: cinzel, weight: 700 },
    { name: 'Garamond', data: garamond, weight: 600 },
    { name: 'Sans', data: sans, weight: 400 },
  ],
});
const png = await sharp(Buffer.from(await response.arrayBuffer()))
  .png({ palette: true, quality: 90, compressionLevel: 9 })
  .toBuffer();
writeFileSync(resolve(web, 'share.png'), png);
console.log(`Wrote public/brand/web/share.png (${Math.round(png.length / 1024)} KB)`);
