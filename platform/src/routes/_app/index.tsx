import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calendar, useCalendarSlide } from "~/components/today/calendar";
import { DayLogSheet, TaskSheet } from "~/components/today/entry-sheet";
import { DayLogs, type DayLogTarget } from "~/components/today/day-logs";
import { DayPhotoSheet } from "~/components/today/day-photo-sheet";
import { DayStrip } from "~/components/today/day-strip";
import { DaySummary } from "~/components/today/day-summary";
import { GroupModes, useDayFilter } from "~/components/today/group-modes";
import { InboxSheet } from "~/components/today/inbox-sheet";
import type { TaskSheetTarget } from "~/components/today/task-sheet";
import { type DayRowActions, TodayGroups } from "~/components/today/today-groups";
import { TodayTimeline } from "~/components/today/today-timeline";
import { Pulldown } from "~/components/shell/pulldown";
import { HabitDaySheet, type HabitDayTarget } from "~/components/habits/habit-day-sheet";
import { ListGate } from "~/components/cloud-notice";
import { SkyArt } from "~/components/shell/sky-art";
import { GlassPlants } from "~/components/shell/sky-life";
import { useKeptEntry } from "~/components/shell/use-kept";
import { TodayHeader } from "~/components/today/today-header";
import { useGroupMode } from "~/components/today/use-group-mode";
import { showRow, useListPlace } from "~/components/today/use-list-place";
import type { TaskDropResult } from "~/components/today/use-task-drag";
import { useAutoshift } from "~/data/use-autoshift";
import { useCollection } from "~/data/use-data";
import { useTodayActions, useTodayBoard } from "~/data/use-today-board";
import { type Day, today } from "~/lib/dates";
import { effectiveDayFilter } from "~/lib/day-filter";
import { forgetWantedDay, onShowToday, peekWantedDay, takeWantedRow } from "~/lib/show-today";
import { type BoardHabit, type BoardTask, habitRecord } from "~/lib/today-board";

// Today: header, day strip (P5.3), groupings & drag (P5.6), task sheet (P5.5),
// inbox & autoshift (P5.7), habits (P5.12),
// month calendar (#110), day summary behind the panel (components/shell/pulldown.tsx): the header
// stays in place, the list scrolls inside the panel.
export const Route = createFileRoute("/_app/")({
  staticData: { view: "today" },
  component: Today,
});

