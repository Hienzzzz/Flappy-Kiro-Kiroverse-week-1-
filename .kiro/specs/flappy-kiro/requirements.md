# Requirements Document

## Introduction

Flappy Kiro is a retro-style endless side-scrolling browser game inspired by Flappy Bird. The player controls a ghost character (Ghosty) that must navigate through gaps between green pipes scrolling from right to left. The game features a hand-drawn/retro aesthetic with a light blue sky background, a dark blue/grey ground bar, and floating cloud obstacles in pipe gaps. The game tracks the current score and persists the high score across sessions.

## Glossary

- **Game_Engine**: The core browser-based game loop responsible for updating game state, rendering frames, and handling input
- **Ghosty**: The player-controlled ghost character sprite rendered from the ghosty.png asset
- **Pipe**: A green vertical obstacle that extends from either the top or bottom edge of the game canvas, leaving a gap for Ghosty to pass through
- **Pipe_Pair**: A matched set of one top Pipe and one bottom Pipe at the same horizontal position, with a navigable gap between them
- **Cloud_Obstacle**: A floating white cloud/block obstacle that appears within the gap of a Pipe_Pair
- **Score_Display**: The UI element at the bottom of the game canvas showing the current score and high score
- **Game_Canvas**: The HTML5 Canvas element where all game graphics are rendered
- **Ground_Bar**: The dark blue/grey horizontal bar rendered at the bottom of the Game_Canvas representing the ground
- **Audio_Manager**: The component responsible for loading and playing sound effects (jump.wav, game_over.wav)
- **Collision_Detector**: The component responsible for detecting overlap between Ghosty's circular hitbox and rectangular obstacle boundaries
- **High_Score_Store**: The browser localStorage mechanism used to persist the highest score achieved
- **Object_Pool**: A pre-allocated collection of reusable game objects (Pipe_Pairs, Cloud_Obstacles, Particles) that avoids garbage collection overhead by recycling instances instead of allocating new ones
- **Particle_Trail**: A visual effect consisting of small white dots that emit behind Ghosty and fade out over a short duration while the game is running
- **Screen_Shake**: A brief visual effect where the Game_Canvas rendering is offset by small random pixel values for a limited number of frames to convey impact
- **Main_Menu**: The initial game state displayed before the first game session, showing the game title, high score, and a prompt to start
- **Pause_State**: A game state where the game loop stops advancing game state and a "Paused" overlay is displayed, entered by pressing Escape or P during gameplay

## Requirements

### Requirement 1: Game Initialization

**User Story:** As a player, I want the game to load quickly in my browser and display a ready state, so that I can start playing immediately.

#### Acceptance Criteria

1. WHEN the web page is loaded, THE Game_Engine SHALL render the Game_Canvas at a fixed size of 480 pixels wide by 640 pixels tall, with a light blue sky background and the Ground_Bar at the bottom
2. WHEN the web page is loaded, THE Game_Engine SHALL display Ghosty at a starting position located horizontally at 20% of the Game_Canvas width from the left edge and vertically centered within the playable area between the top of the Game_Canvas and the top of the Ground_Bar
3. WHEN the web page is loaded, THE Audio_Manager SHALL preload the jump.wav and game_over.wav sound assets
4. WHEN the web page is loaded, THE Score_Display SHALL show "Score: 0 | High: X" where X is the value retrieved from the High_Score_Store
5. IF the High_Score_Store contains no previously saved value, THEN THE Score_Display SHALL show "Score: 0 | High: 0"
6. WHEN the web page is loaded, THE Game_Engine SHALL enter the pre-start state, displaying all visual elements but not scrolling obstacles or applying gravity to Ghosty until the player provides input

### Requirement 2: Player Input and Movement

**User Story:** As a player, I want to control Ghosty by tapping, clicking, or pressing spacebar, so that I can navigate through obstacles.

#### Acceptance Criteria

