import type { ParseIssue } from '@rm/contracts';
import { isMap, parseDocument } from 'yaml';
import { z } from 'zod';

export interface FrontmatterFields {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  duration?: number;
  version: number;
  milestones: { day: number; title: string }[];
}

export interface FrontmatterResult {
  fields?: FrontmatterFields;
  issues: ParseIssue[];
  bodyStartIndex: number;
  keyLines: Record<string, number>;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidISODate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const dateString = z
  .string()
  .refine((value) => isValidISODate(value), { message: 'Expected a real YYYY-MM-DD date' });

const milestoneSchema = z.object({
  day: z.number().int().positive(),
  title: z.string().min(1),
});

const frontmatterSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a lowercase slug'),
  title: z.string().min(1),
  description: z.string().optional(),
  start_date: dateString,
  duration: z.number().int().positive().optional(),
  version: z.number().int().positive().optional(),
  milestones: z.array(milestoneSchema).optional(),
});

function issue(line: number, code: string, message: string): ParseIssue {
  return { line, severity: 'error', code, message };
}

function lineOfOffset(text: string, offset: number): number {
  let line = 0;
  for (let index = 0; index < offset && index < text.length; index += 1) {
    if (text[index] === '\n') line += 1;
  }
  return line;
}

export function parseFrontmatter(markdown: string): FrontmatterResult {
  const lines = markdown.split(/\r?\n/);
  const empty: FrontmatterResult = { issues: [], bodyStartIndex: 0, keyLines: {} };

  if (lines[0]?.trim() !== '---') {
    return {
      ...empty,
      issues: [
        issue(
          1,
          'MISSING_FRONTMATTER',
          'Roadmap frontmatter is required and must start on line 1.',
        ),
      ],
    };
  }

  let end = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index]?.trim() === '---') {
      end = index;
      break;
    }
  }

  if (end === -1) {
    return {
      ...empty,
      issues: [
        issue(1, 'MISSING_FRONTMATTER', 'Frontmatter is not closed with a second --- line.'),
      ],
    };
  }

  const yamlText = lines.slice(1, end).join('\n');
  const document = parseDocument(yamlText);

  if (document.errors.length > 0) {
    const first = document.errors[0];
    const yamlLine = first?.linePos?.[0]?.line ?? 1;
    return {
      ...empty,
      bodyStartIndex: end + 1,
      issues: [issue(yamlLine + 1, 'INVALID_FRONTMATTER', first?.message ?? 'Invalid YAML.')],
    };
  }

  const keyLines: Record<string, number> = {};
  if (isMap(document.contents)) {
    for (const pair of document.contents.items) {
      const key = pair.key;
      const rawKey =
        key !== null && typeof key === 'object' && 'value' in key ? String(key.value) : null;
      if (rawKey === null) continue;
      const offset = key && typeof key === 'object' && key.range ? key.range[0] : 0;
      keyLines[rawKey] = lineOfOffset(yamlText, offset) + 2;
    }
  }

  const parsed = frontmatterSchema.safeParse(document.toJS());
  if (!parsed.success) {
    const issues = parsed.error.issues.map((problem) => {
      const field = String(problem.path[0] ?? '');
      const line = keyLines[field] ?? 1;
      const code =
        problem.code === 'invalid_type' && problem.received === 'undefined'
          ? 'MISSING_FRONTMATTER_FIELD'
          : field === 'start_date'
            ? 'BAD_DATE'
            : field === 'id'
              ? 'INVALID_ROADMAP_ID'
              : field === 'milestones'
                ? 'INVALID_MILESTONES'
                : 'INVALID_FRONTMATTER_FIELD';
      return issue(line, code, `${field || 'frontmatter'}: ${problem.message}`);
    });
    return { ...empty, bodyStartIndex: end + 1, keyLines, issues };
  }

  const data = parsed.data;
  return {
    fields: {
      id: data.id,
      title: data.title,
      ...(data.description === undefined ? {} : { description: data.description }),
      startDate: data.start_date,
      ...(data.duration === undefined ? {} : { duration: data.duration }),
      version: data.version ?? 1,
      milestones: data.milestones ?? [],
    },
    issues: [],
    bodyStartIndex: end + 1,
    keyLines,
  };
}
