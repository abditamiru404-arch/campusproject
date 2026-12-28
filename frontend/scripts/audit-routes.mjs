#!/usr/bin/env node
/**
 * Route / navigation consistency audit.
 *
 * Runs without a browser, a database or the backend, so it can be used in CI
 * and by anyone reviewing the frontend. It checks the things that are easy to
 * break by hand in a 70-route `createBrowserRouter` config:
 *
 *   1. every `lazy(() => import(...))` target exists on disk
 *   2. no two sibling routes declare the same `path`
 *   3. every sidebar navigation link resolves to a declared route
 *   4. every page module under `src/Pages/**` is reachable from `App.jsx`
 *
 * Usage: node scripts/audit-routes.mjs   (exits non-zero on a hard failure)
 */
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appPath = join(root, "src/App.jsx");
const appSource = readFileSync(appPath, "utf8");

const failures = [];
const warnings = [];

/* ---------------------------------- 1 ---------------------------------- */
const lazyImports = [...appSource.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
for (const specifier of lazyImports) {
  const resolved = resolve(dirname(appPath), specifier);
  const candidates = [resolved, `${resolved}.jsx`, `${resolved}.js`, join(resolved, "index.jsx")];
  if (!candidates.some((candidate) => existsSync(candidate) && statSync(candidate).isFile())) {
    failures.push(`missing module: ${specifier}`);
  }
}

/* ---------------------------------- 2 ---------------------------------- */
// Sibling detection: track the brace depth of `children: [` blocks so that the
// same path under two different panels is not reported as a duplicate.
const lines = appSource.split("\n");
const stack = [];
const seen = new Map();
lines.forEach((line, index) => {
  const opensChildren = /children:\s*\[/.test(line);
  const pathMatch = line.match(/^\s*path:\s*["']([^"']*)["']/);
  if (pathMatch) {
    const key = `${stack.join("/")}#${pathMatch[1]}`;
    if (seen.has(key)) {
      failures.push(`duplicate route "${pathMatch[1]}" (lines ${seen.get(key)} and ${index + 1})`);
    } else {
      seen.set(key, index + 1);
    }
  }
  if (opensChildren) stack.push(`block${index}`);
  const closes = (line.match(/\]\s*/g) || []).length;
  if (!opensChildren && closes && line.trim() === "],") stack.pop();
});

/* ---------------------------------- 3 ---------------------------------- */
const navPath = join(root, "src/config/sidebarNavigation.js");
const allRoutePaths = new Set(
  [...appSource.matchAll(/path:\s*["']([^"']*)["']/g)].map((m) => m[1]),
);

if (existsSync(navPath)) {
  const navSource = readFileSync(navPath, "utf8");
  const links = [...navSource.matchAll(/`\$\{dashboardPath\}([^`]*)`/g)].map((m) => m[1]);
  for (const link of links) {
    // `?tab=…` links target the panel dashboard itself (query-string tabs),
    // so there is no path segment to resolve.
    const segment = link.startsWith("?") ? "" : link.replace(/^\//, "").split("/")[0];
    if (segment && !allRoutePaths.has(segment)) {
      failures.push(`sidebar link "${segment}" has no matching route in App.jsx`);
    }
  }
}

/* ---------------------------------- 4 ---------------------------------- */
const pageFiles = [];
const walk = (directory) => {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.jsx$/.test(entry)) pageFiles.push(full);
  }
};
walk(join(root, "src/Pages"));

// A page can also be reachable indirectly (a wrapper component renders it), so
// treat "imported by any other source file" as reachable too.
const allSource = [];
const walkSource = (directory) => {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) walkSource(full);
    else if (/\.(jsx|js)$/.test(entry)) allSource.push(readFileSync(full, "utf8"));
  }
};
walkSource(join(root, "src"));
const sourceBlob = allSource.join("\n");

for (const page of pageFiles) {
  const name = relative(join(root, "src/Pages"), page).replace(/\.jsx$/, "");
  const base = name.split("/").pop();
  if (!appSource.includes(`./Pages/${name}`) && !sourceBlob.includes(`./${base}"`)) {
    warnings.push(`page not routed: src/Pages/${name}.jsx`);
  }
}

/* -------------------------------- report -------------------------------- */
const totalRoutes = allRoutePaths.size;
console.log(`audited ${totalRoutes} route paths, ${lazyImports.length} lazy imports, ${pageFiles.length} page files`);

if (warnings.length) {
  console.log("\nWarnings:");
  warnings.forEach((warning) => console.log(`  • ${warning}`));
}

if (failures.length) {
  console.log("\nFailures:");
  failures.forEach((failure) => console.log(`  ✗ ${failure}`));
  process.exit(1);
}

console.log("\nOK — no broken imports, duplicate paths or dead sidebar links.");
