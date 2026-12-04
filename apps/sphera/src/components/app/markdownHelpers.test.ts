import { describe, expect, it } from 'vitest'
import { escapeHtml, isTableSeparator, renderKatexHtml, splitTableRow } from './markdownHelpers'

describe('markdownHelpers', () => {
  it('escapes HTML special characters safely', () => {
    expect(escapeHtml(`<script>alert("x&'y")</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&amp;&#039;y&quot;)&lt;/script&gt;',
    )
  })

  it('renders valid inline and display KaTeX markup and hits the memoization cache', () => {
    const inline = renderKatexHtml(' x^2 + y^2 = r^2 ', false)
    const cachedInline = renderKatexHtml('x^2 + y^2 = r^2', false)
    const display = renderKatexHtml('\\frac{a}{b}', true)

    expect(inline).toContain('class="katex"')
    expect(cachedInline).toBe(inline)
    expect(display).toContain('class="katex-display"')
  })

  it('blocks dangerous LaTeX link/HTML extensions when trust is false', () => {
    const hrefPayload = renderKatexHtml('\\href{javascript:alert(1)}{click}', false)
    expect(hrefPayload).not.toContain('href="javascript:')

    const rawTagPayload = renderKatexHtml('<img src=x onerror=alert(1)>', false)
    expect(rawTagPayload).not.toContain('<img')
  })

  it('splits markdown table rows and recognizes separator lines accurately', () => {
    expect(splitTableRow('| Notion | Définition | Exemple |')).toEqual([
      'Notion',
      'Définition',
      'Exemple',
    ])
    expect(isTableSeparator('| --- | :--- | ---: |')).toBe(true)
    expect(isTableSeparator('| :---: | :---: |')).toBe(true)
    expect(isTableSeparator('| a | b |')).toBe(false)
    expect(isTableSeparator('')).toBe(false)
  })
})
