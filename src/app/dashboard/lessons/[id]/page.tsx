"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  FileSpreadsheet,
  ImageIcon,
  ImagePlus,
  Languages,
  Loader2,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { api, useApi } from "@/lib/client";
import { LESSON_ICONS } from "@/lib/constants";
import { thumbUrl } from "@/lib/thumbs";
import { languageInfo, languageName } from "@/lib/languages";
import { ConfirmDelete } from "@/components/confirm-delete";
import { FitWord } from "@/components/fit-word";
import { LessonIcon } from "@/components/lesson-icon";
import { PublishSwitch } from "@/components/standard-courses";
import { Button, Card, Dialog, ErrorNote, Input, Skeleton, cx } from "@/components/ui";

type WordRow = {
  id: string;
  dutch: string;
  status: "pending" | "ready" | "error";
  image: { id: string; url: string; credit: string | null; license: string | null; pageUrl: string | null } | null;
  syllables: string | null;
  exampleNl: string | null;
  /** What workers see (company's own version or automatic). */
  translations: Record<string, string>;
  /** Languages where the company wrote its own translation. */
  edited: string[];
  /** The automatic translations, to compare or go back to. */
  automatic: Record<string, string>;
};

type LessonDetail = {
  lesson: { id: string; title: string; description: string | null; icon: string; published: boolean };
  languages: string[];
  processingError: string | null;
  /** Language → number of the company's words without a translation in it. */
  missingTranslations: Record<string, number>;
  words: WordRow[];
};

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "nl-BE";
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
}

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, reload } = useApi<LessonDetail>(`/api/company/lessons/${id}`, {
    pollWhile: (d) => d.words.some((w) => w.status === "pending"),
  });
  const [dialog, setDialog] = useState<null | "edit" | "delete">(null);
  const [imageFor, setImageFor] = useState<WordRow | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [publishing, setPublishing] = useState(false);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Skeleton className="h-96" />;
  const { lesson, words } = data;
  const pending = words.filter((w) => w.status === "pending").length;
  const missingImages = words.filter((w) => w.status === "ready" && !w.image).length;
  const missingLanguages = Object.keys(data.missingTranslations ?? {});

  async function setPublished(published: boolean) {
    setPublishing(true);
    await api(`/api/company/lessons/${lesson.id}`, { method: "PATCH", json: { published } }).catch(() => undefined);
    await reload();
    setPublishing(false);
  }

  async function retry() {
    setRetrying(true);
    await api("/api/company/process", { method: "POST" }).catch(() => undefined);
    await reload();
    setRetrying(false);
  }

  return (
    <div className="enter">
      <Link href="/dashboard/lessons" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Alle lessen
      </Link>

      <div className="mb-7 flex flex-wrap items-center gap-4">
        <span className="grid size-14 place-items-center rounded-2xl bg-green-50 text-green-600">
          <LessonIcon name={lesson.icon} className="size-7" />
        </span>
        <div className="flex-1">
          <h1 className="text-[28px] leading-tight font-extrabold text-navy-900">{lesson.title}</h1>
          <p className="text-muted">
            {lesson.description ? `${lesson.description} · ` : ""}
            {words.length} {words.length === 1 ? "woord" : "woorden"}
          </p>
        </div>
        <PublishSwitch
          published={lesson.published}
          busy={publishing}
          label="Les online voor medewerkers"
          onChange={setPublished}
        />
        <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setDialog("edit")}>
          Wijzigen
        </Button>
        <Button variant="ghost" aria-label="Les verwijderen" onClick={() => setDialog("delete")}>
          <Trash2 className="size-4" />
        </Button>
      </div>

      {!lesson.published && (
        <p className="mb-5 rounded-2xl bg-[#eef2f1] px-5 py-3 text-sm text-muted">
          Deze les staat offline: je medewerkers zien hem niet. Zet hem online wanneer hij klaar is.
        </p>
      )}

      <AddWords lessonId={lesson.id} onAdded={reload} startOpen={words.length === 0} />

      {pending > 0 && (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-green-50 px-5 py-4 text-sm font-semibold text-green-700" role="status">
          <Loader2 className="size-5 animate-spin" />
          We zoeken foto&apos;s en vertalingen… {words.length - pending} van {words.length} klaar
        </div>
      )}
      {pending === 0 && (data.processingError || missingImages > 0 || missingLanguages.length > 0) && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-700">
          <AlertCircle className="size-5 shrink-0" />
          <span className="flex-1">
            {missingLanguages.length > 0 && (
              <strong className="block">
                Nog niet vertaald naar {missingLanguages.map(languageName).join(", ")}.{" "}
                {data.processingError ?? "We proberen het automatisch opnieuw."}
              </strong>
            )}
            {missingImages > 0 && `${missingImages} ${missingImages === 1 ? "woord heeft" : "woorden hebben"} nog geen foto. Kies er zelf een of probeer opnieuw.`}
          </span>
          <Button variant="secondary" size="sm" loading={retrying} icon={<RefreshCw className="size-3.5" />} onClick={retry}>
            Opnieuw proberen
          </Button>
        </div>
      )}

      {words.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {words.map((w) => (
            <WordCard
              key={w.id}
              word={w}
              languages={data.languages}
              onChangeImage={() => setImageFor(w)}
              onChanged={reload}
            />
          ))}
        </ul>
      )}

      <EditLessonDialog open={dialog === "edit"} lesson={lesson} onClose={() => setDialog(null)} onSaved={reload} />
      <ConfirmDelete
        open={dialog === "delete"}
        name={lesson.title}
        text="De les en alle woorden erin worden verwijderd, ook de voortgang van je medewerkers op deze woorden."
        onClose={() => setDialog(null)}
        onConfirm={async () => {
          await api(`/api/company/lessons/${lesson.id}`, { method: "DELETE" });
          router.replace("/dashboard/lessons");
        }}
      />
      <ImagePicker key={imageFor?.id ?? "none"} word={imageFor} onClose={() => setImageFor(null)} onSaved={reload} />
    </div>
  );
}

