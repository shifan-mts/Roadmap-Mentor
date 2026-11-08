import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseRoadmap, roadmapParser } from './index';

function fixture(name: string): string {
  return readFileSync(resolve(process.cwd(), '../../fixtures/roadmaps', name), 'utf8');
}

function codes(markdown: string): string[] {
  return parseRoadmap(markdown).issues.map((item) => item.code);
}

const HEADER =
  '---\nid: sample\ntitle: Sample\nstart_date: 2026-11-09\nduration: 1\nversion: 1\n---\n';

function roadmap(body: string): string {
  return `${HEADER}${body}`;
}

describe('parseRoadmap - valid fixtures', () => {
  it('parses valid-small with no issues', () => {
    const result = parseRoadmap(fixture('valid-small.md'));

    expect(result.issues).toEqual([]);
    expect(result.roadmap).toBeDefined();
  });

  it('parses valid-30day with no issues', () => {
    const result = parseRoadmap(fixture('valid-30day.md'));

    expect(result.issues).toEqual([]);
    expect(result.roadmap?.days).toHaveLength(30);
    expect(result.roadmap?.days.flatMap((day) => day.tasks)).toHaveLength(30);
  });

  it('builds the roadmap meta', () => {
    const meta = parseRoadmap(fixture('valid-small.md')).roadmap?.meta;

    expect(meta).toEqual({
      id: 'small-roadmap',
      title: 'Small Test Roadmap',
      description: 'A tiny three-day roadmap used for tests and demos.',
      startDate: '2026-11-09',
      durationDays: 3,
      version: 1,
      milestones: [{ day: 2, title: 'First working page' }],
    });
  });

  it('collects tasks with order, estimate, type and outcome', () => {
    const day = parseRoadmap(fixture('valid-small.md')).roadmap?.days[0];

    expect(day?.tasks).toEqual([
      {
        key: 'D01-T01',
        dayNumber: 1,
        order: 1,
        title: 'Install the toolchain',
        estimateMin: 30,
        type: 'practical',
        outcome: 'A working local setup',
      },
      {
        key: 'D01-T02',
        dayNumber: 1,
        order: 2,
        title: 'Read the language basics',
        estimateMin: 60,
        type: 'learning',
      },
      {
        key: 'D01-T03',
        dayNumber: 1,
        order: 3,
        title: 'Write a first script',
        estimateMin: 45,
        type: 'practical',
      },
    ]);
  });

  it('collects objectives, resources and completion criteria', () => {
    const day = parseRoadmap(fixture('valid-small.md')).roadmap?.days[0];

    expect(day?.objectives).toBe('Set up the environment and learn the basics.');
    expect(day?.resources).toEqual(['https://developer.mozilla.org/']);
    expect(day?.completionCriteria).toBe('A script runs locally without errors.');
  });

  it('is exposed through the RoadmapParser interface', () => {
    expect(roadmapParser.parse(fixture('valid-small.md')).roadmap).toBeDefined();
  });
});

describe('parseRoadmap - day headings', () => {
  it.each([
    ['## Day 1 - Start', 'D1-T01'],
    ['## Day 1 – Start', 'D1-T01'],
    ['## Day 1: Start', 'D1-T01'],
  ])('accepts heading %j', (heading, key) => {
    const body = `${heading}\n\n### Tasks\n- [ ] \`${key}\` Do the thing\n`;
    const result = parseRoadmap(roadmap(body));

    expect(result.issues).toEqual([]);
    expect(result.roadmap?.days[0]?.title).toBe('Start');
  });

  it('defaults the type to other and the duration to the day count', () => {
    const body = '## Day 01 - One\n\n### Tasks\n- [ ] `D01-T01` No metadata\n';
    const result = parseRoadmap(
      '---\nid: sample\ntitle: Sample\nstart_date: 2026-11-09\n---\n'.concat(body),
    );

    expect(result.roadmap?.meta.durationDays).toBe(1);
    expect(result.roadmap?.days[0]?.tasks[0]?.type).toBe('other');
  });
});

