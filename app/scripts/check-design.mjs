#!/usr/bin/env node
/**
 * Gate for the rules in app/DESIGN.md. Node built-ins only; run from app/:
 *   pnpm check:design
 * Exits 1 with one line per finding (file:line, rule, text). A rule that is
 * written down but not checked erodes, so every rule here is one the page
 * meets today: it stops regressions rather than describing a wish.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const APP = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(APP, "src");
const CSS = join(SRC, "app", "globals.css");

/** A literal colour that has to stay literal, with the reason. */
const ALLOWED_RAW_COLOUR = [
  { file: "src/app/layout.tsx", text: "#f6f6f4", why: "viewport.themeColor takes a literal, not a CSS variable" },
  { file: "src/components/HeroShader.tsx", text: "", why: "a WebGL shader takes literal colours" },
  { file: "src/components/CtaShader.tsx", text: "", why: "a WebGL shader takes literal colours" },
  { file: "src/components/FlowDiagram.tsx", text: "", why: "SVG gradient stops take literal colours" },
  { file: "src/components/magicui/animated-beam.tsx", text: "", why: "vendored Magic UI component" },
  { file: "src/components/magicui/scroll-progress.tsx", text: "", why: "vendored Magic UI component" },
  { file: "src/components/reactbits/SpotlightCard.tsx", text: "", why: "vendored React Bits component, kept as published" },
];

const findings = [];
const report = (file, line, rule, text) => findings.push(`${file}:${line}  ${rule}  ${text.trim().slice(0, 120)}`);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(tsx|ts)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

/** Every class string in a file: className="…" and the quoted parts of className={`…`}. */
function classStrings(source) {
  const out = [];
  const plain = /className="([^"]*)"/g;
  const template = /className=\{`([^`]*)`\}/g;
  for (const re of [plain, template]) {
    for (let m; (m = re.exec(source)); ) out.push({ index: m.index, text: m[1] });
  }
  return out;
}

const lineOf = (source, index) => source.slice(0, index).split("\n").length;

for (const path of walk(SRC)) {
  const file = relative(APP, path);
  const source = readFileSync(path, "utf8");
  const lines = source.split("\n");
  const code = lines.map((l) => (/^\s*(\/\/|\*|\/\*)/.test(l) ? "" : l));

  code.forEach((line, i) => {
    const n = i + 1;
    // 1. Colours come from tokens, never literals in components.
    if (/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\brgba?\(|\bhsla?\(/.test(line)) {
      const allowed = ALLOWED_RAW_COLOUR.some((a) => a.file === file && line.includes(a.text));
      if (!allowed) report(file, n, "raw-colour", line);
    }
    // 2. Nothing a person reads below 12px.
    for (const m of line.matchAll(/text-\[(\d*\.?\d+)(rem|px)\]/g)) {
      const px = m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
      if (px < 12) report(file, n, "below-12px", m[0]);
    }
    // 3. No CSS uppercase: the page is lang="tr", so i would become İ.
    if (/\buppercase\b|text-transform/.test(line)) report(file, n, "css-uppercase", line);
    // 4. Motion names its property and uses the paired tokens.
    if (/\btransition-all\b|duration-\[/.test(line)) report(file, n, "motion", line);
    // 5. Icons, not glyphs or emoji.
    if (/[↗✓✔→←★]|\p{Extended_Pictographic}/u.test(line)) report(file, n, "glyph-or-emoji", line);
    // 6. No em or en dash in prose; a lone dash is a missing-value placeholder.
    const withoutPlaceholders = line.replace(/(["'])[—–]{1,2}\1/g, "");
    if (/[—–]/.test(withoutPlaceholders)) report(file, n, "prose-dash", line);
  });

  // 7. No !important overrides: in Tailwind v4 utilities already beat component classes.
  for (const { index, text } of classStrings(source)) {
    for (const token of text.split(/[\s"']+/)) {
      if (/^![a-z]/.test(token)) report(file, lineOf(source, index), "important-modifier", token);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Contrast: every pair the page uses, at its floor (WCAG 2.2).                */
/* -------------------------------------------------------------------------- */

const css = readFileSync(CSS, "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--color-([a-z]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ["ink", "board", "panel", "raise"];
/** [foreground, backgrounds, floor, what it is] */
const PAIRS = [
  ["paper", SURFACES, 4.5, "body text"],
  ["dim", SURFACES, 4.5, "secondary text"],
  ["faint", SURFACES, 4.5, "captions and units"],
  ["lamp", ["ink", "board", "panel"], 4.5, "amber text (protected states)"],
  ["ink", ["paper"], 4.5, "text on the primary button"],
  ["ink", ["lamp"], 4.5, "selected text"],
  ["control", SURFACES, 3, "edges of controls"],
  ["lamp", SURFACES, 3, "focus ring"],
];

export const contrast = [];
for (const [fg, backgrounds, floor, what] of PAIRS) {
  for (const bg of backgrounds) {
    if (!tokens[fg] || !tokens[bg]) {
      report("src/app/globals.css", 0, "contrast-unresolved", `--color-${fg} on --color-${bg} (${what})`);
      continue;
    }
    const r = ratio(tokens[fg], tokens[bg]);
    contrast.push({ fg, bg, ratio: r, floor, what });
    if (r < floor) report("src/app/globals.css", 0, "contrast", `${fg} on ${bg} is ${r.toFixed(2)}:1, needs ${floor}:1 (${what})`);
  }
}

if (process.argv.includes("--contrast")) {
  for (const c of contrast) console.log(`${c.fg.padEnd(8)} on ${c.bg.padEnd(6)} ${c.ratio.toFixed(2)}:1  (floor ${c.floor}, ${c.what})`);
}

if (findings.length > 0) {
  console.error(`check:design found ${findings.length} problem(s):\n${findings.join("\n")}`);
  process.exit(1);
}
console.log(`check:design: ${contrast.length} contrast pairs at or above their floor; no raw colours, sub-12px text, CSS uppercase, transition-all, glyphs, prose dashes or ! overrides.`);
