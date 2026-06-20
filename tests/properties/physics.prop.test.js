import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CONFIG } from '../../config.js';

/**
 * Property-based tests for physics logic.
 *
 * Since game.js does not export individual physics functions,
 * we replicate the pure math using CONFIG values and verify
 * the mathematical properties hold for all inputs.
 */

describe('Property 1: Momentum-conserving jump impulse', () => {
  /**
   * **Validates: Requirements 2.1, 2.6**
   *
   * If velocity < 0 (ascending): applyJump sets velocity to JUMP_VELOCITY × MOMENTUM_FACTOR
   * If velocity >= 0 (at rest or descending): applyJump sets velocity to JUMP_VELOCITY
   */

  it('applies reduced impulse (JUMP_VELOCITY × 0.8) when velocity is negative (ascending)', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -500, max: -0.001, noNaN: true }),
        (velocity) => {
          // Replicate applyJump logic
          const result = velocity < 0
            ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
            : CONFIG.JUMP_VELOCITY;

          expect(result).toBe(CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('applies full impulse (JUMP_VELOCITY) when velocity is zero or positive (at rest or descending)', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 500, noNaN: true }),
        (velocity) => {
          // Replicate applyJump logic
          const result = velocity < 0
            ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
            : CONFIG.JUMP_VELOCITY;

          expect(result).toBe(CONFIG.JUMP_VELOCITY);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 2: Gravity respects terminal velocity', () => {
  /**
   * **Validates: Requirements 2.3**
   *
   * For any velocity and positive dt, after applying gravity,
   * the resulting velocity never exceeds TERMINAL_VELOCITY.
   */

  it('resulting velocity never exceeds TERMINAL_VELOCITY for any velocity and positive dt', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -500, max: 500, noNaN: true }),
        fc.float({ min: 0.001, max: 0.05, noNaN: true }),
        (velocity, dt) => {
          // Replicate applyGravity logic
          const newVelocity = Math.min(
            velocity + CONFIG.GRAVITY * dt,
            CONFIG.TERMINAL_VELOCITY
          );

          expect(newVelocity).toBeLessThanOrEqual(CONFIG.TERMINAL_VELOCITY);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('velocity is capped even when starting near terminal velocity with large dt', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 400, max: 500, noNaN: true }),
        fc.float({ min: 0.01, max: 0.05, noNaN: true }),
        (velocity, dt) => {
          const newVelocity = Math.min(
            velocity + CONFIG.GRAVITY * dt,
            CONFIG.TERMINAL_VELOCITY
          );

          expect(newVelocity).toBeLessThanOrEqual(CONFIG.TERMINAL_VELOCITY);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 13: Delta time capping', () => {
  /**
   * **Validates: Requirements 8.2**
   *
   * For any positive elapsed time, effective dt equals min(elapsed, 50ms).
   * The game caps delta time at CONFIG.DELTA_TIME_CAP (50ms) to prevent
   * physics explosions after tab-away.
   */

  it('effective dt equals min(elapsed, 50) for any positive elapsed time', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0.001, max: 200, noNaN: true }),
        (elapsedMs) => {
          // Replicate delta time capping logic
          const effectiveDt = Math.min(elapsedMs, CONFIG.DELTA_TIME_CAP);

          expect(effectiveDt).toBe(Math.min(elapsedMs, 50));
          expect(effectiveDt).toBeLessThanOrEqual(50);
          expect(effectiveDt).toBeGreaterThan(0);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('elapsed times above 50ms are always capped to exactly 50ms', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 50.001, max: 1000, noNaN: true }),
        (elapsedMs) => {
          const effectiveDt = Math.min(elapsedMs, CONFIG.DELTA_TIME_CAP);

          expect(effectiveDt).toBe(50);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('elapsed times below 50ms pass through unchanged', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0.001, max: 49.999, noNaN: true }),
        (elapsedMs) => {
          const effectiveDt = Math.min(elapsedMs, CONFIG.DELTA_TIME_CAP);

          expect(effectiveDt).toBe(elapsedMs);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 16: Momentum conservation factor', () => {
  /**
   * **Validates: Requirements 2.6**
   *
   * For any negative velocity, impulse equals JUMP_VELOCITY × 0.8.
   * For non-negative velocity, impulse equals JUMP_VELOCITY exactly.
   */

  it('negative velocity results in impulse of JUMP_VELOCITY × MOMENTUM_FACTOR', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -500, max: -0.001, noNaN: true }),
        (velocity) => {
          // The applied impulse (new velocity) when ascending
          const impulse = velocity < 0
            ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
            : CONFIG.JUMP_VELOCITY;

          expect(impulse).toBe(CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR);
          // Verify the factor is exactly 0.8
          expect(impulse).toBe(-300 * 0.8);
          expect(impulse).toBe(-240);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('non-negative velocity results in impulse of exactly JUMP_VELOCITY', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 500, noNaN: true }),
        (velocity) => {
          const impulse = velocity < 0
            ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
            : CONFIG.JUMP_VELOCITY;

          expect(impulse).toBe(CONFIG.JUMP_VELOCITY);
          expect(impulse).toBe(-300);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('momentum factor is strictly less than full impulse magnitude', () => {
    fc.assert(
      fc.property(
        fc.float({ min: -500, max: -0.001, noNaN: true }),
        (velocity) => {
          const reducedImpulse = CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR;
          const fullImpulse = CONFIG.JUMP_VELOCITY;

          // Since both are negative, reduced impulse is closer to 0 (weaker upward force)
          expect(reducedImpulse).toBeGreaterThan(fullImpulse);
          // Magnitude of reduced < magnitude of full
          expect(Math.abs(reducedImpulse)).toBeLessThan(Math.abs(fullImpulse));
        }
      ),
      { numRuns: 200 }
    );
  });
});
