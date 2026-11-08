import { describe, expect, it } from 'vitest';

import { isValidISODate, parseFrontmatter } from './frontmatter';

describe('isValidISODate', () => {
  it.each(['2026-11-09', '2024-02-29', '2026-01-01', '2026-12-31'])('accepts %s', (value) => {
    expect(isValidISODate(value)).toBe(true);
  });

  it.each(['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-1-1', 'not-a-date'])(
    'rejects %s',
    (value) => {
      expect(isValidISODate(value)).toBe(false);
    },
  );
});

describe('parseFrontmatter', () => {
  it('requires the opening delimiter', () => {
    const result = parseFrontmatter('# No frontmatter\n');

    expect(result.fields).toBeUndefined();
    expect(result.issues).toEqual([
      expect.objectContaining({ line: 1, code: 'MISSING_FRONTMATTER', severity: 'error' }),
    ]);
  });

  it('requires the closing delimiter', () => {
    const result = parseFrontmatter('---\nid: sample\n');

    expect(result.fields).toBeUndefined();
    expect(result.issues[0]?.code).toBe('MISSING_FRONTMATTER');
  });

  it('reports invalid yaml', () => {
    const result = parseFrontmatter('---\nid: [unclosed\n---\n');

    expect(result.fields).toBeUndefined();
    expect(result.issues[0]?.code).toBe('INVALID_FRONTMATTER');
  });

  it('parses the required fields and defaults version', () => {
    const result = parseFrontmatter(
      '---\nid: sample\ntitle: Sample\nstart_date: 2026-11-09\n---\nbody\n',
    );

    expect(result.issues).toEqual([]);
    expect(result.fields).toEqual({
      id: 'sample',
      title: 'Sample',
      startDate: '2026-11-09',
      version: 1,
      milestones: [],
    });
    expect(result.bodyStartIndex).toBe(5);
  });

  it('keeps optional fields', () => {
    const result = parseFrontmatter(
      [
        '---',
        'id: sample',
        'title: Sample',
        'description: A sample',
        'start_date: 2026-11-09',
        'duration: 3',
        'version: 2',
        'milestones:',
        '  - day: 2',
        '    title: Midpoint',
        '---',
        '',
      ].join('\n'),
    );

    expect(result.issues).toEqual([]);
    expect(result.fields?.description).toBe('A sample');
    expect(result.fields?.duration).toBe(3);
    expect(result.fields?.version).toBe(2);
    expect(result.fields?.milestones).toEqual([{ day: 2, title: 'Midpoint' }]);
  });

  it('maps a bad date to its line', () => {
    const result = parseFrontmatter(
      '---\nid: sample\ntitle: Sample\nstart_date: 2026-02-30\n---\n',
    );

    expect(result.issues).toEqual([
      expect.objectContaining({ line: 4, code: 'BAD_DATE', severity: 'error' }),
    ]);
  });

  it('reports a missing required field', () => {
    const result = parseFrontmatter('---\nid: sample\nstart_date: 2026-11-09\n---\n');

    expect(result.fields).toBeUndefined();
    expect(result.issues.some((item) => item.code === 'MISSING_FRONTMATTER_FIELD')).toBe(true);
  });

  it('rejects an invalid roadmap id slug', () => {
    const result = parseFrontmatter(
      '---\nid: Not A Slug\ntitle: Sample\nstart_date: 2026-11-09\n---\n',
    );

    expect(result.issues.some((item) => item.code === 'INVALID_ROADMAP_ID')).toBe(true);
  });
});