1. WHEN the player presses the spacebar key, THE Game_Engine SHALL replace Ghosty's current vertical velocity with an upward impulse of -300 pixels per second
2. WHEN the player clicks or taps the Game_Canvas, THE Game_Engine SHALL replace Ghosty's current vertical velocity with an upward impulse of -300 pixels per second
3. WHILE the game is running, THE Game_Engine SHALL apply a constant downward gravitational acceleration of 800 pixels per second squared to Ghosty each frame, increasing downward velocity up to a maximum terminal velocity of 500 pixels per second
4. WHEN Ghosty receives an upward velocity impulse, THE Audio_Manager SHALL play the jump.wav sound effect
5. WHILE the game is in the pre-start state, WHEN the player presses spacebar, clicks, or taps the Game_Canvas, THE Game_Engine SHALL transition to the running state and begin scrolling obstacles
6. WHILE Ghosty's current vertical velocity is negative (upward), WHEN the player triggers a jump input, THE Game_Engine SHALL apply the upward impulse at 80% of the normal impulse value to conserve momentum
7. WHILE the game is running, THE Game_Engine SHALL use linear interpolation between the previous frame position and the current physics position to calculate Ghosty's rendered position, providing sub-frame visual smoothness

### Requirement 3: Obstacle Generation and Scrolling

**User Story:** As a player, I want pipes and obstacles to scroll toward me endlessly, so that the game provides continuous challenge.

#### Acceptance Criteria

1. WHILE the game is running, THE Game_Engine SHALL generate Pipe_Pairs at a fixed horizontal interval of 350 pixels off the right edge of the Game_Canvas
2. WHILE the game is running, THE Game_Engine SHALL scroll all Pipe_Pairs from right to left at a base speed of 120 pixels per second
3. THE Game_Engine SHALL generate each Pipe_Pair with a vertical gap of 120 to 160 pixels, positioned randomly such that the gap remains fully within the playable area between the top of the Game_Canvas and the top of the Ground_Bar
4. THE Game_Engine SHALL render each Pipe as a green-colored rectangle extending from the canvas edge to the gap boundary
5. WHEN a Pipe_Pair scrolls completely off the left edge of the Game_Canvas, THE Game_Engine SHALL remove that Pipe_Pair from memory
6. THE Game_Engine SHALL place a Cloud_Obstacle within the gap of approximately 30% of generated Pipe_Pairs, positioned randomly within the gap area
7. WHILE the game is running, THE Game_Engine SHALL scroll each Cloud_Obstacle at an individual horizontal speed randomly assigned between 60% and 140% of the Pipe_Pair scroll speed, so that Cloud_Obstacles appear to move at varying depths relative to the Pipes
8. WHEN the player passes every 5 Pipe_Pairs, THE Game_Engine SHALL increase the Pipe_Pair scroll speed by 5% of the base speed, up to a maximum scroll speed of 250 pixels per second

### Requirement 4: Collision Detection

**User Story:** As a player, I want accurate collision detection, so that the game feels fair and responsive.

#### Acceptance Criteria

1. WHILE the game is running, THE Collision_Detector SHALL represent Ghosty as a circle with center at the sprite's center point and a fixed radius of 12 pixels, and SHALL check for overlap between this circle and the rectangular bounding boxes of all visible Pipes each frame
2. WHILE the game is running, THE Collision_Detector SHALL check for overlap between Ghosty's circular hitbox and the rectangular bounding boxes of all visible Cloud_Obstacles each frame
3. WHILE the game is running, THE Collision_Detector SHALL detect a ground collision when the bottom of Ghosty's circular hitbox (center.y + radius) reaches or exceeds the top edge of the Ground_Bar
4. WHILE the game is running, THE Collision_Detector SHALL detect a ceiling violation when the top of Ghosty's circular hitbox (center.y - radius) is less than or equal to zero
5. WHEN the Collision_Detector detects any overlap or boundary violation, THE Game_Engine SHALL transition to the game-over state within the same frame
6. THE Collision_Detector SHALL represent all Pipes and Cloud_Obstacles as axis-aligned rectangles defined by their x, y, width, and height properties
7. WHEN a collision is detected, THE Game_Engine SHALL rotate the Ghosty sprite in a tumble animation over 500 milliseconds before displaying the game over screen
8. WHEN the game transitions from the game-over state to the running state via restart, THE Game_Engine SHALL grant Ghosty 1 second of invincibility during which the Collision_Detector SHALL ignore all overlaps and boundary violations
9. WHILE Ghosty is in the invincibility period, THE Game_Engine SHALL render Ghosty with a flashing visual effect by toggling Ghosty's visibility every 100 milliseconds