describe('parseRoadmap - warnings', () => {
  it('warns on checked boxes but keeps the task', () => {
    const body = '## Day 01 - One\n\n### Tasks\n- [x] `D01-T01` Already checked\n';
    const result = parseRoadmap(roadmap(body));

    expect(result.issues).toEqual([
      expect.objectContaining({ code: 'CHECKED_BOX', severity: 'warning' }),
    ]);
    expect(result.roadmap?.days[0]?.tasks).toHaveLength(1);
  });

  it('warns on unknown section headings', () => {
    const body = '## Day 01 - One\n\n### Notes\nsome notes\n';
    const result = parseRoadmap(roadmap(body));

    expect(result.issues).toEqual([
      expect.objectContaining({ code: 'UNKNOWN_HEADING', severity: 'warning', line: 10 }),
    ]);
    expect(result.roadmap).toBeDefined();
  });

  it('warns on gaps in day numbers', () => {
    const body =
      '## Day 01 - One\n\n### Tasks\n- [ ] `D01-T01` A\n\n## Day 03 - Three\n\n### Tasks\n- [ ] `D03-T01` B\n';
    const result = parseRoadmap(
      '---\nid: sample\ntitle: Sample\nstart_date: 2026-11-09\nduration: 3\n---\n'.concat(body),
    );

    expect(result.issues).toEqual([
      expect.objectContaining({
        code: 'GAP_IN_DAYS',
        severity: 'warning',
        message: expect.stringContaining('Day 2'),
      }),
    ]);
  });

  it('warns when duration disagrees with the last day', () => {
    const body = '## Day 01 - One\n\n### Tasks\n- [ ] `D01-T01` A\n';
    const result = parseRoadmap(
      '---\nid: sample\ntitle: Sample\nstart_date: 2026-11-09\nduration: 5\n---\n'.concat(body),
    );

    expect(result.issues).toEqual([
      expect.objectContaining({ code: 'DURATION_MISMATCH', severity: 'warning' }),
    ]);
  });
});

describe('parseRoadmap - invalid fixtures', () => {
  it.each([
    ['invalid-missing-key.md', 'MISSING_TASK_KEY', 14],
    ['invalid-duplicate-key.md', 'DUPLICATE_TASK_KEY', 16],
    ['invalid-key-day-mismatch.md', 'TASK_KEY_DAY_MISMATCH', 14],
    ['invalid-bad-estimate.md', 'BAD_ESTIMATE', 15],
    ['invalid-bad-type.md', 'BAD_TYPE', 16],
    ['invalid-missing-frontmatter-field.md', 'MISSING_FRONTMATTER_FIELD', 1],
    ['invalid-bad-date.md', 'BAD_DATE', 4],
    ['invalid-duplicate-day.md', 'DUPLICATE_DAY', 17],
    ['invalid-malformed-key.md', 'MALFORMED_TASK_KEY', 14],
    ['invalid-task-outside-day.md', 'TASK_OUTSIDE_DAY', 12],
  ])('%s reports %s at line %i', (name, code, line) => {
    const result = parseRoadmap(fixture(name));

    expect(result.roadmap).toBeUndefined();
    expect(result.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ code, line, severity: 'error' })]),
    );
  });
});

describe('parseRoadmap - blocking errors', () => {
  it('does not return a roadmap when there is any error', () => {
    const result = parseRoadmap(fixture('invalid-bad-type.md'));

    expect(codes(fixture('invalid-bad-type.md'))).toContain('BAD_TYPE');
    expect(result.roadmap).toBeUndefined();
  });

  it('reports a missing task key', () => {
    expect(
      codes(
        '---\nid: s\ntitle: S\nstart_date: 2026-11-09\n---\n## Day 01 - A\n\n### Tasks\n- [ ] no key\n',
      ),
    ).toContain('MISSING_TASK_KEY');
  });
});
