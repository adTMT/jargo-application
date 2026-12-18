"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, forgetApiCache } from "@/lib/client";
import { Button, ErrorNote, Input } from "@/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/register", { method: "POST", json: Object.fromEntries(form) });
      forgetApiCache();
      router.replace("/start");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account maken is mislukt.");
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold">Account maken</h1>
      <p className="mt-1 text-sm text-muted">Voor werkgevers, uitzendkantoren en opleiders.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Input label="Naam van je bedrijf" name="companyName" autoComplete="organization" required autoFocus />
        <Input label="E-mailadres" name="email" type="email" autoComplete="email" required />
        <Input
          label="Wachtwoord"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          hint="Minstens 8 tekens."
        />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Account maken
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">
        Al een account?{" "}
        <Link href="/login" className="font-semibold text-green-700 hover:underline">
          Inloggen
        </Link>
      </p>
    </>
  );
}
