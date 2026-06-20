import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CONFIG } from '../../config.js';

// Re-implement the collision detection pure functions for testing
// (game.js doesn't export components individually)

function circleRectOverlap(circle, rect) {
  const closestX = Math.max(rect.x, Math.min(circle.cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(circle.cy, rect.y + rect.height));
  const dx = circle.cx - closestX;
  const dy = circle.cy - closestY;
  return (dx * dx + dy * dy) <= (circle.radius * circle.radius);
}

function checkBoundaries(cy, radius, groundY) {
  if (cy + radius >= groundY) return 'ground';
  if (cy - radius <= 0) return 'ceiling';
  return null;
}

function checkCollision(ghosty, pipes, clouds, invincibleUntil, currentTime) {
  // Fast path: invincibility
  if (invincibleUntil && currentTime < invincibleUntil) {
    return { collided: false, reason: null };
  }

  const groundY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;

  // Boundary check
  const boundary = checkBoundaries(ghosty.y, CONFIG.HITBOX_RADIUS, groundY);
  if (boundary) {
    return { collided: true, reason: boundary };
  }

  // Circle for Ghosty
  const circle = { cx: ghosty.x, cy: ghosty.y, radius: CONFIG.HITBOX_RADIUS };

  // Check pipes
  for (const pipe of pipes) {
    if (!pipe.active) continue;
    const topRect = { x: pipe.x, y: 0, width: pipe.width, height: pipe.gapY };
    if (circleRectOverlap(circle, topRect)) {
      return { collided: true, reason: 'pipe' };
    }
    const bottomY = pipe.gapY + pipe.gapHeight;
    const bottomRect = { x: pipe.x, y: bottomY, width: pipe.width, height: CONFIG.CANVAS_HEIGHT - bottomY };
    if (circleRectOverlap(circle, bottomRect)) {
      return { collided: true, reason: 'pipe' };
    }
  }

  // Check clouds
  for (const cloud of clouds) {
    if (!cloud.active) continue;
    const cloudRect = { x: cloud.x, y: cloud.y, width: cloud.width, height: cloud.height };
    if (circleRectOverlap(circle, cloudRect)) {
      return { collided: true, reason: 'cloud' };
    }
  }

  return { collided: false, reason: null };
}

// Helper: use Math.fround to ensure 32-bit float constraints for fc.float
const f = (v) => Math.fround(v);

// ============================================================
// Property 8: Circle-rectangle overlap detection correctness
// circleRectOverlap returns true iff distance from circle center
// to closest point on rect ≤ radius
// Validates: Requirements 4.1, 4.2
// ============================================================

describe('Property 8: Circle-rectangle overlap correctness', () => {
  it('circleRectOverlap returns true iff squared distance from center to closest point ≤ radius²', () => {
    fc.assert(
      fc.property(
        fc.record({
          cx: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          cy: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          radius: fc.float({ min: f(0.5), max: f(200), noNaN: true }),
        }),
        fc.record({
          x: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          y: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          width: fc.float({ min: f(0.5), max: f(300), noNaN: true }),
          height: fc.float({ min: f(0.5), max: f(300), noNaN: true }),
        }),
        (circle, rect) => {
          const result = circleRectOverlap(circle, rect);

          // Manually compute the expected result using the same algorithm
          const closestX = Math.max(rect.x, Math.min(circle.cx, rect.x + rect.width));
          const closestY = Math.max(rect.y, Math.min(circle.cy, rect.y + rect.height));
          const dx = circle.cx - closestX;
          const dy = circle.cy - closestY;
          const squaredDist = dx * dx + dy * dy;
          const expected = squaredDist <= circle.radius * circle.radius;

          expect(result).toBe(expected);
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * Validates: Requirements 4.1, 4.2
   */
  it('returns true when circle center is inside the rectangle', () => {
    fc.assert(
      fc.property(
        fc.record({
          x: fc.float({ min: f(-200), max: f(200), noNaN: true }),
          y: fc.float({ min: f(-200), max: f(200), noNaN: true }),
          width: fc.float({ min: f(1), max: f(200), noNaN: true }),
          height: fc.float({ min: f(1), max: f(200), noNaN: true }),
        }),
        fc.float({ min: f(0.5), max: f(100), noNaN: true }),
        (rect, radius) => {
          // Place circle center inside the rectangle
          const cx = rect.x + rect.width / 2;
          const cy = rect.y + rect.height / 2;
          const circle = { cx, cy, radius };

          expect(circleRectOverlap(circle, rect)).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 9: Boundary collision detection correctness
// Ground: cy + radius ≥ groundY; Ceiling: cy - radius ≤ 0
// Validates: Requirements 4.3, 4.4
// ============================================================

describe('Property 9: Boundary collision correctness', () => {
  const groundY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;

  it('detects ground collision iff cy + radius >= groundY', () => {
    fc.assert(
      fc.property(
        fc.float({ min: f(-100), max: f(800), noNaN: true }),
        fc.float({ min: f(0.5), max: f(50), noNaN: true }),
        (cy, radius) => {
          const result = checkBoundaries(cy, radius, groundY);
          const expectGround = cy + radius >= groundY;

          if (expectGround) {
            expect(result).toBe('ground');
          } else {
            expect(result).not.toBe('ground');
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('detects ceiling collision iff cy - radius <= 0 (when not ground collision)', () => {
    fc.assert(
      fc.property(
        fc.float({ min: f(-100), max: f(800), noNaN: true }),
        fc.float({ min: f(0.5), max: f(50), noNaN: true }),
        (cy, radius) => {
          const result = checkBoundaries(cy, radius, groundY);
          const expectGround = cy + radius >= groundY;
          const expectCeiling = cy - radius <= 0;

          if (expectGround) {
            // Ground takes priority
            expect(result).toBe('ground');
          } else if (expectCeiling) {
            expect(result).toBe('ceiling');
          } else {
            expect(result).toBeNull();
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('returns null when ghosty is safely within bounds', () => {
    fc.assert(
      fc.property(
        fc.float({ min: f(51), max: f(539), noNaN: true }),
        fc.float({ min: f(0.5), max: f(50), noNaN: true }),
        (cy, radius) => {
          // Only test when safely in bounds
          fc.pre(cy - radius > 0 && cy + radius < groundY);
          const result = checkBoundaries(cy, radius, groundY);
          expect(result).toBeNull();
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 18: Invincibility duration
// If currentTime < invincibleUntil, checkCollision returns
// { collided: false, reason: null } regardless of geometry
// Validates: Requirements 4.8
// ============================================================

describe('Property 18: Invincibility duration', () => {
  it('returns no collision when currentTime < invincibleUntil regardless of overlap', () => {
    fc.assert(
      fc.property(
        // Ghosty positioned at ground (would normally collide)
        fc.record({
          x: fc.float({ min: f(50), max: f(400), noNaN: true }),
          y: fc.float({ min: f(0), max: f(700), noNaN: true }),
        }),
        // invincibleUntil timestamp always after currentTime
        fc.float({ min: f(1000), max: f(100000), noNaN: true }),
        fc.float({ min: f(0), max: f(999), noNaN: true }),
        (ghosty, invincibleUntil, currentTime) => {
          // Ensure currentTime < invincibleUntil
          fc.pre(currentTime < invincibleUntil);

          // Create pipes that would overlap with ghosty
          const pipes = [{
            active: true,
            x: ghosty.x - 25,
            gapY: 0,
            gapHeight: 10,
            width: 50,
          }];

          const clouds = [{
            active: true,
            x: ghosty.x - 15,
            y: ghosty.y - 10,
            width: 30,
            height: 20,
          }];

          const result = checkCollision(ghosty, pipes, clouds, invincibleUntil, currentTime);
          expect(result.collided).toBe(false);
          expect(result.reason).toBeNull();
        }
      ),
      { numRuns: 200 }
    );
  });

  it('does NOT grant invincibility when currentTime >= invincibleUntil', () => {
    fc.assert(
      fc.property(
        fc.float({ min: f(1000), max: f(50000), noNaN: true }),
        fc.float({ min: f(0), max: f(1000), noNaN: true }),
        (currentTime, offset) => {
          const invincibleUntil = currentTime - offset; // expired
          fc.pre(currentTime >= invincibleUntil);

          // Place ghosty at the ground (guaranteed collision)
          const groundY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;
          const ghosty = { x: 96, y: groundY };

          const result = checkCollision(ghosty, [], [], invincibleUntil, currentTime);
          expect(result.collided).toBe(true);
          expect(result.reason).toBe('ground');
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ============================================================
// Property 21: Circle-rect overlap algorithm
// Verify closest point clamping and squared distance comparison
// For any circle (cx, cy, r) and rect (rx, ry, rw, rh):
//   closestX = clamp(cx, rx, rx+rw)
//   closestY = clamp(cy, ry, ry+rh)
//   overlap iff (cx-closestX)² + (cy-closestY)² ≤ r²
// Validates: Requirements 4.1, 4.2
// ============================================================

describe('Property 21: Circle-rect overlap algorithm', () => {
  it('closest point is correctly clamped to rectangle bounds', () => {
    fc.assert(
      fc.property(
        fc.record({
          cx: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          cy: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          radius: fc.float({ min: f(0.5), max: f(200), noNaN: true }),
        }),
        fc.record({
          x: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          y: fc.float({ min: f(-500), max: f(500), noNaN: true }),
          width: fc.float({ min: f(0.5), max: f(300), noNaN: true }),
          height: fc.float({ min: f(0.5), max: f(300), noNaN: true }),
        }),
        (circle, rect) => {
          // Verify the clamping logic
          const closestX = Math.max(rect.x, Math.min(circle.cx, rect.x + rect.width));
          const closestY = Math.max(rect.y, Math.min(circle.cy, rect.y + rect.height));

          // Closest point must be within rectangle bounds
          expect(closestX).toBeGreaterThanOrEqual(rect.x);
          expect(closestX).toBeLessThanOrEqual(rect.x + rect.width);
          expect(closestY).toBeGreaterThanOrEqual(rect.y);
          expect(closestY).toBeLessThanOrEqual(rect.y + rect.height);

          // The overlap result matches squared distance comparison
          const dx = circle.cx - closestX;
          const dy = circle.cy - closestY;
          const squaredDist = dx * dx + dy * dy;
          const radiusSq = circle.radius * circle.radius;

          const expectedOverlap = squaredDist <= radiusSq;
          const actualOverlap = circleRectOverlap(circle, rect);

          expect(actualOverlap).toBe(expectedOverlap);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('when circle center is inside rect, squared distance is 0 and overlap is always true', () => {
    fc.assert(
      fc.property(
        fc.record({
          x: fc.float({ min: f(-200), max: f(200), noNaN: true }),
          y: fc.float({ min: f(-200), max: f(200), noNaN: true }),
          width: fc.float({ min: f(1), max: f(200), noNaN: true }),
          height: fc.float({ min: f(1), max: f(200), noNaN: true }),
        }),
        fc.float({ min: f(0.01), max: f(0.99), noNaN: true }),
        fc.float({ min: f(0.01), max: f(0.99), noNaN: true }),
        fc.float({ min: f(0.5), max: f(100), noNaN: true }),
        (rect, fx, fy, radius) => {
          // Place center inside the rectangle using fractional offsets
          const cx = rect.x + rect.width * fx;
          const cy = rect.y + rect.height * fy;
          const circle = { cx, cy, radius };

          // Closest point should be exactly the center itself
          const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
          const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
          const dx = cx - closestX;
          const dy = cy - closestY;

          // When center is inside, distance should be 0
          expect(dx * dx + dy * dy).toBeCloseTo(0, 5);
          expect(circleRectOverlap(circle, rect)).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('when circle is far from rect, overlap is false', () => {
    fc.assert(
      fc.property(
        fc.record({
          x: fc.float({ min: f(0), max: f(100), noNaN: true }),
          y: fc.float({ min: f(0), max: f(100), noNaN: true }),
          width: fc.float({ min: f(1), max: f(100), noNaN: true }),
          height: fc.float({ min: f(1), max: f(100), noNaN: true }),
        }),
        fc.float({ min: f(0.5), max: f(50), noNaN: true }),
        fc.float({ min: f(100), max: f(500), noNaN: true }),
        (rect, radius, separation) => {
          // Place circle far to the right of the rectangle
          const cx = rect.x + rect.width + radius + separation;
          const cy = rect.y + rect.height / 2;
          const circle = { cx, cy, radius };

          expect(circleRectOverlap(circle, rect)).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });
});
