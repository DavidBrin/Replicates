import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHoldButton, type HoldButton } from "./button.ts";

let surface: HTMLElement; let button: HoldButton; let active: boolean;
beforeEach(() => {
  surface = document.body.appendChild(document.createElement("div"));
  active = true;
  button = createHoldButton(surface, () => active);
});
afterEach(() => { button.dispose(); document.body.replaceChildren(); });

const key = (type: "keydown" | "keyup", code: string, target: EventTarget = window, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};
const pointer = (type: string, target: EventTarget, pointerType = "touch", mouseButton = 0, pointerId = 1) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: mouseButton });
  Object.defineProperties(e, { pointerType: { value: pointerType }, pointerId: { value: pointerId } });
  target.dispatchEvent(e);
};

describe("hold button", () => {
  it.each(["Space", "ArrowUp", "ArrowDown", "Enter"])("holds while %s is down", (code) => {
    expect(key("keydown", code).defaultPrevented).toBe(true);
    expect(button.held).toBe(true);
    key("keyup", code);
    expect(button.held).toBe(false);
  });

  it("ignores other keys, shortcuts and menus", () => {
    key("keydown", "KeyM");
    key("keydown", "Space", window, { ctrlKey: true });
    active = false;
    key("keydown", "Space");
    pointer("pointerdown", surface);
    expect(button.held).toBe(false);
    expect(button.takePress()).toBe(false);
  });

  it("holds while any pointer is down, but not for a right click", () => {
    pointer("pointerdown", surface, "mouse", 2);
    expect(button.held).toBe(false);
    pointer("pointerdown", surface, "touch", 0, 1);
    pointer("pointerdown", surface, "touch", 0, 2);
    pointer("pointerup", window, "touch", 0, 1);
    expect(button.held).toBe(true);
    pointer("pointercancel", window, "touch", 0, 2);
    expect(button.held).toBe(false);
  });

  it("leaves Space to a focused button", () => {
    const control = document.body.appendChild(document.createElement("button"));
    control.focus();
    expect(key("keydown", "Space", control).defaultPrevented).toBe(false);
    expect(button.held).toBe(false);
    expect(button.takePress()).toBe(false);
  });

  it("remembers a press shorter than a tick, once", () => {
    key("keydown", "Space"); key("keyup", "Space");
    expect(button.held).toBe(false);
    expect(button.takePress()).toBe(true);
    expect(button.takePress()).toBe(false);
  });

  it("releases on blur", () => {
    key("keydown", "Space");
    pointer("pointerdown", surface);
    window.dispatchEvent(new Event("blur"));
    expect(button.held).toBe(false);
    expect(button.takePress()).toBe(false);
  });
});

describe("the gamepad", () => {
  it("does not carry a menu's press into play, and holds after it has been let go", () => {
    let down = true; let playing = false;
    const win = Object.assign(Object.create(window) as Window, {}); const surface = document.createElement("div");
    Object.defineProperty(win, "navigator", { value: { getGamepads: () => [{ buttons: [{ pressed: down }] }] } });
    win.addEventListener = window.addEventListener.bind(window); win.removeEventListener = window.removeEventListener.bind(window);
    const b = createHoldButton(surface, () => playing, win);
    b.pollGamepad(); expect(b.held).toBe(false);
    playing = true; b.release(); b.pollGamepad(); expect(b.held).toBe(false); expect(b.takePress()).toBe(false);
    down = false; b.pollGamepad(); down = true; b.pollGamepad(); expect(b.held).toBe(true); expect(b.takePress()).toBe(true);
    b.dispose();
  });
});
