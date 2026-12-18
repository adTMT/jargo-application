"use client";

import { useState } from "react";
import { Button, Dialog } from "@/components/ui";

export function ConfirmDelete({
  open,
  name,
  onClose,
  onConfirm,
  text,
}: {
  open: boolean;
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  text?: string;
}) {
  const [loading, setLoading] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title={`${name} verwijderen?`} description={text ?? "Alle voortgang van deze medewerker wordt gewist. Dit kan je niet ongedaan maken."}>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>
          Annuleren
        </Button>
        <Button
          variant="danger"
          className="flex-1"
          loading={loading}
          onClick={async () => {
            setLoading(true);
            await onConfirm();
            setLoading(false);
            onClose();
          }}
        >
          Verwijderen
        </Button>
      </div>
    </Dialog>
  );
}
