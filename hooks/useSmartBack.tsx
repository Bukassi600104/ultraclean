"use client";
import { useEffect, useState, type MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { CLOSE_EVENT, DETAIL_EVENT, currentDetail, pathOf, previousPage, recordVisit, rememberCurrent } from "@/lib/navigation-trail";
import { pageLabel } from "@/lib/dashboard-navigation";

/** Mount once per app shell. Keeps the list of pages opened in this tab. */
export function NavigationTrail() {
  const pathname = usePathname();
  useEffect(() => { recordVisit(); }, [pathname]);
  useEffect(() => {
    const save = (event: Event) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (link && (link as HTMLAnchorElement).origin === location.origin) rememberCurrent();
    };
    document.addEventListener("click", save, true);
    return () => document.removeEventListener("click", save, true);
  }, []);
  return null;
}

export type BackTarget = { href: string; label: string; onClick?: (event: MouseEvent) => void } | null;

/**
 * Back goes, in order: (1) closes an open report, request, purchase or customer; (2) returns to the
 * page this one was opened from, with its filters; (3) otherwise goes to the fixed parent page.
 */
export function useSmartBack(fallback: { href: string; label: string } | null, appPrefix: string): BackTarget {
  const pathname = usePathname();
  const [previous, setPrevious] = useState<string | null>(null), [detail, setDetail] = useState<string | null>(null);
  useEffect(() => {
    // Read after the visit is recorded.
    const id = setTimeout(() => setPrevious(previousPage(pathname, appPrefix)), 0);
    setDetail(currentDetail());
    return () => clearTimeout(id);
  }, [pathname, appPrefix]);
  useEffect(() => {
    const sync = (event: Event) => setDetail((event as CustomEvent<string | null>).detail ?? null);
    window.addEventListener(DETAIL_EVENT, sync);
    return () => window.removeEventListener(DETAIL_EVENT, sync);
  }, []);
  if (detail) return {
    href: pathname, label: "Back to " + detail,
    onClick: event => { event.preventDefault(); window.dispatchEvent(new Event(CLOSE_EVENT)); },
  };
  if (previous) return { href: previous, label: "Back to " + pageLabel(pathOf(previous)) };
  return fallback;
}