### Requirement 5: Scoring System

**User Story:** As a player, I want to see my score increase as I pass obstacles, so that I can track my progress and compete with myself.

#### Acceptance Criteria

1. WHEN the horizontal center of Ghosty crosses the horizontal midpoint of a Pipe_Pair for the first time, THE Game_Engine SHALL increment the current score by one and mark that Pipe_Pair as scored so that it cannot be counted again
2. WHILE the game is running, THE Score_Display SHALL render the current score and high score in the format "Score: X | High: Y" at the bottom of the Game_Canvas, updating within the same frame that the score changes
3. WHEN the game transitions to the game-over state, IF the current score is greater than or equal to the value in the High_Score_Store, THEN THE Game_Engine SHALL update the High_Score_Store with the new high score
4. THE High_Score_Store SHALL persist the high score value in browser localStorage so that the value survives page reloads
5. IF the High_Score_Store cannot read a valid numeric value from browser localStorage, THEN THE Game_Engine SHALL treat the high score as 0

### Requirement 6: Game Over and Restart

**User Story:** As a player, I want clear feedback when I lose and an easy way to restart, so that I can quickly try again.

#### Acceptance Criteria

1. WHEN the game transitions to the game-over state, THE Audio_Manager SHALL play the game_over.wav sound effect
2. WHEN the game transitions to the game-over state, THE Game_Engine SHALL stop scrolling obstacles, stop applying physics to Ghosty, and freeze Ghosty at the position where the collision occurred
3. WHEN the game transitions to the game-over state, THE Game_Engine SHALL display a "Game Over" message centered on the Game_Canvas, rendered above all other game elements
4. WHILE the game is in the game-over state, WHEN the player provides input at least 500 milliseconds after the game-over state began, THE Game_Engine SHALL reset the game state to match the initial pre-start state: Ghosty returned to the default starting position, current score set to 0, all Pipe_Pairs and Cloud_Obstacles removed from the Game_Canvas, and the Score_Display updated to show "Score: 0 | High: X" where X is the current High_Score_Store value
5. WHILE the game is in the game-over state, IF the player provides input before 500 milliseconds have elapsed since the game-over state began, THEN THE Game_Engine SHALL ignore that input

### Requirement 7: Visual Rendering

**User Story:** As a player, I want the game to have a retro hand-drawn aesthetic, so that it feels charming and nostalgic.

#### Acceptance Criteria

1. THE Game_Engine SHALL render the background as a solid light blue color filling the entire Game_Canvas behind all other elements
2. THE Game_Engine SHALL render the Ground_Bar as a solid dark blue/grey horizontal bar spanning the full width of the Game_Canvas at the bottom, with a fixed height between 40 and 60 pixels
3. THE Game_Engine SHALL render Ghosty using the ghosty.png sprite asset at a fixed size of 32x32 pixels
4. THE Game_Engine SHALL render all Pipes as green-colored filled rectangles with a consistent width between 40 and 60 pixels
5. THE Game_Engine SHALL render Cloud_Obstacles as semi-transparent white-colored filled rectangles with an alpha opacity between 0.4 and 0.7, positioned within the gap of their associated Pipe_Pair
6. THE Game_Engine SHALL render elements in the following back-to-front order: background, Pipes, Cloud_Obstacles, Ground_Bar, Ghosty, Score_Display
7. THE Game_Engine SHALL use requestAnimationFrame to schedule each render pass, targeting a frame rate of 60 frames per second

