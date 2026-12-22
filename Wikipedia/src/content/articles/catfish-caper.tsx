import Image from "next/image";
import type { ArticleModule } from "@/lib/registry";
import { projects } from "@/content/projects";
import { catfishCaperMeta } from "@/content/articles/meta";
import {
  B,
  Categories,
  ExternalLink,
  Hatnote,
  Infobox,
  P,
  Ref,
  References,
  Section,
  WikiLink,
} from "@/components/wiki";

const project = projects.find((p) => p.slug === "Catfish_Caper_(game)")!;

export const sections: Array<{ id: string; heading: string }> = [
  { id: "Overview", heading: "Overview" },
  { id: "Gameplay", heading: "Gameplay" },
  { id: "Design", heading: "Design" },
  { id: "Architecture", heading: "Architecture" },
  { id: "Development", heading: "Development" },
  { id: "See_also", heading: "See also" },
  { id: "References", heading: "References" },
];

export const catfishCaper: ArticleModule = {
  meta: catfishCaperMeta,
  body: (
    <>
      <Hatnote>
        This article is about the browser game. For the 1980 arcade game that
        defined its genre, see{" "}
        <ExternalLink href="https://en.wikipedia.org/wiki/Pac-Man">Pac-Man</ExternalLink>.
      </Hatnote>

      <Infobox
        title="Catfish Caper (game)"
        image={
          <Image
            src="/images/Catfish_Caper_(game).png"
            alt="Two screenshots of Catfish Caper side by side on deep blue: the title screen, with the CATFISH CAPER logo, the orange tabby mascot with a teal fish tail and four sharks chasing a small Tidbit over a sandy seabed; and the teal Trench maze at level 7, with cream krill in the lanes and all four sharks in their own colours"
            width={300}
            height={169}
            className="h-auto w-full"
          />
        }
        rows={[
          { label: "Type", value: "Maze-chase browser game" },
          {
            label: "Genre",
            value: <ExternalLink href={project.replicaOf.url}>{project.replicaOf.name}</ExternalLink>,
          },
          { label: "Developer", value: "David" },
          { label: "Written in", value: project.stack.join(", ") },
          { label: "Tests", value: project.testStats },
          { label: "Built with", value: project.builtWith },
          { label: "Repository", value: <code>../{project.folder}</code> },
          { label: "Platform", value: "Web browser (keyboard, gamepad and touch)" },
          {
            label: "Website",
            value: <ExternalLink href={project.liveUrl}>{project.liveUrl ?? "not deployed"}</ExternalLink>,
          },
        ]}
      />

      <P>
        <B>Catfish Caper</B> is an original maze-chase game for the web browser
        in which Tidbit, an orange tabby cat with a teal fish tail, swims a
        coral maze eating krill while four sharks hunt her. It was built in the{" "}
        <code>catfish-caper</code> folder of the <code>Replicates</code>{" "}
        repository from a request for &quot;Pac-Man but ocean themed&quot;, with
        a cat chased by sharks in a retro cartoon style. Unlike the other
        projects in that repository, it is not a rebuild of a named product: it
        keeps the genre&apos;s mechanics and supplies its own name, characters,
        mazes, art, sound and numbers.<Ref n={1} />
      </P>

      <Section heading="Overview">
        <P>
          The project draws its line from <i>Atari v. North American Philips</i>{" "}
          (1982), which treated a maze of dots, a scoring table and
          wrap-around tunnels as standard game devices and the characters, the
          audio and the concrete visual presentation as protected expression.
          The game therefore uses the devices of the genre (food dots, a power
          item that makes the chasers edible, chasers that steer at a target
          tile, alternating scatter and chase waves, a den and bonus items)
          while its four mazes, its targeting offsets, its timing tables and
          the way its role reversal is shown are its own.<Ref n={2} />
        </P>
      </Section>

      <Section heading="Gameplay">
        <P>
          The player clears each maze by eating every krill (10 points) and
          every catnip sprig (50). Catnip dazes the sharks for between seven
          seconds at level 1 and a floor of one second from level 17; a dazed
          shark turns seafoam with spiral eyes, flees at random and can be
          eaten for 100, 200, 400 and 800 points in turn, with a 1,000-point
          bonus for all four. An eaten shark returns to the den as a cluster of
          bubbles. Levels run endlessly across four zones, two levels each:
          the Shallows, the Kelp Forest, the Shipwreck and the Trench.<Ref n={2} />
        </P>

        <P>
          The four sharks share one steering rule, choosing at each junction
          the exit nearest a target tile, and differ only in that target. Gnash,
          a great white, aims at the cat; Mallet, a hammerhead, aims three tiles
          ahead of her; Jag, a tiger shark, aims at Gnash&apos;s tile reflected
          through hers and stretched by a quarter; and Nub, a nurse shark,
          chases from more than six tiles away and retreats to its corner when
          closer. Three ocean mechanics are added to the genre: currents that
          speed swimmers up or slow them by a quarter, an ink cloud the cat can
          release once per life to blind nearby sharks for three seconds, and a
          drifting bubble treasure as the bonus item.<Ref n={2} />
        </P>
      </Section>

      <Section heading="Design">
        <P>
          The look follows the conventions of early-2000s handheld role-playing
          games without copying any of their art: sprites of three colours plus
          a dark-violet ink outline, every colour on the 15-bit RGB555 lattice,
          a typewriter text box, and fades that step through palettes. The
          logical screen is 216 by 272 pixels, scaled up by whole numbers. No
          image, font or sound file is stored in the repository: every sprite
          is rows of characters drawn in code, the text is a 5-by-7 bitmap font
          defined in code, and the effects and four original tunes are
          synthesised from pulse, wave and noise voices built from Web Audio
          nodes.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Architecture">
        <P>
          The rules live in a pure TypeScript engine whose{" "}
          <code>step(state, maze, input)</code> returns a new state and a list
          of events. Positions are integers in units of 1/480 of a tile, the
          only randomness is a seeded generator carried in the state, and a
          layering test rejects any call to <code>Math.random</code> or the
          clock and any import from the browser or another layer. A golden
          replay pins one complete level to its final tick, score and state
          hash. A client runner steps the engine at a fixed 60 Hz and paints a
          single canvas, on which every screen, menus included, is drawn. There
          is no server: every route is static, and settings and high scores are
          kept in the browser&apos;s local storage.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Development">
        <P>
          The game was built in December 2026 from four research lanes, five
          build slices, an art-direction round and one Claude code review. The
          research lanes covered the repository&apos;s conventions, maze-chase
          mechanics and the intellectual-property line, the handheld visual
          style and the name, and audio and web technology; a specification
          with published code contracts followed; and five slices (engine,
          mazes and text, renderer, audio, and the shell) were built in
          parallel before integration. The single code review found no
          critical or high-severity issues and three low-severity ones, which
          were fixed. It carries {project.testStats}. Its sound had not yet
          been checked by ear, and it had not been played on a physical phone,
          at the time of writing.<Ref n={1} />
        </P>
      </Section>

      <Section heading="See also">
        <ul className="list-disc pl-6">
          <li>
            <WikiLink to="Island_Empire_(replica)">Island Empire (replica)</WikiLink>
          </li>
          <li>
            <WikiLink to="Leaders_(game)">Leaders (game)</WikiLink>
          </li>
          <li>
            <WikiLink to="Super_Smash_(replica)">David-Smash (replica)</WikiLink>
          </li>
        </ul>
      </Section>

      <Section heading="References">
        <References
          refs={[
            <span key="1">
              <code>catfish-caper/README.md</code>, as of 21 December 2026.
            </span>,
            <span key="2">
              <code>catfish-caper/DECISIONS.md</code> and{" "}
              <code>catfish-caper/SPEC.md</code>.
            </span>,
          ]}
        />
      </Section>

      <Categories categories={["Browser games", "Maze games", "2026 video games"]} />
    </>
  ),
};
