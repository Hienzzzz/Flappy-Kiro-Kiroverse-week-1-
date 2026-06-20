# Requirements Document

## Introduction

Enhanced Gameplay adds four major features to the existing Flappy Kiro game: an improved parallax cloud system with distinct depth layers, an "Impossible Mode" triggered by red gravity-reversal gates, a laser mechanic that allows Ghosty to destroy pipe sections, and a rich multi-layer parallax background replacing the solid sky. These features increase visual depth and introduce new gameplay mechanics that reward skill and timing.

## Glossary

- **Game_Engine**: The core browser-based game loop responsible for updating game state, rendering frames, and handling input
- **Ghosty**: The player-controlled ghost character sprite rendered from the ghosty.png asset
- **Pipe_Pair**: A matched set of one top Pipe and one bottom Pipe at the same horizontal position, with a navigable gap between them
- **Background_Layer**: A parallax scrolling visual layer rendered behind gameplay elements, representing distant scenery such as mountains or hills
- **Parallax_Cloud**: A decorative semi-transparent cloud rendered at varying depths, with scroll speed and opacity determined by its assigned depth layer
- **Red_Gate**: A special red-colored gate obstacle that appears in the pipe gap and triggers gravity reversal when Ghosty passes through it
- **Gravity_Reversal**: A temporary 10-second gameplay mode where gravitational acceleration is inverted, causing Ghosty to fall upward
- **Reversal_Timer**: A countdown UI element displayed in the top-left corner showing the remaining seconds of the Gravity_Reversal effect
- **Laser**: A projectile fired horizontally from Ghosty that destroys a section of pipe on contact, creating a passable hole
- **Laser_Recharge_Timer**: A countdown UI element displayed in the bottom-left corner showing the remaining seconds until the Laser is ready to fire again
- **Pipe_Hole**: A section of a Pipe that has been destroyed by the Laser, allowing Ghosty to pass through without collision
- **Collision_Detector**: The component responsible for detecting overlap between Ghosty's circular hitbox and rectangular obstacle boundaries
- **Renderer**: The component responsible for drawing all visual elements to the Game_Canvas in the correct z-order

## Requirements

### Requirement 1: Enhanced Parallax Background

**User Story:** As a player, I want a visually rich scrolling background with mountains and layered scenery, so that the game world feels deeper and more immersive.

#### Acceptance Criteria

1. THE Renderer SHALL replace the solid light blue background with a gradient sky transitioning from a lighter blue at the top to a slightly darker blue at the bottom of the Game_Canvas
2. THE Renderer SHALL render at least three distinct Background_Layers behind all gameplay elements: a far mountain silhouette layer occupying the bottom 40% of the Game_Canvas, a mid-distance hill layer occupying the bottom 30% of the Game_Canvas, and a near foreground hill layer occupying the bottom 20% of the Game_Canvas
3. WHILE the game is in the running state, THE Game_Engine SHALL scroll the far Background_Layer at 10% of the current pipe scroll speed, the mid Background_Layer at 25% of the current pipe scroll speed, and the near Background_Layer at 40% of the current pipe scroll speed
4. THE Renderer SHALL render each Background_Layer as filled silhouette shapes using progressively darker shades: the far layer at alpha 0.3, the mid layer at alpha 0.5, and the near layer at alpha 0.7
5. THE Renderer SHALL tile each Background_Layer horizontally using segments at least as wide as the Game_Canvas so that scrolling produces a seamless continuous landscape with no visible gaps or seams between segments
6. THE Game_Engine SHALL store all Background_Layer speed ratios and alpha values in CONFIG as named constants
7. WHILE the game is in the menu, paused, dying, or gameover state, THE Game_Engine SHALL stop scrolling all Background_Layers and maintain their current horizontal positions
8. WHEN the game resets after game over, THE Game_Engine SHALL reset all Background_Layer horizontal positions to their initial offsets

### Requirement 2: Enhanced Parallax Clouds

