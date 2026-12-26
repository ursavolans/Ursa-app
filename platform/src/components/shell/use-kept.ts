// What was seen on a screen, kept by history entry: "Back" returns to the same place, while a
// section opened anew from the bottom bar starts from its beginning. Lives until a reload.
import { useRouterState } from "@tanstack/react-router";
import { type RefCallback, useCallback, useState } from "react";

const entries = new Map<string, Map<string, unknown>>();

/** The record of the history entry this screen was opened on. Written only in effects and handlers,
 *  so the server keeps nothing. */
export function useKeptEntry() {
  const now = useRouterState({
    select: (s) => s.location.state.__TSR_key ?? s.location.pathname,
  });
  // The router moves on before the screen leaves: the entry is the one of the opening
  const [entry] = useState(() => ({
    get: <T>(name: string) => entries.get(now)?.get(name) as T | undefined,
    set: (name: string, value: unknown) => {
      const kept = entries.get(now) ?? new Map<string, unknown>();
      entries.set(now, kept.set(name, value));
    },
  }));
  return entry;
}

/** useState that "Back" finds as it was left. */
export function useKeptState<T>(name: string, initial: T): [T, (next: T) => void] {
  const entry = useKeptEntry();
  const [value, setValue] = useState<T>(() => entry.get<T>(name) ?? initial);
  const change = useCallback(
    (next: T) => {
      entry.set(name, next);
      setValue(next);
    },
    [entry, name],
  );
  return [value, change];
}

const SCROLLERS = '[data-slot="panel-scroll"], [data-slot="sec-scroll"], [data-strip]';

/** Ref for a list, or for a gallery that scrolls sideways: the scroll place of what it lies in.
 *  Put it on an element that appears together with the rows. */
export function useKeptScroll(name = "scroll"): RefCallback<HTMLElement> {
  const entry = useKeptEntry();
  return useCallback(
    (el) => {
      const scroll = el?.closest<HTMLElement>(SCROLLERS);
      if (!scroll) return;
      const place = entry.get<{ top: number; left: number }>(name);
      if (place) {
        scroll.scrollTop = place.top;
        scroll.scrollLeft = place.left;
      }
      const keep = () => entry.set(name, { top: scroll.scrollTop, left: scroll.scrollLeft });
      scroll.addEventListener("scroll", keep, { passive: true });
      return () => {
        // A tap right after a scroll leaves before the event of that scroll arrives
        keep();
        scroll.removeEventListener("scroll", keep);
      };
    },
    [entry, name],
  );
}
