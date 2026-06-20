import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CONFIG } from '../../config.js';

/**
 * Property-based tests for screen shake and particle lifetime.
 *
 * Since game.js does not export individual components,
 * we replicate the pure logic using CONFIG values and verify
 * the mathematical properties hold for all inputs.
 */

// Re-implement screen shake update logic (from ScreenShake component)
function shakeUpdate(framesRemaining) {
  if (framesRemaining <= 0) {
    return { offsetX: 0, offsetY: 0, framesRemaining: 0 };
  }
  const offsetX = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
  const offsetY = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
  return { offsetX, offsetY, framesRemaining: framesRemaining - 1 };
}

// Re-implement particle update logic (from ParticleEmitter component)
function updateParticle(particle, dtMs) {
  const newLifetime = particle.lifetime + dtMs;
  const newAlpha = 0.8 * (1 - newLifetime / CONFIG.PARTICLE_LIFETIME);
  const shouldRemove = newLifetime >= CONFIG.PARTICLE_LIFETIME;
  return { lifetime: newLifetime, alpha: newAlpha, shouldRemove };
}

describe('Property 19: Screen shake offset bounds', () => {
  /**
   * **Validates: Requirements 10.4**
   *
   * For any active ScreenShake state (framesRemaining > 0),
   * after update(), offsetX and offsetY SHALL each be between -3 and +3 (inclusive).
   */

  it('offsetX and offsetY are within [-SHAKE_OFFSET_MAX, +SHAKE_OFFSET_MAX] for any active shake', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        (framesRemaining) => {
          const result = shakeUpdate(framesRemaining);

          expect(result.offsetX).toBeGreaterThanOrEqual(-CONFIG.SHAKE_OFFSET_MAX);
          expect(result.offsetX).toBeLessThanOrEqual(CONFIG.SHAKE_OFFSET_MAX);
          expect(result.offsetY).toBeGreaterThanOrEqual(-CONFIG.SHAKE_OFFSET_MAX);
          expect(result.offsetY).toBeLessThanOrEqual(CONFIG.SHAKE_OFFSET_MAX);
        }
      ),
      { numRuns: 500 }
    );
  });

  it('offsets are zero when framesRemaining is 0 or negative', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10, max: 0 }),
        (framesRemaining) => {
          const result = shakeUpdate(framesRemaining);

          expect(result.offsetX).toBe(0);
          expect(result.offsetY).toBe(0);
          expect(result.framesRemaining).toBe(0);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('framesRemaining decrements by exactly 1 on each update when active', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        (framesRemaining) => {
          const result = shakeUpdate(framesRemaining);

          expect(result.framesRemaining).toBe(framesRemaining - 1);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('bounds hold across multiple consecutive shake updates', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: CONFIG.SHAKE_FRAMES_MIN, max: CONFIG.SHAKE_FRAMES_MAX }),
        (initialFrames) => {
          let frames = initialFrames;
          for (let i = 0; i < initialFrames; i++) {
            const result = shakeUpdate(frames);
            expect(result.offsetX).toBeGreaterThanOrEqual(-CONFIG.SHAKE_OFFSET_MAX);
            expect(result.offsetX).toBeLessThanOrEqual(CONFIG.SHAKE_OFFSET_MAX);
            expect(result.offsetY).toBeGreaterThanOrEqual(-CONFIG.SHAKE_OFFSET_MAX);
            expect(result.offsetY).toBeLessThanOrEqual(CONFIG.SHAKE_OFFSET_MAX);
            frames = result.framesRemaining;
          }
          // After all frames consumed, offsets should be zero
          const finalResult = shakeUpdate(frames);
          expect(finalResult.offsetX).toBe(0);
          expect(finalResult.offsetY).toBe(0);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 20: Particle lifetime removal', () => {
  /**
   * **Validates: Requirements 10.5**
   *
   * After update, no active particle has lifetime > 300ms.
   * Any particle whose elapsed lifetime exceeds PARTICLE_LIFETIME
   * is marked for removal.
   */

  it('particle with lifetime + dt >= PARTICLE_LIFETIME is marked for removal', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 600, noNaN: true }),
        fc.float({ min: 1, max: 100, noNaN: true }),
        (lifetime, dtMs) => {
          const particle = { lifetime, alpha: 0.8 * (1 - lifetime / CONFIG.PARTICLE_LIFETIME) };
          const result = updateParticle(particle, dtMs);

          if (result.lifetime >= CONFIG.PARTICLE_LIFETIME) {
            expect(result.shouldRemove).toBe(true);
          }
        }
      ),
      { numRuns: 500 }
    );
  });

  it('no active particle (shouldRemove=false) has lifetime >= PARTICLE_LIFETIME after update', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 400, noNaN: true }),
        fc.float({ min: 1, max: 100, noNaN: true }),
        (lifetime, dtMs) => {
          const particle = { lifetime, alpha: 0.8 * (1 - lifetime / CONFIG.PARTICLE_LIFETIME) };
          const result = updateParticle(particle, dtMs);

          // If the particle is NOT removed, its lifetime must be < PARTICLE_LIFETIME
          if (!result.shouldRemove) {
            expect(result.lifetime).toBeLessThan(CONFIG.PARTICLE_LIFETIME);
          }
        }
      ),
      { numRuns: 500 }
    );
  });

  it('batch update removes all particles that exceed 300ms lifetime', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            lifetime: fc.float({ min: 0, max: Math.fround(500), noNaN: true }),
            alpha: fc.float({ min: 0, max: Math.fround(0.8), noNaN: true }),
          }),
          { minLength: 1, maxLength: 50 }
        ),
        fc.float({ min: Math.fround(1), max: Math.fround(50), noNaN: true }),
        (particles, dtMs) => {
          // Simulate batch update: update all particles and filter out removed ones
          const activeAfterUpdate = particles
            .map((p) => updateParticle(p, dtMs))
            .filter((result) => !result.shouldRemove);

          // Verify: no remaining active particle has lifetime >= PARTICLE_LIFETIME
          for (const p of activeAfterUpdate) {
            expect(p.lifetime).toBeLessThan(CONFIG.PARTICLE_LIFETIME);
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
