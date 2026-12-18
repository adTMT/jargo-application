"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, forgetApiCache } from "@/lib/client";
import { Button, ErrorNote, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/login", { method: "POST", json: Object.fromEntries(form) });
      forgetApiCache();
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inloggen is mislukt.");
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold">Welkom terug</h1>
      <p className="mt-1 text-sm text-muted">Log in om je medewerkers en lessen te beheren.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Input label="E-mailadres" name="email" type="email" autoComplete="email" required autoFocus />
        <Input label="Wachtwoord" name="password" type="password" autoComplete="current-password" required />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Inloggen
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">
        Nog geen account?{" "}
        <Link href="/register" className="font-semibold text-green-700 hover:underline">
          Account maken
        </Link>
      </p>
    </>
  );
}
