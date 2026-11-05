import { describe, expect, it } from "vitest";
import { gridStyle, gridTemplate, isLayoutCount, layoutForCount } from "./layout";

describe("gridTemplate", () => {
  it("has a template for every layout count", () => {
    for (const count of [1, 2, 3, 4, 5, 6] as const) {
      expect(gridTemplate(count).gridTemplateColumns).toBeTruthy();
      expect(gridTemplate(count).gridTemplateRows).toBeTruthy();
    }
  });

  it("places five panes as three above two", () => {
    const bottomLeft = gridStyle(5, 3);
    const bottomRight = gridStyle(5, 4);
    expect(bottomLeft.gridRow).toBe("2");
    expect(bottomRight.gridRow).toBe("2");
    expect(gridStyle(5, 0).gridRow).toBeUndefined();
  });

  it("spans the first pane across both rows in layout three", () => {
    expect(gridStyle(3, 0).gridRow).toBe("1 / span 2");
  });

  it("rejects a pane outside the layout", () => {
    expect(() => gridStyle(4, 4)).toThrow(RangeError);
    expect(() => gridStyle(2, -1)).toThrow(RangeError);
  });
});

describe("layout helpers", () => {
  it("recognizes only one through six", () => {
    expect(isLayoutCount(6)).toBe(true);
    expect(isLayoutCount(0)).toBe(false);
    expect(isLayoutCount(7)).toBe(false);
    expect(isLayoutCount(2.5)).toBe(false);
  });

  it("clamps arbitrary counts into range", () => {
    expect(layoutForCount(0)).toBe(1);
    expect(layoutForCount(9)).toBe(6);
    expect(layoutForCount(3)).toBe(3);
  });
});
