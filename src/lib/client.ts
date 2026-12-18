"use client";

import { useCallback, useEffect, useState } from "react";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** fetch() for our own API: JSON in/out, readable errors, 401 → login page. */
export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    headers: json !== undefined ? { "content-type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/auth/")) {
    window.location.href = "/login";
  }
  if (!res.ok) throw new ApiError(data.error ?? "Er ging iets mis. Probeer het opnieuw.", res.status);
  return data as T;
}

/**
 * Answers seen before in this tab. Coming back to a page shows them at once
 * (no grey placeholder) while the fresh answer loads in the background.
 */
const seen = new Map<string, unknown>();

/** Forget all remembered answers (on login and logout: another company may use this browser). */
export function forgetApiCache() {
  seen.clear();
}

/** Loads data from the API and lets you reload it. Polls while `pollWhile(data)` is true. */
export function useApi<T>(path: string | null, options?: { pollMs?: number; pollWhile?: (data: T) => boolean }) {
  const [state, setState] = useState<{ path: string | null; data: T | null }>(() => ({
    path,
    data: path ? ((seen.get(path) as T | undefined) ?? null) : null,
  }));
  const [error, setError] = useState<string | null>(null);
  // Another path (e.g. another lesson): start from what we know about that one.
  if (state.path !== path) {
    setState({ path, data: path ? ((seen.get(path) as T | undefined) ?? null) : null });
    setError(null);
  }
  const data = state.data;

  const setData = useCallback(
    (value: T | null | ((current: T | null) => T | null)) => {
      setState((current) => {
        const next = typeof value === "function" ? (value as (c: T | null) => T | null)(current.data) : value;
        if (path && next !== null) seen.set(path, next);
        return { path, data: next };
      });
    },
    [path],
  );

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const result = await api<T>(path);
      setData(result);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Er ging iets mis.");
    }
  }, [path, setData]);

  useEffect(() => {
    if (!path) return;
    let active = true;
    api<T>(path).then(
      (result) => {
        if (!active) return;
        setData(result);
        setError(null);
      },
      (e) => active && setError(e instanceof Error ? e.message : "Er ging iets mis."),
    );
    return () => {
      active = false;
    };
  }, [path, setData]);

  const shouldPoll = data !== null && (options?.pollWhile ? options.pollWhile(data) : Boolean(options?.pollMs));
  const pollMs = options?.pollMs ?? 2500;
  useEffect(() => {
    if (!shouldPoll) return;
    // No polling while the tab is in the background; catch up as soon as it is visible again.
    const tick = () => {
      if (document.visibilityState === "visible") reload();
    };
    const id = setInterval(tick, pollMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [shouldPoll, pollMs, reload]);

  return { data, error, loading: data === null && error === null, reload, setData };
}

export function timeAgo(value: string | number | Date | null | undefined) {
  if (!value) return "nog nooit";
  const diff = Date.now() - new Date(value).getTime();
  const min = Math.round(diff / 60000);
  if (min < 2) return "zonet";
  if (min < 60) return `${min} min geleden`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} uur geleden`;
  const days = Math.round(hours / 24);
  if (days === 1) return "gisteren";
  if (days < 30) return `${days} dagen geleden`;
  return new Date(value).toLocaleDateString("nl-BE", { day: "numeric", month: "short" });
}

export const DAY_LETTERS = ["Z", "M", "D", "W", "D", "V", "Z"];
export function dayLetter(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return DAY_LETTERS[new Date(y, m - 1, d).getDay()];
}
