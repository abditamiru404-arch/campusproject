import test, { after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.DB_DIALECT = "sqlite";
process.env.DB_STORAGE = ":memory:";

const { sequelize } = await import("../src/config/db.js");
const { FeatureFlag } = await import("../src/model/FeatureFlag.js");
const { featureGuard } = await import("../src/middleware/featureFlagMiddleware.js");
const {
  getAllFeatures,
  toggleFeature,
} = await import("../src/controllers/featureFlagController.js");

after(async () => {
  await sequelize.close();
});

const mockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test("feature guard fails closed when the flag store is unavailable", async (t) => {
  t.mock.method(FeatureFlag, "findByPk", async () => {
    throw new Error("SQLITE_ERROR: no such table: featureflags");
  });
  const res = mockRes();
  let nextCalled = false;

  await featureGuard("send_notifications")({}, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "FEATURE_UNAVAILABLE");
  assert.ok(!JSON.stringify(res.body).includes("SQLITE_ERROR"));
});

test("feature guard keeps disabled flags closed", async (t) => {
  t.mock.method(FeatureFlag, "findByPk", async () => null);
  const res = mockRes();
  let nextCalled = false;

  await featureGuard("send_notifications")({}, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "FEATURE_DISABLED");
});

test("feature flag controller errors do not expose database details", async (t) => {
  t.mock.method(FeatureFlag, "findAll", async () => {
    throw new Error("SequelizeDatabaseError: private driver detail");
  });
  const res = mockRes();

  await getAllFeatures({}, res);

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.success, false);
  assert.ok(!JSON.stringify(res.body).includes("private driver detail"));
});

test("feature flag toggle errors do not expose database details", async (t) => {
  t.mock.method(FeatureFlag, "findOne", async () => {
    throw new Error("SequelizeDatabaseError: private driver detail");
  });
  const res = mockRes();

  await toggleFeature({ params: { feature_key: "send_notifications" } }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.success, false);
  assert.ok(!JSON.stringify(res.body).includes("private driver detail"));
});