**User Story:** As a player, I want semi-transparent clouds at different visual depths scrolling at varying speeds, so that the sky feels layered and alive.

#### Acceptance Criteria

1. THE Game_Engine SHALL generate Parallax_Clouds in three depth categories: far clouds with alpha 0.2 to 0.3 scrolling at 15% to 25% of current pipe speed, mid clouds with alpha 0.4 to 0.5 scrolling at 40% to 60% of current pipe speed, and near clouds with alpha 0.6 to 0.8 scrolling at 80% to 120% of current pipe speed
2. WHILE the game is in the running state, THE Game_Engine SHALL maintain between 3 and 8 Parallax_Clouds visible on screen at any time, spawning a new cloud at a random vertical position between 10% and 60% of the Game_Canvas height when an existing cloud scrolls fully past the left edge, with the new cloud positioned between 0 and 50 pixels beyond the right edge of the Game_Canvas
3. THE Renderer SHALL render far Parallax_Clouds behind all Background_Layers, mid Parallax_Clouds between the mid and near Background_Layers, and near Parallax_Clouds in front of all Background_Layers but behind Pipe_Pairs
4. THE Renderer SHALL render each Parallax_Cloud as a white shape with a corner radius of 10 pixels, with far clouds sized between 60 and 80 pixels wide and 20 and 30 pixels tall, mid clouds sized between 80 and 120 pixels wide and 30 and 40 pixels tall, and near clouds sized between 120 and 150 pixels wide and 40 and 50 pixels tall
5. THE Game_Engine SHALL use object pooling for Parallax_Clouds to avoid garbage collection pauses, pre-allocating a pool of at least 10 cloud objects
6. THE Game_Engine SHALL store all Parallax_Cloud speed ranges, alpha ranges, size ranges, and count limits in CONFIG as named constants
7. THE Collision_Detector SHALL exclude all Parallax_Clouds from collision checks, ensuring they never trigger a collision with Ghosty
8. WHEN the game transitions to the running state for the first time or after a reset, THE Game_Engine SHALL pre-populate the screen with a random number of Parallax_Clouds between 3 and 6 distributed at random horizontal positions across the full canvas width

### Requirement 3: Impossible Mode (Gravity Reversal)

**User Story:** As a player, I want a challenging gravity reversal mechanic triggered by special red gates, so that the game provides unexpected moments of intense difficulty.

#### Acceptance Criteria

1. THE Game_Engine SHALL generate a Red_Gate within the gap of a Pipe_Pair with a probability of 10% per generated Pipe_Pair, positioned to span the full width of the pipe (50 pixels) and the full height of the gap (CONFIG.GAP_SIZE pixels), and THE Collision_Detector SHALL NOT treat the Red_Gate as a collidable obstacle
2. THE Renderer SHALL render the Red_Gate as a red-colored filled rectangle with alpha 0.8, differentiated from Pipes by color and from Cloud_Obstacles by opacity and size
3. WHEN Ghosty's center crosses the horizontal midpoint of a Red_Gate, THE Game_Engine SHALL activate Gravity_Reversal for a duration of 10 seconds
4. WHILE Gravity_Reversal is active, THE Game_Engine SHALL invert the gravitational acceleration so that Ghosty accelerates upward at 800 pixels per second squared, with terminal velocity of 500 pixels per second in the upward direction; WHILE Gravity_Reversal is NOT active, THE Game_Engine SHALL apply only the normal downward gravity and terminal velocity values
5. WHILE Gravity_Reversal is active, WHEN the player triggers a jump input, THE Game_Engine SHALL apply a downward impulse of positive 300 pixels per second instead of the normal upward impulse
6. WHILE Gravity_Reversal is active, THE Collision_Detector SHALL detect a ceiling violation when Ghosty's top edge reaches the top of the Game_Canvas and SHALL detect a ground collision when Ghosty's bottom edge reaches the Ground_Bar, triggering a transition to the dying state using the same boundary rules as normal mode
7. WHILE Gravity_Reversal is active, THE Renderer SHALL display the Reversal_Timer in the top-left corner of the Game_Canvas showing the remaining whole seconds in the format "⏱ Xs" where X is the number of seconds remaining
8. WHEN the 10-second Gravity_Reversal duration expires, THE Game_Engine SHALL restore normal gravitational acceleration immediately and SHALL preserve Ghosty's current velocity magnitude, reversing its direction to point downward
9. WHILE Gravity_Reversal is active, IF Ghosty passes through another Red_Gate, THEN THE Game_Engine SHALL reset the Gravity_Reversal duration to 10 seconds from the current moment
10. THE Renderer SHALL render the Reversal_Timer text in red color with a font size of 16 pixels, positioned 10 pixels from the top edge and 10 pixels from the left edge of the Game_Canvas
11. THE Game_Engine SHALL store the Red_Gate generation probability, Gravity_Reversal duration, and timer display position in CONFIG as named constants
12. WHEN the game resets after game over, THE Game_Engine SHALL deactivate Gravity_Reversal and restore all physics to normal defaults

