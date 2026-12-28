/**
 * Server-render smoke test.
 *
 * Renders every routed page through `react-dom/server` inside the real
 * providers. No backend or database is needed: effects do not run during SSR,
 * so each page renders its initial (loading / empty) state.
 *
 * This catches the class of defect that a production build cannot see —
 * undefined identifiers, invalid hook calls, provider misuse, crashes inside
 * render — across all ~75 pages at once.
 *
 * Usage: npm run smoke        (exit code 1 if any page fails)
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/* --------------------------- collect page modules --------------------------- */
const pages = [];
const walk = (directory) => {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (entry.endsWith(".jsx")) pages.push(full);
  }
};
walk(join(root, "src/Pages"));
pages.sort();

const toImportPath = (file) => file.replace(/\\/g, "/");
const relativePages = pages.map((page) => ({
  id: relative(join(root, "src"), page).replace(/\\/g, "/"),
  spec: toImportPath(page),
}));
const src = (name) => toImportPath(join(root, "src", name));

/* ------------------------------ generate entry ------------------------------ */
const entry = `
import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes, Outlet } from "react-router-dom";
import { ToastProvider } from "${src("context/ToastContext.jsx")}";
import { ConfirmProvider } from "${src("context/ConfirmContext.jsx")}";
import { SidebarProvider } from "${src("context/SidebarContext.jsx")}";
import { ThemeProvider } from "${src("context/ThemeContext.jsx")}";

${relativePages
  .map((page, index) => `import * as Page${index} from "${page.spec}";`)
  .join("\n")}

const pages = [
${relativePages
  .map(
    (page, index) =>
      `  { name: ${JSON.stringify(page.id)}, resolve: () => Page${index}.default }`,
  )
  .join(",\n")}
];

// Some panel dashboards read the parent layout's outlet context
// (Dashboard.jsx renders Outlet with a context object).
const OutletShell = ({ children }) => (
  <Routes>
    <Route
      path="/"
      element={<Outlet context={{ username: "Smoke Test", role: "Admin" }} />}
    >
      <Route index element={children} />
    </Route>
  </Routes>
);

const shells = [
  (children) => <MemoryRouter>{children}</MemoryRouter>,
  (children) => (
    <MemoryRouter>
      <OutletShell>{children}</OutletShell>
    </MemoryRouter>
  ),
  (children) => (
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <SidebarProvider>{children}</SidebarProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  ),
];

const results = [];
for (const page of pages) {
  let Component;
  try {
    Component = page.resolve();
  } catch (error) {
    results.push({ name: page.name, ok: false, error: "import: " + error.message });
    continue;
  }

  if (!Component) {
    results.push({ name: page.name, ok: false, error: "no default export" });
    continue;
  }

  let rendered = false;
  let lastError = null;
  for (const shell of shells) {
    try {
      const html = renderToString(shell(<Component />));
      if (typeof html === "string" && html.length > 0) {
        results.push({ name: page.name, ok: true, bytes: html.length });
        rendered = true;
        break;
      }
      lastError = "empty output";
    } catch (error) {
      lastError = error.message.split("\\n")[0];
    }
  }

  if (!rendered) results.push({ name: page.name, ok: false, error: lastError });
}

globalThis.__SMOKE_RESULTS__ = results;
`;

// The bundle stays inside the project so that Node resolves `react` and the
// other externals from `frontend/node_modules`.
const workdir = mkdtempSync(join(root, "node_modules", ".smoke-"));
const entryPath = join(workdir, "entry.jsx");
writeFileSync(entryPath, entry);

/* --------------------------------- bundle --------------------------------- */
const outfile = join(workdir, "bundle.mjs");
await build({
  entryPoints: [entryPath],
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  jsx: "automatic",
  absWorkingDir: root,
  loader: { ".css": "empty" },
  alias: {
    html2canvas: join(root, "scripts/stubs/dom-only.mjs"),
    jspdf: join(root, "scripts/stubs/dom-only.mjs"),
  },
  // Vite replaces `import.meta.env` at build time; give esbuild the same
  // replacement so modules read an empty environment instead of throwing.
  define: {
    "import.meta.env.VITE_API_BASE_URL": '""',
    "import.meta.env.MODE": '"test"',
    "import.meta.env.PROD": "false",
    "import.meta.env.DEV": "true",
  },
  external: ["react", "react-dom", "react-dom/server", "react-router-dom", "axios", "lucide-react", "framer-motion", "react-hook-form", "jwt-decode"],
  logLevel: "error",
});

/* -------------------------------- run it ---------------------------------- */
// Minimal browser globals used during render (theme detection, storage reads).
globalThis.window = globalThis.window || {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { pathname: "/", origin: "http://localhost" },
  addEventListener() {},
  removeEventListener() {},
};
const memoryStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
};
globalThis.localStorage = globalThis.localStorage || memoryStorage();
globalThis.sessionStorage = globalThis.sessionStorage || memoryStorage();
globalThis.window.localStorage = globalThis.localStorage;
globalThis.window.sessionStorage = globalThis.sessionStorage;
globalThis.document = globalThis.document || { documentElement: { classList: { add() {}, remove() {} } } };

await import(pathToFileURL(outfile).href);

rmSync(workdir, { recursive: true, force: true });

const results = globalThis.__SMOKE_RESULTS__ || [];
const failed = results.filter((result) => !result.ok);

console.log(`rendered ${results.length - failed.length}/${results.length} page modules`);
if (failed.length) {
  console.log("\nFailures:");
  failed.forEach((failure) => console.log(`  ✗ ${failure.name} — ${failure.error}`));
  process.exit(1);
}
console.log("\nOK — every page module rendered without throwing.");