function WordCard({
  word,
  languages,
  onChangeImage,
  onChanged,
}: {
  word: WordRow;
  languages: string[];
  onChangeImage: () => void;
  onChanged: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [translating, setTranslating] = useState(false);
  const missing = languages.filter((l) => !word.translations[l]);

  return (
    <li className="enter overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-card">
      <button
        onClick={onChangeImage}
        className="group relative block aspect-[4/3] w-full bg-canvas"
        aria-label={`Foto van ${word.dutch} wijzigen`}
      >
        {word.status === "pending" ? (
          <span className="shimmer absolute inset-0" />
        ) : word.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbUrl(word.image.url)} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-1 text-sm text-muted">
            <ImageIcon className="size-7" /> Geen foto
          </span>
        )}
        {word.status !== "pending" && (
          <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-xs font-semibold text-ink opacity-0 shadow-card transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
            <ImagePlus className="size-3.5" /> Andere foto
          </span>
        )}
      </button>
      <div className="p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <FitWord text={word.dutch} syllables={word.syllables} size={18} className="font-display font-bold" />
            {word.syllables && <p className="text-xs text-muted">{word.syllables}</p>}
          </div>
          <button
            onClick={() => speak(word.dutch)}
            className="press grid size-8 shrink-0 place-items-center rounded-full bg-green-50 text-green-700 hover:bg-green-100"
            aria-label={`Luister naar ${word.dutch}`}
          >
            <Volume2 className="size-4" />
          </button>
          <div className="relative">
            <button
              onClick={() => setMenu((m) => !m)}
              onBlur={() => setTimeout(() => setMenu(false), 150)}
              className="press grid size-8 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink"
              aria-label="Meer"
              aria-expanded={menu}
            >
              <MoreHorizontal className="size-4" />
            </button>
            {menu && (
              <div className="enter absolute top-9 right-0 z-10 w-44 origin-top-right rounded-xl border border-line bg-white p-1 shadow-pop">
                <MenuItem icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
                  Woord wijzigen
                </MenuItem>
                <MenuItem icon={<Languages className="size-4" />} onClick={() => setTranslating(true)}>
                  Vertaling aanpassen
                </MenuItem>
                <MenuItem icon={<ImagePlus className="size-4" />} onClick={onChangeImage}>
                  Andere foto
                </MenuItem>
                <MenuItem icon={<Trash2 className="size-4" />} danger onClick={() => setDeleting(true)}>
                  Verwijderen
                </MenuItem>
              </div>
            )}
          </div>
        </div>
        {word.exampleNl && <p className="mt-2 text-sm text-ink/80 italic">“{word.exampleNl}”</p>}
        {word.status === "ready" && (
          <button
            onClick={() => setTranslating(true)}
            className="group/tr -mx-1 mt-2 block w-[calc(100%+8px)] rounded-xl p-1 text-left transition-colors duration-150 hover:bg-canvas"
            aria-label={`Vertalingen van ${word.dutch} aanpassen`}
          >
            <ul className="flex flex-wrap gap-1.5">
              {languages
                .filter((l) => word.translations[l])
                .map((l) => {
                  const edited = word.edited.includes(l);
                  return (
                    <li
                      key={l}
                      className={cx("rounded-lg px-2 py-1 text-xs", edited ? "bg-green-50 ring-1 ring-green-100" : "bg-canvas group-hover/tr:bg-white")}
                      title={`${languageName(l)}${edited ? " · door jullie aangepast" : " · automatisch vertaald"}`}
                    >
                      <span className="font-bold text-muted uppercase">{l}</span> <span dir="auto">{word.translations[l]}</span>
                      {edited && <Pencil className="ml-1 inline size-3 text-green-700" aria-label="aangepast" />}
                    </li>
                  );
                })}
              {missing.map((l) => (
                <li key={l} className="rounded-lg border border-dashed border-[#c3cfd8] px-2 py-0.5 text-xs font-semibold text-muted">
                  + {l.toUpperCase()}
                </li>
              ))}
            </ul>
          </button>
        )}
        {word.image?.credit && (
          <p className="mt-3 truncate text-[11px] text-[#9aa8b5]" title={`${word.image.credit} · ${word.image.license ?? ""}`}>
            Foto: {word.image.credit}
            {word.image.license ? ` · ${word.image.license}` : ""}
          </p>
        )}
      </div>
      <EditWordDialog open={editing} word={word} onClose={() => setEditing(false)} onSaved={onChanged} />
      <TranslationDialog
        key={translating ? "open" : "closed"}
        open={translating}
        word={word}
        languages={languages}
        onClose={() => setTranslating(false)}
        onSaved={onChanged}
      />
      <ConfirmDelete
        open={deleting}
        name={`"${word.dutch}"`}
        text="Het woord verdwijnt uit de les."
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await api(`/api/company/words/${word.id}`, { method: "DELETE" });
          onChanged();
        }}
      />
    </li>
  );
}

