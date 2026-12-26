// All habits (#657): active habits by part of the day or by sphere, then the archive. In "Part of
// day" a held row moves (use-habit-drag). HabitRow is also a row of the habits of a sphere.
// Target: docs/design-reference.md, "All habits". Look: styles/habits.css.
import { useRef } from "react";
import { HabitMenu } from "~/components/habits/habit-menu";
import { HabitTile, habitTint } from "~/components/habits/habit-tile";
import { useHabitDrag } from "~/components/habits/use-habit-drag";
import { Icon } from "~/components/icons/icon";
import { useKeptScroll, useKeptState } from "~/components/shell/use-kept";
import { WeekDots } from "~/components/today/week-dots";
import { Button } from "~/components/ui/button";
import { Chip } from "~/components/ui/chip";
import { today } from "~/lib/dates";
import {
  groupHabitsByPart,
  groupHabitsBySphere,
  habitArchivedText,
  habitGoalText,
  habitListGroups,
  type HabitListGroupMode,
  type HabitMarkRecord,
  type HabitMove,
  habitMove,
  habitPlanText,
  type HabitRecord,
  type HabitSphereLite,
} from "~/lib/habits";
import { SPHERE_COLORS } from "~/lib/spheres";

type Marks = ReadonlyMap<string, HabitMarkRecord>;

/** Offered while there are no habits: name, icon and how it is marked. */
export const HABIT_IDEAS = [
  { title: "Morning walk", icon: "walk", kind: "yesno", goal: 1, unit: "" },
  { title: "Water", icon: "droplet", kind: "count", goal: 6, unit: "glasses" },
  { title: "Read 20 min", icon: "read", kind: "time", goal: 20, unit: "" },
] as const;

export type HabitIdea = (typeof HABIT_IDEAS)[number];

export function HabitList({
  habits,
  marks,
  spheres,
  mode,
  canMove,
  onOpen,
  onEdit,
  onNew,
  onMove,
  onRestore,
}: {
  habits: readonly HabitRecord[];
  marks: Marks;
  spheres: readonly HabitSphereLite[];
  mode: HabitListGroupMode;
  canMove: boolean;
  onOpen: (habit: HabitRecord) => void;
  onEdit: (habit: HabitRecord) => void;
  onNew: (idea?: HabitIdea) => void;
  onMove: (moves: HabitMove[]) => void;
  onRestore: (habit: HabitRecord) => void;
}) {
  const [archiveOpen, setArchiveOpen] = useKeptState("archive", false);
  const boxRef = useRef<HTMLDivElement>(null);
  const place = useKeptScroll();
  const { active, archived } = habitListGroups(habits);
  const byPart = mode === "part";
  useHabitDrag({
    boxRef,
    enabled: canMove && byPart && active.length > 0,
    onDrop: ({ id, part, index }) => onMove(habitMove(active, id, part, index)),
  });

  const sections = byPart ? groupHabitsByPart(active) : groupHabitsBySphere(active, spheres);

  return (
    <>
      {active.length ? (
        <div ref={boxRef} data-slot="habit-list">
          <i ref={place} data-slot="habit-gap" aria-hidden="true" />
          {sections.map((sec) => (
            <section
              key={sec.key}
              data-slot="part"
              data-g={sec.key}
              data-empty={sec.items.length ? undefined : ""}
              aria-label={sec.title}
            >
              <h2 data-slot="part-name">
                {sec.color ? <i style={{ background: sec.color }} aria-hidden="true" /> : null}
                {sec.title}
              </h2>
              {sec.items.map(({ habit, alsoIn }) => (
                <HabitRow
                  key={habit.id}
                  habit={habit}
                  plan={
                    alsoIn.length
                      ? `${habitPlanText(habit)} · Also in ${alsoIn.join(", ")}`
                      : habitPlanText(habit)
                  }
                  marks={marks}
                  onOpen={() => onOpen(habit)}
                  onEdit={() => onEdit(habit)}
                />
              ))}
            </section>
          ))}
          <p data-slot="habit-hint">
            {byPart
              ? "Order here is the order in Today. Hold a habit to move it."
              : "Order in Today is set in Part of day."}
          </p>
        </div>
      ) : (
        <NoHabits onNew={onNew} />
      )}

      {archived.length ? (
        <section data-slot="habit-archive" aria-label="Archive">
          <button
            type="button"
            aria-expanded={archiveOpen}
            onClick={() => setArchiveOpen(!archiveOpen)}
          >
            Archive · {archived.length}
            <Icon name={archiveOpen ? "chevronUp" : "chevronDown"} size={16} stroke={1.55} />
          </button>
          <div data-slot="habit-ended" data-open={archiveOpen ? "" : undefined}>
            <div inert={!archiveOpen}>
              {archived.map((habit) => (
                <HabitRow
                  key={habit.id}
                  habit={habit}
                  plan={[habitArchivedText(habit), habitGoalText(habit)]
                    .filter(Boolean)
                    .join(" · ")}
                  onOpen={() => onOpen(habit)}
                  onRestore={() => onRestore(habit)}
                />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

/** A habit in a list: icon, name with the plan, the week and "···"; an ended one has "Restore". */
export function HabitRow({
  habit,
  plan,
  marks,
  onOpen,
  onEdit,
  onRestore,
}: {
  habit: HabitRecord;
  plan: string;
  marks?: Marks;
  onOpen: () => void;
  onEdit?: () => void;
  onRestore?: () => void;
}) {
  const title = habit.title.trim() || "Untitled";
  return (
    <div
      data-slot="habit-row"
      data-id={habit.id}
      data-ended={onRestore ? "" : undefined}
      data-tint=""
      style={habitTint(habit.color)}
    >
      <HabitTile icon={habit.icon} />
      <button type="button" data-slot="habit-name" onClick={onOpen}>
        {title}
        <small>{plan}</small>
      </button>
      {marks && !onRestore ? <WeekDots habit={habit} day={today()} marks={marks} /> : null}
      {onRestore ? (
        <Button
          variant="ghost"
          data-restore=""
          aria-label={`Restore “${title}”`}
          onClick={onRestore}
        >
          Restore
        </Button>
      ) : onEdit ? (
        <HabitMenu habit={habit} onEdit={onEdit} className="mr-sp-6">
          <button type="button" data-slot="habit-more" aria-label={`Actions for ${title}`}>
            <Icon name="more" size={20} />
          </button>
        </HabitMenu>
      ) : null}
    </div>
  );
}

function NoHabits({ onNew }: { onNew: (idea?: HabitIdea) => void }) {
  return (
    <div data-slot="habits-empty" data-tint="" style={habitTint(SPHERE_COLORS[1])}>
      <HabitTile icon="leaf" size={34} stroke={1.6} />
      <h2>No habits yet</h2>
      <p>Small things you want to come back to. They appear in Today with a week of dots.</p>
      <Button onClick={() => onNew()}>New habit</Button>
      <div data-slot="habit-ideas">
        {HABIT_IDEAS.map((idea) => (
          <Chip key={idea.title} onClick={() => onNew(idea)}>
            {idea.title}
          </Chip>
        ))}
      </div>
    </div>
  );
}
