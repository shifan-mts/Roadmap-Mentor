import { describe, expect, it } from 'vitest';
import { isAllowedExternalUrl } from './security';

describe('security url allowlist', () => {
  it('allows https', () => expect(isAllowedExternalUrl('https://example.com')).toBe(true));
  it('denies http', () => expect(isAllowedExternalUrl('http://example.com')).toBe(false));
  it('denies javascript', () => expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false));
  it('denies invalid', () => expect(isAllowedExternalUrl('not a url')).toBe(false));
});
