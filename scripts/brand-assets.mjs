#!/usr/bin/env node
// Interim web assets derived from the raster emblem (public/brand/source), until the vector master
// and simplified mark arrive (decision O-12, docs/design-system/vector-logo-brief.md).
// Re-run after replacing the source files:  node scripts/brand-assets.mjs
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'public/brand/source/phronesis-emblem-raster.jpeg');
const out = resolve(root, 'public/brand/web');
mkdirSync(out, { recursive: true });

// Remove the white box around the artwork, then pad evenly so it centres in square placements.
const trimmed = await sharp(source).trim({ background: '#ffffff', threshold: 18 }).toBuffer();
const square = async (size, padding) =>
  sharp(trimmed)
    .resize(size - padding * 2, size - padding * 2, { fit: 'contain', background: '#ffffff' })
    .extend({
      top: padding,
      bottom: padding,
      left: padding,
      right: padding,
      background: '#ffffff',
    });

await (await square(144, 4)).webp({ quality: 90 }).toFile(resolve(out, 'emblem-144.webp'));
await (await square(256, 8)).webp({ quality: 90 }).toFile(resolve(out, 'emblem-256.webp'));
await (await square(512, 16)).webp({ quality: 90 }).toFile(resolve(out, 'emblem-512.webp'));

// App icons (Next.js file conventions in src/app). Interim: full emblem; replace with the simplified mark.
await (
  await square(256, 20)
)
  .png({ palette: true, compressionLevel: 9 })
  .toFile(resolve(root, 'src/app/icon.png'));
await (
  await square(180, 14)
)
  .png({ palette: true, compressionLevel: 9 })
  .toFile(resolve(root, 'src/app/apple-icon.png'));

console.log('Brand web assets written to public/brand/web and src/app/{icon,apple-icon}.png');
