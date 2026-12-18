"use client";

import { Check, Copy, Printer, Smartphone } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";

/** The code, big and clear, with 3 simple steps. Printable. */
export function InviteCard({ name, code, companyName }: { name: string; code: string; companyName?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(code.replace(/\s/g, ""));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div>
      <div id="invite-print" className="rounded-2xl border-2 border-dashed border-green-400 bg-green-50 p-6 text-center">
        <p className="text-sm font-semibold text-green-700">{companyName ? `${companyName} · ` : ""}Jargo</p>
        <p className="mt-1 font-display text-lg font-bold text-ink">Hallo {name}!</p>
        <p className="mt-4 text-sm font-semibold text-muted">Jouw code</p>
        <p
          className="mt-1 font-mono text-5xl font-bold tracking-[0.18em] text-navy-900 select-all"
          aria-label={`Code ${code.split("").join(" ")}`}
        >
          {code}
        </p>
        <ol className="mx-auto mt-6 grid max-w-sm grid-cols-3 gap-3 text-xs font-semibold text-ink">
          <li className="flex flex-col items-center gap-1.5">
            <span className="grid size-10 place-items-center rounded-full bg-white text-green-600">
              <Smartphone className="size-5" />
            </span>
            1. Open Jargo
          </li>
          <li className="flex flex-col items-center gap-1.5">
            <span className="grid size-10 place-items-center rounded-full bg-white font-mono text-[11px] font-bold text-green-600">
              ABC
            </span>
            2. Typ de code
          </li>
          <li className="flex flex-col items-center gap-1.5">
            <span className="grid size-10 place-items-center rounded-full bg-white text-green-600">
              <Check className="size-5" />
            </span>
            3. Leer!
          </li>
        </ol>
      </div>
      <div className="no-print mt-4 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={copy} icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />}>
          {copied ? "Gekopieerd" : "Kopieer code"}
        </Button>
        <Button variant="secondary" className="flex-1" onClick={() => printInvite()} icon={<Printer className="size-4" />}>
          Afdrukken
        </Button>
      </div>
    </div>
  );
}

function printInvite() {
  const el = document.getElementById("invite-print");
  if (!el) return;
  const win = window.open("", "_blank", "width=600,height=700");
  if (!win) return window.print();
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((n) => n.outerHTML)
    .join("");
  win.document.write(
    `<!doctype html><html><head><title>Jargo uitnodiging</title>${styles}</head><body style="padding:40px;background:#fff">${el.outerHTML}</body></html>`,
  );
  win.document.close();
  win.onload = () => {
    win.focus();
    win.print();
  };
}
