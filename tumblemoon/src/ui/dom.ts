type Child = Node | string | null | false | undefined;
type Props = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

/** Tiny element builder: `on…` props are listeners, booleans toggle attributes, the rest are attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (typeof value === "function") el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child);
  return el;
}

/** Inline SVG from trusted markup written in this folder. */
export function svg(markup: string, className = ""): SVGSVGElement {
  const holder = document.createElement("div");
  holder.innerHTML = markup;
  const el = holder.firstElementChild as SVGSVGElement;
  if (className) el.setAttribute("class", className);
  return el;
}

export const number = (n: number): string => Math.floor(n).toLocaleString("en-US");
export const metres = (n: number): string => `${number(n)} m`;

/** Writes only on a real change, so an idle frame costs the browser nothing. */
export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export type BlockLook = "roll" | "paper" | "quiet";
/** A printed block. The face and the ink behind it are separate, so a press can bring them into register. */
export function block(look: BlockLook, onPress: () => void, ...face: Child[]): HTMLButtonElement {
  return h("button", { type: "button", class: `block block-${look}`, onclick: onPress }, h("span", { class: "face" }, ...face));
}
