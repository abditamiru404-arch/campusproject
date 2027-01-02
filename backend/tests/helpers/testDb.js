/**
 * Each test file runs against its own clean MySQL test database. This helper
 * creates the 3NF schema and sample data needed by phase 1–3 service tests.
 */
import { sequelize } from "../../src/config/db.js";
import { seedPhase1 } from "../../src/database/seedPhase1.js";

let prepared = null;

export const ensureSeededDb = async () => {
  if (!prepared) {
    prepared = (async () => {
      await sequelize.authenticate();
      return seedPhase1(); // sync() + demo data
    })();
  }
  return prepared;
};
