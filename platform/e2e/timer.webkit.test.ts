// Timer of tasks and time-based habits (#521, #603, #655): the panel above the bottom bar on any screen.
// WebKit, iPhone 390×844. Time is fast-forwarded via localStorage — no need to wait minutes in a test.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { type Browser, type Page, type Request, webkit } from "playwright";
import { fmtHours } from "../src/lib/format";
import { copy } from "./support/copy";
import { signIn } from "./support/session";

const KEY = "lifeapp.timer";

let browser: Browser;
let page: Page;
const errors: string[] = [];
const running = new Set<Request>();

beforeAll(async () => {
  browser = await webkit.launch();
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => running.add(r));
  page.on("requestfinished", (r) => running.delete(r));
  page.on("requestfailed", (r) => running.delete(r));
  await signIn(page);
  await page.locator('[data-slot="parts"]').waitFor();
}, 60_000);

afterAll(async () => {
  await page?.evaluate((k) => localStorage.removeItem(k), KEY);
  await browser?.close();
});

/**
 * Reloads once the page has been quiet for a moment: WebKit refuses a reload in the middle of a
 * change of the screen and reports every request it cuts off as an error of the page (#713).
 */
async function reload() {
  for (let quiet = 0, i = 0; quiet < 5 && i < 100; i++) {
    quiet = running.size ? 0 : quiet + 1;
    await page.waitForTimeout(100);
  }
  await page.reload();
}

/** The running timer as if it had counted `ms` and been paused. */
async function setTime(ms: number) {
  await page.evaluate(
    ([k, accMs]) => {
      const s = JSON.parse(localStorage.getItem(k)!);
      localStorage.setItem(k, JSON.stringify({ ...s, accMs, runningSince: null }));
    },
    [KEY, ms] as const,
  );
  await reload();
  await pill().waitFor();
}

const pill = () => page.locator('[data-slot="timer-pill"]');
const callRow = () =>
  page.locator('[data-slot="twrap"]').filter({ hasText: copy.seed.tasks.callFriend });

test("▶ on task starts timer: compact row badge + floating pill across screens and reload", async () => {
  await callRow()
    .getByRole("button", { name: copy.timer.startButton(copy.seed.tasks.callFriend) })
    .click();
  await pill().waitFor();
  expect(await pill().textContent()).toContain(copy.seed.tasks.callFriend);
  expect(await pill().getByRole("button", { name: copy.timer.completeTask }).count()).toBe(1);

  // Active row renders a compact badge (pause icon + clock); tapping it pauses and resumes (#521)
  const badge = callRow().locator('[data-slot="row-timer"]');
  expect(await badge.getAttribute("data-state")).toBe("running");
  expect(await badge.evaluate((el) => el.tagName)).toBe("BUTTON");
  expect(await badge.getAttribute("aria-label")).toStartWith("Pause timer");
  expect(await badge.locator("svg").count()).toBe(1);
  expect(await badge.locator('[data-slot="row-timer-clock"]').count()).toBe(1);
  await badge.click();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-slot="timer-pill"]')?.getAttribute("data-state") === "paused",
  );
  expect(await badge.getAttribute("data-state")).toBe("paused");
  expect(await badge.getAttribute("aria-label")).toStartWith("Resume timer");
  await badge.click();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-slot="timer-pill"]')?.getAttribute("data-state") === "running",
  );
  // Task sheet did not open
  expect(await page.locator('[data-slot="sheet"]').count()).toBe(0);

  await page.getByRole("link", { name: copy.nav.projects }).click();
  await page.waitForURL(/\/projects/);
  await pill().waitFor();
  await reload();
  await pill().waitFor();
  await page.getByRole("link", { name: copy.nav.today }).click();
  await page.locator('[data-slot="parts"]').waitFor();
}, 40_000);

test("a tap on the name shows the task on Today from another screen", async () => {
  await page.getByRole("link", { name: copy.nav.projects }).click();
  await page.waitForURL(/\/projects/);
  await pill()
    .getByRole("button", { name: copy.timer.showOnToday(copy.seed.tasks.callFriend) })
    .click();
  await callRow().waitFor();
  await page.waitForFunction((title) => {
    const row = [...document.querySelectorAll('[data-slot="twrap"]')].find((w) =>
      w.textContent?.includes(title),
    );
    const panel = document.querySelector('[data-slot="timer-pill"]');
    if (!row || !panel) return false;
    const r = row.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= panel.getBoundingClientRect().top;
  }, copy.seed.tasks.callFriend);
}, 30_000);

test("pause and stop; under 5 seconds is not recorded", async () => {
  // The timer has been running since the first test: start its time from zero (#717)
  await setTime(0);
  await pill().getByRole("button", { name: copy.timer.resume }).click();
  expect(await pill().getAttribute("data-state")).toBe("running");
  await pill().getByRole("button", { name: copy.timer.pause }).click();
  expect(await pill().getAttribute("data-state")).toBe("paused");
  await pill().getByRole("button", { name: copy.timer.resume }).click();
  expect(await pill().getAttribute("data-state")).toBe("running");
  await pill().getByRole("button", { name: copy.timer.stopAndSave }).click();
  await pill().waitFor({ state: "detached" });
  await page.getByText(copy.timer.tooShortToast).waitFor();
}, 30_000);