### Requirement 8: Game Loop and Performance

**User Story:** As a player, I want the game to run smoothly without stuttering, so that gameplay feels responsive.

#### Acceptance Criteria

1. THE Game_Engine SHALL use requestAnimationFrame to drive the game loop, targeting a consistent 60 frames per second
2. THE Game_Engine SHALL calculate delta time between frames and cap the delta time to a maximum of 50 milliseconds, using delta-time-based movement to ensure game object positions update proportionally to elapsed time regardless of frame rate
3. THE Game_Engine SHALL execute the update-render cycle in this order each frame: process input, update physics, detect collisions, render frame
4. WHEN the browser tab loses focus, THE Game_Engine SHALL pause the game loop and stop advancing game state
5. WHEN the browser tab regains focus, THE Game_Engine SHALL resume the game loop with the delta time reset to zero for that frame to prevent accumulated time from causing objects to skip positions
6. THE Game_Engine SHALL use object pooling for Pipe_Pairs, Cloud_Obstacles, and Particles to avoid garbage collection pauses by reusing objects from a pre-allocated pool instead of creating and discarding them each frame
7. THE Renderer SHALL batch all draw calls of the same type together (all pipes in one pass, all clouds in one pass, all particles in one pass) to minimize canvas state changes and improve rendering throughput

### Requirement 9: Game State Management

**User Story:** As a player, I want a main menu, pause functionality, and an enhanced game over screen, so that I have clear control over my game session.

#### Acceptance Criteria

1. WHEN the game is launched for the first time, THE Game_Engine SHALL display the Main_Menu showing the game title "Flappy Kiro", the high score retrieved from the High_Score_Store, and a "Press to Start" prompt
2. WHILE the Main_Menu is displayed, WHEN the player presses spacebar, clicks, or taps the Game_Canvas, THE Game_Engine SHALL transition to the running state
3. WHILE the game is in the running state, WHEN the player presses the Escape key or the P key, THE Game_Engine SHALL transition to the Pause_State
4. WHILE the game is in the Pause_State, THE Game_Engine SHALL stop advancing game state and display a semi-transparent "Paused" overlay centered on the Game_Canvas above all game elements
5. WHILE the game is in the Pause_State, WHEN the player presses the Escape key or the P key, THE Game_Engine SHALL resume the running state with the delta time reset to zero for that frame
6. WHEN the game transitions to the game-over state, THE Game_Engine SHALL display the final score, the current high score, and a "Press to Restart" prompt centered on the Game_Canvas
7. WHEN the game transitions to the game-over state, IF the current score is greater than the value in the High_Score_Store, THEN THE Game_Engine SHALL display a "New High Score!" message on the game over screen

### Requirement 10: Audio and Visual Feedback

**User Story:** As a player, I want rich audio and visual feedback, so that the game feels engaging and responsive.

#### Acceptance Criteria

1. WHEN the current score increments, THE Audio_Manager SHALL play a short chime sound effect
2. THE Audio_Manager SHALL support an optional looping background music track that plays during the running state
3. WHEN the player toggles the music setting, THE Audio_Manager SHALL start or stop the background music track accordingly
4. WHEN a collision is detected, THE Game_Engine SHALL apply a Screen_Shake effect by offsetting the Game_Canvas rendering by random values between negative 3 and positive 3 pixels for a duration of 5 to 10 frames
5. WHILE the game is in the running state, THE Game_Engine SHALL emit a Particle_Trail behind Ghosty consisting of small white circular dots that spawn at Ghosty's trailing edge and fade to zero opacity over 300 milliseconds
6. WHEN the current score increments, THE Game_Engine SHALL display a "+1" text animation near the scored Pipe_Pair that floats upward and fades to zero opacity over 500 milliseconds
