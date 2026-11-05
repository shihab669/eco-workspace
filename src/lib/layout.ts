import type { CSSProperties } from "react";

export type LayoutCount = 1 | 2 | 3 | 4 | 5 | 6;

const templates: Record<LayoutCount, { columns: string; rows: string }> = {
  1: { columns: "minmax(0, 1fr)", rows: "minmax(0, 1fr)" },
  2: { columns: "repeat(2, minmax(0, 1fr))", rows: "minmax(0, 1fr)" },
  3: { columns: "minmax(0, 2fr) minmax(0, 1fr)", rows: "repeat(2, minmax(0, 1fr))" },
  4: { columns: "repeat(2, minmax(0, 1fr))", rows: "repeat(2, minmax(0, 1fr))" },
  5: { columns: "repeat(6, minmax(0, 1fr))", rows: "repeat(2, minmax(0, 1fr))" },
  6: { columns: "repeat(3, minmax(0, 1fr))", rows: "repeat(2, minmax(0, 1fr))" },
};

const areaOverrides: Partial<Record<LayoutCount, CSSProperties[]>> = {
  3: [{ gridColumn: "1", gridRow: "1 / span 2" }],
  5: [
    { gridColumn: "1 / span 2" },
    { gridColumn: "3 / span 2" },
    { gridColumn: "5 / span 2" },
    { gridColumn: "1 / span 3", gridRow: "2" },
    { gridColumn: "4 / span 3", gridRow: "2" },
  ],
};

export function isLayoutCount(value: number): value is LayoutCount {
  return Number.isInteger(value) && value >= 1 && value <= 6;
}

export function gridTemplate(count: LayoutCount): CSSProperties {
  const template = templates[count];
  if (!template) throw new RangeError(`unknown layout ${count}`);
  return {
    gridTemplateColumns: template.columns,
    gridTemplateRows: template.rows,
  };
}

export function gridStyle(count: LayoutCount, index: number): CSSProperties {
  if (!isLayoutCount(count)) throw new RangeError(`unknown layout ${count}`);
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new RangeError(`pane ${index} outside layout ${count}`);
  }
  return areaOverrides[count]?.[index] ?? {};
}

export function layoutForCount(count: number): LayoutCount {
  const clamped = Math.min(6, Math.max(1, Math.trunc(count)));
  return clamped as LayoutCount;
}