test("stop records minutes to task (time for the day)", async () => {
  const tm = callRow().locator('[data-slot="tm"]');
  const before = (await tm.count()) ? await tm.textContent() : "";
  await callRow()
    .getByRole("button", { name: copy.timer.startButton(copy.seed.tasks.callFriend) })
    .click();
  await pill().waitFor();
  // As if the timer has been running for 2 minutes
  await setTime(120_000);
  expect(await pill().locator('[data-slot="timer-clock"]').textContent()).toBe("2:00");
  await pill().getByRole("button", { name: copy.timer.stopAndSave }).click();
  await page.getByText(copy.timer.savedTaskToast).waitFor();
  await page.waitForFunction(
    ([b, title]) => {
      const el = [...document.querySelectorAll('[data-slot="twrap"]')].find((w) =>
        w.textContent?.includes(title),
      );
      const t = el?.querySelector('[data-slot="tm"]')?.textContent ?? "";
      return t !== "" && t !== b;
    },
    [before ?? "", copy.seed.tasks.callFriend] as const,
  );
}, 40_000);

test("quick-complete (✓) on timer pill stops timer, marks task done, and updates the time spent in the day summary", async () => {
  const spentTile = '[data-slot="sum-total"]';
  const totalBefore = await page.locator(spentTile).textContent();
  await callRow()
    .getByRole("button", { name: copy.timer.startButton(copy.seed.tasks.callFriend) })
    .click();
  await pill().waitFor();
  // Fast-forward 3 minutes on the running timer
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k)!);
    s.accMs = 180_000;
    s.runningSince = null;
    localStorage.setItem(k, JSON.stringify(s));
  }, KEY);
  await reload();
  await pill().waitFor();
  expect(await pill().locator('[data-slot="timer-clock"]').textContent()).toBe("3:00");

  await pill().getByRole("button", { name: copy.timer.completeTask }).click();
  await pill().waitFor({ state: "detached" });
  await page.getByText(copy.timer.completedToast).waitFor();

  // Task is marked done and the time spent in the day summary grew by 3 minutes
  await page.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-slot="twrap"]')].some(
        (w) => w.textContent?.includes(title) && w.classList.contains("done"),
      ),
    copy.seed.tasks.callFriend,
  );
  await page.waitForFunction(
    ([sel, before]) => {
      const cur = document.querySelector(sel)?.textContent ?? "";
      return cur !== "" && cur !== before;
    },
    [spentTile, totalBefore ?? ""] as const,
  );
  // Restore task to open so seeded state stays clean
  await callRow().locator('[data-slot="ring"]').click();
  await page.waitForFunction(
    (title) =>
      [...document.querySelectorAll('[data-slot="twrap"]')].some(
        (w) => w.textContent?.includes(title) && !w.classList.contains("done"),
      ),
    copy.seed.tasks.callFriend,
  );
}, 40_000);

test("two task timers at once: overlapping time counts once in the day total (#618)", async () => {
  const total = () =>
    page.locator('[data-slot="sum-total"] > b').evaluate((el) => {
      const [, h = 0, m = 0] = (el.textContent ?? "").match(/^(?:(\d+) h ?)?(?:(\d+) min)?$/) ?? [];
      return Number(h) * 60 + Number(m);
    });
  const before = await total();
  const titles = [copy.seed.tasks.callFriend, copy.seed.tasks.waterSeedlings];
  for (const title of titles) {
    await page.getByRole("button", { name: copy.timer.startButton(title), exact: true }).click();
    await pill().filter({ hasText: title }).waitFor();
  }
  // As if the first ran for 60 minutes and the second for 40 of them; both are paused
  await page.evaluate((k) => {
    const pool = JSON.parse(localStorage.getItem(k)!);
    const start = Date.now() - 5 * 3_600_000;
    [60, 40].forEach((min, i) => {
      const from = start + i * 600_000;
      Object.assign(pool.sessions[i], {
        accMs: min * 60_000,
        segs: [[from, from + min * 60_000]],
        runningSince: null,
      });
    });
    localStorage.setItem(k, JSON.stringify(pool));
  }, KEY);
  await reload();
  await pill().waitFor();
  // With several timers the name opens their list; the chosen one goes on the panel
  await pill()
    .getByRole("button", { name: copy.timer.chooseTimer(titles[1]!) })
    .click();
  const list = page.getByRole("dialog", { name: copy.timer.listTitle });
  await list.waitFor();
  expect(await list.getByRole("radio").count()).toBe(2);
  await list.getByRole("radio", { name: titles[0]! }).click();
  await page.locator('[data-slot="sheet"]').waitFor({ state: "detached" });
  for (const title of titles) {
    await pill().filter({ hasText: title }).waitFor();
    await pill().getByRole("button", { name: copy.timer.stopAndSave }).click();
    await page.getByText(copy.timer.savedTaskToast).waitFor();
  }
  await pill().waitFor({ state: "detached" });
  await page.locator('button[data-slot="sum-total"]').evaluate((el: HTMLElement) => el.click());
  const parallel = page.locator('[data-slot="sum-parallel"]');
  await parallel.waitFor({ state: "attached" });
  expect(await parallel.textContent()).toBe(copy.timer.inParallel(fmtHours(40)));
  expect((await total()) - before).toBe(60);
}, 40_000);

test("time-based habit: reaching goal saves mark and shows toast", async () => {
  const walk = page.locator('[data-slot="twrap"]').filter({ hasText: copy.seed.habits.walk });
  await walk.getByRole("button", { name: copy.timer.startButton(copy.seed.habits.walk) }).click();
  await pill().waitFor();
  // Habits do not show task quick-complete button
  expect(await pill().getByRole("button", { name: copy.timer.completeTask }).count()).toBe(0);
  // As if the full time to goal has elapsed
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k)!);
    s.accMs = s.leftMin * 60_000;
    localStorage.setItem(k, JSON.stringify(s));
  }, KEY);
  await reload();
  await page.getByText(copy.timer.goalReachedToast(copy.seed.habits.walk)).waitFor();
  await pill().waitFor({ state: "detached" });
  await walk.and(page.locator(".met")).waitFor();
  expect(errors).toEqual([]);
}, 40_000);
