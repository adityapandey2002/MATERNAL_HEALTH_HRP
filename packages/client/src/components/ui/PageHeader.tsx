import type { ReactNode } from "react";

interface PageHeaderProps {
  /** Small context line above the title, e.g. the facility or date. */
  eyebrow?: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] p-5 text-white shadow-xl shadow-teal-950/15 sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-8 -right-6 h-36 w-36 rounded-full bg-emerald-400/15 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-24 w-24 rounded-full bg-teal-300/10 blur-xl"
      />
      <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          {eyebrow ? (
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200 backdrop-blur-md">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{title}</h1>
          {description ? (
            <p className="text-xs leading-relaxed text-emerald-100/90 sm:text-sm">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 [&_.btn-primary]:border-0 [&_.btn-primary]:bg-white [&_.btn-primary]:bg-none [&_.btn-primary]:text-teal-950 [&_.btn-primary]:shadow-md [&_.btn-primary]:hover:bg-emerald-50 [&_.btn-secondary]:border-white/25 [&_.btn-secondary]:bg-white/15 [&_.btn-secondary]:text-white [&_.btn-secondary]:shadow-none [&_.btn-secondary]:backdrop-blur-md [&_.btn-secondary]:hover:bg-white/25">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
