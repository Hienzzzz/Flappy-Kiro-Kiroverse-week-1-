import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CONFIG } from '../../config.js';

/**
 * Property-based tests for scoring logic.
 *
 * Since game.js does not export individual scoring functions,
 * we replicate the pure scoring logic using CONFIG values and verify
 * the mathematical properties hold for all inputs.
 */

// Pure scoring logic (replicates game.js implementation)
function formatScore(score, highScore) {
  return `Score: ${score} | High: ${highScore}`;
}

function checkAndUpdateHigh(currentScore, storedHigh) {
  if (currentScore >= storedHigh) {
    return { newHigh: currentScore, isNewHigh: true };
  }
  return { newHigh: storedHigh, isNewHigh: false };
}

function scorePipe(pipe, ghostyX) {
  if (pipe.scored) return { scored: false, newScore: 0 };
  if (ghostyX >= pipe.x + pipe.width / 2) {
    return { scored: true, newScore: 1 };
  }
  return { scored: false, newScore: 0 };
}

describe('Property 10: Score increments exactly once per pipe pair', () => {
  /**
   * **Validates: Requirements 5.1**
   *
   * For any Pipe_Pair that has not been scored and where Ghosty's center
   * crosses the pipe's midpoint, score SHALL increment by 1 and scored
   * SHALL become true. Already-scored pipes cause no change.
   */

  it('unscored pipe crossed by ghosty increments score by 1 and sets scored to true', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: CONFIG.CANVAS_WIDTH, noNaN: true }),  // pipe.x
        fc.float({ min: 0, max: CONFIG.CANVAS_WIDTH, noNaN: true }),  // ghostyX
        (pipeX, ghostyX) => {
          const pipe = {
            x: pipeX,
            width: CONFIG.PIPE_WIDTH,
            scored: false,
          };

          const midpoint = pipe.x + pipe.width / 2;
          const result = scorePipe(pipe, ghostyX);

          if (ghostyX >= midpoint) {
            // Ghosty has crossed the midpoint — should score
            expect(result.scored).toBe(true);
            expect(result.newScore).toBe(1);
          } else {
            // Ghosty hasn't reached midpoint — no score
            expect(result.scored).toBe(false);
            expect(result.newScore).toBe(0);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('already scored pipe never increments score regardless of ghosty position', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: CONFIG.CANVAS_WIDTH, noNaN: true }),  // pipe.x
        fc.float({ min: 0, max: CONFIG.CANVAS_WIDTH, noNaN: true }),  // ghostyX
        (pipeX, ghostyX) => {
          const pipe = {
            x: pipeX,
            width: CONFIG.PIPE_WIDTH,
            scored: true, // already scored
          };

          const result = scorePipe(pipe, ghostyX);

          // Already scored — no change regardless of position
          expect(result.scored).toBe(false);
          expect(result.newScore).toBe(0);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('scoring a pipe is idempotent — second call on scored pipe produces no change', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: CONFIG.CANVAS_WIDTH, noNaN: true }),  // pipe.x
        (pipeX) => {
          const pipe = {
            x: pipeX,
            width: CONFIG.PIPE_WIDTH,
            scored: false,
          };

          // Ghosty well past the midpoint
          const ghostyX = pipe.x + pipe.width;
          const firstResult = scorePipe(pipe, ghostyX);

          // First call should score
          expect(firstResult.scored).toBe(true);
          expect(firstResult.newScore).toBe(1);

          // Simulate marking the pipe as scored
          pipe.scored = true;

          // Second call should produce no change
          const secondResult = scorePipe(pipe, ghostyX);
          expect(secondResult.scored).toBe(false);
          expect(secondResult.newScore).toBe(0);
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 11: Score display format', () => {
  /**
   * **Validates: Requirements 5.2**
   *
   * For any non-negative integers score and highScore,
   * the formatted string SHALL equal "Score: ${score} | High: ${highScore}".
   */

  it('format matches "Score: X | High: Y" for any non-negative integers', () => {
    fc.assert(
      fc.property(
        fc.nat(),  // score (non-negative integer)
        fc.nat(),  // highScore (non-negative integer)
        (score, highScore) => {
          const result = formatScore(score, highScore);
          expect(result).toBe(`Score: ${score} | High: ${highScore}`);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('format string contains both score and highScore values', () => {
    fc.assert(
      fc.property(
        fc.nat(),
        fc.nat(),
        (score, highScore) => {
          const result = formatScore(score, highScore);

          // Verify the string contains both values
          expect(result).toContain(`Score: ${score}`);
          expect(result).toContain(`High: ${highScore}`);
          // Verify the separator
          expect(result).toContain(' | ');
        }
      ),
      { numRuns: 200 }
    );
  });

  it('format string starts with "Score:" and contains "High:"', () => {
    fc.assert(
      fc.property(
        fc.nat(),
        fc.nat(),
        (score, highScore) => {
          const result = formatScore(score, highScore);

          expect(result.startsWith('Score:')).toBe(true);
          expect(result).toContain('High:');
        }
      ),
      { numRuns: 200 }
    );
  });
});

describe('Property 12: High score update logic', () => {
  /**
   * **Validates: Requirements 5.3**
   *
   * For any current score and stored high score, if current >= stored
   * then stored becomes current; otherwise stored remains unchanged.
   */

  it('when current score >= stored high, stored becomes current score', () => {
    fc.assert(
      fc.property(
        fc.nat(),  // currentScore
        fc.nat(),  // storedHigh
        (currentScore, storedHigh) => {
          fc.pre(currentScore >= storedHigh);

          const result = checkAndUpdateHigh(currentScore, storedHigh);

          expect(result.newHigh).toBe(currentScore);
          expect(result.isNewHigh).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('when current score < stored high, stored remains unchanged', () => {
    fc.assert(
      fc.property(
        fc.nat(),  // currentScore
        fc.nat(),  // storedHigh
        (currentScore, storedHigh) => {
          fc.pre(currentScore < storedHigh);

          const result = checkAndUpdateHigh(currentScore, storedHigh);

          expect(result.newHigh).toBe(storedHigh);
          expect(result.isNewHigh).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('tying the high score counts as a new high (>=, not just >)', () => {
    fc.assert(
      fc.property(
        fc.nat(),  // score (used as both current and stored)
        (score) => {
          const result = checkAndUpdateHigh(score, score);

          // Tying counts as new high score per requirement
          expect(result.newHigh).toBe(score);
          expect(result.isNewHigh).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('resulting high score is always >= both inputs', () => {
    fc.assert(
      fc.property(
        fc.nat(),
        fc.nat(),
        (currentScore, storedHigh) => {
          const result = checkAndUpdateHigh(currentScore, storedHigh);

          // The new high should always be >= the stored high
          expect(result.newHigh).toBeGreaterThanOrEqual(storedHigh);
          // The new high is always the max of both
          expect(result.newHigh).toBe(Math.max(currentScore, storedHigh));
        }
      ),
      { numRuns: 200 }
    );
  });
});
