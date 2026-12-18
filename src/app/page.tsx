import Link from "next/link";
import { BarChart3, FileUp, KeyRound } from "lucide-react";
import { Logo } from "@/components/logo";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/login" className="press rounded-xl px-4 py-2 text-sm font-semibold text-navy-800 hover:bg-white">
          Inloggen
        </Link>
      </header>

      <section className="grid flex-1 items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="mb-4 inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-bold tracking-wide text-green-700 uppercase">
            Jargo voor bedrijven
          </p>
          <h1 className="text-4xl leading-[1.08] font-extrabold text-navy-900 md:text-5xl">
            Je medewerkers leren Nederlands. <span className="text-green-600">Jij ziet de vooruitgang.</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted">
            Zet de woorden van jullie werkvloer in Jargo. Wij zoeken er foto&apos;s en vertalingen bij. Je medewerkers
            oefenen op hun gsm, tijdens de pauze of onderweg.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="press inline-flex h-12 items-center rounded-xl bg-green-600 px-6 font-semibold text-white hover:bg-green-700"
            >
              Gratis account maken
            </Link>
            <Link
              href="/login"
              className="press inline-flex h-12 items-center rounded-xl border border-line bg-white px-6 font-semibold text-ink hover:bg-[#fafcfb]"
            >
              Ik heb al een account
            </Link>
          </div>
        </div>
        <ol className="space-y-3">
          {[
            { icon: KeyRound, title: "Nodig medewerkers uit", text: "Elke medewerker krijgt een code van 6 tekens. Eén keer intypen, klaar." },
            { icon: FileUp, title: "Upload jullie woorden", text: "Een Excel-lijst of gewoon plakken. Foto's en vertalingen komen er vanzelf bij." },
            { icon: BarChart3, title: "Volg de vooruitgang", text: "Zie wie oefent, welke woorden moeilijk zijn en wie een duwtje nodig heeft." },
          ].map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-600">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="font-display font-bold text-ink">
                  {i + 1}. {title}
                </p>
                <p className="mt-0.5 text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
