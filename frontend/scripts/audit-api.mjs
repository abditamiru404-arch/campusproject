#!/usr/bin/env node
/**
 * Frontend ↔ backend API contract audit.
 *
 * Every request the SPA makes must resolve to a route the Express app actually
 * mounts. A typo, a stale path or a wrong HTTP method produces a 404/405 that
 * looks like a backend outage to the user, and no build step catches it.
 *
 * The script reads, from the repository:
 *   · `frontend/src/**` — `api.<method>("<path>")` calls (template literals are
 *     normalised: `${x}` becomes a path parameter);
 *   · `backend/app.js`  — which router is mounted under which prefix;
 *   · `backend/src/routes/*.js` — the routes each router declares.
 *
 * It then reports frontend calls with no matching backend route (hard failure)
 * and backend routes nobody calls (informational).
 *
 * Usage: node scripts/audit-api.mjs   (exit 1 on any unresolved frontend call)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const frontendRoot = resolve(here, "..");
const repoRoot = resolve(frontendRoot, "..");
const backendRoot = join(repoRoot, "backend");

const normalizeSegment = (segment) =>
  segment.startsWith(":") || segment.startsWith("*") ? ":param" : segment.replace(/\/$/, "");

const toSegments = (pathname) => {
  const clean = pathname.split("?")[0].split("#")[0];
  return clean.split("/").filter(Boolean).map(normalizeSegment);
};

/**
 * A call placeholder (`${id}`, `${cond ? "a" : "b"}`) cannot be resolved
 * statically, so it matches any route segment. Fixed segments must still match
 * exactly — that is what catches typos.
 */
const matches = (routeSegments, callSegments) =>
  routeSegments.length === callSegments.length &&
  routeSegments.every((segment, index) => segment === callSegments[index] || callSegments[index] === ":param");

/* ------------------------------ backend routes ------------------------------ */

let appSource = "";
try {
  appSource = readFileSync(join(backendRoot, "app.js"), "utf8");
} catch {
  console.error("backend/app.js not found — run this audit inside the monorepo.");
  process.exit(1);
}

// import xRoutes from "./src/routes/xRoutes.js"
const routerImports = new Map(
  [...appSource.matchAll(/import\s+(\w+)\s+from\s+"\.\/src\/routes\/([\w.-]+)"/g)].map(
    ([, variable, file]) => [variable, file],
  ),
);

// app.use("/prefix", [middleware, …] xRoutes)
const mounted = [];
for (const line of appSource.split("\n")) {
  const call = line.match(/app\.use\(\s*["']([^"']+)["']\s*,(.+)\)\s*;?\s*$/);
  if (!call) continue;
  const [, prefix, rest] = call;
  const variable = rest
    .split(",")
    .map((part) => part.trim())
    .filter((part) => routerImports.has(part))
    .pop();
  if (variable) mounted.push({ prefix, file: routerImports.get(variable) });
}

const backendRoutes = [];
for (const { prefix, file } of mounted) {
  let source;
  try {
    source = readFileSync(join(backendRoot, "src", "routes", file), "utf8");
  } catch {
    continue; // router file imports something else
  }
  for (const [, method, path] of source.matchAll(
    /router\.(get|post|put|patch|delete)\(\s*["']([^"']*)["']/g,
  )) {
    const full = `${prefix}${path === "/" ? "" : path}` || "/";
    backendRoutes.push({ method: method.toUpperCase(), path: full, segments: toSegments(full), file });
  }
}
mounted
  .filter(({ file }) => !backendRoutes.some((route) => route.file === file))
  .forEach(({ file }) => backendRoutes.push({ method: "USE", path: "(router middleware)", segments: [], file }));

/* ------------------------------ frontend calls ------------------------------ */

const sourceFiles = [];
const walk = (directory) => {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(jsx?|mjs)$/.test(entry)) sourceFiles.push(full);
  }
};
walk(join(frontendRoot, "src"));

const calls = [];
for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  const pattern = /api\.(get|post|put|patch|delete)\(\s*[`"']([^`"']+)[`"']/g;
  for (const [, method, rawPath] of source.matchAll(pattern)) {
    // Replace every `${…}` placeholder, including nested braces in ternaries.
    let path = rawPath;
    for (let guard = 0; guard < 20; guard += 1) {
      const next = path.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/, ":param");
      if (next === path) break;
      path = next;
    }
    if (path.includes("${")) path = path.slice(0, path.indexOf("${")) + ":param";
    if (!path.startsWith("/")) continue; // relative/derived URLs are out of scope
    calls.push({
      method: method.toUpperCase(),
      path,
      segments: toSegments(path),
      file: relative(frontendRoot, file).replace(/\\/g, "/"),
      line: source.slice(0, source.indexOf(rawPath)).split("\n").length,
    });
  }
}

/* --------------------------------- report ---------------------------------- */

const failures = [];
for (const call of calls) {
  const samePathMethod = backendRoutes.filter(
    (route) => route.method === call.method && matches(route.segments, call.segments),
  );
  if (samePathMethod.length > 0) continue;

  const samePathOtherMethod = backendRoutes.filter((route) => matches(route.segments, call.segments));
  failures.push(
    samePathOtherMethod.length > 0
      ? `${call.method} ${call.path} — path exists but method is ${samePathOtherMethod
          .map((route) => route.method)
          .join("/")} (${call.file})`
      : `${call.method} ${call.path} — no matching backend route (${call.file}:${call.line})`,
  );
}

const calledSegments = calls.map((call) => `${call.method} ${call.segments.join("/")}`);
const uncalled = backendRoutes.filter((route) => {
  if (route.method === "USE" || route.segments.length === 0) return false;
  return !calls.some(
    (call) => call.method === route.method && matches(route.segments, call.segments),
  );
});

console.log(
  `audited ${calls.length} frontend calls against ${backendRoutes.length} backend routes ` +
    `(${mounted.length} mounted routers)`,
);

if (uncalled.length) {
  console.log(`\nBackend routes with no frontend caller (${uncalled.length}, informational):`);
  uncalled.slice(0, 40).forEach((route) => console.log(`  · ${route.method} ${route.path}`));
  if (uncalled.length > 40) console.log(`  … ${uncalled.length - 40} more`);
}

if (failures.length) {
  console.log(`\nFailures (${failures.length}):`);
  [...new Set(failures)].forEach((failure) => console.log(`  ✗ ${failure}`));
  process.exit(1);
}

console.log("\nOK — every frontend API call resolves to a mounted backend route and method.");