### Requirement 4: Laser Mechanic

**User Story:** As a player, I want a laser that can destroy pipe sections to create escape routes, so that I have a strategic tool to survive difficult situations.

#### Acceptance Criteria

1. WHEN the player presses the L key and the Laser is fully charged, THE Game_Engine SHALL fire a single Laser projectile horizontally from Ghosty's center position (ghosty.x, ghosty.y) traveling from left to right at 600 pixels per second, ignoring held-key repeat events
2. WHEN a Laser projectile contacts a Pipe, THE Game_Engine SHALL create a Pipe_Hole in the contacted Pipe with a height of 80 pixels centered at the vertical position where the Laser made contact, clamped so the hole does not extend beyond the pipe's top or bottom edge, and SHALL remove the Laser projectile
3. WHILE a Pipe_Hole exists on a Pipe, THE Collision_Detector SHALL exclude the Pipe_Hole region from collision checks, allowing Ghosty to pass through the hole without triggering a collision
4. WHEN the Laser is fired, THE Game_Engine SHALL set the Laser recharge duration to 20 seconds, during which the Laser cannot be fired again
5. IF the player presses the L key while the Laser is recharging, THEN THE Game_Engine SHALL ignore the input and not fire a Laser projectile
6. WHILE the Laser is recharging, THE Renderer SHALL display the Laser_Recharge_Timer in the bottom-left corner of the Game_Canvas showing the remaining whole seconds in the format "🔋 Xs" where X is the number of seconds remaining until fully charged
7. WHEN the Laser is fully charged and ready to fire, THE Renderer SHALL display "🔋 READY" in the bottom-left corner of the Game_Canvas in green color
8. THE Renderer SHALL render the Laser projectile as a horizontal bright green line with a width of 30 pixels and height of 4 pixels
9. THE Renderer SHALL render a Pipe_Hole as a gap in the pipe rectangle, maintaining the pipe's green color above and below the hole
10. THE Game_Engine SHALL store the Laser travel speed, Pipe_Hole height, recharge duration, and projectile dimensions in CONFIG as named constants
11. WHEN the game starts for the first time, THE Game_Engine SHALL initialize the Laser in the fully charged state with no active Laser projectile on screen
12. WHEN the game resets after game over, THE Game_Engine SHALL reset the Laser to the fully charged state and remove any active Laser projectile and existing Pipe_Holes
13. THE Renderer SHALL render the Laser_Recharge_Timer text with a font size of 14 pixels, positioned 10 pixels from the bottom edge and 10 pixels from the left edge of the Game_Canvas
14. IF the Laser projectile travels off the right edge of the Game_Canvas without hitting a Pipe, THEN THE Game_Engine SHALL remove the Laser projectile

### Requirement 5: Visual Rendering Order

**User Story:** As a player, I want all new visual elements to layer correctly with existing elements, so that the scene looks coherent and polished.

