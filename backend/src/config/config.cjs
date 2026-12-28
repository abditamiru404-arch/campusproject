/**
 * Sequelize CLI configuration (used by `sequelize-cli` via .sequelizerc).
 *
 * Kept in sync with src/config/db.js: dialect-aware (mysql for production,
 * sqlite for local dev/tests) and honours the same DB_* environment variables.
 * NOTE: never log credentials here — this file runs on every CLI command.
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(process.cwd(), ".env") });

const dialect = (process.env.DB_DIALECT || "mysql").toLowerCase();

const base = {
  dialect,
  logging: process.env.DB_LOGGING === "true" ? console.log : false,
};

if (dialect === "sqlite") {
  base.storage = process.env.DB_STORAGE || path.resolve(process.cwd(), "dev.sqlite");
  base.pool = { max: 1, min: 0, idle: 10000 };
  base.dialectOptions = { foreignKeys: true };
} else {
  base.host = process.env.DB_HOST;
  base.port = process.env.DB_PORT || 3306;
  base.username = process.env.DB_USER;
  base.password = process.env.DB_PASSWORD;
  base.database = process.env.DB_NAME;
  base.pool = { max: 15, min: 2, acquire: 30000, idle: 10000 };

  // Match db.js: managed hosts (Aiven/RDS/…) require TLS by default.
  const sslMode = (process.env.DB_SSL_MODE || "REQUIRED").toUpperCase();
  if (sslMode !== "DISABLED") {
    const sslOptions = { rejectUnauthorized: sslMode !== "REQUIRED" };
    if (process.env.DB_SSL_CA) {
      const fs = require("fs");
      sslOptions.ca = fs.readFileSync(process.env.DB_SSL_CA);
    }
    if (sslMode === "VERIFY_IDENTITY") {
      sslOptions.servername = process.env.DB_SSL_SERVER_NAME || process.env.DB_HOST;
    }
    base.dialectOptions = { ssl: sslOptions };
  }
}

module.exports = {
  development: base,
  test: { ...base, storage: process.env.DB_STORAGE || ":memory:" },
  production: base,
};
