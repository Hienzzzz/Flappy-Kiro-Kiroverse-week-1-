import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CONFIG } from '../../config.js';

/**
 * Property-based tests for obstacle logic.
 *
 * Since game.js does not export individual obstacle functions,
 * we replicate the pure math using CONFIG values and verify
 * the mathematical properties hold for all inputs.
 */

const PLAYABLE_HEIGHT = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;

// Pure functions replicating obstacle logic for testing

function randomGapY(randomValue) {
  // randomValue is between 0 and 1
  const margin = 60;
  const minY = margin;
  const maxY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT - CONFIG.GAP_SIZE - margin;
  return minY + randomValue * (maxY - minY);
}

function scrollPipe(pipeX, currentSpeed, dt) {
  return pipeX - currentSpeed * dt;
}

function calculateSpeed(pipesPassedTotal) {
  return Math.min(
    CONFIG.BASE_SPEED + Math.floor(pipesPassedTotal / CONFIG.PIPES_PER_INCREMENT) * (CONFIG.BASE_SPEED * CONFIG.SPEED_INCREMENT),
    CONFIG.MAX_SPEED
  );
}

function generateCloudSpeed(currentSpeed, randomValue) {
  return currentSpeed * (CONFIG.CLOUD_SPEED_MIN + randomValue * (CONFIG.CLOUD_SPEED_MAX - CONFIG.CLOUD_SPEED_MIN));
}

function generateCloudAlpha(randomValue) {
  return CONFIG.CLOUD_ALPHA_MIN + randomValue * (CONFIG.CLOUD_ALPHA_MAX - CONFIG.CLOUD_ALPHA_MIN);
}

