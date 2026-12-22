import { afterEach, describe, expect, it } from "vitest";

import { KEY_BINDINGS, createKeyboard, type KeyboardSource } from "./keyboard";

let live: KeyboardSource | null = null;

function makeKeyboard(): KeyboardSource {
  const kb = createKeyboard(window);
  kb.attach();
  live = kb;
  return kb;
}

function keydown(code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { code, cancelable: true, bubbles: true, ...init });
  window.dispatchEvent(event);
  return event;
}

function keyup(code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keyup", { code, cancelable: true, bubbles: true, ...init });
  window.dispatchEvent(event);
  return event;
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
}

afterEach(() => {
  live?.detach();
  live = null;
  setHidden(false);
});

describe("SPEC §9 keyboard: bindings", () => {
  it("binds arrows and WASD to the four directions and the button keys to A, B and START", () => {
    expect(KEY_BINDINGS.ArrowUp).toBe("up");
    expect(KEY_BINDINGS.KeyA).toBe("left");
    expect(KEY_BINDINGS.Space).toBe("a");
    expect(KEY_BINDINGS.Backspace).toBe("b");
    expect(KEY_BINDINGS.Escape).toBe("start");
    expect(KEY_BINDINGS.NumpadEnter).toBe("start");
  });

  it("reports WASD exactly like the arrows", () => {
    const kb = makeKeyboard();
    keydown("KeyD");
    expect(kb.drain().dir).toBe("right");
  });
});

describe("SPEC §9 keyboard: latching", () => {
  it("reports a direction tapped and released between two drains once, and not on the next drain", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    keyup("ArrowLeft");

    const tap = kb.drain();
    expect(tap.dir).toBe("left");
    expect(tap.dirPressed).toBe("left");

    const after = kb.drain();
    expect(after.dir).toBeNull();
    expect(after.dirPressed).toBeNull();
  });

  it("reports a button tapped between two drains as one edge", () => {
    const kb = makeKeyboard();
    keydown("Space");
    keyup("Space");
    expect(kb.drain().pressed.a).toBe(true);
    expect(kb.drain().pressed.a).toBe(false);
  });

  it("keeps reporting a held direction as dir but only reports dirPressed on the first drain", () => {
    const kb = makeKeyboard();
    keydown("ArrowDown");
    expect(kb.drain()).toMatchObject({ dir: "down", dirPressed: "down" });
    expect(kb.drain()).toMatchObject({ dir: "down", dirPressed: null });
    keyup("ArrowDown");
    expect(kb.drain().dir).toBeNull();
  });

  it("reports the latest direction pressed when two are tapped inside one tick", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    keyup("ArrowLeft");
    keydown("ArrowUp");
    keyup("ArrowUp");
    expect(kb.drain()).toMatchObject({ dir: "up", dirPressed: "up" });
  });
});

describe("SPEC §9 keyboard: the held stack", () => {
  it("lets the most recently pressed held direction win and falls back when it is released", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    keydown("ArrowUp");
    expect(kb.drain().dir).toBe("up");

    keyup("ArrowUp");
    expect(kb.drain()).toMatchObject({ dir: "left", dirPressed: null });
  });

  it("keeps the newer direction when the older one is released underneath it", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    keydown("ArrowUp");
    kb.drain();
    keyup("ArrowLeft");
    expect(kb.drain().dir).toBe("up");
  });

  it("keeps a direction held while another key for the same direction is released", () => {
    const kb = makeKeyboard();
    keydown("ArrowUp");
    keydown("KeyW");
    keyup("ArrowUp");
    kb.drain();
    expect(kb.drain().dir).toBe("up");
  });
});

