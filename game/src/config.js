// Fixed constants for Starfall Survey: one place for every number the rules use,
// so tuning never hides inside gameplay code.
export const STEP = 1 / 60;
export const DEFAULT_SEED = 20261204;

/** Logical canvas size the renderer scales to the window. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** The star system is this wide in world units; the camera follows the ship. */
export const WORLD_RADIUS = 3400;

/** Mission window in seconds: survey the system before it closes. */
export const MISSION_TIME = 480;
/** Survey points needed to complete the mission. */
export const SURVEY_TARGET = 100;
/** Seconds before the solar flare when the warning starts flashing. */
export const FLARE_WARN = 30;
/** Mission second at which the solar flare hits. */
export const FLARE_AT = 240;
/** Hull lost to the flare unless docked in the station's shield. */
export const FLARE_DAMAGE = 15;
/** Distance from the station inside which its shield covers the ship. */
export const SHIELD_RADIUS = 320;

export const FUEL_MAX = 100;
export const HULL_MAX = 100;
/** Fuel burned per second of full thrust. */
export const THRUST_FUEL = 3.2;
/** Thrust acceleration in world units per second squared. */
export const THRUST_ACCEL = 230;
/** Rotation speed in radians per second. */
export const TURN_RATE = 3.4;
/** Brake deceleration in world units per second squared. */
export const BRAKE_ACCEL = 180;
/** Tiny drift damping so the ship never coasts forever. */
export const DRAG = 0.05;
/** Top speed in world units per second; thrust past it does nothing. */
export const MAX_SPEED = 340;
/** Fuel per second scooped while skimming a gas giant. */
export const SCOOP_RATE = 9;
/** Fuel per second refilled while docked at the station. */
export const REFUEL_RATE = 22;
/** Fuel a jump-drive hop costs. */
export const JUMP_FUEL = 15;

/** How close the ship must be to scan a site. */
export const SCAN_RANGE = 300;
/** How close the ship must be to survey/collect a site. */
export const COLLECT_RANGE = 170;
/** Seconds a scan takes to complete. */
export const SCAN_TIME = 1.5;
/** A site's survey value is hidden until it is scanned. */
export const SCAN_HIDDEN = true;

export const BEST_KEY = 'starfall-survey-best';
