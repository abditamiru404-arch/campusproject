/**
 * "Every actor can actually get in" — route/landing checks.
 *
 * The dev seed (`backend/src/database/initDevDb.js`) creates one account per
 * actor; this script proves the *app* has somewhere for each of them to land.
 * It is deliberately dependency-free and reads the real sources:
 *
 *   1. `getDashboardPath()` — the frontend landing page per role;
 *   2. `src/App.jsx`       — the router must actually declare that path;
 *   3. `roleMatches()`     — the guard used by `ProtectedRoute` must accept the
 *                            role for the panel it lands on (this is where
 *                            `central_registrar` used to be rejected);
 *   4. `roleRedirectMap`   — the API's `redirectTo` must not send an actor to a
 *                            page that does not exist (this is where
 *                            `FinanceOfficer` used to fall through to the
 *                            student dashboard).
 *
 * Usage: npm run test:actors
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { getDashboardPath, roleMatches, isAdminRole } = await import("../src/utils/roles.js");

/* Sidebar navigation is bundled with esbuild because it imports `.js` files
 * without extensions, which Node's ESM loader does not resolve. */
const workdir = mkdtempSync(join(root, "node_modules", ".cache", "actors-"));
const bundleModule = async (entry, name) => {
  const outfile = join(workdir, name);
  await build({
    entryPoints: [join(root, entry)],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    absWorkingDir: root,
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
};

globalThis.localStorage = globalThis.localStorage || {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
const { getSidebarNavigation } = await bundleModule("src/config/sidebarNavigation.js", "nav.mjs");
rmSync(workdir, { recursive: true, force: true });

const appSource = readFileSync(join(root, "src", "App.jsx"), "utf8");
const authSource = readFileSync(
  join(root, "..", "backend", "src", "controllers", "authControllers.js"),
  "utf8",
);

/** Roles exactly as they are stored in `roles.role_name` by the dev seed. */
const ACTORS = [
  {
    username: "admin",
    role: "Admin",
    panelGuard: ["Admin"],
    backendRedirect: "/admin/Dashboard",
  },
  {
    username: "centralregistrar",
    role: "central_registrar",
    panelGuard: ["Registrar"],
    backendRedirect: "/registrar/dashboard/central",
  },
  {
    username: "collegeregistrar",
    role: "college_registrar",
    panelGuard: ["Registrar"],
    backendRedirect: "/registrar/dashboard/college",
  },
  {
    username: "departmenthead",
    role: "DepartmentHead",
    panelGuard: ["DepartmentHead", "department_head", "Faculty"],
    backendRedirect: "/department-head/dashboard",
  },
  {
    username: "faculty",
    role: "Faculty",
    panelGuard: ["Faculty"],
    backendRedirect: "/faculty/dashboard",
  },
  {
    username: "student",
    role: "Student",
    panelGuard: ["Student"],
    backendRedirect: "/student/dashboard",
  },
  {
    username: "finance",
    role: "FinanceOfficer",
    panelGuard: ["FinanceOfficer", "Finance", "finance_officer"],
    backendRedirect: "/finance/dashboard",
  },
];

const declares = (routerPath) =>
  appSource.includes(`path: "${routerPath}"`) || appSource.includes(`path="${routerPath}"`);

/** Source of the route object that declares `path: "<p>"` (brace-matched). */
const routeBlock = (routerPath) => {
  const idx = appSource.indexOf(`path: "${routerPath}"`);
  if (idx === -1) return "";
  const start = appSource.lastIndexOf("{", idx);
  let depth = 0;
  for (let i = start; i < appSource.length; i += 1) {
    if (appSource[i] === "{") depth += 1;
    else if (appSource[i] === "}") {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  return "";
};

/**
 * A router path counts as declared when App.jsx names it, or when its parent
 * route block declares the child segment. Checking the *parent's own block*
 * matters: `path: "CostSharingDashboard"` exists under the registrar panel, so a
 * looser check accepted the finance link `/finance/dashboard/CostSharingDashboard`
 * even though that panel has no such child.
 */
const routerDeclares = (urlPath) => {
  const clean = urlPath.replace(/^\//, "").split("?")[0];
  if (declares(clean)) return true;
  const segments = clean.split("/");
  const leaf = segments.pop();
  const parent = segments.join("/");
  if (!parent) return false;
  const block = routeBlock(parent);
  const escaped = leaf.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Boolean(block) && new RegExp(`path:\\s*"${escaped}"`).test(block);
};

const redirectMap = (() => {
  const start = authSource.indexOf("roleRedirectMap = {");
  assert.notEqual(start, -1, "roleRedirectMap not found in authControllers.js");
  const body = authSource.slice(start, authSource.indexOf("};", start));
  const map = {};
  for (const match of body.matchAll(/(\w+):\s*"([^"]+)"/g)) map[match[1]] = match[2];
  return map;
})();

const results = [];
const check = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
};

for (const actor of ACTORS) {
  check(`${actor.role}: lands on a declared route`, () => {
    const landing = getDashboardPath(actor.role);
    assert.notEqual(landing, "/LoginPage", `${actor.role} has no dashboard (would loop on login)`);
    assert.ok(routerDeclares(landing), `${landing} is not declared in App.jsx`);
  });

  check(`${actor.role}: the panel guard accepts the role`, () => {
    assert.ok(
      roleMatches(actor.role, actor.panelGuard),
      `roleMatches("${actor.role}", ${JSON.stringify(actor.panelGuard)}) is false — ProtectedRoute would send this actor to /unauthorized`,
    );
  });

  check(`${actor.role}: the API redirectTo exists in the router`, () => {
    assert.ok(
      redirectMap[actor.role],
      `roleRedirectMap has no entry for "${actor.role}" — login would fall back to the student dashboard`,
    );
    assert.equal(redirectMap[actor.role], actor.backendRedirect);
    assert.ok(routerDeclares(actor.backendRedirect), `${actor.backendRedirect} is not declared in App.jsx`);
  });
}

for (const actor of ACTORS) {
  check(`${actor.role}: every sidebar link resolves to a route`, () => {
    const dashboardPath = getDashboardPath(actor.role);
    const navigation = getSidebarNavigation(actor.role, dashboardPath);
    const links = navigation.flatMap((group) => group.items.map((navItem) => navItem.to));
    assert.ok(links.length > 0, `${actor.role} has an empty sidebar`);
    const dead = links.filter((link) => !routerDeclares(link));
    assert.deepEqual(dead, [], `${actor.role}: dead sidebar links → ${dead.join(", ")}`);
  });
}

check("a student is not accepted by the finance panel guard", () => {
  assert.equal(roleMatches("Student", ["FinanceOfficer", "Finance", "finance_officer"]), false);
});

check("a finance officer is not accepted by the student panel guard", () => {
  assert.equal(roleMatches("FinanceOfficer", ["Student"]), false);
});

check("all three registrar scopes share the registrar panel", () => {
  ["Registrar", "central_registrar", "college_registrar"].forEach((role) => {
    assert.equal(roleMatches(role, "Registrar"), true, role);
    assert.equal(roleMatches(role, "Admin"), false, role);
  });
});

check("only Admin actors receive system-administration controls", () => {
  for (const actor of ACTORS) {
    assert.equal(isAdminRole(actor.role), actor.role === "Admin", actor.role);
  }

  for (const role of ["central_registrar", "college_registrar"]) {
    const dashboardPath = getDashboardPath(role);
    const links = getSidebarNavigation(role, dashboardPath)
      .flatMap((group) => group.items.map((navItem) => navItem.to));
    assert.ok(!links.includes(`${dashboardPath}/ManageSectionsAdmin`), `${role} must not see admin-only section management`);
  }
});

check("every seeded actor maps back to its own panel (no cross-over)", () => {
  assert.equal(getDashboardPath("DepartmentHead"), "/department-head/dashboard");
  assert.equal(getDashboardPath("FinanceOfficer"), "/finance/dashboard");
  assert.equal(getDashboardPath("Student"), "/student/dashboard");
});

check("cost-sharing agreement management links are shown only to manager actors", () => {
  const managerRoles = new Set([
    "Admin",
    "central_registrar",
    "college_registrar",
    "FinanceOfficer",
  ]);

  for (const actor of ACTORS) {
    const dashboardPath = getDashboardPath(actor.role);
    const links = getSidebarNavigation(actor.role, dashboardPath)
      .flatMap((group) => group.items.map((navItem) => navItem.to));
    const managerLinks = links.filter((link) =>
      /CostSharing(?:Dashboard|Agreements|Clearance)/.test(link),
    );

    if (managerRoles.has(actor.role)) {
      assert.ok(managerLinks.length > 0, `${actor.role} should see manager cost-sharing links`);
      assert.ok(
        managerLinks.some((link) => link.endsWith("/CostSharingAgreements")),
        `${actor.role} needs the agreements route to reach the create/edit form`,
      );
    } else {
      assert.deepEqual(managerLinks, [], `${actor.role} must not see manager agreement flows`);
    }

    if (actor.role === "Student") {
      assert.ok(
        links.some((link) => link.endsWith("/CostSharingStudentSummary")),
        "students should see their own cost-sharing summary",
      );
    }
  }

  // Create/edit forms are registered under Admin, Registrar and Finance panels;
  // there is no corresponding route under student, faculty or department-head.
  assert.equal((appSource.match(/path: "CostSharingAgreements\/new"/g) || []).length, 3);
  assert.equal((appSource.match(/path: "CostSharingAgreements\/:agreementId\/edit"/g) || []).length, 3);
});

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  ok  ${result.name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${result.name}`);
    console.error(`       ${result.error?.message}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} actor routing checks passed`);
if (failed) process.exit(1);
