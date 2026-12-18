"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, Circle, Clock, Flame, TrendingUp, UserPlus, Users } from "lucide-react";
import { dayLetter, timeAgo, useApi } from "@/lib/client";
import { PageHeader, useCompany } from "@/components/dashboard-shell";
import { Avatar, Badge, Card, Skeleton } from "@/components/ui";

type Overview = {
  totals: {
    workers: number;
    activeThisWeek: number;
    notStarted: number;
    lessons: number;
    words: number;
    averagePercent: number;
    minutesThisWeek: number;
  };
  week: { day: string; minutes: number; activeWorkers: number }[];
  needsAttention: { id: string; name: string; lastActiveAt: string | null }[];
  leaders: { id: string; name: string; minutes: number; streak: number }[];
};

export default function OverviewPage() {
  const company = useCompany();
  const { data } = useApi<Overview>("/api/company/overview");

  return (
    <>
      <PageHeader title={company ? `Goedendag, ${company.name}` : "Goedendag"} text="Zo staat het met het Nederlands op de werkvloer." />
      {!data ? (
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <div className="enter space-y-6">
          {(data.totals.workers === 0 || data.totals.notStarted === data.totals.workers) && <GettingStarted data={data} />}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={<Users className="size-5" />}
              label="Actief deze week"
              value={`${data.totals.activeThisWeek} / ${data.totals.workers}`}
              sub="medewerkers oefenden"
            />
            <Stat
              icon={<TrendingUp className="size-5" />}
              label="Gemiddelde voortgang"
              value={`${data.totals.averagePercent}%`}
              sub="van alle woorden"
            />
            <Stat
              icon={<Clock className="size-5" />}
              label="Oefentijd deze week"
              value={`${data.totals.minutesThisWeek} min`}
              sub="samen"
            />
            <Stat
              icon={<BookOpen className="size-5" />}
              label="Woorden"
              value={String(data.totals.words)}
              sub={`in ${data.totals.lessons} ${data.totals.lessons === 1 ? "les" : "lessen"}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <Card className="p-6">
              <h2 className="text-lg font-bold">Oefentijd per dag</h2>
              <p className="text-sm text-muted">Minuten, alle medewerkers samen, laatste 7 dagen</p>
              <WeekChart week={data.week} />
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-bold">Een duwtje nodig</h2>
              <p className="text-sm text-muted">Al een week niet geoefend</p>
              {data.needsAttention.length === 0 ? (
                <p className="mt-6 flex items-center gap-2 text-sm font-medium text-green-700">
                  <CheckCircle2 className="size-5" /> Iedereen die gestart is, oefende deze week.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-line">
                  {data.needsAttention.slice(0, 6).map((w) => (
                    <li key={w.id}>
                      <Link href={`/dashboard/workers/${w.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                        <Avatar name={w.name} size={34} />
                        <span className="flex-1 truncate font-semibold">{w.name}</span>
                        <span className="text-xs text-muted">{timeAgo(w.lastActiveAt)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {data.totals.notStarted > 0 && (
                <Link
                  href="/dashboard/workers"
                  className="mt-4 flex items-center justify-between rounded-xl bg-amber-50 px-3.5 py-3 text-sm font-semibold text-amber-700"
                >
                  {data.totals.notStarted} {data.totals.notStarted === 1 ? "medewerker is" : "medewerkers zijn"} nog niet
                  ingelogd
                  <ArrowRight className="size-4" />
                </Link>
              )}
            </Card>
          </div>

          {data.leaders.length > 0 && (
            <Card className="p-6">
              <h2 className="text-lg font-bold">Goed bezig deze week</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {data.leaders.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/dashboard/workers/${l.id}`}
                      className="press flex items-center gap-3 rounded-2xl border border-line p-3 hover:border-green-400"
                    >
                      <Avatar name={l.name} size={36} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{l.name}</p>
                        <p className="flex items-center gap-1 text-xs text-muted">
                          {l.minutes} min
                          {l.streak > 1 && (
                            <>
                              {" · "}
                              <Flame className="size-3 text-amber-700" /> {l.streak} dagen
                            </>
                          )}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-muted">
        <span className="grid size-8 place-items-center rounded-lg bg-green-50 text-green-600">{icon}</span>
        {label}
      </div>
      <p className="mt-3 font-display text-3xl font-extrabold text-navy-900 tabular-nums">{value}</p>
      <p className="text-sm text-muted">{sub}</p>
    </Card>
  );
}

function WeekChart({ week }: { week: Overview["week"] }) {
  const max = Math.max(10, ...week.map((d) => d.minutes));
  return (
    <div className="mt-6 flex h-48 items-end gap-3">
      {week.map((d, i) => (
        <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
          <span className="text-xs font-semibold text-muted tabular-nums">{d.minutes > 0 ? d.minutes : ""}</span>
          <div
            className={`w-full max-w-12 rounded-lg ${i === week.length - 1 ? "bg-green-500" : "bg-green-100"}`}
            style={{ height: `${Math.max(4, (d.minutes / max) * 100)}%` }}
            title={`${d.minutes} min · ${d.activeWorkers} medewerkers`}
          />
          <span className={`text-xs font-bold ${i === week.length - 1 ? "text-ink" : "text-muted"}`}>
            {dayLetter(d.day)}
          </span>
        </div>
      ))}
    </div>
  );
}

function GettingStarted({ data }: { data: Overview }) {
  const steps = [
    {
      done: data.totals.words > 0,
      title: "Woorden klaarzetten",
      text: "Er staat al een les Veiligheid klaar. Voeg jullie eigen woorden toe.",
      href: "/dashboard/lessons",
      cta: "Naar lessen",
    },
    {
      done: data.totals.workers > 0,
      title: "Medewerker toevoegen",
      text: "Je krijgt meteen een code van 6 tekens om te geven.",
      href: "/dashboard/workers?nieuw=1",
      cta: "Medewerker toevoegen",
    },
    {
      done: data.totals.workers > 0 && data.totals.notStarted < data.totals.workers,
      title: "Code laten intypen",
      text: "De medewerker opent de Jargo-app en typt de code één keer in.",
      href: "/dashboard/workers",
      cta: "Codes bekijken",
    },
  ];
  return (
    <Card className="overflow-hidden">
      <div className="bg-navy-900 px-6 py-5 text-white">
        <Badge tone="green" className="mb-2">
          Aan de slag
        </Badge>
        <h2 className="text-xl font-bold">In 3 stappen leren je medewerkers Nederlands</h2>
      </div>
      <ol className="grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-2 p-6">
            <span className="flex items-center gap-2 font-display font-bold">
              {s.done ? <CheckCircle2 className="size-5 text-green-600" /> : <Circle className="size-5 text-[#c3cfd8]" />}
              {i + 1}. {s.title}
            </span>
            <p className="text-sm text-muted">{s.text}</p>
            {!s.done && (
              <Link href={s.href} className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-bold text-green-700 hover:underline">
                {s.cta} <ArrowRight className="size-4" />
              </Link>
            )}
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-2 border-t border-line bg-canvas px-6 py-3 text-sm text-muted">
        <UserPlus className="size-4" /> Tip: print de uitnodiging en geef ze samen met de code mee.
      </div>
    </Card>
  );
}
