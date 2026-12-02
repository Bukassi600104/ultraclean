"use client";
// Remembers the pages opened in this browser tab, so Back returns to the page the person came from,
// with its dates and filters, instead of a fixed parent page.
type Entry = { url: string; scroll: number };
const KEY = "bossbimbz-nav-trail";
const LIMIT = 40;

function read(): Entry[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value.filter(e => e && typeof e.url === "string" && e.url.startsWith("/")) : [];
  } catch { return []; }
}
function write(trail: Entry[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-LIMIT))); } catch { /* Back falls back to the parent page. */ }
}
export const pathOf = (url: string) => url.split(/[?#]/)[0];

function scrollBox(): { get: () => number; set: (y: number) => void } {
  const box = document.querySelector<HTMLElement>("[data-ceo-content]");
  return box ? { get: () => box.scrollTop, set: y => { box.scrollTop = y; } } : { get: () => window.scrollY, set: y => window.scrollTo(0, y) };
}

/** Saves the current page's address (with filters) and scroll position before the person leaves it. */
export function rememberCurrent() {
  if (typeof window === "undefined") return;
  const trail = read(), url = location.pathname + location.search, last = trail[trail.length - 1];
  if (last && pathOf(last.url) === location.pathname) { last.url = url; last.scroll = scrollBox().get(); write(trail); }
}

/** Records a page visit. Returning to the previous page shortens the trail instead of growing it. */
export function recordVisit() {
  if (typeof window === "undefined") return;
  const trail = read(), url = location.pathname + location.search, path = location.pathname;
  const last = trail[trail.length - 1], previous = trail[trail.length - 2];
  if (last && pathOf(last.url) === path) { last.url = url; write(trail); return; }
  if (previous && pathOf(previous.url) === path) {
    trail.pop(); previous.url = url; write(trail);
    const y = previous.scroll;
    if (y > 0) for (const delay of [50, 300, 900]) setTimeout(() => scrollBox().set(y), delay);
    return;
  }
  // A page already further back means the person returned to it some other way: cut the loop.
  const earlier = trail.findIndex(e => pathOf(e.url) === path);
  if (earlier >= 0) { const kept = trail.slice(0, earlier + 1); kept[earlier].url = url; write(kept); return; }
  trail.push({ url, scroll: 0 }); write(trail);
}

/** The page this one was opened from, if it is in the same app. */
export function previousPage(currentPath: string, appPrefix: string): string | null {
  if (typeof window === "undefined") return null;
  const trail = read(), last = trail[trail.length - 1], previous = trail[trail.length - 2];
  if (!last || pathOf(last.url) !== currentPath || !previous) return null;
  const path = pathOf(previous.url);
  if (path === currentPath || !(appPrefix === "" ? true : path === appPrefix || path.startsWith(appPrefix + "/"))) return null;
  if (/\/login(\/|$)/.test(path)) return null;
  return previous.url;
}

// A record opened inside a page (a report, request, purchase or customer) counts as one step.
// Pages announce it; the Back button then closes it first.
export const DETAIL_EVENT = "dashboard-detail", CLOSE_EVENT = "dashboard-detail-close";
let openDetail: string | null = null;
export function announceDetail(label: string | null) {
  if (typeof window === "undefined" || openDetail === label) return;
  openDetail = label;
  window.dispatchEvent(new CustomEvent(DETAIL_EVENT, { detail: label }));
}
export const currentDetail = () => openDetail;
