import { describe, it, expect } from 'vitest'
import { generateFicheHtml, generateAnnaleHtml } from './printPdfGenerator'
import { sanitizeHref } from './urlSafety'

describe('printPdfGenerator XSS & script hardening', () => {
  it('escapes HTML/script payloads in generateFicheHtml and renders KaTeX without script tags', () => {
    const html = generateFicheHtml({
      fiche: {
        titre: '<script>alert("xss-title")</script>',
        resume: 'Formule cle : $x^2 + y^2 = r^2$ <img src=x onerror=alert(1)>',
        points_cles: [
          '<b>Notion</b><script>alert(2)</script>',
        ],
        definitions: [
          {
            terme: '<img src=x onerror=alert(3)> Terme',
            definition: '<script>alert(4)</script> explication',
          },
        ],
        formules: [
          {
            nom: '<svg onload=alert(4)>',
            formule: '$$\\frac{a}{b}$$',
            explication: '<script>fetch("https://evil.test")</script>',
          },
        ],
      },
      sourceName: '<script>alert("src")</script>',
    })

    expect(html).not.toMatch(/<script\b/i)
    expect(html).not.toContain('<img ')
    expect(html).not.toContain('<svg onload')
    expect(html).not.toContain('<b>Notion</b>')
    expect(html).toContain('&lt;script&gt;alert(&quot;xss-title&quot;)&lt;/script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).toContain('&lt;script&gt;alert(2)&lt;/script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(3)&gt;')
    expect(html).toContain('&lt;svg onload=alert(4)&gt;')
    expect(html).toContain('class="katex"')
  })

  it('escapes HTML/script payloads in generateAnnaleHtml questions without script tags', () => {
    const html = generateAnnaleHtml({
      annale: {
        titre: '<script>alert("annale")</script>',
        questions: [
          {
            numero: '<img src=x onerror=alert(5)>',
            points: 5,
            type: 'qcm<script>',
            enonce: 'Calculez $E = mc^2$ <script>alert(6)</script>',
            correction: '<img src=x onerror=alert(7)> **Bonne reponse**',
          },
        ],
      },
      sourceName: 'Examen<script>alert(8)</script>',
    })

    expect(html).not.toMatch(/<script\b/i)
    expect(html).toContain('&lt;script&gt;alert(&quot;annale&quot;)&lt;/script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(5)&gt;')
    expect(html).toContain('&lt;script&gt;alert(6)&lt;/script&gt;')
    expect(html).toContain('<strong>Bonne reponse</strong>')
  })
})

describe('sanitizeHref', () => {
  it('rejects dangerous URI schemes and protocol-relative URLs', () => {
    expect(sanitizeHref('javascript:alert(1)')).toBeNull()
    expect(sanitizeHref('JAVASCRIPT:void(0)')).toBeNull()
    expect(sanitizeHref('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(sanitizeHref('vbscript:msgbox(1)')).toBeNull()
    expect(sanitizeHref('//evil.com/phish')).toBeNull()
    expect(sanitizeHref('/\\evil.com')).toBeNull()
    expect(sanitizeHref('')).toBeNull()
    expect(sanitizeHref('   ')).toBeNull()
  })

  it('allows safe http(s), mailto, relative paths, and fragments', () => {
    expect(sanitizeHref('https://campussphere.app/path')).toBe('https://campussphere.app/path')
    expect(sanitizeHref('http://localhost:5174')).toBe('http://localhost:5174')
    expect(sanitizeHref('/relative/path')).toBe('/relative/path')
    expect(sanitizeHref('#anchor')).toBe('#anchor')
    expect(sanitizeHref('mailto:support@campussphere.app')).toBe('mailto:support@campussphere.app')
  })
})
