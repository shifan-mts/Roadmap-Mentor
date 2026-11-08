import type {
  DayDef,
  ParseIssue,
  ParsedRoadmap,
  RoadmapMeta,
  RoadmapParser,
  TaskDef,
  TaskType,
} from '@rm/contracts';

import { parseEstimateMinutes } from './estimate';
import { parseFrontmatter } from './frontmatter';

const DAY_HEADING = /^##\s+Day\s+(\d{1,3})\s*[-–:]\s*(.+?)\s*$/i;
const SECTION_HEADING = /^###\s+(.+?)\s*$/;
const TASK_LINE = /^-\s+\[([ xX])\]\s+(.*)$/;
const KEY_AND_TITLE = /^`([^`]*)`\s*(.*)$/;
const TASK_KEY = /^D(\d{1,3})-T(\d{1,3})$/;
const META_LINE = /^\s+[-*]\s+(Estimate|Type|Outcome)\s*:\s*(.*)$/i;
const BULLET_LINE = /^\s*[-*]\s+(.*)$/;

const TASK_TYPES: readonly TaskType[] = ['learning', 'practical', 'revision', 'project', 'other'];

type Section = 'objectives' | 'tasks' | 'resources' | 'completion' | 'unknown';

interface WorkingDay {
  number: number;
  title: string;
  line: number;
  objectives: string[];
  resources: string[];
  completion: string[];
  tasks: TaskDef[];
}

function makeIssue(
  line: number,
  severity: ParseIssue['severity'],
  code: string,
  message: string,
): ParseIssue {
  return { line, severity, code, message };
}

function sectionOf(heading: string): Section | null {
  switch (heading.trim().toLowerCase()) {
    case 'objectives':
      return 'objectives';
    case 'tasks':
      return 'tasks';
    case 'resources':
      return 'resources';
    case 'completion criteria':
      return 'completion';
    default:
      return null;
  }
}

function toDayDef(day: WorkingDay): DayDef {
  const objectives = day.objectives.join('\n').trim();
  const completion = day.completion.join('\n').trim();
  return {
    number: day.number,
    title: day.title,
    ...(objectives ? { objectives } : {}),
    resources: day.resources,
    ...(completion ? { completionCriteria: completion } : {}),
    tasks: day.tasks,
  };
}

export function parseRoadmap(markdown: string): {
  roadmap?: ParsedRoadmap;
  issues: ParseIssue[];
} {
  const issues: ParseIssue[] = [];
  const frontmatter = parseFrontmatter(markdown);
  issues.push(...frontmatter.issues);

  const lines = markdown.split(/\r?\n/);
  const days: DayDef[] = [];
  const dayNumbers = new Map<number, number>();
  const taskKeys = new Set<string>();

  let current: WorkingDay | undefined;
  let section: Section | undefined;
  let currentTask: TaskDef | undefined;

  const finishDay = (): void => {
    if (!current) return;
    days.push(toDayDef(current));
    current = undefined;
  };

  for (let index = frontmatter.bodyStartIndex; index < lines.length; index += 1) {
    const raw = lines[index] ?? '';
    const line = raw.trimEnd();
    const lineNumber = index + 1;

    if (line.trim() === '') continue;

    const dayMatch = DAY_HEADING.exec(line);
    if (dayMatch) {
      finishDay();
      const number = Number(dayMatch[1]);
      const previous = dayNumbers.get(number);
      if (previous !== undefined) {
        issues.push(
          makeIssue(
            lineNumber,
            'error',
            'DUPLICATE_DAY',
            `Day ${number} is already defined on line ${previous}.`,
          ),
        );
      } else {
        dayNumbers.set(number, lineNumber);
      }
      current = {
        number,
        title: dayMatch[2] ?? '',
        line: lineNumber,
        objectives: [],
        resources: [],
        completion: [],
        tasks: [],
      };
      section = undefined;
      currentTask = undefined;
      continue;
    }

    const sectionMatch = SECTION_HEADING.exec(line);
    if (sectionMatch) {
      const name = sectionOf(sectionMatch[1] ?? '');
      if (name === null) {
        issues.push(
          makeIssue(
            lineNumber,
            'warning',
            'UNKNOWN_HEADING',
            `Unknown section "${sectionMatch[1] ?? ''}" was ignored.`,
          ),
        );
        section = 'unknown';
      } else {
        section = name;
      }
      currentTask = undefined;
      continue;
    }

    if (line.startsWith('## ')) {
      issues.push(
        makeIssue(
          lineNumber,
          'warning',
          'UNKNOWN_HEADING',
          `Unknown heading "${line.slice(3)}" was ignored.`,
        ),
      );
      section = 'unknown';
      currentTask = undefined;
      continue;
    }

    if (section === 'objectives' && current) {
      current.objectives.push(line.trim());
      continue;
    }
    if (section === 'completion' && current) {
      current.completion.push(line.trim());
      continue;
    }
    if (section === 'resources' && current) {
      const bullet = BULLET_LINE.exec(line);
      if (bullet) current.resources.push((bullet[1] ?? '').trim());
      else if (/^https?:\/\//i.test(line.trim())) current.resources.push(line.trim());
      continue;
    }

    if (section === 'tasks') {
      const meta = META_LINE.exec(line);
      if (meta) {
        const value = (meta[2] ?? '').trim();
        if (!currentTask) continue;
        switch ((meta[1] ?? '').toLowerCase()) {
          case 'estimate': {
            const minutes = parseEstimateMinutes(value);
            if (minutes === null) {
              issues.push(
                makeIssue(
                  lineNumber,
                  'error',
                  'BAD_ESTIMATE',
                  `Cannot parse estimate "${value}". Use 45m, 1h or 1h30m.`,
                ),
              );
            } else {
              currentTask.estimateMin = minutes;
            }
            break;
          }
          case 'type': {
            const type = value.toLowerCase() as TaskType;
            if (!TASK_TYPES.includes(type)) {
              issues.push(
                makeIssue(
                  lineNumber,
                  'error',
                  'BAD_TYPE',
                  `Unknown task type "${value}". Use ${TASK_TYPES.join(', ')}.`,
                ),
              );
            } else {
              currentTask.type = type;
            }
            break;
          }
          case 'outcome': {
            if (value) currentTask.outcome = value;
            break;
          }
        }
        continue;
      }

      const taskMatch = TASK_LINE.exec(line);
      if (!taskMatch) continue;
      if (!current) {
        issues.push(
          makeIssue(
            lineNumber,
            'error',
            'TASK_OUTSIDE_DAY',
            'Task lines must appear under a "## Day NN - Title" heading.',
          ),
        );
        currentTask = undefined;
        continue;
      }
      if ((taskMatch[1] ?? ' ') !== ' ') {
        issues.push(
          makeIssue(
            lineNumber,
            'warning',
            'CHECKED_BOX',
            'Checked boxes are ignored; task status is stored in the database.',
          ),
        );
      }

      const rest = (taskMatch[2] ?? '').trim();
      const keyAndTitle = KEY_AND_TITLE.exec(rest);
      if (!keyAndTitle) {
        issues.push(
          makeIssue(
            lineNumber,
            'error',
            'MISSING_TASK_KEY',
            'Task is missing a backticked key such as `D01-T01`.',
          ),
        );
        currentTask = undefined;
        continue;
      }

      const key = (keyAndTitle[1] ?? '').trim();
      const title = (keyAndTitle[2] ?? '').trim();
      const keyMatch = TASK_KEY.exec(key);
      if (!keyMatch) {
        issues.push(
          makeIssue(
            lineNumber,
            'error',
            'MALFORMED_TASK_KEY',
            `Task key "${key}" must look like D01-T01.`,
          ),
        );
        currentTask = undefined;
        continue;
      }

      const keyDay = Number(keyMatch[1]);
      if (keyDay !== current.number) {
        issues.push(
          makeIssue(
            lineNumber,
            'error',
            'TASK_KEY_DAY_MISMATCH',
            `Task key ${key} says day ${keyDay} but it appears under day ${current.number}.`,
          ),
        );
      }

      if (taskKeys.has(key)) {
        issues.push(
          makeIssue(lineNumber, 'error', 'DUPLICATE_TASK_KEY', `Task key ${key} is duplicated.`),
        );
      }
      taskKeys.add(key);

      const task: TaskDef = {
        key,
        dayNumber: keyDay,
        order: current.tasks.length + 1,
        title,
        type: 'other',
      };
      current.tasks.push(task);
      currentTask = task;
    }
  }

  finishDay();

  const numbers = [...dayNumbers.keys()].sort((a, b) => a - b);
  const min = numbers[0];
  const max = numbers[numbers.length - 1];
  if (min !== undefined && max !== undefined) {
    for (let number = min; number <= max; number += 1) {
      if (dayNumbers.has(number)) continue;
      const next = numbers.find((candidate) => candidate > number);
      const line = next === undefined ? 1 : (dayNumbers.get(next) ?? 1);
      issues.push(
        makeIssue(line, 'warning', 'GAP_IN_DAYS', `Day ${number} is missing from the roadmap.`),
      );
    }
  }

  const fields = frontmatter.fields;
  if (fields?.duration !== undefined && max !== undefined && fields.duration !== max) {
    issues.push(
      makeIssue(
        frontmatter.keyLines.duration ?? 1,
        'warning',
        'DURATION_MISMATCH',
        `Frontmatter duration ${fields.duration} does not match the last day number ${max}.`,
      ),
    );
  }

  issues.sort((a, b) => a.line - b.line);

  const hasErrors = issues.some((item) => item.severity === 'error');
  if (hasErrors || !fields) return { issues };

  const meta: RoadmapMeta = {
    id: fields.id,
    title: fields.title,
    ...(fields.description === undefined ? {} : { description: fields.description }),
    startDate: fields.startDate,
    durationDays: fields.duration ?? days.length,
    version: fields.version,
    milestones: fields.milestones,
  };

  return { roadmap: { meta, days }, issues };
}

export const roadmapParser: RoadmapParser = { parse: parseRoadmap };
