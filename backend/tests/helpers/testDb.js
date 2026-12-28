/**
 * Test database bootstrap.
 *
 * The phase 1–3 service tests read the 3NF model tree (`src/models`) and expect
 * the demo dataset that `src/database/seedPhase1.js` creates. On MySQL that data
 * is assumed to exist already; on a throwaway SQLite database it has to be
 * created first.
 *
 * `ensureSeededDb()` is a no-op for any non-SQLite dialect and is idempotent, so
 * it is safe to call at the top of a test file.
 *
 * NOTE ON `:memory:` — do not use it for this suite. Sequelize opens a separate
 * SQLite connection for transactions, and an in-memory database is per
 * connection, so a transactional lookup (`enrollStudentInSection`, …) sees an
 * empty schema. `npm run test:sqlite` points DB_STORAGE at a file under
 * `tests/.tmp/` for exactly that reason.
 */
import { sequelize, dbInfo } from "../../src/config/db.js";
import { seedPhase1 } from "../../src/database/seedPhase1.js";

let prepared = null;

export const ensureSeededDb = async () => {
  if (!dbInfo.isSqlite) return null;
  if (!prepared) {
    prepared = (async () => {
      await sequelize.authenticate();
      if (process.env.DB_SQLITE_RESET === "1") {
        await sequelize.sync({ force: true });
      }
      return seedPhase1(); // sync() + demo data
    })();
  }
  return prepared;
};
