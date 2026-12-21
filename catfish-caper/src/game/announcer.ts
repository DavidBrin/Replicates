/**
 * The `aria-live` announcer (SPEC §2 accessibility, research 03 §7).
 *
 * A reflex maze game is not playable through a screen reader, and pretending
 * otherwise helps nobody. What the region can do is say the milestones a
 * sighted player reads off the HUD — a life lost, a level cleared, an extra
 * life, the game over and its score — so a player who looks away, or who uses
 * a magnifier and cannot see the whole screen, still knows where the run
 * stands. Per MDN's live-region guidance it never announces a crumb, a score
 * tick or anything else that happens many times a second.
 */
import type { GameEvent } from "@/engine";

/** The sentence an engine event is worth, or null for the many that are worth none. */
export function announcementFor(event: GameEvent): string | null {
  switch (event.type) {
    case "catnipEaten":
      return "Catnip! The sharks are dazed.";
    case "lifeLost":
      return event.livesLeft === 1 ? "Caught! Last life." : `Caught! ${event.livesLeft} lives left.`;
    case "extraLife":
      return `Extra life! ${event.lives} lives.`;
    case "levelCleared":
      return `Level ${event.level} clear! Bonus ${event.bonus}.`;
    case "gameOver":
      return `Game over. Score ${event.score}.`;
    default:
      return null;
  }
}

/**
 * Writes announcements into a live region element. Repeating the same text
 * would not be re-read (the region's content would not change), so every
 * other message carries a trailing non-breaking space.
 */
export function createAnnouncer(region: () => HTMLElement | null): (text: string) => void {
  let flip = false;
  return (text: string) => {
    const el = region();
    if (!el) return;
    flip = !flip;
    el.textContent = flip ? text : `${text}\u00a0`;
  };
}
