// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  buildSpheraOpenResourceUrl,
  buildSpheraSessionUrl,
  isExamResource,
  isSpheraSupportedResource,
  resolveResourceExtension,
} from "./resourceSupport";

describe("resourceSupport", () => {
  it("detects supported extractable formats from URL, title, or MIME type", () => {
    expect(isSpheraSupportedResource({ title: "Cours Algèbre", fileUrl: "https://cdn.app/doc.pdf?t=1" })).toBe(true);
    expect(isSpheraSupportedResource({ title: "Notes", fileType: "application/pdf" })).toBe(true);
    expect(isSpheraSupportedResource({ title: "TD.docx" })).toBe(true);
    expect(isSpheraSupportedResource({ title: "Schema", fileUrl: "https://cdn.app/img.png" })).toBe(true);
    expect(isSpheraSupportedResource({ title: "Readme", fileType: "text/markdown" })).toBe(true);
  });

  it("rejects folders and non-extractable formats", () => {
    expect(isSpheraSupportedResource({ title: "Mon dossier", isFolder: true })).toBe(false);
    expect(isSpheraSupportedResource({ title: "Archive", fileUrl: "https://cdn.app/pack.zip" })).toBe(false);
    expect(isSpheraSupportedResource({ title: "Video", fileUrl: "https://cdn.app/cours.mp4" })).toBe(false);
    expect(isSpheraSupportedResource({ title: "Slides", fileUrl: "https://cdn.app/slides.pptx" })).toBe(false);
    expect(resolveResourceExtension({ title: "Cours L2", fileUrl: "https://s3/file.pdf?sig=abc" })).toBe(".pdf");
  });

  it("detects exam/annale resources cleanly", () => {
    expect(isExamResource({ type: "EXAMS" })).toBe(true);
    expect(isExamResource({ type: "exams" })).toBe(true);
    expect(isExamResource({ category: "annales" })).toBe(true);
    expect(isExamResource({ type: "COURSE_NOTES" })).toBe(false);
  });

  it("builds safe Sphera deep-link URLs for open-resource and existing sessions", () => {
    expect(
      buildSpheraOpenResourceUrl({
        resourceId: 42,
        intent: "workspace",
        title: "Cours Algèbre",
      }),
    ).toBe("/sphera/open-resource?resource_id=42&intent=workspace&title=Cours+Alg%C3%A8bre");

    expect(
      buildSpheraOpenResourceUrl({
        sphereFileId: 9,
        intent: "tool",
        tool: "fiche",
      }),
    ).toBe("/sphera/open-resource?sphere_file_id=9&intent=tool&tool=fiche");

    expect(buildSpheraSessionUrl("session", 15)).toBe("/sphera/sessions/15");
    expect(buildSpheraSessionUrl("annale", 22)).toBe("/sphera/annales/22");
  });
});
