import { describe, it, expect } from "vitest";
import AdmZip from "adm-zip";
import {
  markUserTokensRevokedBefore,
  isTokenIssuedBeforeRevocation,
  revokeAccessJti,
  isAccessJtiRevoked,
  cacheRotatedRefreshPair,
  getRotatedRefreshPair,
} from "../../src/lib/sessionRevocation.js";
import {
  RESOURCE_MIME_TYPES,
  validateFileMagicBytes,
} from "../../src/middleware/upload.js";
import {
  extractText,
  ExtractionError,
  MAX_DOCX_XML_BYTES,
} from "../../src/services/extraction.js";
import { extractChapterText } from "../../src/services/ai/chapterExtractor.js";

describe("sessionRevocation (SEC-006)", () => {
  it("invalidates tokens issued before user revocation watermark while keeping newer tokens valid", async () => {
    const userId = 900_001;
    const watermark = 1_750_000_000;

    expect(await isTokenIssuedBeforeRevocation(userId, watermark - 100)).toBe(false);

    await markUserTokensRevokedBefore(userId, watermark);

    expect(await isTokenIssuedBeforeRevocation(userId, watermark - 1)).toBe(true);
    expect(await isTokenIssuedBeforeRevocation(userId, watermark)).toBe(false);
    expect(await isTokenIssuedBeforeRevocation(userId, watermark + 60)).toBe(false);
    expect(await isTokenIssuedBeforeRevocation(userId, Number.NaN)).toBe(true);
  });

  it("tracks revoked access token JTIs and rejects empty JTIs", async () => {
    const jti = "test-access-jti-p1-001";
    expect(await isAccessJtiRevoked(jti)).toBe(false);
    expect(await isAccessJtiRevoked("")).toBe(true);

    await revokeAccessJti(jti, 120);
    expect(await isAccessJtiRevoked(jti)).toBe(true);
    expect(await isAccessJtiRevoked("other-valid-jti")).toBe(false);
  });

  it("caches rotated refresh token pairs for concurrent-tab grace replay", async () => {
    const oldJti = "test-refresh-jti-p1-001";
    const pair = { access: "new-access-jwt", refresh: "new-refresh-jwt" };

    expect(await getRotatedRefreshPair(oldJti)).toBeNull();
    await cacheRotatedRefreshPair(oldJti, pair);
    expect(await getRotatedRefreshPair(oldJti)).toEqual(pair);
    expect(await getRotatedRefreshPair("")).toBeNull();
  });
});

describe("upload MIME & magic-byte validation (SEC-008)", () => {
  it("excludes scriptable MIME types from RESOURCE_MIME_TYPES", () => {
    expect(RESOURCE_MIME_TYPES).not.toContain("application/javascript");
    expect(RESOURCE_MIME_TYPES).not.toContain("text/xml");
    expect(RESOURCE_MIME_TYPES).not.toContain("application/xml");
    expect(RESOURCE_MIME_TYPES).not.toContain("application/x-fictionbook+xml");
  });

  it("accepts valid magic bytes for JPEG, PNG, GIF, WEBP, PDF, and ZIP/DOCX", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const gif = Buffer.from("GIF89a\x01\x00", "ascii");
    const webp = Buffer.from("RIFF\x24\x00\x00\x00WEBP", "ascii");
    const pdf = Buffer.from("%PDF-1.7\n1 0 obj", "ascii");
    const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);

    expect(validateFileMagicBytes(jpeg, "image/jpeg", "photo.jpg")).toBeNull();
    expect(validateFileMagicBytes(png, "image/png", "diagram.png")).toBeNull();
    expect(validateFileMagicBytes(gif, "image/gif", "anim.gif")).toBeNull();
    expect(validateFileMagicBytes(webp, "image/webp", "banner.webp")).toBeNull();
    expect(validateFileMagicBytes(pdf, "application/pdf", "cours.pdf")).toBeNull();
    expect(
      validateFileMagicBytes(
        zip,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "notes.docx",
      ),
    ).toBeNull();
  });

  it("rejects spoofed HTML/script payloads and dangerous extensions", () => {
    const htmlPayload = Buffer.from("<html><script>alert(1)</script></html>", "utf8");

    expect(validateFileMagicBytes(htmlPayload, "image/jpeg", "avatar.jpg")).not.toBeNull();
    expect(validateFileMagicBytes(htmlPayload, "image/png", "avatar.png")).not.toBeNull();
    expect(validateFileMagicBytes(htmlPayload, "application/pdf", "fake.pdf")).not.toBeNull();
    expect(validateFileMagicBytes(htmlPayload, "application/zip", "fake.docx")).not.toBeNull();

    expect(validateFileMagicBytes(htmlPayload, "text/plain", "evil.html")).not.toBeNull();
    expect(validateFileMagicBytes(htmlPayload, "image/svg+xml", "icon.svg")).not.toBeNull();
    expect(validateFileMagicBytes(htmlPayload, "text/plain", "script.js")).not.toBeNull();
    expect(validateFileMagicBytes(htmlPayload, "application/octet-stream", "run.exe")).not.toBeNull();
  });
});

