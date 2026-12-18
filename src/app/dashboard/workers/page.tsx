"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Flame, Search, UserPlus, Users } from "lucide-react";
import { api, timeAgo, useApi } from "@/lib/client";
import { LANGUAGES, languageName } from "@/lib/languages";
import { PageHeader, useCompany } from "@/components/dashboard-shell";
import { InviteCard } from "@/components/invite-card";
import { Avatar, Badge, Button, Card, Dialog, EmptyState, ErrorNote, Input, Progress, Select, Skeleton } from "@/components/ui";

type WorkerRow = {
  id: string;
  name: string;
  language: string;
  jobTitle: string | null;
  code: string | null;
  activated: boolean;
  lastActiveAt: string | null;
  level?: { key: string; label: string };
  stats?: { percent: number; wordsLearned: number; wordsTotal: number; minutesThisWeek: number; streak: number };
};

export default function WorkersPage() {
  const company = useCompany();
  const { data, reload } = useApi<{ workers: WorkerRow[] }>("/api/company/workers");
  // "?nieuw=1" (from the getting-started card) opens the add dialog straight away.
  const [adding, setAdding] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("nieuw"),
  );
  const [query, setQuery] = useState("");

  const workers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.workers ?? []).filter((w) => !q || w.name.toLowerCase().includes(q) || w.jobTitle?.toLowerCase().includes(q));
  }, [data, query]);

  return (
    <>
      <PageHeader
        title="Medewerkers"
        text="Voeg medewerkers toe en volg hun vooruitgang."
        action={
          <Button size="lg" icon={<UserPlus className="size-5" />} onClick={() => setAdding(true)}>
            Medewerker toevoegen
          </Button>
        }
      />

      <Card>
        {!data ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : data.workers.length === 0 ? (
          <EmptyState
            icon={<Users className="size-7" />}
            title="Nog geen medewerkers"
            text="Voeg je eerste medewerker toe. Je krijgt meteen een code die ze in de app intypen."
            action={
              <Button icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
                Medewerker toevoegen
              </Button>
            }
          />
        ) : (
          <>
            <div className="border-b border-line p-4">
              <label className="relative block max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Zoek op naam of functie"
                  className="h-10 w-full rounded-xl border border-line pr-3 pl-9 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-100"
                />
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs font-semibold tracking-wide text-muted uppercase">
                  <tr className="border-b border-line">
                    <th className="px-6 py-3">Naam</th>
                    <th className="px-3 py-3">Taal</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Niveau</th>
                    <th className="w-48 px-3 py-3">Voortgang</th>
                    <th className="px-3 py-3">Deze week</th>
                    <th className="px-6 py-3">Laatst actief</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {workers.map((w) => (
                    <tr key={w.id} className="group relative transition-colors duration-150 hover:bg-[#fafcfb]">
                      <td className="px-6 py-3.5">
                        <Link href={`/dashboard/workers/${w.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                          <Avatar name={w.name} size={36} />
                          <span>
                            <span className="block font-bold text-ink group-hover:text-green-700">{w.name}</span>
                            {w.jobTitle && <span className="block text-xs text-muted">{w.jobTitle}</span>}
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 text-muted">{languageName(w.language)}</td>
                      <td className="px-3">
                        {w.activated ? (
                          <Badge tone="green">Ingelogd</Badge>
                        ) : (
                          <Badge tone="amber">Code: {w.code}</Badge>
                        )}
                      </td>
                      <td className="px-3 text-muted">{w.level?.label ?? "-"}</td>
                      <td className="px-3">
                        <div className="flex items-center gap-3">
                          <Progress value={w.stats?.percent ?? 0} className="flex-1" />
                          <span className="w-9 text-right font-semibold tabular-nums">{w.stats?.percent ?? 0}%</span>
                        </div>
                      </td>
                      <td className="px-3 tabular-nums">
                        <span className="font-semibold">{w.stats?.minutesThisWeek ?? 0} min</span>
                        {(w.stats?.streak ?? 0) > 1 && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-amber-700">
                            <Flame className="size-3" />
                            {w.stats?.streak}
                          </span>
                        )}
                      </td>
                      <td className="px-6 text-muted">{timeAgo(w.lastActiveAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {workers.length === 0 && <p className="p-6 text-sm text-muted">Niemand gevonden voor “{query}”.</p>}
            </div>
          </>
        )}
      </Card>

      <AddWorkerDialog
        open={adding}
        companyName={company?.name}
        onClose={() => {
          setAdding(false);
          reload();
        }}
      />
    </>
  );
}

function AddWorkerDialog({ open, onClose, companyName }: { open: boolean; onClose: () => void; companyName?: string }) {
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function close() {
    onClose();
    // Reset after the closing animation so the content doesn't jump.
    setTimeout(() => {
      setCreated(null);
      setError(null);
    }, 200);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ worker: { name: string; code: string } }>("/api/company/workers", {
        method: "POST",
        json: form,
      });
      setCreated(res.worker);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Toevoegen is mislukt.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={created ? "Klaar! Geef deze code" : "Medewerker toevoegen"}
      description={
        created
          ? "De medewerker typt deze code één keer in de Jargo-app. Daarna blijft hij of zij ingelogd."
          : "We maken een persoonlijke code aan."
      }
    >
      {created ? (
        <>
          <InviteCard name={created.name} code={created.code} companyName={companyName} />
          <Button className="mt-3 w-full" size="lg" onClick={close}>
            Klaar
          </Button>
        </>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Input label="Naam" name="name" required autoFocus placeholder="bv. Ahmed Kaya" />
          <Select label="Eigen taal" name="language" defaultValue="" required>
            <option value="" disabled>
              Kies een taal…
            </option>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.native})
              </option>
            ))}
          </Select>
          <Input label="Functie (optioneel)" name="jobTitle" placeholder="bv. Magazijnier" />
          <p className="text-[13px] text-muted">Woorden worden automatisch vertaald naar deze taal.</p>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Code maken
          </Button>
        </form>
      )}
    </Dialog>
  );
}
