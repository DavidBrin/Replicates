import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/latin-700.css";
import { createAudio } from "./audio/index.ts";
import { createSession } from "./game/session.ts";
import { createHoldButton } from "./input/button.ts";
import { createStore } from "./storage/store.ts";
import { createUi } from "./ui/index.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#world")!;
const uiRoot = document.querySelector<HTMLElement>("#ui")!;

const session = createSession({
  canvas, uiRoot, store: createStore(), audio: createAudio(), createUi,
  createButton: (active) => createHoldButton(canvas, active),
});
// The end-to-end build sets this flag; nothing else does.
if (import.meta.env.VITE_TUMBLEMOON_DEBUG === "1") Object.assign(window, { __tumblemoon: session });
