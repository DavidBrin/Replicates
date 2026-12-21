/**
 * The input layer's public surface (SPEC §9): three sources and the hub that
 * merges them. The runner builds one hub from the three sources and drains it
 * once per tick; the React touch deck drives the touch source.
 */
export * from "./types";
export { KEY_BINDINGS, createKeyboard, isDir, type KeyboardSource } from "./keyboard";
export { AXIS_SWITCH, STICK_ENGAGE, STICK_RELEASE, createGamepad, stickDir } from "./gamepad";
export {
  SWIPE_THRESHOLD_PX,
  SwipeTracker,
  createTouch,
  dpadDirection,
  type SwipeEnd,
  type TouchSource,
} from "./touch";
export {
  DEFAULT_REPEAT_DELAY,
  DEFAULT_REPEAT_EVERY,
  createInputHub,
  type InputHub,
  type InputHubOptions,
} from "./merge";
