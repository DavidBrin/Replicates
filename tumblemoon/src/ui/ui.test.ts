import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { progress as rules } from "../progress/index.ts";
import { PAGES } from "../progress/goals.ts";
import type { Progress, RunSummary } from "../progress/types.ts";
import { PELTS } from "../render/inks.ts";
import { DEFAULT_SETTINGS } from "../storage/settings.ts";
import { createUi } from "./index.ts";
import type { HudView, ScreenName, Settings, Ui, UiActions, UiModel } from "./types.ts";

const STATS = { metres: 2310.6, fireflies: 74, smooth: 18, bestStreak: 6, moonstruck: 2, clouds: 1, leaps: 3, splashes: 1, lands: 4, topSpeed: 900, longestAir: 2, dew: 5, thuds: 3, seconds: 118 };
const HUD: HudView = { mode: "roll", score: 1200, metres: 300, multiplier: 2, streak: 1, moonstruck: false, moon: 0, landName: "Aloe Valley", ghostLead: null };

let root: HTMLElement, ui: Ui, settings: Settings, progress: Progress, summary: RunSummary | null, canHaptics: boolean, clipboard: boolean;
let actions: { [K in keyof UiActions]: Mock<UiActions[K]> };
let holdDemo: (holding: boolean) => void;
const stopDemo = vi.fn();
// The interface listens on window for as long as the page lives, so each test takes its listeners away again.
let listeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];

const model = (): UiModel => ({
  settings, best: progress.best, bestMetres: progress.bestMetres, multiplier: rules.multiplier(progress), tonight: progress.tonight,
  moonPhaseName: "Full moon", pages: rules.pages(progress), summary, ending: "Dawn caught you on the hills.", canHaptics,
  inks: PELTS.map((x) => ({ id: x.id, name: x.name, unlocked: rules.isUnlocked(progress, x.id), unlockPage: rules.unlockPage(x.id), selected: progress.pelt === x.id })),
});
const shown = (el: Element) => !el.closest("[hidden]");
const buttons = () => [...root.querySelectorAll("button")].filter(shown);
const nameOf = (b: Element) => b.getAttribute("aria-label") ?? b.querySelector(".word")?.textContent ?? b.textContent;
const button = (name: string) => { const b = buttons().find((x) => nameOf(x) === name); if (!b) throw new Error(`No button "${name}" among ${buttons().map(nameOf).join(", ")}`); return b; };
const key = (code: string, init: KeyboardEventInit = {}, target: EventTarget = document.activeElement ?? document.body) => {
  const e = new KeyboardEvent("keydown", { code, key: code, bubbles: true, cancelable: true, ...init }); target.dispatchEvent(e); return e;
};
const keyUp = (code: string) => window.dispatchEvent(new KeyboardEvent("keyup", { code, key: code }));
const pointer = (type: string, target: EventTarget, init: PointerEventInit = {}) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", button: 0, ...init }));
const input = (id: string) => root.querySelector<HTMLInputElement>(`#${id}`)!;
const screenEl = () => [...root.querySelectorAll(".screen")].find(shown)!;

