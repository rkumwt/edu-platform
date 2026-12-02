// Regenerates the PWA icons in public/icons from the brand mark.
// Run from apps/web: node scripts/generate-icons.mjs  (uses sharp from the API package)
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

const sharp = createRequire(new URL("../../api/package.json", import.meta.url))("sharp");
const mark =
  '<path d="M18 44V20h12.5c5.2 0 8.5 2.9 8.5 7.4 0 3.4-1.9 5.8-5 6.8L40 44h-6.6l-5.4-9.2H24V44zm6-14.2h6c2.1 0 3.3-1 3.3-2.6S32.1 24.7 30 24.7h-6z" fill="FILL"/><circle cx="46" cy="42" r="3" fill="FILL"/>';
const color = (m, c) => m.replaceAll("FILL", c);

// Rounded square (normal icon), full-bleed square with the mark in the 80% safe zone (maskable).
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#171717"/>${color(mark, "#fbbf24")}</svg>`;
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#171717"/><g transform="translate(6.4 6.4) scale(0.8)">${color(mark, "#fbbf24")}</g></svg>`;
// Android status-bar badge: white on transparent.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${color(mark, "#ffffff")}</svg>`;

const out = [
  [rounded, 192, "icon-192.png"],
  [rounded, 512, "icon-512.png"],
  [maskable, 512, "maskable-512.png"],
  [maskable, 180, "apple-touch-icon.png"],
  [badge, 72, "badge-72.png"],
];
for (const [svg, size, name] of out) {
  const png = await sharp(Buffer.from(svg))
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), png);
  console.log(name, png.length, "bytes");
}
