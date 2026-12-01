import type { ReactNode } from "react";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  /** "row" fits inside a table body, "block" fills a panel. */
  variant?: "block" | "row";
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = "block",
}: EmptyStateProps) {
  if (variant === "row") {
    return (
      <output className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <p className="text-sm font-medium text-ink-muted">{title}</p>
        {description ? <p className="max-w-sm text-xs text-ink-subtle">{description}</p> : null}
        {action}
      </output>
    );
  }

  return (
    <output className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      {icon ? (
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-emerald-50 text-teal-700 shadow-sm"
        >
          {icon}
        </span>
      ) : null}
      <div>
        <p className="text-sm font-bold text-slate-800">{title}</p>
        {description ? (
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{description}</p>
        ) : null}
      </div>
      {action}
    </output>
  );
}
