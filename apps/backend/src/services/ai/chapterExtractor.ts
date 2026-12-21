/**
 * Extracts a target chapter's text from a full extracted course document.
 *
 * Prevents passing a bare chapter title string (which fails MIN_SOURCE_CHARS or
 * loses course context) when generating chapter-scoped Sphera artefacts.
 */

const MAX_CHAPTER_CHARS = 30_000;
const MIN_ISOLATED_CHAPTER_CHARS = 120;
const MIN_BODY_BEFORE_NEXT_HEADING = 250;

const MAJOR_HEADING_RE =
  /^(?:#{1,4}\s+\S|(?:chapitre|chapter|partie|part|module|section|th[eè]me|unit[eé]?)\s+[\divxlcdm]+(?:\b|[\s:.\-–—])|(?:[IVXLC]+|\d+)(?:\.\d+)*\s*[.):\-–—]\s+[A-ZÀ-ÖØ-Þ0-9])/i;

const TOC_LINE_RE = /(?:\.{3,}|\s{4,})\s*\d+\s*$/;

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function markdownHeadingLevel(line: string): number {
  const m = line.trim().match(/^(#{1,6})\s+/);
  return m ? m[1].length : 0;
}

function isNextBoundaryHeading(line: string, startMdLevel: number): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 180) return false;
  if (TOC_LINE_RE.test(trimmed)) return false;

  if (startMdLevel > 0) {
    const level = markdownHeadingLevel(trimmed);
    if (level > 0 && level <= startMdLevel) return true;
  }

  return MAJOR_HEADING_RE.test(trimmed);
}

/**
 * Locate the section matching `targetChapter` inside `extractedText` and slice
 * up to the next major heading (capped at 30,000 chars). Falls back to prefixing
 * the target chapter instruction onto the document text when no heading matches.
 */
export function extractChapterText(extractedText: string, targetChapter: string): string {
  const cleanText = extractedText.trim();
  const cleanTarget = targetChapter.trim();
  if (!cleanTarget) return cleanText;
  if (!cleanText) return "";

  const lines = cleanText.split(/\r?\n/);
  const normTarget = normalizeForMatch(cleanTarget);

  // Also allow matching the title after a prefix separator like "Chapitre 2 : Thermodynamique".
  const separatorMatch = cleanTarget.match(/^[^:\-–—]{1,40}[:\-–—]\s*(.+)$/);
  const normSuffix = separatorMatch ? normalizeForMatch(separatorMatch[1]) : "";

  const candidates: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.length > 220) continue;
    const normLine = normalizeForMatch(rawLine);
    if (!normLine) continue;

    if (
      normLine === normTarget ||
      normLine.includes(normTarget) ||
      (normSuffix.length >= 4 && normLine.includes(normSuffix))
    ) {
      candidates.push(i);
    }
  }

  // Prefer the first non-TOC candidate; if all look like TOC entries, try the last match.
  let startIdx = -1;
  for (const idx of candidates) {
    if (!TOC_LINE_RE.test(lines[idx].trim())) {
      startIdx = idx;
      break;
    }
  }
  if (startIdx === -1 && candidates.length > 0) {
    startIdx = candidates[candidates.length - 1];
  }

  if (startIdx >= 0) {
    const startMdLevel = markdownHeadingLevel(lines[startIdx]);
    const collected: string[] = [lines[startIdx]];
    let charCount = lines[startIdx].length;

    for (let i = startIdx + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (charCount >= MIN_BODY_BEFORE_NEXT_HEADING && isNextBoundaryHeading(line, startMdLevel)) {
        break;
      }
      if (charCount + line.length + 1 > MAX_CHAPTER_CHARS) {
        const remaining = MAX_CHAPTER_CHARS - charCount;
        if (remaining > 0) collected.push(line.slice(0, remaining));
        break;
      }
      collected.push(line);
      charCount += line.length + 1;
    }

    const slice = collected.join("\n").trim();
    if (slice.length >= MIN_ISOLATED_CHAPTER_CHARS) {
      return slice;
    }
  }

  // Fallback: always preserve real source text rather than sending a bare chapter title.
  return `[CHAPITRE CIBLE : ${cleanTarget}]\n\n${cleanText.slice(0, MAX_CHAPTER_CHARS)}`;
}
