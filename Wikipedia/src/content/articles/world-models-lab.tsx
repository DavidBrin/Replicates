import Image from "next/image";
import type { ArticleModule } from "@/lib/registry";
import { projects } from "@/content/projects";
import { worldModelsLabMeta } from "@/content/articles/meta";
import {
  WORLD_MODELS_LAB_PLAYLIST_URL,
  WORLD_MODELS_LAB_TOTAL_MINUTES,
  worldModelsLabLectures,
} from "@/content/world-models-lab-lectures";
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
  WikiTable,
} from "@/components/wiki";

const project = projects.find((p) => p.slug === "World_Models_Lab")!;

const PARTS = [
  { name: "Part I: How 2026 LLMs work", nums: ["01", "02", "03", "04", "05", "06"] },
  { name: "Part II: World models", nums: ["07", "08", "09", "10", "11", "12"] },
  { name: "Part III: Applications", nums: ["13", "14", "15"] },
];

export const sections: Array<{ id: string; heading: string }> = [
  { id: "Overview", heading: "Overview" },
  { id: "Curriculum", heading: "Curriculum" },
  { id: "Lessons", heading: "Lessons" },
  { id: "Lectures", heading: "Lectures" },
  { id: "Builds", heading: "Builds" },
  { id: "Website", heading: "Website" },
  { id: "Limitations", heading: "Limitations" },
  { id: "See_also", heading: "See also" },
  { id: "References", heading: "References" },
  { id: "External_links", heading: "External links" },
];

