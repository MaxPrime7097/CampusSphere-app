import { describe, expect, it } from "vitest";

import { normalizeResourceType } from "./resourceTypes";

describe("normalizeResourceType", () => {
  it("maps legacy aliases to canonical values", () => {
    expect(normalizeResourceType("summary")).toBe("course_notes");
    expect(normalizeResourceType("slides")).toBe("project");
    expect(normalizeResourceType("notes")).toBe("course_notes");
    expect(normalizeResourceType("resumes")).toBe("course_notes");
  });

  it("preserves canonical values", () => {
    expect(normalizeResourceType("course_notes")).toBe("course_notes");
    expect(normalizeResourceType("td_tp")).toBe("td_tp");
    expect(normalizeResourceType("exams")).toBe("exams");
    expect(normalizeResourceType("project")).toBe("project");
    expect(normalizeResourceType("book")).toBe("book");
    expect(normalizeResourceType("other")).toBe("other");
  });
});
