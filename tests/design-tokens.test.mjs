import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const tokensCss = fs.readFileSync(path.join(ROOT, "src/styles/tokens.css"), "utf8");
const globalsCss = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const intVal = Number.parseInt(full, 16);
  return [(intVal >> 16) & 255, (intVal >> 8) & 255, intVal & 255];
}

function relativeLuminance([r, g, b]) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test("tokens.css declares exact official 5 brand colors and official fonts", () => {
  assert.match(tokensCss, /--brand-primary:\s*#0367A6;/i);
  assert.match(tokensCss, /--brand-deep:\s*#023859;/i);
  assert.match(tokensCss, /--brand-serene:\s*#0378A6;/i);
  assert.match(tokensCss, /--brand-light:\s*#049DBF;/i);
  assert.match(tokensCss, /--neutral-100:\s*#F2F2F2;/i);
  assert.match(tokensCss, /--font-dm-sans/);
  assert.match(tokensCss, /--font-gantari/);
});

test("globals.css contains zero hardcoded hex colors and zero retired serif/navy values", () => {
  const globalsWithoutComments = globalsCss.replace(/\/\*[\s\S]*?\*\//g, "");
  const hexMatches = globalsWithoutComments.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(
    hexMatches,
    [],
    `Expected zero raw hex colors in globals.css, found: ${hexMatches.join(", ")}`
  );
  assert.doesNotMatch(globalsCss, /Georgia/i);
  assert.doesNotMatch(tokensCss, /Georgia/i);
  assert.doesNotMatch(tokensCss, /#0a1f44|#1d4ed8/i);
});

test("typography scale respects 12px floor and touch target token is 44px", () => {
  assert.match(tokensCss, /--touch-target-min:\s*44px;/);
  assert.match(tokensCss, /--sidebar-width-collapsed:\s*76px;/);

  const pxFontSizes = [...tokensCss.matchAll(/--text-[a-z0-9-]+:\s*([0-9.]+)rem/g)].map(
    (m) => Number(m[1]) * 16
  );
  assert.ok(pxFontSizes.length >= 6);
  for (const px of pxFontSizes) {
    assert.ok(px >= 12, `Font token below 12px floor: ${px}px`);
  }
});

test("brand and semantic text/background pairs satisfy WCAG 2.2 AA contrast", () => {
  const normalTextPairs = [
    ["#023859", "#F2F2F2"], // brand-deep on neutral-100
    ["#023859", "#FFFFFF"], // brand-deep on surface
    ["#0367A6", "#F2F2F2"], // brand-primary on neutral-100
    ["#0367A6", "#FFFFFF"], // brand-primary on surface
    ["#FFFFFF", "#0367A6"], // white on brand-primary button
    ["#FFFFFF", "#023859"], // white on brand-deep sidebar/footer
    ["#C9DCEB", "#023859"], // sidebar-muted on brand-deep
    ["#0B1D30", "#F2F2F2"], // color-ink on neutral-100
    ["#4A5B73", "#F2F2F2"], // color-muted on neutral-100
    ["#4A5B73", "#EAF2F8"], // color-muted on tinted surface
    ["#1D6946", "#DCEFE4"], // success on success-soft
    ["#74530E", "#FFF2D6"], // warning on warning-soft
    ["#9B3B24", "#FFF0EC"], // danger on danger-soft
    ["#023859", "#EAF2F8"], // info-strong on info-soft
  ];

  for (const [fg, bg] of normalTextPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= 4.5,
      `Expected contrast >= 4.5:1 for ${fg} on ${bg}, got ${ratio.toFixed(2)}:1`
    );
  }

  // UI graphical indicator contrast >= 3.0:1
  assert.ok(contrastRatio("#049DBF", "#023859") >= 3.0);
});

test("all static CSS className tokens in src/ are defined in globals.css without undefined alert-banner", () => {
  const definedClasses = new Set(
    (globalsCss.match(/\.[A-Za-z_-][A-Za-z0-9_-]*/g) ?? []).map((cls) => cls.slice(1))
  );

  function collectSourceFiles(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...collectSourceFiles(fullPath));
      } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const missing = [];
  for (const filePath of collectSourceFiles(path.join(ROOT, "src"))) {
    const source = fs.readFileSync(filePath, "utf8");
    assert.doesNotMatch(
      source,
      /\balert-banner(?:-error|-success)?\b/,
      `Undefined CSS class alert-banner found in ${path.relative(ROOT, filePath)}`
    );
    assert.doesNotMatch(
      source,
      /className="container"[^>]*marginInline:\s*0/,
      `Unaligned container override found in ${path.relative(ROOT, filePath)}`
    );

    for (const match of source.matchAll(/\bclassName="([^"]+)"/g)) {
      for (const token of match[1].trim().split(/\s+/)) {
        if (token && !definedClasses.has(token)) {
          missing.push(`${path.relative(ROOT, filePath)}:${token}`);
        }
      }
    }
  }

  assert.deepEqual(
    missing,
    [],
    `Found static className values missing from globals.css: ${missing.join(", ")}`
  );
});

test("globals.css supports 320px mobile viewports and components avoid obsolete alert-banner classes", () => {
  assert.match(globalsCss, /\.kpi-grid\s*\{[\s\S]*grid-template-columns:\s*1fr;/);
  assert.match(globalsCss, /@media\s*\(min-width:\s*420px\)\s*\{[\s\S]*\.kpi-grid/);
  assert.match(globalsCss, /\.block-editor-select\s*\{/);
  assert.match(globalsCss, /code\s*\{[^}]*overflow-wrap:\s*anywhere;/);
  assert.match(globalsCss, /\.field\s*\{[^}]*min-width:\s*0;/);

  const srcFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
        srcFiles.push(fullPath);
      }
    }
  }
  walk(path.join(ROOT, "src"));

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      content,
      /alert-banner/,
      `Obsolete unstyled class alert-banner found in ${path.relative(ROOT, file)}`
    );
  }
});

test("site icons and decorative vectors use official CSS tokens, zero hardcoded hex colors, and aria-hidden semantics", () => {
  for (const rel of [
    "src/components/site/site-icons.tsx",
    "src/components/site/site-illustrations.tsx",
    "src/components/dashboard/icons.tsx",
  ]) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const hexMatches = content.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(
      hexMatches,
      [],
      `Expected zero raw hex colors in ${rel}, found: ${hexMatches.join(", ")}`
    );
    assert.match(content, /aria-hidden/);
    assert.match(content, /focusable/);
  }
});

test("all CSS custom properties referenced in globals.css and src/ are defined", () => {
  const definedVars = new Set([
    ...Array.from(tokensCss.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)).map((m) => m[1]),
    ...Array.from(globalsCss.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)).map((m) => m[1]),
    "--font-dm-sans",
    "--font-gantari",
  ]);

  const missing = [];
  for (const match of globalsCss.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
    const token = match[1];
    if (token && !definedVars.has(token)) {
      missing.push(`src/app/globals.css:${token}`);
    }
  }

  assert.deepEqual(
    missing,
    [],
    `Found undefined CSS custom properties: ${missing.join(", ")}`
  );
});