describe("SPEC §9 keyboard: repeat and modifiers", () => {
  it("ignores OS auto-repeat so a held button is one edge", () => {
    const kb = makeKeyboard();
    keydown("Enter");
    kb.drain();
    keydown("Enter", { repeat: true });
    keydown("Enter", { repeat: true });
    expect(kb.drain().pressed.start).toBe(false);
  });

  it("ignores an auto-repeated direction for dirPressed", () => {
    const kb = makeKeyboard();
    keydown("ArrowRight");
    kb.drain();
    keydown("ArrowRight", { repeat: true });
    expect(kb.drain()).toMatchObject({ dir: "right", dirPressed: null });
  });

  it("ignores Ctrl, Meta and Alt combos entirely and does not prevent them", () => {
    const kb = makeKeyboard();
    const ctrl = keydown("KeyW", { ctrlKey: true });
    const meta = keydown("KeyP", { metaKey: true });
    const alt = keydown("ArrowLeft", { altKey: true });
    expect(ctrl.defaultPrevented).toBe(false);
    expect(meta.defaultPrevented).toBe(false);
    expect(alt.defaultPrevented).toBe(false);
    expect(kb.drain()).toMatchObject({ dir: null, dirPressed: null, pressed: { start: false } });
  });

  it("still releases a direction whose keyup arrives with a modifier held", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    kb.drain();
    keyup("ArrowLeft", { ctrlKey: true });
    expect(kb.drain().dir).toBeNull();
  });
});

describe("SPEC §9 keyboard: preventDefault", () => {
  it("prevents the default action of bound keys", () => {
    makeKeyboard();
    expect(keydown("ArrowDown").defaultPrevented).toBe(true);
    expect(keydown("Space").defaultPrevented).toBe(true);
    expect(keyup("Space").defaultPrevented).toBe(true);
  });

  it("leaves unbound keys alone", () => {
    makeKeyboard();
    expect(keydown("Tab").defaultPrevented).toBe(false);
    expect(keydown("F5").defaultPrevented).toBe(false);
  });

  it("leaves keys typed into a text field alone", () => {
    const kb = makeKeyboard();
    const input = document.createElement("input");
    document.body.append(input);
    const event = new KeyboardEvent("keydown", { code: "Space", cancelable: true, bubbles: true });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(kb.drain().pressed.a).toBe(false);
    input.remove();
  });
});

describe("SPEC §9 keyboard: keys never stick", () => {
  it("clears held keys and pending edges when the window loses focus", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    keydown("KeyX");
    window.dispatchEvent(new Event("blur"));
    expect(kb.drain()).toMatchObject({ dir: null, dirPressed: null, pressed: { a: false } });
  });

  it("clears held keys when the document becomes hidden", () => {
    const kb = makeKeyboard();
    keydown("ArrowUp");
    kb.drain();
    setHidden(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(kb.drain().dir).toBeNull();
  });

  it("keeps held keys when the document becomes visible again", () => {
    const kb = makeKeyboard();
    keydown("ArrowUp");
    kb.drain();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(kb.drain().dir).toBe("up");
  });
});

describe("SPEC §9 keyboard: attach and detach", () => {
  it("survives a double attach without reporting a press twice", () => {
    const kb = makeKeyboard();
    kb.attach();
    keydown("KeyZ");
    keyup("KeyZ");
    expect(kb.drain().pressed.b).toBe(true);
    expect(kb.drain().pressed.b).toBe(false);
  });

  it("stops listening after detach and tolerates a second detach", () => {
    const kb = makeKeyboard();
    kb.detach();
    kb.detach();
    expect(keydown("ArrowUp").defaultPrevented).toBe(false);
    expect(kb.drain().dir).toBeNull();
  });
});

describe("SPEC §9 keyboard: a held key survives a reset", () => {
  it("restores a held direction from its auto-repeat after reset() without a fresh press", () => {
    const kb = makeKeyboard();
    keydown("ArrowLeft");
    kb.reset();
    expect(kb.drain().dir).toBeNull();
    keydown("ArrowLeft", { repeat: true });
    expect(kb.drain()).toMatchObject({ dir: "left", dirPressed: null });
    expect(kb.drain().dir).toBe("left");
    keyup("ArrowLeft");
    expect(kb.drain().dir).toBeNull();
  });

  it("does not latch a button tap from the auto-repeat of a button key after reset()", () => {
    const kb = makeKeyboard();
    keydown("Space");
    kb.reset();
    keydown("Space", { repeat: true });
    expect(kb.drain().pressed.a).toBe(false);
  });

  it("still ignores repeats of a key that is already held", () => {
    const kb = makeKeyboard();
    keydown("ArrowUp");
    kb.drain();
    keydown("ArrowUp", { repeat: true });
    expect(kb.drain()).toMatchObject({ dir: "up", dirPressed: null });
  });
});
