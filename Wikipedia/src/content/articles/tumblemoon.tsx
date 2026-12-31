import Image from "next/image";
import type { ArticleModule } from "@/lib/registry";
import { projects } from "@/content/projects";
import { tumblemoonMeta } from "@/content/articles/meta";
import {
  B,
  Categories,
  ExternalLink,
  Infobox,
  P,
  Ref,
  References,
  Section,
  WikiLink,
  WikiTable,
} from "@/components/wiki";

const project = projects.find((p) => p.slug === "Tumblemoon")!;

export const sections: Array<{ id: string; heading: string }> = [
  { id: "Gameplay", heading: "Gameplay" },
  { id: "The_water", heading: "The water" },
  { id: "Modes_and_goals", heading: "Modes and goals" },
  { id: "Design", heading: "Design" },
  { id: "Architecture", heading: "Architecture" },
  { id: "Development", heading: "Development" },
  { id: "See_also", heading: "See also" },
  { id: "References", heading: "References" },
];

export const tumblemoon: ArticleModule = {
  meta: tumblemoonMeta,
  body: (
    <>
      <Infobox
        title="Tumblemoon"
        image={
          <Image
            src="/images/Tumblemoon.png"
            alt="The title screen, drawn as a linocut print: a logo with two moons for its Os, and the pangolin rolling over green hills"
            width={300}
            height={169}
            className="h-auto w-full"
          />
        }
        rows={[
          { label: "Type", value: "One-button browser game" },
          {
            label: "Genre",
            value: <ExternalLink href={project.replicaOf.url}>{project.replicaOf.name}</ExternalLink>,
          },
          { label: "Developer", value: "David" },
          { label: "Written in", value: project.stack.join(", ") },
          { label: "Tests", value: project.testStats },
          { label: "Built with", value: project.builtWith },
          { label: "Repository", value: <code>../{project.folder}</code> },
          { label: "Platform", value: "Web browser (keyboard, mouse, touch and gamepad)" },
          {
            label: "Website",
            value: <ExternalLink href={project.liveUrl}>{project.liveUrl ?? "not deployed"}</ExternalLink>,
          },
        ]}
      />

      <P>
        <B>Tumblemoon</B> is an original one-button game for the web browser in
        which a pangolin rolls home over moonlit hills while the sun comes up
        behind it. Holding the button curls the pangolin into a heavy ball that
        races downhill; letting go uncurls it so that it floats off the next
        crest. It was built in the <code>tumblemoon</code> folder of the{" "}
        <code>Replicates</code> repository from a request for a game of the
        builder&apos;s own choice, with no further direction. It belongs to the
        momentum-hill genre of <i>Wavespark</i> and <i>Tiny Wings</i> and
        shares only the mechanic with them: its character, world, art, sound
        and numbers are its own.<Ref n={1} />
      </P>

      <Section heading="Gameplay">
        <P>
          Speed comes from matching the hills. A landing on a downslope at
          about the angle of the fall is <i>smooth</i>: it keeps all the speed,
          adds a little and lengthens a streak. A steep mismatch is a{" "}
          <i>thud</i>, which ends the streak and can cost half the speed. Three
          smooth landings in a row make the pangolin <i>moonstruck</i> for
          seven seconds, renewed by each further one: the picture turns to its
          negative and points count double. Strings of fireflies give extra
          points and dew in the valleys gives a push.<Ref n={2} />
        </P>
        <P>
          Dawn follows from the left as a cut sunburst, and it gains speed as
          the run goes on. So does everything else: after a few seconds the
          whole world, music included, begins to quicken, up to 1.6 times its
          first pace. Rising above the clouds pushes dawn back and takes away
          some of the speed it had gained, so height keeps a run alive. Dawn
          never ends a run in mid-air. When it reaches the pangolin on the
          ground, the pangolin yawns, lies down and sleeps. In simulation the median run lasts 15 seconds for a player who
          never presses, 31 for a casual one, 72 for a good one and 129 for a
          perfect one.<Ref n={2} />
        </P>
      </Section>

      <Section heading="The water">
        <P>
          Every land ends the same way: a signpost, one long slide, a ramp and
          a stretch of water that widens from land to land up to the seventh.
          Holding down the slide and letting go on the ramp clears it. What
          happens to a pangolin that falls short depends on the speed it
          carried off the ramp.<Ref n={2} />
        </P>
        <WikiTable>
          <thead>
            <tr>
              <th>Meeting the water</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Cleared</td>
              <td>A leap bonus and a new land</td>
            </tr>
            <tr>
              <td>Short, but fast off the ramp</td>
              <td>It skips, keeps two fifths of its speed and paddles out slowly while dawn gains</td>
            </tr>
            <tr>
              <td>Without speed from the ramp</td>
              <td>It goes under, floats up asleep, and the run ends</td>
            </tr>
          </tbody>
        </WikiTable>
        <P>
          The leap is always possible. The slide is high enough that a pangolin
          starting it from a standstill can still cross, and a test brings
          simulated players of several kinds to the slide of each land and
          checks that some moment to press and to let go succeeds, usually with
          about half a second to spare.<Ref n={2} />
        </P>
      </Section>

      <Section heading="Modes and goals">
        <P>
          <i>Roll</i> is the main game, on new hills every time.{" "}
          <i>Tonight&apos;s trail</i> takes its hills from the date, so they are
          the same for everyone that day, and races the ghost of the
          player&apos;s best run. <i>Stroll</i> has no dawn, no score and no
          end. Four pages of three goals raise the score multiplier, and three
          of the pages unlock another ink for the pangolin. On a first run a
          coach shows the words &quot;Hold&quot; and &quot;Let go&quot; beside
          the pangolin.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Design">
        <P>
          The game is drawn as a hand-pulled linocut print. It uses flat inks
          only, with no gradients, blur or glow; tone comes from a single
          tapered shape, the mark of a gouge. Each of six lands is a print in
          its own inks, and its sky begins where its ground does, so the next
          print slides in beside the last during a leap. The moon shows the
          real phase of the current night, with a sleeping pangolin where
          others see a rabbit or a face. All art is drawn in code, and the
          music, a kalimba whose layers enter with speed, is synthesised as it
          plays. The two typefaces are the only assets.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Architecture">
        <P>
          The rules are a pure function of a seed and one button, stepped 120
          times a second, that never reads a clock or a random source. A ghost
          is therefore stored as the list of moments when the button changed,
          and replaying it repeats the run exactly. The world is a canvas; the
          menus are ordinary HTML, for the sake of keyboards and screen
          readers. The build is one self-contained HTML file that needs no
          server.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Development">
        <P>
          The game was built on 30 December 2026: three research lanes, a
          specification with two reviews, five slices built in parallel, and
          code reviews by Claude and codex. Its balance was set by simulated
          players before anything was drawn.<Ref n={1} />
        </P>
        <P>
          A day later the first person to play it reported that most people
          would keep rolling forever and that the water had no plan. Until then
          dawn levelled off below what a good player averages, and falling in
          cost only a slow swim. The current rules for water date from
          that change, which cut the median run of a good simulated player from
          157 seconds to 71. The same player then asked for more tempo and for
          height to push the sun back, which brought the quickening world and
          the clouds&apos; effect on dawn. Its sound had not been checked by ear, and it had
          not been played on a physical phone, at the time of writing.<Ref n={2} />
        </P>
      </Section>

      <Section heading="See also">
        <ul className="list-disc pl-6">
          <li>
            <WikiLink to="Catfish_Caper_(game)">Catfish Caper (game)</WikiLink>
          </li>
          <li>
            <WikiLink to="Leaders_(game)">Leaders (game)</WikiLink>
          </li>
          <li>
            <WikiLink to="Island_Empire_(replica)">Island Empire (replica)</WikiLink>
          </li>
        </ul>
      </Section>

      <Section heading="References">
        <References
          refs={[
            <span key="1">
              <code>tumblemoon/README.md</code>, as of 31 December 2026.
            </span>,
            <span key="2">
              <code>tumblemoon/SPEC.md</code> and{" "}
              <code>tumblemoon/DECISIONS.md</code>, D4, D5, D12 and D13.
            </span>,
          ]}
        />
      </Section>

      <Categories categories={["Browser games", "Endless runner games", "2026 video games"]} />
    </>
  ),
};
