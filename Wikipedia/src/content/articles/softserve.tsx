import Image from "next/image";
import type { ArticleModule } from "@/lib/registry";
import { projects } from "@/content/projects";
import { softserveMeta } from "@/content/articles/meta";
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

const project = projects.find((p) => p.slug === "Softserve")!;

export const sections: Array<{ id: string; heading: string }> = [
  { id: "Overview", heading: "Overview" },
  { id: "Process", heading: "Process" },
  { id: "Development", heading: "Development" },
  { id: "Technology", heading: "Technology" },
  { id: "Testing", heading: "Testing" },
  { id: "Limitations", heading: "Limitations" },
  { id: "See_also", heading: "See also" },
  { id: "References", heading: "References" },
];

export const softserve: ArticleModule = {
  meta: softserveMeta,
  body: (
    <>
      <Hatnote>
        This article is about the software generator. It has nothing to do with
        the frozen dessert, apart from the drawing on its page.
      </Hatnote>

      <Infobox
        title="Softserve"
        image={
          <Image
            src="/images/Softserve.png"
            alt="Screenshot of a finished build in softserve: a drawing of a full ice cream cone above seven ticked stages on the left, and on the right the heading 5 of 5 requirements passed their checks, a download button, and a live preview of a tea timer reading 3:00"
            width={300}
            height={202}
            className="h-auto w-full"
          />
        }
        rows={[
          { label: "Type", value: "AI software generator" },
          { label: "Developer", value: "David" },
          { label: "Written in", value: project.stack.join(", ") },
          { label: "Tests", value: project.testStats },
          { label: "Built with", value: project.builtWith },
          { label: "Repository", value: <code>DavidBrin/softserve</code> },
          { label: "Platform", value: "Web browser (desktop and phone)" },
          { label: "Released", value: "December 2026" },
          {
            label: "Website",
            value: <ExternalLink href={project.liveUrl}>{project.liveUrl ?? "not deployed"}</ExternalLink>,
          },
        ]}
      />

      <P>
        <B>Softserve</B> (styled <B>softserve</B>) is a website that turns a
        written request into a small working program. A visitor describes the
        software in a chat box, a series of language-model calls writes a
        specification, tests and code, and the visitor downloads the result as a
        folder. It runs on the free tiers of Vercel and Google Gemini and has no
        accounts.<Ref n={1} />
      </P>

      <Section heading="Overview">
        <P>
          The site produces two kinds of software: web pages made of plain HTML,
          CSS and JavaScript, and Python command-line programs that use only the
          standard library. A request for anything else is narrowed to the
          nearest of the two, and the narrowing is recorded. A visitor may attach
          one plain-text file, which is checked for its extension, size and
          encoding before it is used.<Ref n={2} />
        </P>
        <P>
          The download contains the source, its tests, a specification and a
          report. Web programs can be tried in a live preview, and Python
          programs in a panel that runs them in the browser. The result page
          states how many requirements &quot;passed their checks&quot; and never
          that the program is correct, because the checks are written by the same
          family of models as the code.<Ref n={2} />
        </P>
      </Section>

      <Section heading="Process">
        <P>
          A build passes through seven stages: specification, plan, tests, build,
          verification, review and packaging. Ordinary code decides the order,
          the retries and whether each stage has passed; a model is called only
          to think or to write. In the specification every requirement must either
          quote the visitor&apos;s request, which is looked up in the text, or be
          labelled an assumption. In the plan every requirement must belong to a
          file.<Ref n={2} />
        </P>
        <P>
          Tests are written before the code by a call that never sees it, then
          run against an empty version of the program. A test that passes there
          proves nothing and is discarded. The finished program is run for real.
          Failures go back for repair, where the model may argue that a test is
          wrong instead, and a separate call rules on the dispute. The best
          version so far is always kept, so a repair that makes things worse is
          undone. A final review must quote the code it criticises, and findings
          whose quotation cannot be found are dropped. A build may use at most 24
          model calls.<Ref n={2} />
        </P>
        <P>
          A visitor can then ask for changes to the finished program. One call
          writes a short edit specification that names only what differs, new
          tests are written for the affected requirements, and the existing files
          are edited in place. The earlier tests are kept and run again to catch
          anything the change breaks. The version before the latest change is
          stored and can be restored.<Ref n={2} />
        </P>
      </Section>

      <Section heading="Development">
        <P>
          Softserve was built in December 2026 by Claude, acting as the
          coordinator of a group of subagents. Twelve research agents first wrote
          cited reports on commercial coding agents, app builders, open-source
          agents, multi-agent papers, testing, hosting and interface design. The
          reports led to a single specification, which two reviews sent back with
          21 findings before any code was written. Five agents then built separate
          parts of the program in parallel.<Ref n={3} />
        </P>
        <P>
          An independent review of the joined code found 13 faults, all of which
          were accepted. Among them, a Python program that crashed could pass a
          check that expected an error, and a refusal by Gemini late in a build
          discarded a program that already worked. Early live builds exposed two
          more problems. The generated pages looked alike, which led to a
          catalogue of eight named visual styles, and a CSV tool printed a text
          column where only numeric ones had been asked for, which led to checks
          for what must not appear.<Ref n={3} />
        </P>
      </Section>

      <Section heading="Technology">
        <P>
          The site is a Next.js application, but the build process runs in the
          visitor&apos;s browser, where the generated code has to be run anyway.
          The server is a single endpoint that holds the prompts and the API key
          and moves to another Gemini model when one is busy or out of quota.
          Generated code runs in a sandboxed frame without network access or
          access to the page around it. Python runs through Pyodide, a build of
          the language for WebAssembly, and guards added to every JavaScript loop
          stop programs that would otherwise freeze the tab. Progress is saved in
          the browser, so a closed tab can continue later.<Ref n={2} />
        </P>
      </Section>

      <Section heading="Testing">
        <P>
          The project has {project.testStats}. Ten live builds of six small
          programs were also made on 22 December 2026, three of them on the
          public site. All ten finished, in 59 to 125 seconds and with 5 to 8
          model calls each. Nine ended with every counted check passing; the
          tenth failed one check because of a fault in softserve that was then
          fixed. Three ended with serious review findings still open, which the
          report lists. Of twelve changes made to the finished programs, eight
          were completed, in 24 to 79 seconds. One was refused as impossible, one
          failed, and two were cut off by the site&apos;s own request limit. The documentation calls this a small sample.<Ref n={1} />
        </P>
      </Section>

      <Section heading="Limitations">
        <P>
          The free allowance is shared by all visitors, and builds pause when it
          runs out. The site refuses requests from the European Economic Area, the
          United Kingdom and Switzerland, where Google&apos;s free tier may not be
          offered to users, and warns that Google may train on what is sent. Only
          the newest version of a program and the one before it are stored, and
          Firefox has not been tested.<Ref n={1} />
        </P>
      </Section>

      <Section heading="See also">
        <ul className="list-disc pl-6">
          <li>
            <WikiLink to="Agent_Memory">Agent Memory</WikiLink>
          </li>
          <li>
            <WikiLink to="Leaders_(game)">Leaders (game)</WikiLink>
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
              <code>softserve/README.md</code>, as of 22 December 2026.
            </span>,
            <span key="2">
              <code>softserve/SPEC.md</code>, the specification, 22 December 2026.
            </span>,
            <span key="3">
              <code>softserve/DECISIONS.md</code> and{" "}
              <code>softserve/docs/BRIEF.md</code>, 22 December 2026.
            </span>,
          ]}
        />
      </Section>

      <Categories categories={["Artificial intelligence", "Programming tools", "2026 software"]} />
    </>
  ),
};
