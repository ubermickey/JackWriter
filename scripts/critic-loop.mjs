#!/usr/bin/env node
/**
 * Critic Loop — Bauhaus / Murakami / Miyazaki / Jobs UX refinement engine
 *
 * Every feature must pass all four critics before it ships.
 *
 * Modes:
 *   node scripts/critic-loop.mjs
 *     → critique current UI, loop until perfect
 *
 *   node scripts/critic-loop.mjs --feature "add dark/light toggle"
 *     → implement feature first, then critique-loop
 *
 *   node scripts/critic-loop.mjs --iterations 5
 *     → cap at N iterations
 *
 * Requirements:
 *   ANTHROPIC_API_KEY in env
 *   wordd daemon:   cargo run -p jackwriter-daemon -- --no-auth
 *   Vite dev:       pnpm --filter web dev
 */

import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

// ── Config ────────────────────────────────────────────────────────────────────
const APP_URL        = "http://localhost:5173";
const DAEMON_URL     = "http://127.0.0.1:7711";
const PASS_THRESHOLD = 8;     // every single criterion must reach this
const HMR_WAIT_MS    = 3000;  // time for Vite HMR after a change
const SCREENSHOTS_DIR = "scripts/.critic-screenshots";

// ── Parse args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const featureIdx = args.indexOf("--feature");
const featureDesc = featureIdx !== -1 ? args[featureIdx + 1] : null;
const iterIdx = args.indexOf("--iterations");
const MAX_ITER = iterIdx !== -1 ? parseInt(args[iterIdx + 1]) : 20;

// ── ANSI ──────────────────────────────────────────────────────────────────────
const R = "\x1b[0m";
const B = "\x1b[1m";
const D = "\x1b[2m";
const G = "\x1b[32m";
const Y = "\x1b[33m";
const X = "\x1b[31m";
const C = "\x1b[36m";
const M = "\x1b[35m";
const col = (n) => n >= PASS_THRESHOLD ? G : n >= 6 ? Y : X;

function bar(n, max = 10, width = 10) {
  const filled = Math.round((n / max) * width);
  return col(n) + "█".repeat(filled) + D + "░".repeat(width - filled) + R;
}

// ── API calls ─────────────────────────────────────────────────────────────────

async function screenshot(page, iter) {
  await page.goto(APP_URL, { waitUntil: "networkidle", timeout: 15000 });
  await page.waitForTimeout(700);
  const buf = await page.screenshot({ fullPage: false });
  try {
    mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    writeFileSync(join(SCREENSHOTS_DIR, `iter-${String(iter).padStart(2,"0")}.png`), buf);
  } catch {}
  return buf.toString("base64");
}

