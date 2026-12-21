import { describe, it, expect, vi } from "vitest";
import { encodeHashId, decodeHashId, parseSlugId, classifySlugId, isHashId } from "../../src/lib/hashids.js";
import { logger } from "../../src/lib/logger.js";
import { resolveSphereId } from "../../src/lib/sphereLookup.js";

describe("8-character Hashids Engine (Backend)", () => {
  it("encodes integer IDs into exactly 8 characters", () => {
    const testIds = [1, 2, 42, 100, 9999, 123456];
    for (const id of testIds) {
      const hash = encodeHashId(id);
      expect(hash).toHaveLength(8);
      expect(isHashId(hash)).toBe(true);
    }
  });

  it("decodes 8-character hashes back to the original integer ID", () => {
    const testIds = [1, 5, 42, 389, 45892, 1000000];
    for (const id of testIds) {
      const hash = encodeHashId(id);
      const decoded = decodeHashId(hash);
      expect(decoded).toBe(id);
    }
  });

  it("safely rejects invalid or corrupted hashes", () => {
    expect(decodeHashId("")).toBeNull();
    expect(decodeHashId("abc")).toBeNull();
    expect(decodeHashId("12345678")).toBeNull(); // digits 0, 1, 8 not in unambiguous alphabet
    expect(decodeHashId("zzzzzzzz")).toBeNull(); // checksum mismatch
  });

  it("parses pure numeric IDs correctly for backward compatibility", () => {
    expect(parseSlugId(42)).toBe(42);
    expect(parseSlugId("42")).toBe(42);
    expect(parseSlugId("1")).toBe(1);
    expect(parseSlugId(["99"])).toBe(99);
  });

  it("parses slug with 8-character hash correctly", () => {
    const id = 123;
    const hash = encodeHashId(id);
    const slugWithHash = `algorithmique-avancee-et-structures-${hash}`;
    expect(parseSlugId(slugWithHash)).toBe(id);
  });

  it("resolves sphere IDs from slug with 8-character hash", async () => {
    const id = 77;
    const hash = encodeHashId(id);
    const slug = `genie-logiciel-${hash}`;
    const resolved = await resolveSphereId(slug);
    expect(resolved).toBe(id);
  });

  it("handles conversation hashids and slugs seamlessly", () => {
    const convId = 42;
    const hash = encodeHashId(convId);
    expect(hash).toHaveLength(8);
    expect(parseSlugId(hash)).toBe(convId);
    expect(parseSlugId(`conversation-${hash}`)).toBe(convId);
    expect(parseSlugId(convId)).toBe(convId);
    expect(parseSlugId(String(convId))).toBe(convId);
  });

  it("classifies hashids, slugged hashids, legacy numeric IDs, and legacy numeric slugs", () => {
    const hash = encodeHashId(42)!;
    expect(classifySlugId(hash)).toEqual({ id: 42, format: "hashid" });
    expect(classifySlugId(`my-course-${hash}`)).toEqual({ id: 42, format: "slug_hashid" });
    expect(classifySlugId("42")).toEqual({ id: 42, format: "legacy_numeric" });
    expect(classifySlugId(42)).toEqual({ id: 42, format: "legacy_numeric" });
    expect(classifySlugId("42-legacy-course")).toEqual({ id: 42, format: "legacy_slug_numeric" });
    expect(classifySlugId("")).toBeNull();
    expect(classifySlugId("non-numeric-slug")).toBeNull();
  });

  it("rejects legacy numeric IDs when strict mode is enabled while accepting valid hashids", () => {
    const hash = encodeHashId(42)!;
    expect(parseSlugId(hash, { strict: true, logLegacy: false })).toBe(42);
    expect(parseSlugId(`course-${hash}`, { strict: true, logLegacy: false })).toBe(42);
    expect(parseSlugId(42, { strict: true, logLegacy: false })).toBeNull();
    expect(parseSlugId("42", { strict: true, logLegacy: false })).toBeNull();
    expect(parseSlugId("42-legacy-course", { strict: true, logLegacy: false })).toBeNull();
  });

  it("logs deprecation and rejection warnings only for legacy numeric IDs", () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const hash = encodeHashId(77)!;

    expect(parseSlugId(hash, { strict: false, logLegacy: true, context: "test" })).toBe(77);
    expect(warnSpy).not.toHaveBeenCalled();

    expect(parseSlugId("77", { strict: false, logLegacy: true, context: "events" })).toBe(77);
    expect(warnSpy).toHaveBeenCalledWith("legacy_numeric_id_deprecated", {
      context: "events",
      format: "legacy_numeric",
    });

    warnSpy.mockClear();
    expect(parseSlugId("77-slug", { strict: true, logLegacy: true, context: "posts" })).toBeNull();
    expect(warnSpy).toHaveBeenCalledWith("legacy_numeric_id_rejected", {
      context: "posts",
      format: "legacy_slug_numeric",
    });

    warnSpy.mockRestore();
  });
});