function TranslationDialog({
  open,
  word,
  languages,
  onClose,
  onSaved,
}: {
  open: boolean;
  word: WordRow;
  languages: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...word.translations }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(`/api/company/words/${word.id}/translations`, {
        method: "PUT",
        json: { translations: languages.map((language) => ({ language, text: values[language] ?? "" })) },
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Vertaling van “${word.dutch}”`}
      description="Klopt een vertaling niet? Pas ze aan. Je medewerkers zien dan jullie versie. Laat een vak leeg om de automatische vertaling te gebruiken."
    >
      <form onSubmit={save} className="space-y-4">
        <button
          type="button"
          onClick={() => speak(word.dutch)}
          className="press flex w-full items-center gap-3 rounded-xl bg-green-50 px-3.5 py-2.5 text-left"
        >
          <Volume2 className="size-5 text-green-700" />
          <span lang="nl" className="font-display text-lg font-bold">
            {word.dutch}
          </span>
          {word.exampleNl && <span className="truncate text-sm text-muted italic">“{word.exampleNl}”</span>}
        </button>

        {languages.map((language) => {
          const info = languageInfo(language);
          const automatic = word.automatic[language];
          const value = values[language] ?? "";
          const differs = value.trim() !== "" && value.trim() !== automatic;
          return (
            <div key={language}>
              <label htmlFor={`tr-${language}`} className="mb-1.5 flex items-center justify-between text-sm font-semibold">
                <span>
                  {info?.name ?? language} <span className="font-normal text-muted">({info?.native ?? language})</span>
                </span>
                {differs && <span className="text-xs font-semibold text-green-700">aangepast</span>}
              </label>
              <input
                id={`tr-${language}`}
                dir={"rtl" in (info ?? {}) ? "rtl" : "auto"}
                value={value}
                maxLength={80}
                placeholder={automatic ?? "Nog geen vertaling, typ ze hier"}
                onChange={(e) => setValues((v) => ({ ...v, [language]: e.target.value }))}
                className="h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-[#9aa8b5] focus:border-green-500 focus:ring-4 focus:ring-green-100"
              />
              {differs && automatic && (
                <p className="mt-1 flex items-center gap-2 text-xs text-muted">
                  Automatisch: <span dir="auto">{automatic}</span>
                  <button
                    type="button"
                    onClick={() => setValues((v) => ({ ...v, [language]: automatic }))}
                    className="font-semibold text-green-700 hover:underline"
                  >
                    Terugzetten
                  </button>
                </p>
              )}
            </div>
          );
        })}
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" className="w-full" loading={saving}>
          Opslaan
        </Button>
      </form>
    </Dialog>
  );
}

function MenuItem({ icon, children, onClick, danger }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cx(
        "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium hover:bg-canvas",
        danger ? "text-red-600" : "text-ink",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

function AddWords({ lessonId, onAdded, startOpen }: { lessonId: string; onAdded: () => void; startOpen: boolean }) {
  const [tab, setTab] = useState<"file" | "paste">("file");
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState(startOpen);
  const fileRef = useRef<HTMLInputElement>(null);

  async function send(body: FormData) {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ added: number; skipped: number }>(`/api/company/lessons/${lessonId}/words`, {
        method: "POST",
        body,
      });
      setNotice(
        `${res.added} ${res.added === 1 ? "woord" : "woorden"} toegevoegd` +
          (res.skipped ? `, ${res.skipped} stond${res.skipped === 1 ? "" : "en"} er al in.` : "."),
      );
      setText("");
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Uploaden is mislukt.");
    } finally {
      setLoading(false);
    }
  }

  function sendFile(file: File | undefined) {
    if (!file) return;
    const body = new FormData();
    body.set("file", file);
    send(body);
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" icon={<Upload className="size-5" />} onClick={() => setOpen(true)}>
          Woorden toevoegen
        </Button>
        {notice && <p className="text-sm font-semibold text-green-700">{notice}</p>}
      </div>
    );
  }

  return (
    <Card className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Woorden toevoegen</h2>
        <div className="flex rounded-xl bg-canvas p-1 text-sm font-semibold" role="tablist">
          {(
            [
              ["file", "Bestand uploaden"],
              ["paste", "Plakken of typen"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cx("rounded-lg px-3 py-1.5 transition-colors duration-150", tab === key ? "bg-white text-ink shadow-card" : "text-muted")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "file" ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            sendFile(e.dataTransfer.files[0]);
          }}
          className={cx(
            "flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150",
            dragging ? "border-green-500 bg-green-50" : "border-line bg-canvas",
          )}
        >
          <FileSpreadsheet className="size-9 text-green-600" />
          <p className="mt-3 font-semibold">Sleep je bestand hierheen</p>
          <p className="mt-1 max-w-md text-sm text-muted">
            Excel (.xlsx), CSV of tekstbestand. Zet één woord per rij in de eerste kolom. Foto&apos;s en vertalingen komen er
            automatisch bij.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            className="hidden"
            onChange={(e) => {
              sendFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button className="mt-5" variant="secondary" loading={loading} onClick={() => fileRef.current?.click()} icon={<Upload className="size-4" />}>
            Kies een bestand
          </Button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const body = new FormData();
            body.set("text", text);
            send(body);
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder={"pallet\ntransportband\nrolcontainer\nscanner"}
            className="w-full rounded-2xl border border-line bg-white p-4 text-[15px] outline-none focus:border-green-500 focus:ring-4 focus:ring-green-100"
            aria-label="Woorden, één per regel"
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-sm text-muted">Eén woord per regel. Ook korte zinnetjes mogen, zoals “helm opzetten”.</p>
            <Button type="submit" loading={loading} disabled={!text.trim()}>
              Toevoegen
            </Button>
          </div>
        </form>
      )}
      <div className="mt-4 space-y-2">
        <ErrorNote>{error}</ErrorNote>
        {notice && <p className="text-sm font-semibold text-green-700">{notice}</p>}
      </div>
    </Card>
  );
}

type Option = { url: string; source: "wikipedia" | "wikimedia" | "pixabay" | "upload"; pageUrl: string | null; credit: string | null; license: string | null };

function ImagePicker({ word, onClose, onSaved }: { word: WordRow | null; onClose: () => void; onSaved: () => void }) {
  const [options, setOptions] = useState<Option[] | null>(null);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const fetchOptions = useCallback(
    (q?: string) => {
      if (!word) return () => undefined;
      let active = true;
      api<{ options: Option[] }>(`/api/company/words/${word.id}/image${q ? `?q=${encodeURIComponent(q)}` : ""}`).then(
        (res) => active && setOptions(res.options),
        (err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : "Zoeken is mislukt.");
          setOptions([]);
        },
      );
      return () => {
        active = false;
      };
    },
    [word],
  );

  function search(q?: string) {
    setOptions(null);
    setError(null);
    fetchOptions(q);
  }

  useEffect(() => fetchOptions(), [fetchOptions]);

  async function choose(option: Option) {
    if (!word) return;
    setSaving(option.url);
    try {
      await api(`/api/company/words/${word.id}/image`, { method: "POST", json: option });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
    } finally {
      setSaving(null);
    }
  }

  async function upload(file: File | undefined) {
    if (!word || !file) return;
    const body = new FormData();
    body.set("file", file);
    setSaving("upload");
    try {
      await api(`/api/company/words/${word.id}/image`, { method: "POST", body });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Uploaden is mislukt.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Dialog
      open={Boolean(word)}
      onClose={onClose}
      wide
      title={`Foto voor “${word?.dutch ?? ""}”`}
      description="Kies de foto die het woord het duidelijkst toont. Een eigen foto van jullie werkvloer werkt vaak het best."
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            search(query.trim() || undefined);
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Zoek anders, bv. in het Engels: 'pallet jack'"
            className="h-10 w-full rounded-xl border border-line pr-3 pl-9 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-100"
          />
        </form>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        <Button variant="secondary" loading={saving === "upload"} icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>
          Eigen foto uploaden
        </Button>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {!options ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-[4/3]" />
          ))}
        </div>
      ) : options.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Geen foto&apos;s gevonden. Probeer een ander zoekwoord of upload een eigen foto.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {options.map((o) => {
            const current = o.url === word?.image?.url;
            return (
              <li key={o.url}>
                <button
                  onClick={() => choose(o)}
                  disabled={Boolean(saving)}
                  className={cx(
                    "press relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-canvas",
                    current ? "border-green-500" : "border-transparent hover:border-green-400",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(o.url)} alt="" loading="lazy" className="size-full object-cover" />
                  {current && <span className="absolute top-2 left-2 rounded-md bg-green-600 px-2 py-0.5 text-xs font-bold text-white">Huidig</span>}
                  {saving === o.url && (
                    <span className="absolute inset-0 grid place-items-center bg-white/70">
                      <Loader2 className="size-6 animate-spin text-green-700" />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Foto&apos;s van Pixabay en Wikimedia Commons, vrij te gebruiken met naamsvermelding.</p>
    </Dialog>
  );
}

function EditWordDialog({ open, word, onClose, onSaved }: { open: boolean; word: WordRow; onClose: () => void; onSaved: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open={open} onClose={onClose} title="Woord wijzigen" description="Na het wijzigen zoeken we een nieuwe foto en vertaling.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const dutch = String(new FormData(e.currentTarget).get("dutch") ?? "");
          setLoading(true);
          try {
            await api(`/api/company/words/${word.id}`, { method: "PATCH", json: { dutch } });
            onSaved();
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Opslaan is mislukt.");
          } finally {
            setLoading(false);
          }
        }}
        className="space-y-4"
      >
        <Input label="Nederlands woord" name="dutch" defaultValue={word.dutch} required autoFocus maxLength={60} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Opslaan
        </Button>
      </form>
    </Dialog>
  );
}

function EditLessonDialog({
  open,
  lesson,
  onClose,
  onSaved,
}: {
  open: boolean;
  lesson: LessonDetail["lesson"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [icon, setIcon] = useState(lesson.icon);
  const [loading, setLoading] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title="Les wijzigen">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = Object.fromEntries(new FormData(e.currentTarget));
          setLoading(true);
          await api(`/api/company/lessons/${lesson.id}`, {
            method: "PATCH",
            json: { title: form.title, description: form.description || null, icon },
          });
          setLoading(false);
          onSaved();
          onClose();
        }}
        className="space-y-4"
      >
        <Input label="Naam van de les" name="title" defaultValue={lesson.title} required maxLength={60} />
        <Input label="Korte uitleg" name="description" defaultValue={lesson.description ?? ""} maxLength={160} />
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
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Opslaan
        </Button>
      </form>
    </Dialog>
  );
}
