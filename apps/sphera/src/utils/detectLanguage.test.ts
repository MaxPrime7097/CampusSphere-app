import { describe, expect, it } from 'vitest'
import { isTextEnglish } from './detectLanguage'

describe('detectLanguage (isTextEnglish)', () => {
  it('detects French course extracts accurately even when borrowing technical English terms', () => {
    expect(
      isTextEnglish(
        "Dans ce chapitre sur les bases de données, les requêtes SQL permettent d'interroger la table et les index.",
      ),
    ).toBe(false)
    expect(isTextEnglish("L'algorithme de tri fusion divise le tableau en deux.")).toBe(false)
  })

  it('detects English academic extracts', () => {
    expect(
      isTextEnglish(
        'In this chapter, the theorem proves that the limit of this sequence is finite and bounded by a constant.',
      ),
    ).toBe(true)
  })

  it('handles empty or ambiguous inputs safely by returning false', () => {
    expect(isTextEnglish('')).toBe(false)
    expect(isTextEnglish('OK 42')).toBe(false)
  })
})
