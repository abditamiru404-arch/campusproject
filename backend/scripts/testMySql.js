import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(backendDir, ".env") });

const { sequelize } = await import("../src/config/db.js");
const quoteDatabase = (name) => `\`${name}\``;
const runId = `${process.pid}_${randomBytes(5).toString("hex")}`;
const testFiles = readdirSync(path.join(backendDir, "tests"))
  .filter((name) => name.endsWith(".test.js"))
  .sort();
let failed = false;

try {
  await sequelize.authenticate();

  for (const [index, file] of testFiles.entries()) {
    // Every test file receives a fresh, uniquely named database. Only this
    // process-created database is dropped after the child test exits.
    const testDatabase = `college_erp_test_${runId}_${index}`;
    await sequelize.query(
      `CREATE DATABASE ${quoteDatabase(testDatabase)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );

    console.log(`\n=== ${file} (${testDatabase}) ===`);
    try {
      const result = spawnSync(
        process.execPath,
        ["--test", path.join("tests", file)],
        {
          cwd: backendDir,
          env: {
            ...process.env,
            NODE_ENV: "test",
            DB_NAME: testDatabase,
          },
          timeout: 120_000,
          stdio: "inherit",
        }
      );

      if (result.error) {
        console.error(result.error);
        failed = true;
      } else if (result.status !== 0) {
        failed = true;
      }
    } finally {
      await sequelize.query(`DROP DATABASE ${quoteDatabase(testDatabase)}`);
    }
  }
} finally {
  await sequelize.close();
}

if (failed) process.exitCode = 1;
