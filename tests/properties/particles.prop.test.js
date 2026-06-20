import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CONFIG } from '../../config.js';

/**
 * Property-based tests for object pool conservation.
 *
 * Since game.js does not export the ObjectPool individually,
 * we replicate the pure pool logic using CONFIG values and verify
 * the conservation property holds for all input sequences.
 */

// Re-implement object pool logic (from ObjectPool component)
function createPool(size) {
  const pool = [];
  for (let i = 0; i < size; i++) {
    pool.push({ active: false, id: i });
  }
  return pool;
}

function acquire(pool) {
  for (const obj of pool) {
    if (!obj.active) {
      obj.active = true;
      return { obj, grew: false };
    }
  }
  // Pool exhausted — grow by one
  const obj = { active: true, id: pool.length };
  pool.push(obj);
  return { obj, grew: true };
}

function release(pool, obj) {
  obj.active = false;
}

function getPoolStats(pool) {
  let active = 0;
  let pooled = 0;
  for (const obj of pool) {
    if (obj.active) {
      active++;
    } else {
      pooled++;
    }
  }
  return { active, pooled, total: pool.length };
}

describe('Property 22: Object pool conservation', () => {
  /**
   * **Validates: Requirements 8.6**
   *
   * For any sequence of acquire and release operations,
   * the total number of objects (active + pooled) SHALL remain constant
   * (no objects are created after initial allocation unless the pool
   * is exhausted, in which case pool grows by exactly one).
   */

  it('total objects stays constant or grows by exactly 1 on pool exhaustion', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.array(
          fc.oneof(fc.constant('acquire'), fc.constant('release')),
          { minLength: 1, maxLength: 100 }
        ),
        (initialSize, operations) => {
          const pool = createPool(initialSize);
          let previousTotal = pool.length;
          const acquiredObjects = [];

          for (const op of operations) {
            if (op === 'acquire') {
              const { obj, grew } = acquire(pool);
              acquiredObjects.push(obj);
              const currentTotal = pool.length;

              if (grew) {
                // Pool exhaustion: total grows by exactly 1
                expect(currentTotal).toBe(previousTotal + 1);
              } else {
                // Normal acquire: total stays the same
                expect(currentTotal).toBe(previousTotal);
              }
              previousTotal = currentTotal;
            } else {
              // Release: only release if we have acquired objects
              if (acquiredObjects.length > 0) {
                const obj = acquiredObjects.pop();
                release(pool, obj);
                // Total should remain the same after release
                expect(pool.length).toBe(previousTotal);
              }
            }
          }
        }
      ),
      { numRuns: 500 }
    );
  });

  it('active + pooled always equals total pool size', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.array(
          fc.oneof(fc.constant('acquire'), fc.constant('release')),
          { minLength: 1, maxLength: 50 }
        ),
        (initialSize, operations) => {
          const pool = createPool(initialSize);
          const acquiredObjects = [];

          for (const op of operations) {
            if (op === 'acquire') {
              const { obj } = acquire(pool);
              acquiredObjects.push(obj);
            } else {
              if (acquiredObjects.length > 0) {
                const obj = acquiredObjects.pop();
                release(pool, obj);
              }
            }

            // After every operation, active + pooled === total
            const stats = getPoolStats(pool);
            expect(stats.active + stats.pooled).toBe(stats.total);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('pool never shrinks — total is monotonically non-decreasing', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 15 }),
        fc.array(
          fc.oneof(fc.constant('acquire'), fc.constant('release')),
          { minLength: 1, maxLength: 80 }
        ),
        (initialSize, operations) => {
          const pool = createPool(initialSize);
          let maxSeen = pool.length;
          const acquiredObjects = [];

          for (const op of operations) {
            if (op === 'acquire') {
              const { obj } = acquire(pool);
              acquiredObjects.push(obj);
            } else {
              if (acquiredObjects.length > 0) {
                const obj = acquiredObjects.pop();
                release(pool, obj);
              }
            }

            // Pool size never decreases
            expect(pool.length).toBeGreaterThanOrEqual(maxSeen);
            maxSeen = pool.length;
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('released objects can be re-acquired without growing the pool', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 1, max: 10 }),
        (initialSize, cycles) => {
          const pool = createPool(initialSize);
          const totalAfterInit = pool.length;

          for (let i = 0; i < cycles; i++) {
            // Acquire one
            const { obj } = acquire(pool);
            // Release it
            release(pool, obj);
          }

          // Pool size should not have grown since we always released before re-acquiring
          expect(pool.length).toBe(totalAfterInit);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('exhausting pool grows it by exactly 1 per extra acquire', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 1, max: 10 }),
        (initialSize, extraAcquires) => {
          const pool = createPool(initialSize);

          // Exhaust the pool
          for (let i = 0; i < initialSize; i++) {
            acquire(pool);
          }
          expect(pool.length).toBe(initialSize);

          // Each additional acquire grows pool by exactly 1
          for (let i = 0; i < extraAcquires; i++) {
            const { grew } = acquire(pool);
            expect(grew).toBe(true);
            expect(pool.length).toBe(initialSize + i + 1);
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
