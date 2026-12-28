/**
 * Public self-registration policy.
 *
 * Pure module with no model/DB imports so it can be unit-tested in isolation
 * (the controller layer imports the models, which require a database driver).
 */

/**
 * Roles a person may self-register for without an administrator. Everything
 * else (Admin, any Registrar variant, DepartmentHead, Finance, …) is privileged
 * and must be created by an administrator.
 */
export const SELF_SERVICE_ROLES = new Set(["student", "faculty"]);

/**
 * Case-insensitive check used by the public registration guard. The codebase
 * uses both "Admin" and "admin" spellings across seeders, controllers and
 * redirects, so the comparison must not be case-sensitive — otherwise a
 * privileged role submitted in the "wrong" case would slip past the guard.
 */
export const isSelfServiceRole = (roleName) =>
  SELF_SERVICE_ROLES.has(String(roleName || "").trim().toLowerCase());