async function critique(imageBase64) {
  // Routed through the daemon — daemon strips CLAUDECODE env var so nested session works
  const res = await fetch(`${DAEMON_URL}/api/v1/critique`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_base64: imageBase64 }),
  });
  if (!res.ok) throw new Error(`critique endpoint ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  if (!data.ok) throw new Error(`critique failed: ${data.error}`);
  return data.result;
}

async function implement(description) {
  const res = await fetch(`${DAEMON_URL}/api/v1/implement`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description }),
  });
  return res.json();
}

// ── Display ───────────────────────────────────────────────────────────────────

const CRITIC_COLORS = { murakami: M, miyazaki: G, jobs: C, bauhaus: Y };

function printScores(result, iter) {
  const line = "─".repeat(60);
  console.log(`\n${B}${line}${R}`);
  console.log(`${B}  Iteration ${iter}  |  Pass threshold: ${PASS_THRESHOLD}/10 per criterion${R}`);
  console.log(`${B}${line}${R}`);

  let allPass = true;
  const critics = ["murakami", "miyazaki", "jobs", "bauhaus"];

  for (const critic of critics) {
    const d = result[critic];
    const cc = CRITIC_COLORS[critic];
    const scores = Object.entries(d).filter(([k]) => !["verdict","fix"].includes(k));
    const min = Math.min(...scores.map(([,v]) => v));
    const avg = (scores.reduce((a,[,v]) => a+v,0) / scores.length).toFixed(1);
    const pass = min >= PASS_THRESHOLD;
    if (!pass) allPass = false;

    console.log(`\n  ${B}${cc}${critic.toUpperCase()}${R}  ${pass ? G+"✓ PASS"+R : X+"✗ FAIL"+R}  avg ${col(Number(avg))}${avg}${R}`);

    for (const [k, v] of scores) {
      const b = bar(v);
      const label = k.padEnd(16);
      console.log(`    ${D}${label}${R} ${b} ${col(v)}${String(v).padStart(2)}${R}`);
    }

    console.log(`    ${D}"${d.verdict}"${R}`);
    if (!pass) console.log(`    ${col(min)}→ ${d.fix}${R}`);
  }

  const w = result.weakest;
  console.log(`\n  ${B}Weakest point:${R} ${CRITIC_COLORS[w.critic] ?? ""}${w.critic}${R} · ${w.criterion} (${col(w.score)}${w.score}${R})`);
  console.log(`  ${D}Fix: ${w.fix}${R}\n`);

  return allPass;
}

function printSummary(scores) {
  if (!scores.length) return;
  console.log(`\n${B}  Progress across ${scores.length} iteration${scores.length===1?"":"s"}:${R}`);
  const critics = ["murakami","miyazaki","jobs","bauhaus"];
  for (const critic of critics) {
    const cc = CRITIC_COLORS[critic];
    const track = scores.map(s => {
      const d = s[critic];
      const vals = Object.values(d).filter(v => typeof v === "number");
      const min = Math.min(...vals);
      return col(min) + (min >= PASS_THRESHOLD ? "●" : "○") + R;
    }).join(" ");
    console.log(`    ${cc}${critic.padEnd(10)}${R} ${track}`);
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  try {
    const h = await (await fetch(`${DAEMON_URL}/api/v1/health`)).json();
    console.log(`  ${G}✓${R} ${D}wordd v${h.version} — uptime ${h.uptime_seconds}s${R}`);
  } catch {
    console.error(`\n${X}  ✗ wordd daemon unreachable at ${DAEMON_URL}${R}`);
    console.error(`  ${D}Run: cargo run -p jackwriter-daemon -- --no-auth${R}\n`);
    process.exit(1);
  }

  console.log(`\n${B}  ✦ Critic Loop${R}  ${D}Murakami · Miyazaki · Jobs · Bauhaus${R}`);
  if (featureDesc) console.log(`  ${D}Feature: "${featureDesc}"${R}`);
  console.log(`  ${D}Pass: every criterion ≥ ${PASS_THRESHOLD}/10  |  Max iterations: ${MAX_ITER}${R}\n`);

  // Step 0: implement the feature first if requested
  if (featureDesc) {
    console.log(`${D}  Implementing feature...${R}`);
    const r = await implement(featureDesc);
    if (r.ok) {
      console.log(`  ${G}✓${R} ${D}${r.summary} (${r.filesChanged} file${r.filesChanged!==1?"s":""} changed)${R}`);
      process.stdout.write(`${D}  Waiting for HMR...${R}`);
      await new Promise(r => setTimeout(r, HMR_WAIT_MS));
      process.stdout.write("\r" + " ".repeat(30) + "\r");
    } else {
      console.error(`  ${X}✗ implement failed: ${r.error}${R}`);
    }
  }

  const browser = await chromium.launch({ headless: true });
  const page    = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const history = [];

  try {
    for (let i = 1; i <= MAX_ITER; i++) {
      process.stdout.write(`\r${D}  [${i}/${MAX_ITER}] Taking screenshot...${R}          `);
      const img = await screenshot(page, i);
      process.stdout.write(`\r${D}  [${i}/${MAX_ITER}] Critiquing...${R}                `);

      let result;
      try {
        result = await critique(img);
        process.stdout.write("\r" + " ".repeat(50) + "\r");
      } catch (e) {
        console.error(`\n${X}  ✗ Parse error (retrying): ${e.message}${R}`);
        await new Promise(r => setTimeout(r, 2000));
        continue;
      }

      history.push(result);
      const allPass = printScores(result, i);

      if (allPass || result.pass) {
        printSummary(history);
        console.log(`${B}${G}  やった！ All four critics satisfied in ${i} iteration${i===1?"":"s"}.${R}\n`);
        break;
      }

      if (i === MAX_ITER) {
        printSummary(history);
        console.log(`\n${Y}  Max iterations reached. Screenshots saved to ${SCREENSHOTS_DIR}/${R}\n`);
        break;
      }

      process.stdout.write(`${D}  Applying fix...${R}`);
      const fix = await implement(result.weakest.fix);
      process.stdout.write("\r" + " ".repeat(30) + "\r");

      if (fix.ok) {
        console.log(`  ${G}✓${R} ${D}${fix.summary} (${fix.filesChanged} file${fix.filesChanged!==1?"s":""})${R}`);
      } else {
        console.log(`  ${X}✗${R} ${D}${fix.error?.slice(0, 100)}${R}`);
      }

      process.stdout.write(`${D}  HMR reload...${R}`);
      await page.waitForTimeout(HMR_WAIT_MS);
      process.stdout.write("\r" + " ".repeat(20) + "\r");
    }
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(`${X}✗ ${e.message}${R}`); process.exit(1); });
