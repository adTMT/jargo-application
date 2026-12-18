"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, createContext, useContext, useEffect, useState } from "react";
import { BookOpen, LayoutDashboard, LogOut, Users } from "lucide-react";
import { api, forgetApiCache } from "@/lib/client";
import { Logo } from "@/components/logo";
import { cx } from "@/components/ui";

type Company = { id: string; name: string; email: string; coursesChosen: boolean };
const CompanyContext = createContext<Company | null>(null);
export const useCompany = () => useContext(CompanyContext);

const NAV = [
  { href: "/dashboard", label: "Overzicht", icon: LayoutDashboard },
  { href: "/dashboard/workers", label: "Medewerkers", icon: Users },
  { href: "/dashboard/lessons", label: "Lessen & woorden", icon: BookOpen },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);

  useEffect(() => {
    api<{ company: Company }>("/api/auth/me")
      .then((r) => {
        // New companies first pick their standard courses.
        if (!r.company.coursesChosen) router.replace("/start");
        else setCompany(r.company);
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    forgetApiCache();
    router.replace("/login");
  }

  return (
    <CompanyContext.Provider value={company}>
      <div className="min-h-screen md:grid md:grid-cols-[248px_1fr]">
        <aside className="no-print sticky top-0 z-10 flex flex-col border-b border-line bg-white md:h-screen md:border-r md:border-b-0">
          <div className="flex items-center justify-between px-5 py-4 md:py-6">
            <Link href="/dashboard">
              <Logo />
            </Link>
          </div>
          <Suspense fallback={<NavLinks pathname={null} />}>
            <ActiveNav />
          </Suspense>
          <div className="mt-auto hidden border-t border-line p-4 md:block">
            <p className="truncate text-sm font-bold text-ink">{company?.name ?? "…"}</p>
            <p className="truncate text-xs text-muted">{company?.email}</p>
            <button
              onClick={logout}
              className="press mt-3 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-muted hover:bg-canvas hover:text-ink"
            >
              <LogOut className="size-4" /> Uitloggen
            </button>
          </div>
        </aside>
        <main className="min-w-0 px-4 py-6 md:px-10 md:py-9">
          <div className="mx-auto max-w-6xl">
            <Suspense fallback={<div className="shimmer h-96 rounded-[var(--radius-card)]" />}>{children}</Suspense>
          </div>
        </main>
      </div>
    </CompanyContext.Provider>
  );
}

function ActiveNav() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname !== null && (href === "/dashboard" ? pathname === href : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            className={cx(
              "press flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold",
              active ? "bg-green-50 text-green-700" : "text-muted hover:bg-canvas hover:text-ink",
            )}
          >
            <Icon className="size-[18px]" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageHeader({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] leading-tight font-extrabold text-navy-900">{title}</h1>
        {text && <p className="mt-1 text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}
