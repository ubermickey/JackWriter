#!/usr/bin/env node
/**
 * Reads tokens.json and generates:
 *   dist/tokens.css  — CSS custom properties (light + dark)
 *   dist/tokens.rs   — Rust constants for TUI theming
 */
const fs = require("fs");
const path = require("path");

const tokens = JSON.parse(
  fs.readFileSync(path.join(__dirname, "tokens.json"), "utf-8")
);

const dist = path.join(__dirname, "dist");
fs.mkdirSync(dist, { recursive: true });

// ── CSS generation ───────────────────────────────────────────────
function flattenColors(obj, prefix, mode) {
  const lines = [];
  for (const [key, val] of Object.entries(obj)) {
    const name = prefix ? `${prefix}-${key}` : key;
    if (val && typeof val === "object" && (val.light || val.dark)) {
      lines.push(`  --jw-color-${name}: ${val[mode]};`);
    } else if (val && typeof val === "object") {
      lines.push(...flattenColors(val, name, mode));
    }
  }
  return lines;
}

function flattenScalars(obj, prefix, unit = "px") {
  const lines = [];
  for (const [key, val] of Object.entries(obj)) {
    const name = prefix ? `${prefix}-${key}` : key;
    if (typeof val === "number") {
      lines.push(`  --jw-${name}: ${val}${unit};`);
    } else if (typeof val === "object") {
      lines.push(...flattenScalars(val, name, unit));
    }
  }
  return lines;
}

const lightColors = flattenColors(tokens.color, "", "light");
const darkColors = flattenColors(tokens.color, "", "dark");
const spacing = flattenScalars(tokens.spacing, "spacing");
const fontSize = flattenScalars(tokens.typography.fontSize, "font-size");
const layout = flattenScalars(tokens.layout, "layout");

const css = `/* Auto-generated from tokens.json — do not edit manually */
:root {
${lightColors.join("\n")}
${spacing.join("\n")}
${fontSize.join("\n")}
${layout.join("\n")}
  --jw-font-editor: ${tokens.typography.fontFamily.editor};
  --jw-font-ui: ${tokens.typography.fontFamily.ui};
  --jw-line-height-tight: ${tokens.typography.lineHeight.tight};
  --jw-line-height-normal: ${tokens.typography.lineHeight.normal};
  --jw-line-height-relaxed: ${tokens.typography.lineHeight.relaxed};
}

@media (prefers-color-scheme: dark) {
  :root {
${darkColors.join("\n")}
  }
}

[data-theme="dark"] {
${darkColors.join("\n")}
}
`;

fs.writeFileSync(path.join(dist, "tokens.css"), css);
console.log("✓ dist/tokens.css");

// ── Rust generation ──────────────────────────────────────────────
function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rustColorConsts(obj, prefix) {
  const lines = [];
  for (const [key, val] of Object.entries(obj)) {
    const name = prefix ? `${prefix}_${key}` : key;
    if (val && typeof val === "object" && val.dark) {
      const { r, g, b } = hexToRgb(val.dark);
      lines.push(
        `pub const ${name.toUpperCase()}: Color = Color::Rgb(${r}, ${g}, ${b});`
      );
    } else if (val && typeof val === "object") {
      lines.push(...rustColorConsts(val, name));
    }
  }
  return lines;
}

const rustColors = rustColorConsts(tokens.color, "");

const rs = `// Auto-generated from tokens.json — do not edit manually
#![allow(dead_code)]
use ratatui::style::Color;

${rustColors.join("\n")}
`;

fs.writeFileSync(path.join(dist, "tokens.rs"), rs);
console.log("✓ dist/tokens.rs");
