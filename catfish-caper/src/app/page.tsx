import GameShell from "@/components/GameShell";

/**
 * The one page. It prerenders as static HTML (SPEC §10 "Hosting"); the shell
 * is a client component that starts the game after hydration.
 */
export default function Home() {
  return <GameShell />;
}
