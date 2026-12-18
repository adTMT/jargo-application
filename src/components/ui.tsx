"use client";

import { forwardRef, useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";

function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
export { cx };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "lg" | "sm";
  loading?: boolean;
  icon?: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "press inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap select-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600",
        "disabled:cursor-not-allowed disabled:opacity-55",
        size === "lg" && "h-12 px-6 text-[15px]",
        size === "md" && "h-10 px-4 text-sm",
        size === "sm" && "h-8 px-3 text-[13px]",
        variant === "primary" && "bg-green-600 text-white shadow-[0_1px_0_#0b7a50_inset] hover:bg-green-700",
        variant === "secondary" && "border border-line bg-white text-ink hover:border-[#cdd7de] hover:bg-[#fafcfb]",
        variant === "ghost" && "text-muted hover:bg-[#eaf0ee] hover:text-ink",
        variant === "danger" && "bg-red-600 text-white hover:bg-[#ad2c23]",
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }>(
  function Input({ label, hint, className, id, ...props }, ref) {
    const inputId = id ?? props.name;
    return (
      <label className="block" htmlFor={inputId}>
        {label && <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>}
        <input
          ref={ref}
          id={inputId}
          className={cx(
            "h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-[#9aa8b5]",
            "transition-[border-color,box-shadow] duration-150 outline-none focus:border-green-500 focus:ring-4 focus:ring-green-100",
            className,
          )}
          {...props}
        />
        {hint && <span className="mt-1.5 block text-[13px] text-muted">{hint}</span>}
      </label>
    );
  },
);

export function Select({
  label,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block" htmlFor={props.id ?? props.name}>
      {label && <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>}
      <select
        id={props.id ?? props.name}
        className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[15px] text-ink outline-none transition-[border-color,box-shadow] duration-150 focus:border-green-500 focus:ring-4 focus:ring-green-100"
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-[var(--radius-card)] border border-line bg-white shadow-card", className)}>{children}</div>;
}

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "green" | "amber" | "red" | "navy";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone === "neutral" && "bg-[#eef2f1] text-muted",
        tone === "green" && "bg-green-100 text-green-700",
        tone === "amber" && "bg-amber-100 text-amber-700",
        tone === "red" && "bg-red-50 text-red-600",
        tone === "navy" && "bg-navy-900 text-white",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cx("h-2 overflow-hidden rounded-full bg-[#e7eeeb]", className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full origin-left rounded-full bg-green-500 transition-transform duration-500 ease-[var(--ease-out)]"
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  );
}

/** Native <dialog>: focus trapping, Esc to close and a11y for free. */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx(
        "sheet m-auto max-h-[90vh] w-[calc(100%-32px)] overflow-visible rounded-3xl bg-transparent p-0 shadow-pop",
        wide ? "max-w-3xl" : "max-w-md",
      )}
    >
      <div className="max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <button
            onClick={onClose}
            className="press -mt-1 -mr-2 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink"
            aria-label="Sluiten"
          >
            <X className="size-5" />
          </button>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-green-50 text-green-600">{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600">
      {children}
    </p>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("shimmer rounded-xl", className)} />;
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  // Stable soft colour per name.
  const hues = ["#dcf8ed", "#e9f2fb", "#f1ecfb", "#fff1e5", "#fff5d7"];
  const hue = hues[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % hues.length];
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-display font-bold text-navy-800"
      style={{ width: size, height: size, background: hue, fontSize: size * 0.36 }}
      aria-hidden
    >
      {initials}
    </span>
  );
}
