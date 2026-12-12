interface BrandMarkProps {
  collapsed?: boolean;
  onDarkSurface?: boolean;
}

export function BrandMark({ collapsed = false, onDarkSurface = true }: BrandMarkProps) {
  const titleColor = onDarkSurface ? "text-white" : "text-slate-900 dark:text-white";
  const subtitleColor = onDarkSurface
    ? "text-slate-400"
    : "text-slate-500 dark:text-slate-400";

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#1e3a5f] bg-[#071124] shadow-xs">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M16 5.5L25.5 11V21L16 26.5L6.5 21V11L16 5.5Z"
            stroke="#3B82F6"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M16 11.2L20.8 14V19.4L16 22.2L11.2 19.4V14L16 11.2Z" fill="#2563EB" />
        </svg>
      </div>
      {!collapsed ? (
        <div className="min-w-0 leading-tight">
          <div className={`text-sm font-semibold tracking-tight ${titleColor}`}>Adminex</div>
          <div className={`text-[10px] font-medium tracking-wider uppercase ${subtitleColor}`}>
            Control Center
          </div>
        </div>
      ) : null}
    </div>
  );
}
