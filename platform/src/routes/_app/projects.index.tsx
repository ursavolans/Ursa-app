import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ListGate } from "~/components/cloud-notice";
import { ProjectEdit, type ProjectEditTarget } from "~/components/projects/project-edit";
import { ProjectList } from "~/components/projects/project-list";
import { ProjectRolloverSheet } from "~/components/projects/project-rollover-sheet";
import { ProjectYears } from "~/components/projects/project-years";
import { ProjectsDash } from "~/components/projects/projects-dash";
import { GlassEdge } from "~/components/shell/glass-edge";
import { Pulldown } from "~/components/shell/pulldown";
import { SkyArt } from "~/components/shell/sky-art";
import { useKeptState } from "~/components/shell/use-kept";
import { collectionQuery, useCollection, waitOnServer } from "~/data/use-data";
import {
  canContinue,
  currentYear,
  liveProjects,
  projectAssignedYears,
  projectYears,
  rolloverCandidates,
} from "~/lib/projects";

// Projects: years, the summary behind the panel, the list of a year, settings and year sheets.
export const Route = createFileRoute("/_app/projects/")({
  staticData: { view: "projects" },
  loader: ({ context }) =>
    waitOnServer(
      Promise.all([
        context.queryClient.prefetchQuery(collectionQuery("projects")),
        context.queryClient.prefetchQuery(collectionQuery("spheres")),
        context.queryClient.prefetchQuery(collectionQuery("tasks")),
        context.queryClient.prefetchQuery(collectionQuery("milestones")),
        context.queryClient.prefetchQuery(collectionQuery("projectNotes")),
      ]),
    ),
  component: Projects,
});

function Projects() {
  const { data: projectsData } = useCollection("projects");
  const { data: spheresData } = useCollection("spheres");
  const projects = projectsData ?? [];
  const spheres = spheresData ?? [];
  const cy = currentYear();

  const [year, setYear] = useKeptState("year", cy);
  const [edit, setEdit] = useState<ProjectEditTarget>(null);
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const [focusIds, setFocusIds] = useKeptState<readonly string[] | null>("waiting", null);

  const years = projectYears(
    liveProjects(projects).flatMap((p) => projectAssignedYears(p, cy)),
    year,
    cy,
  );
  const hasRollover = canContinue(rolloverCandidates(projects, year, cy), year, cy);

  const selectYear = (y: number) => {
    setYear(y);
    setFocusIds(null);
  };

  return (
    <section aria-label="Projects" data-main="projects">
      <SkyArt screen="projects" />
      <div data-slot="sky">
        <h1>Projects</h1>
        <ProjectYears years={years} selected={year} onSelect={selectYear} />
      </div>

      <Pulldown
        screen="projects"
        glass={<GlassEdge />}
        names={{
          closed: "Projects summary",
          open: "Back to projects",
          show: "Show projects summary",
          hide: "Hide projects summary",
        }}
        summary={
          <ProjectsDash
            year={year}
            projects={projects}
            focusIds={focusIds}
            onFocusAwaiting={(ids) => setFocusIds(ids.length ? ids : null)}
          />
        }
      >
        <ListGate
          colls={["projects", "spheres", "tasks", "milestones", "projectNotes"]}
          what="projects"
        >
          <ProjectList
            projects={projects}
            spheres={spheres}
            year={year}
            waiting={focusIds ? new Set(focusIds) : null}
            onShowAll={() => setFocusIds(null)}
            onNew={() => setEdit("new")}
            onContinue={hasRollover && year >= cy ? () => setRolloverOpen(true) : undefined}
          />
        </ListGate>
      </Pulldown>

      <ProjectRolloverSheet
        open={rolloverOpen}
        onOpenChange={setRolloverOpen}
        year={year}
        projects={projects}
        spheres={spheres}
      />

      <ProjectEdit
        target={edit}
        onOpenChange={(open) => {
          if (!open) setEdit(null);
        }}
        projects={projects}
        spheres={spheres}
        defaultYear={year}
      />
    </section>
  );
}
