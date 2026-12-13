interface BrandMarkProps {
  collapsed?: boolean;
  onDarkSurface?: boolean;
}

export function BrandMark({ collapsed = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[#151821] shadow-[var(--shadow-sm)]">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M16 5.5L25.5 11V21L16 26.5L6.5 21V11L16 5.5Z"
            stroke="#818CF8"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M16 11.2L20.8 14V19.4L16 22.2L11.2 19.4V14L16 11.2Z" fill="#6366F1" />
        </svg>
      </div>
      {!collapsed ? (
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Adminex
          </div>
          <div className="text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
            Control Center
          </div>
        </div>
      ) : null}
    </div>
  );
}
