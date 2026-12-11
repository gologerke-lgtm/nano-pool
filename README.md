# NanoPool — Zero-Dependency Node.js Bounded Resource & Connection Pool

An asynchronous connection and worker pool manager in pure Node.js featuring bounded `max` concurrency, FIFO waiter queues with timeout rejection, `validate()` health checks, and automatic `use()` RAII release guards.

## Architecture & Modules
- **Resource Pool Engine (`pool.js`)**: `ResourcePool` with idle/in-use tracking, health validation on checkout/handoff, automatic replacement of unhealthy resources, and `use(fn)` try/finally lifecycle wrapper.
- **Automated Regression Suite (`pool.test.js`)**: `node:test` verification covering max capacity enforcement, acquire timeouts, and unhealthy resource eviction.
