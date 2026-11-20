# Brief: Vector Master Files for the Phronesis Homeschool Logo

**For:** the designer of the Phronesis Homeschool seal (or a vector illustrator).
**From:** Phronesis Homeschool.
**Related decision:** O-12. Work item P0.5.2.

## Background

We have the Phronesis Homeschool seal and emblem only as JPEG images shared on WhatsApp (`public/brand/source/`). JPEGs can't be scaled cleanly, recoloured or used for favicons, print and documents. We need **vector master files** from which every logo version can be exported.

## Artwork to vectorise

1. **Seal:** the full roundel with an outer and inner ring, "PHRONESIS" arched at the top and "HOMESCHOOL" arched at the bottom (classical Roman capitals), two dots at left and right, and the emblem inside.
2. **Emblem:** the crimson tree growing from a stack of three books (crimson, gold, crimson), with open books as its leaves and the radiating gold and black rays. Please keep the number and placement of the books exactly as in the original.

## Colours (please confirm or correct)

| Name | Hex | Used for |
|---|---|---|
| Crimson | `#C01B22` | Tree, top and bottom books, lettering |
| Antique gold | `#BC8D3F` | Open books, middle book, gold rays |
| Ink | `#1F1E1C` | Rings, page lines, black rays, dots |

These values were sampled from the JPEG and may be slightly off. If the original artwork used defined colours (Pantone, CMYK or hex), please supply them.

## Deliverables

| # | File | Notes |
|---|---|---|
| 1 | Master source (AI or Affinity/Figma file) | Editable layers, text converted to outlines plus the font name used |
| 2 | Seal: SVG and PDF | Full colour, crimson only, ink only, reversed (white/gold on crimson; white on ink) |
| 3 | Emblem (no ring): SVG and PDF | The same four colour versions |
| 4 | Simplified mark: SVG | Tree and book stack with **no rays** and slightly thicker strokes, legible at 16–48 px (favicon and app icon). Please design and propose this. |
| 5 | Horizontal lockup: SVG and PDF | Mark on the left, "PHRONESIS" with "HOMESCHOOL" in small caps on the right |
| 6 | Stacked lockup: SVG and PDF | Mark above the wordmark |
| 7 | Wordmark: SVG | "PHRONESIS" in the seal's letterforms |
| 8 | Font information | Name and licence of the typeface used for the lettering |

Technical requirements:
- Clean vector paths, with no embedded raster images and no unnecessary nodes.
- SVGs optimised (no editor metadata), each with a `viewBox`.
- The rays must stay crisp. Please supply a version with fewer rays if the full set fills in at small sizes.
- Artboards trimmed to the artwork, plus a version with the recommended clear space.

## What we will produce from these

Favicons and app icons, website header and footer logos, email headers, social media images, invoices, receipts, certificates and watermarks.

## Timing

Needed before Phase 11 (public launch). The website's design-system colours are taken from the current JPEG in the meantime (Phase 1).