describe("DOCX extraction zip-bomb guard (BE-004)", () => {
  it("extracts paragraphs from a valid DOCX buffer", async () => {
    const zip = new AdmZip();
    zip.addFile(
      "word/document.xml",
      Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><w:document><w:body><w:p><w:r><w:t>Premier principe de la thermodynamique.</w:t></w:r></w:p></w:body></w:document>`,
        "utf8",
      ),
    );

    const text = await extractText(zip.toBuffer(), "cours.docx");
    expect(text).toContain("Premier principe de la thermodynamique.");
  });

  it("rejects corrupt DOCX buffers cleanly with ExtractionError", async () => {
    await expect(
      extractText(Buffer.from("not a real zip file", "utf8"), "broken.docx"),
    ).rejects.toThrow(ExtractionError);
  });

  it("rejects oversized uncompressed word/document.xml zip bombs", async () => {
    const zip = new AdmZip();
    const oversizedPayload = Buffer.alloc(MAX_DOCX_XML_BYTES + 1024, "a");
    zip.addFile("word/document.xml", oversizedPayload);

    await expect(extractText(zip.toBuffer(), "bomb.docx")).rejects.toThrow(ExtractionError);
  });
});

describe("extractChapterText (BE-007)", () => {
  const sampleCourse = [
    "Sommaire",
    "Chapitre 1 : Cinématique ........ 3",
    "Chapitre 2 : Thermodynamique ........ 14",
    "Chapitre 3 : Électromagnétisme ........ 28",
    "",
    "Chapitre 1 : Cinématique",
    "La cinématique étudie le mouvement des corps indépendamment des causes qui le produisent. On définit la position, la vitesse et l'accélération dans un référentiel donné afin d'analyser la trajectoire.",
    "",
    "Chapitre 2 : Thermodynamique",
    "Le premier principe affirme la conservation de l'énergie totale d'un système isolé : ΔU = W + Q. La chaleur et le travail sont deux formes de transfert d'énergie entre le système et le milieu extérieur.",
    "Le second principe introduit l'entropie S qui ne peut qu'augmenter pour un système isolé lors d'une transformation irréversible.",
    "",
    "Chapitre 3 : Électromagnétisme",
    "Les équations de Maxwell unifient l'électricité et le magnétisme en décrivant la propagation des ondes électromagnétiques dans le vide.",
  ].join("\n");

  it("skips TOC entries and extracts only the matching chapter body", () => {
    const result = extractChapterText(sampleCourse, "Chapitre 2 : Thermodynamique");
    expect(result).toContain("Le premier principe affirme la conservation de l'énergie");
    expect(result).toContain("entropie S");
    expect(result).not.toContain("Les équations de Maxwell");
    expect(result).not.toContain("La cinématique étudie");
  });

  it("falls back to full document text with a target-chapter prefix when heading is absent", () => {
    const result = extractChapterText(sampleCourse, "Chapitre 9 : Relativité générale");
    expect(result).toContain("[CHAPITRE CIBLE : Chapitre 9 : Relativité générale]");
    expect(result).toContain("Les équations de Maxwell");
    expect(result.length).toBeGreaterThan(200);
  });
});
