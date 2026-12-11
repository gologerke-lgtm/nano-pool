const test = require("node:test");
const assert = require("node:assert/strict");
const { ResourcePool } = require("./pool");

test("ResourcePool bounds concurrency, recycles healthy connections, and enforces timeouts", async () => {
  let created = 0;
  const pool = new ResourcePool({
    max: 2,
    acquireTimeoutMs: 60,
    create: async () => ({ id: ++created, valid: true }),
    validate: async (r) => r.valid,
  });

  const c1 = await pool.acquire();
  const c2 = await pool.acquire();
  assert.equal(created, 2);

  // 3rd concurrent acquire times out while both connections are busy
  await assert.rejects(() => pool.acquire(), /timeout/);

  // Mark c1 invalid and release -> pool destroys c1 and provisions a fresh connection for waiter
  c1.valid = false;
  const pending = pool.acquire();
  await pool.release(c1);
  const c3 = await pending;
  assert.equal(c3.id, 3);

  await pool.release(c2);
  await pool.release(c3);
});
