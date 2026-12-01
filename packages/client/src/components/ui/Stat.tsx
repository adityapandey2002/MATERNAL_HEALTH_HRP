import type { ReactNode } from "react";

type Tone = "neutral" | "primary" | "red" | "amber" | "green";

const toneClasses: Record<Tone, string> = {
  neutral: "text-slate-900",
  primary: "text-[#095751]",
  red: "text-rose-700",
  amber: "text-amber-700",
  green: "text-emerald-700",
};

const iconToneClasses: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-600",
  primary: "bg-gradient-to-br from-[#0d7a73] to-[#044c48] text-white shadow-sm shadow-teal-900/20",
  red: "bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm shadow-rose-900/20",
  amber: "bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-900/20",
  green:
    "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-900/20",
};

const stripeToneClasses: Record<Tone, string> = {
  neutral: "border-l-slate-400",
  primary: "border-l-teal-600",
  red: "border-l-rose-500",
  amber: "border-l-amber-500",
  green: "border-l-emerald-500",
};

interface StatTileProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  /** Renders the value smaller, for text values such as "Synced". */
  compact?: boolean;
}

/** Single clinical counter. Values use tabular figures so columns line up. */
export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = "neutral",
  compact = false,
}: StatTileProps) {
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border border-slate-100 border-l-[5px] bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md sm:p-4 ${stripeToneClasses[tone]}`}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconToneClasses[tone]}`}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-600">{label}</p>
        <p
          className={`tnum mt-0.5 font-extrabold leading-tight ${compact ? "text-lg" : "text-2xl"} ${toneClasses[tone]}`}
        >
          {value}
        </p>
        {hint ? <p className="mt-0.5 text-[11px] font-medium text-slate-500">{hint}</p> : null}
      </div>
    </div>
  );
}
