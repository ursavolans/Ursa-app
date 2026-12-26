// Place of the list on Today: every grouping keeps its own while the day is open, another day starts
// from the top, and Timeline opens at "Now" (docs/design-reference.md, Today). "Back" finds them again.
import { type RefObject, useLayoutEffect, useRef } from "react";
import { useKeptEntry } from "~/components/shell/use-kept";
import type { Day } from "~/lib/dates";
import type { GroupMode } from "~/lib/group-mode";

/** From the top of the list to "Now" when Timeline opens, and the room for "Now" with the row after it */
const NOW_AT = 104;
const NOW_ROOM = 111;
/** Under the next appointment, above the bar */
const NEXT_ROOM = 8;

/** Puts "Now" where Timeline opens; higher when a pulled panel leaves little of the list above the bar
 *  or when the next appointment stands far below. */
export function showNow(scroll: HTMLElement, behavior: ScrollBehavior = "instant") {
  const now = scroll.querySelector('[data-slot="tl-now"]');
  if (!now) return;
  const box = scroll.getBoundingClientRect();
  const dock = document.querySelector('[data-slot="navdock"]')?.getBoundingClientRect();
  const shown = Math.min(box.bottom, dock?.top ?? box.bottom) - box.top;
  const at = Math.min(NOW_AT, Math.max(8, shown - NOW_ROOM));
  const from = now.getBoundingClientRect().top;
  // The next appointment stays in view too, as long as "Now" does (#665)
  const next = scroll.querySelector("[data-next]")?.getBoundingClientRect().bottom ?? from;
  const below = next - from + at + NEXT_ROOM - shown;
  const top = scroll.scrollTop + from - box.top - Math.max(8, Math.min(at, at - below));
  scroll.scrollTo({ top, behavior });
}

/** Brings the row of a task or a habit to the middle of the list, when the list has it. */
export function showRow(list: HTMLElement | null, id: string) {
  const scroll = list?.closest<HTMLElement>('[data-slot="panel-scroll"]');
  const row = list?.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (!scroll || !row) return;
  const box = scroll.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  scroll.scrollTop += at.top + at.height / 2 - box.top - box.height / 2;
}

type Places = { day: Day; top: Map<GroupMode, number> };

export function useListPlace(
  boxRef: RefObject<HTMLElement | null>,
  { day, mode, ready }: { day: Day; mode: GroupMode; ready: boolean },
) {
  const entry = useKeptEntry();
  const keepNow = useRef<() => void>(undefined);
  const places = useRef<Places>(entry.get<Places>("list") ?? { day, top: new Map() });

  useLayoutEffect(() => {
    const scroll = boxRef.current?.closest<HTMLElement>('[data-slot="panel-scroll"]');
    if (!scroll || !ready) return;
    if (places.current.day !== day) places.current = { day, top: new Map() };
    entry.set("list", places.current);
    const { top } = places.current;
    const place = top.get(mode);
    scroll.scrollTop = place ?? 0;
    if (place === undefined && mode === "timeline") showNow(scroll);
    const keep = () => void top.set(mode, scroll.scrollTop);
    keep();
    keepNow.current = keep;
    scroll.addEventListener("scroll", keep, { passive: true });
    return () => scroll.removeEventListener("scroll", keep);
  }, [boxRef, day, entry, mode, ready]);

  // A tap right after a scroll leaves Today before the event of that scroll arrives
  useLayoutEffect(() => () => keepNow.current?.(), []);
}
