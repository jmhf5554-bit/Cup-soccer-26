export const WORLD_WIDTH = 1800;
export const WORLD_HEIGHT = 1120;

// Playable pitch bounds matching pitch_lines.png
export const PITCH_LEFT = 100;
export const PITCH_RIGHT = 1700;
export const PITCH_TOP = 80;
export const PITCH_BOTTOM = 1040;
export const PITCH_WIDTH = PITCH_RIGHT - PITCH_LEFT;   // 1600
export const PITCH_HEIGHT = PITCH_BOTTOM - PITCH_TOP;  // 960
export const PITCH_CENTER_X = (PITCH_LEFT + PITCH_RIGHT) / 2; // 900
export const PITCH_CENTER_Y = (PITCH_TOP + PITCH_BOTTOM) / 2; // 560

// Goal dimensions (7v7 regulation arcade)
export const GOAL_HALF_HEIGHT = 110; // Total mouth = 220px (y: 450..670)
export const GOAL_TOP = PITCH_CENTER_Y - GOAL_HALF_HEIGHT;    // 450
export const GOAL_BOTTOM = PITCH_CENTER_Y + GOAL_HALF_HEIGHT; // 670
export const GOAL_DEPTH = 68;
export const GOAL_CROSSBAR_HEIGHT = 56; // virtual z height
export const GOAL_POST_RADIUS = 7;

// Penalty areas & spots
export const PENALTY_BOX_WIDTH = 230;
export const PENALTY_BOX_HALF_HEIGHT = 240; // y: 320..800
export const PENALTY_BOX_TOP = PITCH_CENTER_Y - PENALTY_BOX_HALF_HEIGHT;
export const PENALTY_BOX_BOTTOM = PITCH_CENTER_Y + PENALTY_BOX_HALF_HEIGHT;
export const GOAL_AREA_WIDTH = 85;
export const GOAL_AREA_HALF_HEIGHT = 130; // y: 430..690
export const PENALTY_SPOT_OFFSET = 165;
export const CENTER_CIRCLE_RADIUS = 135;

// Entity physical radii
export const PLAYER_RADIUS = 16;
export const BALL_RADIUS = 9.5;
export const DRIBBLE_OFFSET = 22;

// Fixed physics timestep (60 Hz)
export const FIXED_DT = 1 / 60;
