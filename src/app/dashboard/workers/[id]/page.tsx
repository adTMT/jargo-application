"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Flame, KeyRound, Pencil, Trash2 } from "lucide-react";
import { api, dayLetter, timeAgo, useApi } from "@/lib/client";
import { LANGUAGES, languageName } from "@/lib/languages";
import { useCompany } from "@/components/dashboard-shell";
import { InviteCard } from "@/components/invite-card";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Avatar, Badge, Button, Card, Dialog, ErrorNote, Input, Progress, Select, Skeleton } from "@/components/ui";

type Level = { key: "new" | "starter" | "growing" | "fluent" | "strong"; label: string };

type Detail = {
  level: Level;
  worker: {
    id: string;
    name: string;
    language: string;
    jobTitle: string | null;
    code: string | null;
    activated: boolean;
    lastActiveAt: string | null;
    createdAt: string;
  };
  stats: { percent: number; wordsLearned: number; wordsSeen: number; wordsTotal: number; minutesThisWeek: number; streak: number };
  lessons: { id: string; title: string; total?: number; learned?: number; percent?: number }[];
  days: { day: string; minutes: number; words: number }[];
  hardestWords: { dutch: string; correct: number; wrong: number }[];
};

export default function WorkerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const company = useCompany();
  const { data, error, reload } = useApi<Detail>(`/api/company/workers/${id}`);
  const [dialog, setDialog] = useState<null | "edit" | "code" | "delete">(null);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Skeleton className="h-96" />;
  const { worker, stats } = data;

  return (
    <div className="enter">
      <Link href="/dashboard/workers" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Alle medewerkers
      </Link>

      <div className="mb-7 flex flex-wrap items-center gap-4">
        <Avatar name={worker.name} size={64} />
        <div className="flex-1">
          <h1 className="text-[28px] leading-tight font-extrabold text-navy-900">{worker.name}</h1>
          <p className="text-muted">
            {[worker.jobTitle, languageName(worker.language)].filter(Boolean).join(" · ")} · laatst actief{" "}
            {timeAgo(worker.lastActiveAt)}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setDialog("edit")}>
            Wijzigen
          </Button>
          <Button variant="secondary" icon={<KeyRound className="size-4" />} onClick={() => setDialog("code")}>
            Nieuwe code
          </Button>
          <Button variant="ghost" aria-label="Verwijderen" onClick={() => setDialog("delete")}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {!worker.activated && worker.code && (
        <Card className="mb-6 grid items-center gap-6 p-6 md:grid-cols-[1fr_380px]">
          <div>
            <Badge tone="amber">Nog niet ingelogd</Badge>
            <h2 className="mt-3 text-xl font-bold">Geef {worker.name.split(" ")[0]} deze code</h2>
            <p className="mt-1 text-muted">
              Laat de medewerker de Jargo-app openen en de code intypen. Tip: doe het samen de eerste keer, dat duurt
              één minuut.
            </p>
          </div>
          <InviteCard name={worker.name} code={worker.code} companyName={company?.name} />
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Tile label="Voortgang" value={`${stats.percent}%`}>
          <Progress value={stats.percent} className="mt-3" />
        </Tile>
        <Tile
          label="Niveau"
          value={data.level.label}
          sub={data.level.key === "new" ? "na een paar oefeningen weten we meer" : "past de oefeningen vanzelf aan"}
        />
        <Tile label="Woorden gekend" value={`${stats.wordsLearned} / ${stats.wordsTotal}`} sub={`${stats.wordsSeen} al gezien`} />
        <Tile label="Deze week" value={`${stats.minutesThisWeek} min`} sub="geoefend" />
        <Tile
          label="Dagen op rij"
          value={String(stats.streak)}
          sub={stats.streak > 0 ? "blijf zo doorgaan" : "nog geen reeks"}
          icon={stats.streak > 0 ? <Flame className="size-5 text-amber-700" /> : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <h2 className="text-lg font-bold">Laatste 4 weken</h2>
          <p className="text-sm text-muted">Elke blokje is een dag. Hoe donkerder, hoe langer geoefend.</p>
          <div className="mt-5 grid grid-cols-7 gap-2">
            {data.days.slice(0, 7).map((d) => (
              <span key={d.day} className="text-center text-xs font-bold text-muted">
                {dayLetter(d.day)}
              </span>
            ))}
            {data.days.map((d) => (
              <span
                key={d.day}
                title={`${d.day}: ${d.minutes} min, ${d.words} woorden`}
                className="aspect-square rounded-lg"
                style={{ background: heat(d.minutes) }}
              />
            ))}
          </div>

          <h2 className="mt-8 text-lg font-bold">Per les</h2>
          <ul className="mt-3 space-y-3">
            {data.lessons
              .filter((l) => (l.total ?? 0) > 0)
              .map((l) => (
                <li key={l.id} className="flex items-center gap-4">
                  <span className="w-48 truncate text-sm font-semibold">{l.title}</span>
                  <Progress value={l.percent ?? 0} className="flex-1" />
                  <span className="w-24 text-right text-sm text-muted tabular-nums">
                    {l.learned ?? 0}/{l.total} woorden
                  </span>
                </li>
              ))}
          </ul>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-bold">Moeilijke woorden</h2>
          <p className="text-sm text-muted">Hier ging het vaak fout. Oefen ze samen op de werkvloer.</p>
          {data.hardestWords.length === 0 ? (
            <p className="mt-6 text-sm text-muted">Nog geen moeilijke woorden.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.hardestWords.map((w) => (
                <li key={w.dutch} className="flex items-center justify-between py-2.5">
                  <span className="font-semibold">{w.dutch}</span>
                  <span className="text-xs text-muted">
                    {w.wrong}× fout · {w.correct}× goed
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <EditDialog open={dialog === "edit"} worker={worker} onClose={() => setDialog(null)} onSaved={reload} />
      <NewCodeDialog open={dialog === "code"} worker={worker} onClose={() => setDialog(null)} onSaved={reload} companyName={company?.name} />
      <ConfirmDelete
        open={dialog === "delete"}
        name={worker.name}
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await api(`/api/company/workers/${worker.id}`, { method: "DELETE" });
          router.replace("/dashboard/workers");
        }}
      />
    </div>
  );
}

function heat(minutes: number) {
  if (minutes <= 0) return "#eef2f1";
  if (minutes < 5) return "#bdeed8";
  if (minutes < 10) return "#7fdcb3";
  if (minutes < 20) return "#33c486";
  return "#13a86f";
}

function Tile({ label, value, sub, icon, children }: { label: string; value: string; sub?: string; icon?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="mt-2 flex items-center gap-2 font-display text-3xl font-extrabold text-navy-900 tabular-nums">
        {value}
        {icon}
      </p>
      {sub && <p className="text-sm text-muted">{sub}</p>}
      {children}
    </Card>
  );
}

function EditDialog({ open, worker, onClose, onSaved }: { open: boolean; worker: Detail["worker"]; onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setLoading(true);
    try {
      await api(`/api/company/workers/${worker.id}`, { method: "PATCH", json: { ...form, jobTitle: form.jobTitle || null } });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <Dialog open={open} onClose={onClose} title="Medewerker wijzigen">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Naam" name="name" defaultValue={worker.name} required />
        <Select label="Eigen taal" name="language" defaultValue={worker.language}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name} ({l.native})
            </option>
          ))}
        </Select>
        <Input label="Functie" name="jobTitle" defaultValue={worker.jobTitle ?? ""} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Opslaan
        </Button>
      </form>
    </Dialog>
  );
}

function NewCodeDialog({
  open,
  worker,
  onClose,
  onSaved,
  companyName,
}: {
  open: boolean;
  worker: Detail["worker"];
  onClose: () => void;
  onSaved: () => void;
  companyName?: string;
}) {
  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function make() {
    setLoading(true);
    const res = await api<{ code: string }>(`/api/company/workers/${worker.id}/code`, { method: "POST" });
    setCode(res.code);
    setLoading(false);
    onSaved();
  }
  return (
    <Dialog
      open={open}
      onClose={() => {
        setCode(null);
        onClose();
      }}
      title={code ? "Nieuwe code" : "Nieuwe code maken?"}
      description={
        code
          ? "Geef deze code aan de medewerker."
          : "Handig bij een nieuwe of verloren gsm. De oude code werkt dan niet meer en de medewerker wordt overal uitgelogd. De voortgang blijft bewaard."
      }
    >
      {code ? (
        <InviteCard name={worker.name} code={code} companyName={companyName} />
      ) : (
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Annuleren
          </Button>
          <Button className="flex-1" loading={loading} onClick={make}>
            Nieuwe code maken
          </Button>
        </div>
      )}
    </Dialog>
  );
}

