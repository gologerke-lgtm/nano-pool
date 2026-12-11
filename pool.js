class ResourcePool {
  constructor({ create, destroy = async () => {}, validate = async () => true, max = 4, acquireTimeoutMs = 2000 }) {
    if (!create) throw new Error("create factory is required");
    this.create = create;
    this.destroy = destroy;
    this.validate = validate;
    this.max = max;
    this.acquireTimeoutMs = acquireTimeoutMs;

    this.idle = []; // [{ resource, createdAt }]
    this.inUse = new Set();
    this.waitQueue = []; // [{ resolve, reject, timer }]
    this.totalCreated = 0;
  }

  async acquire() {
    while (this.idle.length > 0) {
      const entry = this.idle.shift();
      if (await this.validate(entry.resource)) {
        this.inUse.add(entry.resource);
        return entry.resource;
      }
      await this.destroy(entry.resource);
    }

    if (this.inUse.size < this.max) {
      this.totalCreated += 1;
      const resource = await this.create(this.totalCreated);
      this.inUse.add(resource);
      return resource;
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waitQueue.findIndex((w) => w.resolve === resolve);
        if (idx !== -1) this.waitQueue.splice(idx, 1);
        reject(new Error(`Pool acquire timeout after ${this.acquireTimeoutMs}ms`));
      }, this.acquireTimeoutMs);

      this.waitQueue.push({ resolve, reject, timer });
    });
  }

  async release(resource) {
    if (!this.inUse.has(resource)) return;
    this.inUse.delete(resource);

    if (this.waitQueue.length > 0) {
      const waiter = this.waitQueue.shift();
      clearTimeout(waiter.timer);
      if (await this.validate(resource)) {
        this.inUse.add(resource);
        waiter.resolve(resource);
        return;
      }
      await this.destroy(resource);
      const fresh = await this.create(++this.totalCreated);
      this.inUse.add(fresh);
      waiter.resolve(fresh);
      return;
    }

    this.idle.push({ resource, createdAt: Date.now() });
  }

  async use(fn) {
    const resource = await this.acquire();
    try {
      return await fn(resource);
    } finally {
      await this.release(resource);
    }
  }

  stats() {
    return {
      max: this.max,
      inUse: this.inUse.size,
      idle: this.idle.length,
      waiting: this.waitQueue.length,
      totalCreated: this.totalCreated,
    };
  }
}

if (require.main === module) {
  (async () => {
    const pool = new ResourcePool({
      max: 2,
      acquireTimeoutMs: 500,
      create: async (id) => ({ connId: `pg-conn-${id}`, healthy: true }),
      validate: async (conn) => conn.healthy,
    });

    const results = await Promise.all(
      [1, 2, 3, 4].map((taskId) =>
        pool.use(async (conn) => {
          await new Promise((r) => setTimeout(r, 20));
          return { taskId, via: conn.connId };
        })
      )
    );

    console.log("Executed 4 tasks over max=2 pool:", results);
    console.log("Pool Telemetry:", pool.stats());
  })();
}

module.exports = { ResourcePool };