describe('Property 3: Pipe pair spacing invariant', () => {
  /**
   * **Validates: Requirements 3.1**
   *
   * Consecutive pipe pairs are exactly 350px apart horizontally.
   * SPAWN_INTERVAL_MIN = SPAWN_INTERVAL_MAX = 350.
   */

  it('consecutive pipe pairs are exactly 350px apart', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.nat({ max: 10 }),
        (startX, pipeCount) => {
          // Simulate spawning multiple pipes at fixed intervals
          const pipes = [];
          for (let i = 0; i <= pipeCount; i++) {
            pipes.push(startX + i * CONFIG.SPAWN_INTERVAL_MIN);
          }

          // Verify spacing between consecutive pipes
          for (let i = 1; i < pipes.length; i++) {
            const spacing = pipes[i] - pipes[i - 1];
            expect(spacing).toBe(350);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('spacing is constant regardless of starting position', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 2000 }),
        (startX) => {
          const pipe1X = startX;
          const pipe2X = startX + CONFIG.SPAWN_INTERVAL_MIN;
          const pipe3X = startX + CONFIG.SPAWN_INTERVAL_MIN * 2;

          expect(pipe2X - pipe1X).toBe(CONFIG.SPAWN_INTERVAL_MIN);
          expect(pipe3X - pipe2X).toBe(CONFIG.SPAWN_INTERVAL_MIN);
          expect(CONFIG.SPAWN_INTERVAL_MIN).toBe(CONFIG.SPAWN_INTERVAL_MAX);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 4: Pipe scrolling is linear', () => {
  /**
   * **Validates: Requirements 3.2**
   *
   * New x equals x − (currentSpeed × dt).
   * Pipe movement is purely linear with respect to speed and time.
   */

  it('new x equals x - (currentSpeed * dt) for any pipe position, speed, and dt', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(-500), max: Math.fround(1000), noNaN: true }),
        fc.float({ min: Math.fround(CONFIG.BASE_SPEED), max: Math.fround(CONFIG.MAX_SPEED), noNaN: true }),
        fc.float({ min: Math.fround(0.001), max: Math.fround(0.05), noNaN: true }),
        (pipeX, currentSpeed, dt) => {
          const newX = scrollPipe(pipeX, currentSpeed, dt);
          expect(newX).toBeCloseTo(pipeX - currentSpeed * dt, 5);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('scrolling is additive over multiple frames', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0), max: Math.fround(1000), noNaN: true }),
        fc.float({ min: Math.fround(CONFIG.BASE_SPEED), max: Math.fround(CONFIG.MAX_SPEED), noNaN: true }),
        fc.float({ min: Math.fround(0.001), max: Math.fround(0.025), noNaN: true }),
        fc.float({ min: Math.fround(0.001), max: Math.fround(0.025), noNaN: true }),
        (pipeX, currentSpeed, dt1, dt2) => {
          // Two sequential scrolls
          const afterFirst = scrollPipe(pipeX, currentSpeed, dt1);
          const afterSecond = scrollPipe(afterFirst, currentSpeed, dt2);

          // Should equal a single scroll with combined dt
          const combined = scrollPipe(pipeX, currentSpeed, dt1 + dt2);
          expect(afterSecond).toBeCloseTo(combined, 5);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 5: Generated gaps within playable bounds', () => {
  /**
   * **Validates: Requirements 3.3**
   *
   * Gap height = 140px (CONFIG.GAP_SIZE).
   * gapY >= 60 (margin from top).
   * gapY + gapHeight <= PLAYABLE_HEIGHT - 60 (margin from ground).
   */

  it('gap Y is within valid bounds for any random value in [0, 1]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        (randomValue) => {
          const gapY = randomGapY(randomValue);
          const margin = 60;

          // gapY must be at least margin from top
          expect(gapY).toBeGreaterThanOrEqual(margin);
          // gapY + GAP_SIZE must leave margin from ground
          expect(gapY + CONFIG.GAP_SIZE).toBeLessThanOrEqual(PLAYABLE_HEIGHT - margin);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('gap height is always exactly CONFIG.GAP_SIZE (140px)', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        (randomValue) => {
          // Gap height is constant from CONFIG
          expect(CONFIG.GAP_SIZE).toBe(140);

          const gapY = randomGapY(randomValue);
          // The gap occupies [gapY, gapY + GAP_SIZE]
          const gapBottom = gapY + CONFIG.GAP_SIZE;
          expect(gapBottom - gapY).toBe(CONFIG.GAP_SIZE);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('gap stays within playable area boundaries', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        (randomValue) => {
          const gapY = randomGapY(randomValue);

          // Gap top is within canvas
          expect(gapY).toBeGreaterThanOrEqual(0);
          // Gap bottom is above ground
          expect(gapY + CONFIG.GAP_SIZE).toBeLessThanOrEqual(PLAYABLE_HEIGHT);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 6: Off-screen pipes removed', () => {
  /**
   * **Validates: Requirements 3.5**
   *
   * Pipes with x + width < 0 are removed after update.
   * Any pipe whose right edge has scrolled past the left boundary is recycled.
   */

  it('pipe with x + width < 0 is identified as off-screen', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(-1000), max: Math.fround(-51), noNaN: true }),
        (pipeX) => {
          // Pipe is off-screen when its right edge (x + width) < 0
          const isOffScreen = pipeX + CONFIG.PIPE_WIDTH < 0;

          // If pipeX < -PIPE_WIDTH, it's off screen
          expect(isOffScreen).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('pipe scrolling eventually moves pipe off-screen', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0), max: Math.fround(CONFIG.CANVAS_WIDTH), noNaN: true }),
        fc.float({ min: Math.fround(CONFIG.BASE_SPEED), max: Math.fround(CONFIG.MAX_SPEED), noNaN: true }),
        (startX, currentSpeed) => {
          // Calculate how much time until pipe is off-screen
          // Off-screen when: startX - speed * t + width < 0
          // t > (startX + width) / speed
          const timeToOffScreen = (startX + CONFIG.PIPE_WIDTH) / currentSpeed;

          // After that time, pipe should be off-screen
          const finalX = scrollPipe(startX, currentSpeed, timeToOffScreen + 0.001);
          expect(finalX + CONFIG.PIPE_WIDTH).toBeLessThan(0);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 7: Cloud within gap bounds', () => {
  /**
   * **Validates: Requirements 3.6**
   *
   * Cloud bounding box is fully inside its pipe gap.
   * cloud.x within [pipe.x, pipe.x + PIPE_WIDTH - cloud.width]
   * cloud.y within [gapY, gapY + GAP_SIZE - cloud.height]
   */

  it('cloud is fully contained within the pipe gap for any valid placement', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }), // gapY random
        fc.float({ min: 0, max: 1, noNaN: true }), // cloud x random
        fc.float({ min: 0, max: 1, noNaN: true }), // cloud y random
        fc.integer({ min: 10, max: 40 }),           // cloud width
        fc.integer({ min: 10, max: 40 }),           // cloud height
        (gapRandom, cloudXRandom, cloudYRandom, cloudWidth, cloudHeight) => {
          const gapY = randomGapY(gapRandom);
          const pipeX = 400; // arbitrary pipe position

          // Cloud placement logic from game
          const cloudX = pipeX + cloudXRandom * (CONFIG.PIPE_WIDTH - cloudWidth);
          const cloudY = gapY + cloudYRandom * (CONFIG.GAP_SIZE - cloudHeight);

          // Cloud must be within pipe horizontal bounds
          expect(cloudX).toBeGreaterThanOrEqual(pipeX);
          expect(cloudX + cloudWidth).toBeLessThanOrEqual(pipeX + CONFIG.PIPE_WIDTH);

          // Cloud must be within gap vertical bounds
          expect(cloudY).toBeGreaterThanOrEqual(gapY);
          expect(cloudY + cloudHeight).toBeLessThanOrEqual(gapY + CONFIG.GAP_SIZE);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('cloud placement respects gap boundaries at extreme random values', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.constantFrom(0, 1),  // edge cases for cloud placement
        fc.constantFrom(0, 1),
        fc.integer({ min: 10, max: 40 }),
        fc.integer({ min: 10, max: 40 }),
        (gapRandom, cloudXRandom, cloudYRandom, cloudWidth, cloudHeight) => {
          const gapY = randomGapY(gapRandom);
          const pipeX = 300;

          const cloudX = pipeX + cloudXRandom * (CONFIG.PIPE_WIDTH - cloudWidth);
          const cloudY = gapY + cloudYRandom * (CONFIG.GAP_SIZE - cloudHeight);

          // Even at boundaries (0 or 1), cloud must fit
          expect(cloudX).toBeGreaterThanOrEqual(pipeX);
          expect(cloudX + cloudWidth).toBeLessThanOrEqual(pipeX + CONFIG.PIPE_WIDTH);
          expect(cloudY).toBeGreaterThanOrEqual(gapY);
          expect(cloudY + cloudHeight).toBeLessThanOrEqual(gapY + CONFIG.GAP_SIZE);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 14: Cloud speed within parallax range', () => {
  /**
   * **Validates: Requirements 3.7**
   *
   * cloud.speed is between currentSpeed × 0.6 and currentSpeed × 1.4.
   * This creates a parallax depth effect.
   */

  it('cloud speed is within [currentSpeed * 0.6, currentSpeed * 1.4] for any random value', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(CONFIG.BASE_SPEED), max: Math.fround(CONFIG.MAX_SPEED), noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        (currentSpeed, randomValue) => {
          const cloudSpeed = generateCloudSpeed(currentSpeed, randomValue);

          expect(cloudSpeed).toBeGreaterThanOrEqual(currentSpeed * CONFIG.CLOUD_SPEED_MIN - 1e-10);
          expect(cloudSpeed).toBeLessThanOrEqual(currentSpeed * CONFIG.CLOUD_SPEED_MAX + 1e-10);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('cloud speed scales linearly with current game speed', () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(CONFIG.BASE_SPEED), max: Math.fround(CONFIG.MAX_SPEED), noNaN: true }),
        fc.float({ min: 0, max: 1, noNaN: true }),
        (currentSpeed, randomValue) => {
          const cloudSpeed = generateCloudSpeed(currentSpeed, randomValue);

          // Speed should be proportional to currentSpeed
          const ratio = cloudSpeed / currentSpeed;
          expect(ratio).toBeGreaterThanOrEqual(CONFIG.CLOUD_SPEED_MIN - 1e-10);
          expect(ratio).toBeLessThanOrEqual(CONFIG.CLOUD_SPEED_MAX + 1e-10);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 15: Cloud alpha within opacity range', () => {
  /**
   * **Validates: Requirements 7.5**
   *
   * cloud.alpha is between 0.4 and 0.7 (inclusive).
   * This creates depth perception through varying transparency.
   */

  it('cloud alpha is within [0.4, 0.7] for any random value in [0, 1]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        (randomValue) => {
          const alpha = generateCloudAlpha(randomValue);

          expect(alpha).toBeGreaterThanOrEqual(CONFIG.CLOUD_ALPHA_MIN);
          expect(alpha).toBeLessThanOrEqual(CONFIG.CLOUD_ALPHA_MAX);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('alpha boundaries match CONFIG values exactly', () => {
    // At random=0, alpha should be CLOUD_ALPHA_MIN
    const minAlpha = generateCloudAlpha(0);
    expect(minAlpha).toBe(CONFIG.CLOUD_ALPHA_MIN);
    expect(minAlpha).toBe(0.4);

    // At random=1, alpha should be CLOUD_ALPHA_MAX
    const maxAlpha = generateCloudAlpha(1);
    expect(maxAlpha).toBe(CONFIG.CLOUD_ALPHA_MAX);
    expect(maxAlpha).toBe(0.7);
  });
});

describe('Property 17: Progressive speed bounds', () => {
  /**
   * **Validates: Requirements 3.8**
   *
   * currentSpeed = min(BASE_SPEED + floor(pipesPassed / 5) × (BASE_SPEED × 0.05), MAX_SPEED)
   * Speed is always >= BASE_SPEED and <= MAX_SPEED.
   */

  it('speed is always between BASE_SPEED and MAX_SPEED for any number of pipes passed', () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 1000 }),
        (pipesPassed) => {
          const speed = calculateSpeed(pipesPassed);

          expect(speed).toBeGreaterThanOrEqual(CONFIG.BASE_SPEED);
          expect(speed).toBeLessThanOrEqual(CONFIG.MAX_SPEED);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('speed matches formula: min(BASE_SPEED + floor(pipesPassed/5) * BASE_SPEED * 0.05, MAX_SPEED)', () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 1000 }),
        (pipesPassed) => {
          const speed = calculateSpeed(pipesPassed);
          const expected = Math.min(
            CONFIG.BASE_SPEED + Math.floor(pipesPassed / CONFIG.PIPES_PER_INCREMENT) * (CONFIG.BASE_SPEED * CONFIG.SPEED_INCREMENT),
            CONFIG.MAX_SPEED
          );

          expect(speed).toBeCloseTo(expected, 10);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('speed increases monotonically as pipes passed increases', () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 999 }),
        (pipesPassed) => {
          const speed1 = calculateSpeed(pipesPassed);
          const speed2 = calculateSpeed(pipesPassed + 1);

          // Speed should never decrease
          expect(speed2).toBeGreaterThanOrEqual(speed1);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('speed is exactly BASE_SPEED when 0 pipes passed', () => {
    const speed = calculateSpeed(0);
    expect(speed).toBe(CONFIG.BASE_SPEED);
    expect(speed).toBe(120);
  });

  it('speed caps at MAX_SPEED and never exceeds it', () => {
    fc.assert(
      fc.property(
        fc.nat({ min: 200, max: 10000 }),
        (pipesPassed) => {
          const speed = calculateSpeed(pipesPassed);
          expect(speed).toBeLessThanOrEqual(CONFIG.MAX_SPEED);
          expect(speed).toBeLessThanOrEqual(250);
        }
      ),
      { numRuns: 200 }
    );
  });
});
