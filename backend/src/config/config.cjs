/**
 * Sequelize CLI configuration (used by `sequelize-cli` via .sequelizerc).
 *
 * Kept in sync with src/config/db.js. All environments use MySQL-compatible
 * servers and the same DB_* environment variables.
 * NOTE: never log credentials here — this file runs on every CLI command.
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(process.cwd(), ".env") });

const base = {
  dialect: "mysql",
  logging: process.env.DB_LOGGING === "true" ? console.log : false,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  pool: { max: 15, min: 2, acquire: 30000, idle: 10000 },
};

// Match db.js: managed hosts may require TLS; local servers can disable it.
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

module.exports = {
  development: base,
  test: base,
  production: base,
};
