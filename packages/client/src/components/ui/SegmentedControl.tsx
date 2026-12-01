interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Optional counter shown after the label, e.g. "High risk (4)". */
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  className?: string;
}

/**
 * Filter chips implemented as pressed buttons rather than ARIA tabs, because
 * they filter a list in place instead of swapping panels.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  return (
    <fieldset
      aria-label={label}
      className={`no-scrollbar m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0 ${className ?? ""}`}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-control shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-all active:scale-[0.98] ${
              selected
                ? "border-transparent bg-gradient-to-r from-[#0d7a73] to-[#095751] text-white shadow-sm shadow-teal-900/15"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {option.label}
            {typeof option.count === "number" ? (
              <span
                className={`tnum rounded-md px-1.5 py-0.5 text-[10px] ${
                  selected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </fieldset>
  );
}