#### Acceptance Criteria

1. THE Renderer SHALL draw elements every frame in the following back-to-front order: sky gradient, far Background_Layer, far Parallax_Clouds, mid Background_Layer, mid Parallax_Clouds, near Background_Layer, near Parallax_Clouds, Pipe_Pairs (including Pipe_Holes rendered as gaps within their respective Pipe), Red_Gates, Cloud_Obstacles, Laser projectile, Particles, Ground_Bar, Ghosty, Score popups, Reversal_Timer, Laser_Recharge_Timer, Score display, Overlays
2. WHILE Screen_Shake is active, THE Renderer SHALL apply the screen shake translation offset to the canvas context before any draw calls and restore the context after all draw calls, so that all rendered layers shift by the same offset
3. WHILE Gravity_Reversal is active, THE Renderer SHALL draw a red-tinted rectangle with alpha 0.05 covering the entire Game_Canvas immediately after the near Parallax_Clouds layer and before the Pipe_Pairs layer in the rendering order

### Requirement 6: Configuration Constants

**User Story:** As a developer, I want all new gameplay parameters defined in CONFIG, so that tuning and balancing the new features requires changing only one file.

#### Acceptance Criteria

1. THE Game_Engine SHALL define the following constants in CONFIG for the enhanced background with default values: BG_LAYER_FAR_SPEED_RATIO (0.1), BG_LAYER_MID_SPEED_RATIO (0.25), BG_LAYER_NEAR_SPEED_RATIO (0.4), BG_LAYER_FAR_ALPHA (0.3), BG_LAYER_MID_ALPHA (0.5), BG_LAYER_NEAR_ALPHA (0.7)
2. THE Game_Engine SHALL define the following constants in CONFIG for parallax clouds with default values: PARALLAX_CLOUD_POOL_SIZE (10), PARALLAX_CLOUD_MIN_COUNT (3), PARALLAX_CLOUD_MAX_COUNT (8), PARALLAX_CLOUD_FAR_SPEED_MIN (0.15), PARALLAX_CLOUD_FAR_SPEED_MAX (0.25), PARALLAX_CLOUD_FAR_ALPHA_MIN (0.2), PARALLAX_CLOUD_FAR_ALPHA_MAX (0.3), PARALLAX_CLOUD_MID_SPEED_MIN (0.4), PARALLAX_CLOUD_MID_SPEED_MAX (0.6), PARALLAX_CLOUD_MID_ALPHA_MIN (0.4), PARALLAX_CLOUD_MID_ALPHA_MAX (0.5), PARALLAX_CLOUD_NEAR_SPEED_MIN (0.8), PARALLAX_CLOUD_NEAR_SPEED_MAX (1.2), PARALLAX_CLOUD_NEAR_ALPHA_MIN (0.6), PARALLAX_CLOUD_NEAR_ALPHA_MAX (0.8)
3. THE Game_Engine SHALL define the following constants in CONFIG for gravity reversal with default values: RED_GATE_CHANCE (0.1), GRAVITY_REVERSAL_DURATION (10000 milliseconds), GRAVITY_REVERSAL_ACCELERATION (800), GRAVITY_REVERSAL_TERMINAL_VELOCITY (500), GRAVITY_REVERSAL_JUMP_VELOCITY (300), REVERSAL_TIMER_X (10), REVERSAL_TIMER_Y (10)
4. THE Game_Engine SHALL define the following constants in CONFIG for the laser mechanic with default values: LASER_SPEED (600), LASER_WIDTH (30), LASER_HEIGHT (4), PIPE_HOLE_HEIGHT (80), LASER_RECHARGE_DURATION (20000 milliseconds), LASER_TIMER_X (10), LASER_TIMER_Y (10)
5. WHEN any gameplay feature reads a numeric parameter, THE Game_Engine SHALL reference the corresponding CONFIG constant rather than a hard-coded literal, so that modifying config.js alone changes runtime behavior without editing game.js
