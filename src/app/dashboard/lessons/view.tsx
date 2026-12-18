"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookOpen, Loader2, Plus } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { thumbUrl } from "@/lib/thumbs";
import { LESSON_ICONS } from "@/lib/constants";
import { PageHeader } from "@/components/dashboard-shell";
import { LessonIcon } from "@/components/lesson-icon";
import { StandardCourses } from "@/components/standard-courses";
import { Badge, Button, Card, Dialog, EmptyState, ErrorNote, Input, Skeleton, cx } from "@/components/ui";

type LessonRow = {
  id: string;
  title: string;
  description: string | null;
  icon: string;
  wordCount: number;
  pending: number;
  preview: string | null;
  published: boolean;
  standardKey: string | null;
  standard: boolean;
};

export function LessonsView() {
  const { data, reload } = useApi<{ lessons: LessonRow[] }>("/api/company/lessons", {
    pollMs: 4000,
    pollWhile: (d) => d.lessons.some((l) => l.pending > 0),
  });
  const [creating, setCreating] = useState(false);
  // Standard courses are managed per sector below; this grid shows the company's own lessons.
  const own = data?.lessons.filter((l) => !l.standard) ?? [];

  return (
    <>
      <PageHeader
        title="Lessen & woorden"
        text="Elke les is een lijst woorden rond één thema. Je medewerkers zien alleen de lessen die online staan."
        action={
          <Button size="lg" icon={<Plus className="size-5" />} onClick={() => setCreating(true)}>
            Nieuwe les
          </Button>
        }
      />
      <h2 className="mb-4 text-xl font-extrabold text-navy-900">Eigen lessen</h2>
      {!data ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : own.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BookOpen className="size-7" />}
            title="Nog geen eigen lessen"
            text="Maak een les met woorden van jullie eigen werkplek. Of gebruik hieronder de standaardcursussen."
            action={<Button onClick={() => setCreating(true)}>Nieuwe les</Button>}
          />
        </Card>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {own.map((l) => (
            <li key={l.id}>
              <Link
                href={`/dashboard/lessons/${l.id}`}
                className={cx(
                  "press group block overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-card hover:border-green-400",
                  !l.published && "opacity-70",
                )}
              >
                <div className="relative aspect-[16/9] bg-green-50">
                  {l.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbUrl(l.preview)} alt="" className="size-full object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-green-600">
                      <LessonIcon name={l.icon} className="size-10" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 grid size-10 place-items-center rounded-xl bg-white/95 text-green-600 shadow-card">
                    <LessonIcon name={l.icon} className="size-5" />
                  </span>
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-bold group-hover:text-green-700">{l.title}</h2>
                    <Badge tone={l.published ? "green" : "neutral"} className="mt-1 shrink-0">
                      {l.published ? "Online" : "Offline"}
                    </Badge>
                  </div>
                  <p className="mt-1 flex items-center gap-2 text-sm text-muted">
                    {l.wordCount} {l.wordCount === 1 ? "woord" : "woorden"}
                    {l.pending > 0 && (
                      <span className="inline-flex items-center gap-1 text-green-700">
                        <Loader2 className="size-3.5 animate-spin" /> foto&apos;s zoeken…
                      </span>
                    )}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <StandardCourses onChange={reload} />
      <NewLessonDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function NewLessonDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [icon, setIcon] = useState<string>("book");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setLoading(true);
    try {
      const { lesson } = await api<{ lesson: { id: string } }>("/api/company/lessons", {
        method: "POST",
        json: { ...form, icon },
      });
      router.push(`/dashboard/lessons/${lesson.id}?nieuw=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Nieuwe les" description="Daarna voeg je de woorden toe.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Naam van de les" name="title" required autoFocus placeholder="bv. In het magazijn" maxLength={60} />
        <Input label="Korte uitleg (optioneel)" name="description" placeholder="bv. Woorden die je elke dag gebruikt" maxLength={160} />
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Icoon</legend>
          <div className="grid grid-cols-5 gap-2">
            {LESSON_ICONS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setIcon(name)}
                aria-pressed={icon === name}
                className={cx(
                  "press grid h-12 place-items-center rounded-xl border",
                  icon === name ? "border-green-500 bg-green-50 text-green-700" : "border-line text-muted hover:text-ink",
                )}
              >
                <LessonIcon name={name} className="size-5" />
              </button>
            ))}
          </div>
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Les maken
        </Button>
      </form>
    </Dialog>
  );
}
