import { describe, expect, it } from 'vitest';
import { stripHtml, truncateExcerpt } from './normalize';

describe('normalize', () => {
  it('strips tags, scripts and named entities', () => {
    const raw =
      '<p>Hello &amp; welcome to &quot;React&quot; &#39;world&#39;!</p><script>alert(1)</script>';
    expect(stripHtml(raw)).toBe('Hello & welcome to "React" \'world\'!');
  });

  it('decodes numeric entities and keeps invalid code points empty', () => {
    expect(stripHtml('A&#32;B&#x21; &#99999999;')).toBe('A B!');
  });

  it('collapses whitespace', () => {
    expect(stripHtml('<p>one\n\n two\tthree</p>')).toBe('one two three');
  });

  it('truncates plain text to the requested length', () => {
    const text = truncateExcerpt(`<p>${'a'.repeat(700)}</p>`);
    expect(text.length).toBe(600);
    expect(text.endsWith('...')).toBe(true);
  });

  it('does not touch short plain text', () => {
    expect(truncateExcerpt('<p>short text</p>')).toBe('short text');
  });
});
