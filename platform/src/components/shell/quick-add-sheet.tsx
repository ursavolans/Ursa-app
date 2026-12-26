// Quick add (#494, #655), opened by the round button of the bottom bar on every screen: one field,
// and the button decides what it becomes. Task → Inbox (no date, project or sphere); note → the
// notes of today; idea → the Idea catcher (#625). Closing keeps the text until the next opening. Look: styles/sheets.css.
import { SaveErrorStrip } from "~/components/ui/state";
import { useSheetSave } from "~/components/ui/use-sheet-save";
import { useBlocker, useLocation } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { GrowText } from "~/components/ui/field";
import { Sheet } from "~/components/ui/sheet";
import { useSheetGrow } from "~/components/ui/sheet-motion";
import { toast } from "~/components/ui/toast";
import { useCollection, useOffline, useRecords } from "~/data/use-data";
import { clockTime, today } from "~/lib/dates";
import { newId } from "~/lib/id";
import { quickIdeaDrafts } from "~/lib/ideas";
import { quickNoteDraft, quickTaskDrafts, quickTaskLines } from "~/lib/quick-add";

export function QuickAddSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [text, setText] = useState("");
  // "Back" of the system closes the sheet first; the screen behind it stays
  const closeOnBack = useCallback(
    ({ action }: { action: string }) => {
      if (action !== "BACK") return false;
      onOpenChange(false);
      return true;
    },
    [onOpenChange],
  );
  useBlocker({ shouldBlockFn: closeOnBack, enableBeforeUnload: false, disabled: !open });
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Quick add" bodyClassName="pt-0">
      <QuickAddForm text={text} onText={setText} onClose={() => onOpenChange(false)} />
    </Sheet>
  );
}

function QuickAddForm({
  text,
  onText,
  onClose,
}: {
  text: string;
  onText: (text: string) => void;
  onClose: () => void;
}) {
  // Off every time the sheet opens
  const [split, setSplit] = useState(false);
  const tasksQ = useCollection("tasks");
  const tasks = useRecords("tasks");
  const logs = useRecords("dayLogs");
  const ideas = useRecords("ideas");
  // In the Idea catcher "+" is for an idea first
  const inIdeas = useLocation({ select: (l) => l.pathname === "/ideas" });
  const form = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const empty = !text.trim();
  const count = quickTaskLines(text).length;
  const lines = count >= 2;
  useSheetGrow(form, String(lines));

  // The keyboard opens once the sheet has come up; the caret goes to the end of a kept text
  useEffect(() => {
    const t = window.setTimeout(() => {
      const el = field.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }, 320);
    return () => window.clearTimeout(t);
  }, []);

  const saved = (message: string) => {
    toast(message);
    onText("");
    onClose();
  };
  const sheetSave = useSheetSave();
  const offline = useOffline();
  const off = empty || offline || sheetSave.busy;
  // What was made of this text is kept, so that trying again cannot make it twice
  const made = useRef<{ key: string; drafts: ReturnType<typeof quickTaskDrafts> } | null>(null);
  const madeIdeas = useRef<{ key: string; drafts: ReturnType<typeof quickIdeaDrafts> } | null>(
    null,
  );
  const noteId = useRef(newId());
  const saveTask = async () => {
    if (off) return;
    const key = `${split}:${text}`;
    if (made.current?.key !== key) {
      const drafts = quickTaskDrafts({
        text,
        splitLines: split,
        makeId: newId,
        tasks: tasksQ.data ?? [],
        day: today(),
      });
      made.current = { key, drafts };
    }
    const { drafts } = made.current;
    const ok = await sheetSave.run(async () =>
      (await Promise.all(drafts.map((d) => tasks.saveAsync(d, { silent: true })))).every(Boolean),
    );
    if (ok) saved(`${drafts.length > 1 ? `${drafts.length} tasks` : "Task"} saved · Inbox`);
  };
  const saveNote = async () => {
    if (off) return;
    const draft = quickNoteDraft({ text, id: noteId.current, day: today(), time: clockTime() });
    if (await sheetSave.run(() => logs.saveAsync(draft, { silent: true }))) {
      saved("Note saved · Today");
    }
  };
  const saveIdea = async () => {
    if (off) return;
    const key = `${split}:${text}`;
    if (madeIdeas.current?.key !== key)
      madeIdeas.current = {
        key,
        drafts: quickIdeaDrafts({ text, splitLines: split, makeId: newId, day: today() }),
      };
    const { drafts } = madeIdeas.current;
    const ok = await sheetSave.run(async () =>
      (await Promise.all(drafts.map((d) => ideas.saveAsync(d, { silent: true })))).every(Boolean),
    );
    if (ok) saved(`${drafts.length > 1 ? `${drafts.length} ideas` : "Idea"} saved · Idea catcher`);
  };

  return (
    <div ref={form} data-slot="quick-add">
      {sheetSave.failed ? <SaveErrorStrip /> : null}
      <GrowText
        ref={field}
        className="qa-field"
        maxLength={2000}
        aria-label="Text"
        placeholder="What’s on your mind?"
        value={text}
        onChange={(e) => {
          onText(e.target.value);
          if (quickTaskLines(e.target.value).length < 2) setSplit(false);
        }}
        onKeyDown={(e) => {
          // Cmd/Ctrl+Enter presses the main button; plain Enter keeps adding lines.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void (inIdeas ? saveIdea() : saveTask());
          }
        }}
      />
      {lines ? (
        <button
          type="button"
          role="switch"
          aria-checked={split}
          data-slot="quick-split"
          className="animate-part-in"
          onClick={() => setSplit((on) => !on)}
        >
          <span data-slot="sw" />
          One per line
        </button>
      ) : null}
      <p data-slot="quick-hint">
        {!lines
          ? "Tasks go to Inbox, notes to Today. Ideas wait."
          : split
            ? "Blank lines are skipped."
            : "The first line is the title. The rest goes under it."}
      </p>
      <div data-slot="quick-save">
        <Button
          variant={inIdeas ? "ghost" : undefined}
          disabled={off}
          onClick={() => void saveTask()}
        >
          <span>
            {split ? `${count} tasks` : "Save task"}
            <small>Inbox</small>
          </span>
        </Button>
        <Button variant="ghost" disabled={off} onClick={() => void saveNote()}>
          <span>
            {split ? "1 note" : "Save note"}
            <small>Today</small>
          </span>
        </Button>
        <Button
          variant={inIdeas ? undefined : "ghost"}
          disabled={off}
          onClick={() => void saveIdea()}
        >
          <span>
            {split ? `${count} ideas` : "Save idea"}
            <small>Idea catcher</small>
          </span>
        </Button>
      </div>
    </div>
  );
}