beforeEach(() => {
  vi.useFakeTimers();
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((type: string, fn: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => { listeners.push([type, fn, options]); add(type, fn, options); });
  document.body.innerHTML = '<div id="ui"></div>'; root = document.querySelector("#ui")!;
  settings = { ...DEFAULT_SETTINGS }; canHaptics = true; clipboard = true;
  progress = { ...rules.fresh(), best: 5000, done: PAGES[0]!.goals.map((g) => g.id) };
  summary = { mode: "roll", stats: STATS, multiplier: 2, score: 8040, best: 9000, isBest: false, date: "2026-01-01", finished: [], pageFinished: false, unlocked: null };
  actions = {
    start: vi.fn<UiActions["start"]>(), pause: vi.fn<UiActions["pause"]>(), resume: vi.fn<UiActions["resume"]>(), restart: vi.fn<UiActions["restart"]>(), quit: vi.fn<UiActions["quit"]>(),
    changeSettings: vi.fn((patch: Partial<Settings>) => { settings = { ...settings, ...patch }; }),
    choosePelt: vi.fn((pelt: Progress["pelt"]) => { progress = { ...progress, pelt }; }), eraseProgress: vi.fn(() => { progress = rules.fresh(); }),
    copyResult: vi.fn(async () => ({ ok: clipboard, text: "8,040 points" })), sound: vi.fn<UiActions["sound"]>(), drawPelt: vi.fn<UiActions["drawPelt"]>(),
    demo: vi.fn((_canvas: HTMLCanvasElement, onHold: (holding: boolean) => void) => { holdDemo = onHold; return stopDemo; }),
  };
  ui = createUi(root, model, actions); ui.show("title");
});
afterEach(() => {
  for (const [type, fn, options] of listeners) window.removeEventListener(type, fn, options);
  listeners = []; vi.restoreAllMocks(); vi.useRealTimers(); stopDemo.mockClear();
});

describe("every control in the spec", () => {
  it("title starts each mode and opens each panel", () => {
    expect(buttons().map(nameOf)).toEqual(["Roll", "Tonight’s trail", "Stroll", "How to play", "Goals", "Settings", "Mute"]);
    button("Roll").click(); button("Tonight’s trail").click(); button("Stroll").click();
    expect(actions.start.mock.calls).toEqual([["roll"], ["tonight"], ["stroll"]]);
    for (const [name, screen] of [["How to play", "howto"], ["Goals", "goals"], ["Settings", "settings"]] as const) {
      button(name).click(); expect(ui.screen).toBe(screen);
      button("Close").click(); expect(ui.screen).toBe("title");
    }
    button("Mute").click(); expect(actions.changeSettings).toHaveBeenLastCalledWith({ muted: true });
    button("Unmute").click(); expect(actions.changeSettings).toHaveBeenLastCalledWith({ muted: false });
  });
  it("title shows records only when there are some", () => {
    expect(root.querySelector(".title")!.textContent).toMatch(/Best 5,000.*x2.*/); expect(root.textContent).toContain("Full moon tonight");
    progress = rules.fresh(); ui.show("title");
    expect(root.querySelector(".title")!.textContent).not.toMatch(/Best \d|x\d/);
    progress = { ...progress, tonight: { date: "2026-01-01", best: 777, ghost: [] } }; ui.show("title");
    expect(button("Tonight’s trail").textContent).toContain("777");
  });
  it("play has pause and mute", () => {
    ui.show("play"); expect(buttons().map(nameOf)).toEqual(["Pause", "Mute"]);
    button("Pause").click(); expect(actions.pause).toHaveBeenCalledOnce();
    button("Mute").focus(); button("Mute").click(); expect(settings.muted).toBe(true); expect(document.activeElement).toBe(document.body);
  });
  it("paused has four", () => {
    ui.show("play"); ui.show("paused");
    expect(buttons().map(nameOf)).toEqual(["Resume", "Start over", "Settings", "Back to title"]);
    button("Resume").click(); button("Start over").click(); button("Back to title").click();
    for (const a of ["resume", "restart", "quit"] as const) expect(actions[a]).toHaveBeenCalledOnce();
    button("Settings").click(); expect(ui.screen).toBe("settings"); key("Escape"); expect(ui.screen).toBe("paused");
    expect(actions.resume).toHaveBeenCalledOnce();
  });
  it("result has four, and says what happened", () => {
    ui.show("over"); vi.advanceTimersByTime(600);
    expect(buttons().map(nameOf)).toEqual(["Roll again", "Copy result", "Goals", "Back to title"]);
    const text = screenEl().textContent!;
    for (const part of ["Dawn caught you on the hills.", "8,040", "Best 9,000", "2,310 m", "1,710", "x 2"]) expect(text).toContain(part);
    expect(root.querySelector("[aria-live]")!.textContent).toContain("Score 8,040");
    button("Roll again").click(); expect(actions.restart).toHaveBeenCalledOnce();
    button("Goals").click(); expect(ui.screen).toBe("goals"); button("Close").click(); expect(ui.screen).toBe("over");
    vi.advanceTimersByTime(600);
    button("Back to title").click(); expect(actions.quit).toHaveBeenCalledOnce();
  });
  it("result names a new best, finished goals and a new ink", () => {
    summary = { ...summary!, isBest: true, finished: [PAGES[1]!.goals[1]!], pageFinished: true, unlocked: "rainwater" };
    ui.show("over"); const text = screenEl().textContent!;
    for (const part of ["New best", "Leap clear over the water", "Page finished", "Rainwater ink unlocked"]) expect(text).toContain(part);
  });
  it("copies, or offers the text when the clipboard refuses", async () => {
    ui.show("over"); vi.advanceTimersByTime(600);
    button("Copy result").click(); await vi.advanceTimersByTimeAsync(0);
    expect(button("Copied")).toBeTruthy(); expect(root.querySelector("textarea")).toBeNull();
    clipboard = false; button("Copied").click(); await vi.advanceTimersByTimeAsync(0);
    const box = root.querySelector("textarea")!;
    expect(box.value).toBe("8,040 points"); expect(document.activeElement).toBe(box); expect(box.selectionEnd).toBe(box.value.length);
  });
  it("how to play runs the demo, presses its button in time, and stops it", () => {
    button("How to play").click(); expect(actions.demo).toHaveBeenCalledOnce();
    const drawn = root.querySelector(".howto-key")!;
    holdDemo(true); expect(drawn.classList.contains("is-down")).toBe(true); expect(drawn.textContent).toBe("Hold");
    holdDemo(false); expect(drawn.classList.contains("is-down")).toBe(false); expect(drawn.textContent).toBe("Let go");
    button("Close").click(); expect(stopDemo).toHaveBeenCalledOnce();
  });
  it("goals chooses open inks, and locked ones say what opens them", () => {
    button("Goals").click();
    expect(actions.drawPelt.mock.calls.map((c) => c[1])).toEqual(PELTS.map((p) => p.id));
    expect(root.querySelectorAll(".page")).toHaveLength(4);
    button("Moss").click(); expect(actions.choosePelt).toHaveBeenLastCalledWith("moss"); expect(button("Moss").getAttribute("aria-pressed")).toBe("true");
    expect(button("Bone").textContent).toContain("Page 3 unlocks it");
    button("Bone").click(); expect(actions.choosePelt).toHaveBeenCalledOnce();
    expect(root.querySelector(".ink-note")!.textContent).toBe("Finish page 3 to unlock Bone.");
  });
  it("a swatch curls when focused", () => {
    button("Goals").click(); button("Moss").focus(); vi.advanceTimersByTime(800);
    expect(actions.drawPelt.mock.calls.at(-1)!.slice(1)).toEqual(["moss", 1]);
  });
  it("settings change through sliders and choices", () => {
    button("Settings").click();
    for (const id of ["sound", "music"] as const) {
      const range = input(`set-${id}`); expect([range.min, range.max]).toEqual(["0", "10"]);
      range.value = "3"; range.dispatchEvent(new Event("input")); expect(actions.changeSettings).toHaveBeenLastCalledWith({ [id]: 3 });
    }
    for (const [id, patch] of [["coach-off", { coach: "off" }], ["coach-on", { coach: "on" }], ["coach-auto", { coach: "auto" }], ["motion-less", { motion: "less" }], ["motion-full", { motion: "full" }], ["haptics-off", { haptics: false }], ["haptics-on", { haptics: true }]] as const) {
      input(`set-${id}`).click(); expect(actions.changeSettings).toHaveBeenLastCalledWith(patch); expect(input(`set-${id}`).checked).toBe(true);
    }
    input("set-motion-less").click(); expect(root.classList.contains("is-calm")).toBe(true);
  });
  it("moving a slider ends a mute", () => {
    settings.muted = true; button("Settings").click();
    const range = input("set-sound"); range.value = "9"; range.dispatchEvent(new Event("input"));
    expect(actions.changeSettings).toHaveBeenLastCalledWith({ sound: 9, muted: false });
  });
  it("hides haptics where there are none", () => {
    canHaptics = false; button("Settings").click(); expect(shown(input("set-haptics-on"))).toBe(false);
  });
  it("erasing takes two presses, and can be called off", () => {
    button("Settings").click();
    button("Erase progress").click(); expect(actions.eraseProgress).not.toHaveBeenCalled();
    button("Keep it").click(); expect(actions.eraseProgress).not.toHaveBeenCalled();
    button("Erase progress").click(); button("Yes, erase it").click(); expect(actions.eraseProgress).toHaveBeenCalledOnce();
    button("Close").click(); expect(button("Roll").textContent).not.toContain("5,000");
  });
});

describe("keys and focus", () => {
  it("Esc and P pause and resume, M mutes", () => {
    ui.show("play"); key("Escape"); key("KeyP"); expect(actions.pause).toHaveBeenCalledTimes(2);
    ui.show("paused"); key("Escape"); key("KeyP"); expect(actions.resume).toHaveBeenCalledTimes(2);
    key("KeyM"); expect(settings.muted).toBe(true); key("KeyM", { repeat: true }); key("KeyM", { metaKey: true }); expect(settings.muted).toBe(true);
  });
  it("Esc closes every panel back to its opener, and focus goes in and comes back", () => {
    for (const name of ["How to play", "Goals", "Settings"]) {
      button(name).focus(); button(name).click();
      expect(screenEl().contains(document.activeElement)).toBe(true); expect(screenEl().getAttribute("role")).toBe("dialog");
      expect(document.getElementById(screenEl().getAttribute("aria-labelledby")!)!.textContent).toBe(name);
      key("Escape"); expect(ui.screen).toBe("title"); expect(document.activeElement).toBe(button(name));
    }
  });
  it("nothing keeps focus in play", () => {
    button("Roll").focus(); ui.show("play"); expect(document.activeElement).toBe(document.body);
  });
  it("arrows move between buttons but leave choices alone", () => {
    ui.show("paused"); expect(document.activeElement).toBe(button("Resume"));
    key("ArrowDown"); expect(document.activeElement).toBe(button("Start over")); key("ArrowUp"); expect(document.activeElement).toBe(button("Resume"));
    button("Settings").click(); input("set-coach-on").focus(); expect(key("ArrowRight").defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(input("set-coach-on"));
  });
  it("Space starts from the title when nothing is focused, and does nothing here in play", () => {
    (document.activeElement as HTMLElement).blur(); key("Space"); expect(actions.start).toHaveBeenCalledWith("roll");
    ui.show("play"); expect(key("Space").defaultPrevented).toBe(false); expect(key("ArrowUp").defaultPrevented).toBe(false);
  });
});

describe("the result ignores the press that was meant for the hill", () => {
  const open = () => { ui.show("play"); };
  it("answers at once when coming back from Goals", () => {
    open(); ui.show("over"); vi.advanceTimersByTime(600);
    ui.show("goals"); ui.show("over"); button("Roll again").click();
    expect(actions.restart).toHaveBeenCalledOnce();
  });
  it("is deaf for half a second, to controls too", () => {
    open(); ui.show("over"); vi.advanceTimersByTime(300);
    key("Space"); keyUp("Space"); pointer("pointerdown", root); pointer("pointerup", root);
    pointer("pointerdown", button("Back to title")); pointer("pointerup", button("Back to title")); button("Back to title").click();
    expect(actions.restart).not.toHaveBeenCalled(); expect(actions.quit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300); key("Space"); expect(actions.restart).toHaveBeenCalledOnce();
  });
  it("waits for a held key to be let go", () => {
    open(); key("Space"); ui.show("over"); vi.advanceTimersByTime(2000);
    expect(key("Space", { repeat: true }).defaultPrevented).toBe(true); pointer("pointerdown", screenEl()); pointer("pointerup", screenEl());
    expect(actions.restart).not.toHaveBeenCalled();
    keyUp("Space"); key("Space"); expect(actions.restart).toHaveBeenCalledOnce();
  });
  it("rolls again from a press beside the controls, once", () => {
    open(); ui.show("over"); vi.advanceTimersByTime(600);
    pointer("pointerdown", button("Copy result")); pointer("pointerup", button("Copy result")); expect(actions.restart).not.toHaveBeenCalled();
    pointer("pointerdown", screenEl()); pointer("pointerup", screenEl()); pointer("pointerdown", screenEl());
    expect(actions.restart).toHaveBeenCalledOnce();
  });
  it("a finger that scrolls does not roll, a tap does", () => {
    open(); ui.show("over"); vi.advanceTimersByTime(600); const at = { pointerType: "touch", clientX: 50 };
    pointer("pointerdown", screenEl(), { ...at, clientY: 200 }); pointer("pointerup", screenEl(), { ...at, clientY: 120 }); expect(actions.restart).not.toHaveBeenCalled();
    pointer("pointerdown", screenEl(), { ...at, clientY: 200 }); pointer("pointerup", screenEl(), { ...at, clientY: 203 }); expect(actions.restart).toHaveBeenCalledOnce();
  });
  it("only listens while the result is up", () => {
    open(); ui.show("over"); vi.advanceTimersByTime(600); ui.show("title"); pointer("pointerdown", document.body); expect(actions.restart).not.toHaveBeenCalled();
  });
});

describe("in play", () => {
  const label = () => root.querySelector(".hud-label")!;
  it("writes to the page only when something changed", () => {
    ui.show("play"); ui.hud(HUD); const seen = new MutationObserver(() => {});
    seen.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    const same: HudView[] = [HUD, { ...HUD }, { ...HUD, moon: 0.4 }, { ...HUD, landName: "Salt Pan" }];
    for (const v of same) ui.hud(v);
    expect(seen.takeRecords()).toHaveLength(0);
    ui.hud({ ...HUD, score: 1201 }); expect(seen.takeRecords().length).toBeGreaterThan(0);
    ui.hud({ ...HUD, score: 1201, moonstruck: true, moon: 0.5 }); seen.takeRecords();
    ui.hud({ ...HUD, score: 1201, moonstruck: true, moon: 0.4999 }); expect(seen.takeRecords()).toHaveLength(0);
    const daily: HudView = { ...HUD, mode: "tonight", ghostLead: -3 }; ui.hud(daily); seen.takeRecords(); ui.hud({ ...daily }); expect(seen.takeRecords()).toHaveLength(0);
    const stroll: HudView = { ...HUD, mode: "stroll" }; ui.hud(stroll); seen.takeRecords(); ui.hud({ ...stroll }); expect(seen.takeRecords()).toHaveLength(0);
  });
  it("fills the pips, then drains the moon", () => {
    ui.show("play"); ui.hud({ ...HUD, streak: 2 }); expect(root.querySelectorAll(".is-full")).toHaveLength(2);
    ui.hud({ ...HUD, streak: 3, moonstruck: true, moon: 1 }); expect(shown(root.querySelector(".hud-struck")!)).toBe(true); expect(shown(root.querySelector(".hud-pips")!)).toBe(false);
    const full = root.querySelector(".hud-moon path")!.getAttribute("d"); ui.hud({ ...HUD, streak: 3, moonstruck: true, moon: 0.3 });
    expect(root.querySelector(".hud-moon path")!.getAttribute("d")).not.toBe(full);
    ui.hud({ ...HUD, streak: 0 }); expect(shown(root.querySelector(".hud-pips")!)).toBe(true); expect(root.querySelectorAll(".is-full")).toHaveLength(0);
  });
  it("says the lead in words, and only distance in a stroll", () => {
    const visible = () => [...label().querySelectorAll("span, p")].filter((e) => shown(e) && e.children.length === 0).map((e) => e.textContent).join("|");
    ui.show("play"); ui.hud({ ...HUD, mode: "tonight", multiplier: 1, ghostLead: 42 }); expect(visible()).toBe("1,200|300 m|42 m ahead");
    ui.hud({ ...HUD, mode: "tonight", multiplier: 1, ghostLead: -7 }); expect(visible()).toContain("7 m behind");
    ui.hud({ ...HUD, mode: "stroll" }); expect(visible()).toBe("300 m"); expect(shown(root.querySelector(".hud-pips")!)).toBe(false);
    ui.hud(HUD); expect(visible()).toBe("1,200|x2|300 m");
  });
  it("lays down slips and takes them away", () => {
    ui.show("play"); ui.announce("Aloe Valley", "land"); ui.announce("Leap clear over the water", "goal");
    expect(root.querySelectorAll(".slips .slip")).toHaveLength(2); expect(root.querySelector("[aria-live]")!.textContent).toBe("Goal finished: Leap clear over the water");
    vi.advanceTimersByTime(5000); expect(root.querySelectorAll(".slips .slip")).toHaveLength(0);
  });
  it("shows one screen at a time", () => {
    for (const s of ["play", "paused", "over", "howto", "goals", "settings", "title"] satisfies ScreenName[]) {
      ui.show(s); expect(ui.screen).toBe(s); expect([...root.querySelectorAll(".screen")].filter(shown)).toHaveLength(1);
    }
  });
});