function Today() {
  // "Back" returns to the day that was open; today itself is not kept, it may be over by then
  const kept = useKeptEntry();
  const [selected, setSelected] = useState<Day>(
    () => peekWantedDay() ?? kept.get<Day>("day") ?? today(),
  );
  useEffect(() => kept.set("day", selected === today() ? undefined : selected), [kept, selected]);
  useEffect(forgetWantedDay, []);
  const [motionNonce, setMotionNonce] = useState(0);
  const [sheet, setSheet] = useState<TaskSheetTarget>(null);
  const [noteSheet, setNoteSheet] = useState<DayLogTarget>(null);
  const [photoSheetDay, setPhotoSheetDay] = useState<Day | null>(null);
  const [habitMark, setHabitMark] = useState<HabitDayTarget>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const { mode, setMode } = useGroupMode();
  const [filter, setFilter] = useDayFilter();
  const activeFilter = effectiveDayFilter(filter, mode);
  const calendar = useCalendarSlide();
  const now = today();
  const board = useTodayBoard(selected);
  const actions = useTodayActions(selected);
  const dayLogs = useCollection("dayLogs");
  const listRef = useRef<HTMLDivElement>(null);
  const ready = !board.loading && !dayLogs.isLoading;
  useListPlace(listRef, { day: selected, mode, ready });
  useAutoshift();

  const selectDay = useCallback((day: Day, opts?: { pop?: boolean }) => {
    setSelected(day);
    if (opts?.pop) setMotionNonce((n) => n + 1);
  }, []);

  // Calendar: tapping a day shows that day on Today and closes the calendar.
  const closeCalendar = calendar.close;
  const pickCalendarDay = useCallback(
    (day: Day) => {
      selectDay(day, { pop: true });
      closeCalendar();
    },
    [selectDay, closeCalendar],
  );

  // "Today" in the bottom bar; the floating timer names a row to show
  const [asked, setAsked] = useState(0);
  useEffect(
    () =>
      onShowToday(() => {
        pickCalendarDay(today());
        setAsked((n) => n + 1);
      }),
    [pickCalendarDay],
  );
  useLayoutEffect(() => {
    if (!ready || selected !== today()) return;
    const row = takeWantedRow();
    if (row) showRow(listRef.current, row);
  }, [ready, selected, asked]);

  const openEdit = (task: BoardTask) => setSheet({ mode: "edit", taskId: task.id, day: selected });
  // Tapping a habit opens its detail page (11.4); settings are under "…".
  const navigate = useNavigate();
  const openHabit = (habit: BoardHabit) =>
    void navigate({ to: "/habits/$habitId", params: { habitId: habit.id } });

  const onDrop = useCallback(
    (result: TaskDropResult) => {
      actions.applyDrop({
        mode,
        taskId: result.taskId,
        fromKey: result.fromKey,
        toKey: result.toKey,
        orderedIds: result.orderedIds,
        boardItems: [...board.tasks, ...board.habits],
      });
    },
    [actions, mode, board.tasks, board.habits],
  );

  // Over Inbox, which stays under the task sheet
  const openInboxEdit = (task: BoardTask) =>
    setSheet({ mode: "edit", taskId: task.id, day: (task.date as Day | null) || now });

  const rows: DayRowActions = {
    onToggleDone: actions.toggleDone,
    onOpenTask: openEdit,
    onOpenHabit: openHabit,
    onHabitTap: (habit) => actions.tapHabit(habit, board.habitMarksById),
    onHabitStep: (habit, delta) => actions.stepHabit(habit, delta, board.habitMarksById),
    onHabitMark: (habit) => setHabitMark({ habit: habitRecord(habit), day: selected }),
  };
  const openNote = (id: string) => setNoteSheet({ mode: "edit", id });

  return (
    <>
      {/* Outside the section: the calendar slides it with a transform, which would re-anchor the
          fixed sky layers to the section and make them jump (#555) */}
      <SkyArt screen="today" />
      <section
        aria-label="Today"
        data-slot="today-screen"
        data-main="today"
        data-cal={calendar.phase === "closed" ? undefined : calendar.phase}
        inert={calendar.phase !== "closed"}
      >
        <div data-slot="sky">
          <TodayHeader
            selected={selected}
            today={now}
            calendarOpen={calendar.phase === "enter" || calendar.phase === "open"}
            onOpenCalendar={calendar.open}
            onOpenInbox={() => setInboxOpen(true)}
          />
          <DayStrip selected={selected} motionNonce={motionNonce} onSelect={selectDay} />
        </div>
        <Pulldown
          screen="today"
          storageKey="lifeapp.summaryOpen"
          glass={<GlassPlants />}
          names={{
            closed: "Day summary",
            open: mode === "timeline" ? "Back to timeline" : "Back to the day",
            show: "Show day summary",
            hide: "Hide day summary",
          }}
          summary={
            <DaySummary
              day={selected}
              tasks={board.tasks}
              habits={board.habits}
              habitMarks={board.habitMarksById}
              projects={board.projects}
              spheres={board.spheres}
              onOpenPhoto={() => setPhotoSheetDay(selected)}
            />
          }
          bar={
            <GroupModes
              value={mode}
              onChange={setMode}
              filter={filter}
              onFilterChange={setFilter}
            />
          }
        >
          <div ref={listRef} data-slot="day-list">
            <ListGate
              colls={["tasks", "habits", "habitMarks", "projects", "spheres"]}
              what="the day"
            >
              {!ready ? null : mode === "timeline" ? (
                <TodayTimeline
                  key={selected}
                  day={selected}
                  tasks={board.tasks}
                  habits={board.habits}
                  habitMarks={board.habitMarksById}
                  projects={board.projects}
                  dayLogs={dayLogs.data ?? []}
                  onOpenNote={openNote}
                  {...rows}
                />
              ) : activeFilter === "notes" ? null : (
                <TodayGroups
                  day={selected}
                  mode={mode}
                  filter={activeFilter}
                  tasks={board.tasks}
                  habits={board.habits}
                  habitMarks={board.habitMarksById}
                  projects={board.projects}
                  spheres={board.spheres}
                  minutesByTask={board.minutesByTask}
                  dragEnabled={actions.cloud.ok}
                  onNow={actions.setNow}
                  onDrop={onDrop}
                  {...rows}
                />
              )}
              {ready &&
              mode !== "timeline" &&
              (activeFilter === "all" || activeFilter === "notes") ? (
                <DayLogs
                  day={selected}
                  onOpen={openNote}
                  onNew={() => setNoteSheet({ mode: "new", day: selected })}
                />
              ) : null}
            </ListGate>
          </div>
        </Pulldown>
        <InboxSheet open={inboxOpen} onOpenChange={setInboxOpen} onOpenTask={openInboxEdit} />
        <TaskSheet target={sheet} onOpenChange={(o) => !o && setSheet(null)} onTop={inboxOpen} />
        <DayLogSheet target={noteSheet} onOpenChange={(o) => !o && setNoteSheet(null)} />
        <DayPhotoSheet day={photoSheetDay} onOpenChange={(o) => !o && setPhotoSheetDay(null)} />
        <HabitDaySheet
          target={habitMark}
          marks={board.habitMarksById}
          onSave={actions.setMark}
          onOpenChange={(o) => !o && setHabitMark(null)}
        />
        {/* Calendar panel renders in document.body (portal) so parent transform and inert do not affect it */}
        <Calendar
          slide={calendar}
          selected={selected}
          today={now}
          tasks={board.tasks}
          projects={board.projects}
          onPick={pickCalendarDay}
          onToday={() => selectDay(now, { pop: true })}
        />
      </section>
    </>
  );
}