export const worldModelsLab: ArticleModule = {
  meta: worldModelsLabMeta,
  body: (
    <>
      <Hatnote>
        This article is about the course. In machine learning, a world model is a
        model that predicts how an environment changes in response to actions.
      </Hatnote>

      <Infobox
        title="World Models Lab"
        image={
          <Image
            src="/images/World_Models_Lab.png"
            alt="Screenshot of lesson 15 of the course: controls above four square maps of a swirling fluid in red and blue, labelled truth, surrogate, ensemble member and persistence, with the course menu on the left"
            width={300}
            height={188}
            className="h-auto w-full"
          />
        }
        rows={[
          { label: "Type", value: "Self-study online course" },
          { label: "Creator", value: "David" },
          { label: "Subject", value: "Language models, world models, scientific prediction" },
          { label: "Length", value: "13 weeks, 15 lessons" },
          {
            label: "Lectures",
            value: (
              <>
                <ExternalLink href={WORLD_MODELS_LAB_PLAYLIST_URL}>Playlist of 15</ExternalLink>{" "}
                ({WORLD_MODELS_LAB_TOTAL_MINUTES} minutes in total)
              </>
            ),
          },
          { label: "Built with", value: project.stack.join(", ") },
          { label: "Repository", value: <><code>DavidBrin/world-models-lab</code> (private)</> },
          { label: "Released", value: "November 2026; lectures December 2026" },
          {
            label: "Website",
            value: <ExternalLink href={project.liveUrl}>{project.liveUrl ?? "not deployed"}</ExternalLink>,
          },
        ]}
      />

      <P>
        <B>World Models Lab</B> is a 13-week self-study course on machine-learning
        systems that predict what happens next. It begins with how the language
        models of 2026 work, continues to models that predict the outcome of an
        action, and ends with prediction models for robots, molecules and
        weather. It consists of fifteen interactive lessons, an animated lecture
        for each lesson, a notebook, a reading list and a series of programming
        projects.<Ref n={1} />
      </P>

      <Section heading="Overview">
        <P>
          The course was written in November 2026 for a reader who already knows
          neural networks well. It leaves out the basics and assumes six to eight
          hours of work a week. Its stated principle is to favor models that
          improve an agent&apos;s decisions over models that only produce
          convincing-looking futures.<Ref n={1} />
        </P>
        <P>
          The first version of the plan covered world models only, in eight weeks.
          Its research claims were then checked against primary sources. The
          systems and papers it named all existed, but the check corrected
          details such as a paper title, hardware figures and which model a
          published demonstration loads. The second version added the parts on
          language models and on applications.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Curriculum">
        <P>
          The lessons are numbered in the order they are meant to be taken. Lesson
          8 covers three weeks of project work, from a first dynamics model to a
          planning agent.<Ref n={1} /> The running times link to the lectures, which
          can also be watched in order as a{" "}
          <ExternalLink href={WORLD_MODELS_LAB_PLAYLIST_URL}>playlist</ExternalLink>.
        </P>
        {PARTS.map((part) => (
          <WikiTable key={part.name}>
            <caption className="py-2 text-left font-bold">{part.name}</caption>
            <thead>
              <tr>
                <th>No.</th>
                <th>Weeks</th>
                <th>Lesson</th>
                <th>Lecture</th>
              </tr>
            </thead>
            <tbody>
              {worldModelsLabLectures
                .filter((lecture) => part.nums.includes(lecture.num))
                .map((lecture) => (
                  <tr key={lecture.num}>
                    <td>{Number(lecture.num)}</td>
                    <td>{lecture.weeks}</td>
                    <td>
                      <ExternalLink href={`${project.liveUrl}/${lecture.lesson}`}>{lecture.title}</ExternalLink>
                    </td>
                    <td>
                      <ExternalLink href={lecture.watch}>{lecture.duration}</ExternalLink>
                    </td>
                  </tr>
                ))}
            </tbody>
          </WikiTable>
        ))}
      </Section>

      <Section heading="Lessons">
        <P>
          Every lesson opens on a &quot;bench&quot;, an interactive simulation or
          chart the reader can operate before reading anything. In lesson 8, for example, a
          planner searches for routes inside a deliberately flawed model of a small room. When
          the model wrongly believes that one wall is open, the planner keeps
          walking into it, and it does so more often as it searches harder. In
          150 simulated episodes the share that escaped within 100 steps fell from
          76% to 23% as the number of sampled plans rose from 8 to 256.
          <Ref n={2} />
        </P>
        <P>
          The simulations are labelled as toys and state their assumptions. Facts
          about published models carry a source, and each source is marked
          primary, secondary or unverified according to how it was checked.
          <Ref n={2} />
        </P>
      </Section>

      <Section heading="Lectures">
        <P>
          An animated lecture for every lesson was added in December 2026. They
          are published on the World Models Lab channel of the{" "}
          <WikiLink to="YouTube_(replica)">YouTube replica</WikiLink>, DaveTube, where a{" "}
          <ExternalLink href={WORLD_MODELS_LAB_PLAYLIST_URL}>playlist</ExternalLink>{" "}
          holds all fifteen in order, with English captions and chapter times.
          <Ref n={3} />
        </P>
        <P>
          The animations are drawn by code, and most of them replay the output
          of the lesson&apos;s own simulation. The narrator is a synthetic voice,
          an invented professor made with Qwen3-TTS from a written description
          and not modelled on a real person. A second program finds when each
          word is spoken, and the drawings are timed from that. The scripts and
          animations were written by Claude, working from the lesson pages.
          <Ref n={3} />
        </P>
        <P>
          The first set of lectures, narrated in a plainer voice, was replaced
          within a day. The scripts were rewritten to sound like a teacher
          thinking aloud, with questions, comparisons and more time for each
          idea, which made the lectures about 40 percent longer.<Ref n={3} />
        </P>
      </Section>

      <Section heading="Builds">
        <P>
          Most weeks end in something to program, and the capstone is an agent
          that plans inside a world model it has learned. A worked example is
          included as a notebook that trains a model from 32-by-32-pixel images,
          plans with it, and then adapts it after the simulated robot&apos;s
          actuators are turned by 90 degrees. In its saved run the planner reached
          the goal in 10 of 10 attempts, against 1 of 10 for random actions; on
          the changed robot it reached none until the model was fine-tuned, then
          all 10.<Ref n={4} />
        </P>
      </Section>

      <Section heading="Website">
        <P>
          The course site opens on the lesson plan. A collapsible menu follows the
          plan week by week, and Next and Previous buttons lead through all 45
          pages in order. Every page is generated from the course&apos;s own files
          and is static. An automated browser test opens each page at desktop and
          phone width, follows the Next buttons from the first page to the last,
          and operates every control in the lessons before a new version is
          published.<Ref n={5} />
        </P>
      </Section>

      <Section heading="Limitations">
        <P>
          The survey of current systems was made in November 2026, and the plan
          itself warns that this part dates quickly. The simulations illustrate
          mechanisms and are not measurements of real models. Of the weekly
          builds, only the first and the notebook have published results so far.
          <Ref n={1} />
        </P>
      </Section>

      <Section heading="See also">
        <ul className="list-disc pl-6">
          <li>
            <WikiLink to="YouTube_(replica)">YouTube (replica)</WikiLink>
          </li>
          <li>
            <WikiLink to="Autonomous_Car">Autonomous Car</WikiLink>
          </li>
          <li>
            <WikiLink to="ArXiv_Semantic_Graph">ArXiv Semantic Graph</WikiLink>
          </li>
          <li>
            <WikiLink to="Davids_Internet">David&apos;s Internet</WikiLink>
          </li>
        </ul>
      </Section>

      <Section heading="References">
        <References
          refs={[
            <span key="1">
              <code>world-models-lab/LEARNING_PLAN.md</code>, version 2, 8 November 2026.
            </span>,
            <span key="2">
              &ldquo;Imagination and planning.&rdquo; Lesson 8,{" "}
              <ExternalLink href={`${project.liveUrl}/lessons/08-imagination-planning.html`}>World Models Lab</ExternalLink>, November 2026.
            </span>,
            <span key="3">
              <code>world-models-lab/lectures/README.md</code>, December 2026.
            </span>,
            <span key="4">
              &ldquo;A world model, end to end.&rdquo;{" "}
              <ExternalLink href={`${project.liveUrl}/notebooks/world-model-end-to-end/`}>Notebook</ExternalLink>, 8 November 2026.
            </span>,
            <span key="5">
              <code>world-models-lab/README.md</code> and <code>scripts/test_site.py</code>, November 2026.
            </span>,
          ]}
        />
      </Section>

      <Section heading="External links">
        <ul className="list-disc pl-6">
          <li>
            <ExternalLink href={project.liveUrl}>World Models Lab</ExternalLink>, the course site
          </li>
          <li>
            <ExternalLink href={WORLD_MODELS_LAB_PLAYLIST_URL}>World Models Lab: all 15 lectures</ExternalLink>, playlist on the YouTube replica
          </li>
        </ul>
      </Section>

      <Categories categories={["Artificial intelligence", "Online courses", "2026 establishments"]} />
    </>
  ),
};
