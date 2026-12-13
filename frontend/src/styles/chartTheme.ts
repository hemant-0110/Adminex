import type { CSSProperties } from "react";

export const CHART_COLORS = {
  primary: "var(--chart-primary)",
  secondary: "var(--chart-secondary)",
  tertiary: "var(--chart-tertiary)",
  neutral: "var(--chart-neutral)",
  success: "var(--status-success)",
  warning: "var(--status-warning)",
  danger: "var(--status-danger)",
  grid: "var(--chart-grid)",
  axis: "var(--chart-axis)",
} as const;

export const CHART_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  borderRadius: "8px",
  color: "var(--text-primary)",
  fontSize: "12px",
  boxShadow: "var(--shadow-md)",
};

export const CHART_AXIS_TICK = {
  fontSize: 11,
  fill: "var(--chart-axis)",
} as const;
