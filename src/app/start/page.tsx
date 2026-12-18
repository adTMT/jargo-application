"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { Logo } from "@/components/logo";
import { LessonIcon } from "@/components/lesson-icon";
import { Button, ErrorNote, Skeleton, cx } from "@/components/ui";
import type { Sector } from "@/components/standard-courses";

/** First step after making an account: pick the sectors whose standard courses you want. */
export default function StartPage() {
  const router = useRouter();
  const { data, error: loadError } = useApi<{ sectors: Sector[]; chosen: boolean }>("/api/company/standard-courses");
  // null = not touched yet: sectors that already have courses online start ticked.
  const [touched, setPicked] = useState<Set<string> | null>(null);
  const picked = touched ?? new Set(data?.sectors.filter((s) => s.online > 0).map((s) => s.key));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (loadError) router.replace("/login");
  }, [loadError, router]);

  function toggle(key: string) {
    const next = new Set(picked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setPicked(next);
  }

  async function save(sectors: string[]) {
    setLoading(true);
    setError(null);
    try {
      await api("/api/company/standard-courses", { method: "POST", json: { sectors } });
      router.replace("/dashboard?welkom=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
      setLoading(false);
    }
  }

  const courseCount = data?.sectors.filter((s) => picked.has(s.key)).reduce((n, s) => n + s.courses.length, 0) ?? 0;

  return (
    <main className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <Logo />
        <div className="enter mt-8">
          <h1 className="text-[28px] leading-tight font-extrabold text-navy-900">In welke branche werken jullie?</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Elke branche heeft 12 kant-en-klare cursussen. Kies er één of meer, dan zetten we die cursussen online voor je
            medewerkers. Je kunt later elke cursus apart online of offline zetten bij Lessen &amp; woorden, en zelf lessen
            maken.
          </p>

          {!data ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-44" />
              ))}
            </div>
          ) : (
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.sectors.map((s) => {
                const on = picked.has(s.key);
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => toggle(s.key)}
                      aria-pressed={on}
                      className={cx(
                        "press relative flex h-full w-full flex-col rounded-[var(--radius-card)] border-2 bg-white p-5 text-left shadow-card",
                        on ? "border-green-500 bg-green-50/40" : "border-line hover:border-green-300",
                      )}
                    >
                      <span
                        className={cx(
                          "absolute top-4 right-4 grid size-6 place-items-center rounded-full border-2",
                          on ? "border-green-600 bg-green-600 text-white" : "border-line text-transparent",
                        )}
                      >
                        <Check className="size-4" strokeWidth={3} />
                      </span>
                      <span className="grid size-11 place-items-center rounded-xl bg-green-50 text-green-600">
                        <LessonIcon name={s.icon} className="size-6" />
                      </span>
                      <span className="mt-3 text-lg font-bold text-ink">{s.title}</span>
                      <span className="mt-1 text-sm text-muted">{s.description}</span>
                      <span className="mt-3 text-[13px] text-muted">
                        {s.courses.length} cursussen, o.a. {s.courses.slice(0, 3).map((c) => c.title.toLowerCase()).join(", ")}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button size="lg" loading={loading} disabled={!data} onClick={() => save([...picked])}>
              {picked.size === 0 ? "Verder zonder cursussen" : `${courseCount} cursussen online zetten`}
            </Button>
            {picked.size > 0 && (
              <Button variant="ghost" size="lg" disabled={loading} onClick={() => save([])}>
                Nu overslaan
              </Button>
            )}
          </div>
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
        </div>
      </div>
    </main>
  );
}
