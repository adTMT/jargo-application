"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { LessonIcon } from "@/components/lesson-icon";
import { Button, Card, ErrorNote, Skeleton, cx } from "@/components/ui";

export type StandardCourse = {
  key: string;
  title: string;
  sample: string[];
  wordCount: number;
  lessonId: string | null;
  status: "available" | "online" | "offline";
};

export type Sector = {
  key: string;
  title: string;
  description: string;
  icon: string;
  online: number;
  courses: StandardCourse[];
};

/** On/off switch that shows "Online" or "Offline". */
export function PublishSwitch({
  published,
  busy,
  onChange,
  label,
}: {
  published: boolean;
  busy?: boolean;
  onChange: (published: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={published}
      aria-label={label}
      disabled={busy}
      onClick={() => onChange(!published)}
      className="press inline-flex items-center gap-2 rounded-full text-sm font-semibold disabled:opacity-60"
    >
      <span
        className={cx(
          "relative inline-block h-6 w-11 rounded-full transition-colors",
          published ? "bg-green-600" : "bg-[#cdd7de]",
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform",
            published && "translate-x-5",
          )}
        />
      </span>
      <span className={published ? "text-green-700" : "text-muted"}>{published ? "Online" : "Offline"}</span>
    </button>
  );
}

/** The ready-made courses per sector: put a course (or a whole sector) online or take it offline. */
export function StandardCourses({ onChange }: { onChange?: () => void }) {
  const { data, setData } = useApi<{ sectors: Sector[] }>("/api/company/standard-courses");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function set(busyKey: string, keys: string[], published: boolean) {
    setBusy(busyKey);
    setError(null);
    try {
      const result = await api<{ sectors: Sector[] }>("/api/company/standard-courses", {
        method: "PATCH",
        json: { keys, published },
      });
      setData(result);
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-10">
      <h2 className="text-xl font-extrabold text-navy-900">Standaardcursussen</h2>
      <p className="mt-1 text-sm text-muted">
        Kant-en-klare cursussen per branche, elk met 12 cursussen. Zet ze online voor je medewerkers of haal ze offline.
        Offline cursussen en voortgang blijven bewaard.
      </p>
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
      </div>
      {!data ? (
        <div className="mt-4 space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.sectors.map((s) => {
            const isOpen = open === s.key;
            const allKeys = s.courses.map((c) => c.key);
            return (
              <li key={s.key}>
                <Card className="overflow-hidden">
                  <div className="flex flex-wrap items-center gap-3 p-4">
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : s.key)}
                      aria-expanded={isOpen}
                      className="press flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600">
                        <LessonIcon name={s.icon} className="size-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold">{s.title}</span>
                        <span className="block text-[13px] text-muted">
                          {s.online === 0
                            ? `${s.courses.length} cursussen · niets online`
                            : `${s.online} van ${s.courses.length} cursussen online`}
                        </span>
                      </span>
                      <ChevronDown className={cx("ml-auto size-5 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} />
                    </button>
                    {s.online < s.courses.length ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === s.key}
                        onClick={() => set(s.key, allKeys, true)}
                      >
                        Alles online
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" loading={busy === s.key} onClick={() => set(s.key, allKeys, false)}>
                        Alles offline
                      </Button>
                    )}
                  </div>
                  {isOpen && (
                    <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-2">
                      {s.courses.map((c) => (
                        <li key={c.key} className="flex items-center gap-3 bg-white px-4 py-3">
                          <div className="min-w-0 flex-1">
                            {c.lessonId ? (
                              <Link href={`/dashboard/lessons/${c.lessonId}`} className="font-semibold hover:text-green-700">
                                {c.title}
                              </Link>
                            ) : (
                              <p className="font-semibold">{c.title}</p>
                            )}
                            <p className="truncate text-[13px] text-muted">
                              {c.wordCount} woorden · {c.sample.join(", ")}
                            </p>
                          </div>
                          <PublishSwitch
                            published={c.status === "online"}
                            busy={busy === c.key}
                            label={`${c.title} online`}
                            onChange={(published) => set(c.key, [c.key], published)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
