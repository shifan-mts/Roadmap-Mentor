import type { DailyReport, ExportFormat } from '@rm/contracts';

const MAX_NOTE = 120;
const MAX_COMPACT_CHARS = 1600;

function clamp(value: string, limit = MAX_NOTE): string {
  return value.length <= limit ? value : `${value.slice(0, limit - 3)}...`;
}

function quote(value: string): string {
  return clamp(value).replace(/"/g, "'");
}

function renderMarkdown(report: DailyReport): string {
  const dayTotal = report.done.length + report.missed.length + report.skipped.length;
  const time =
    report.minutes.actual === undefined
      ? `Time est ${report.minutes.estimated}m`
      : `Time ${report.minutes.actual}m (est. ${report.minutes.estimated}m)`;
  const lines = [
    `# Day ${report.day ?? '-'} · ${report.date} · ${report.roadmapId}`,
    `Done ${report.done.length}/${dayTotal} (${report.pctToday}%) · Streak ${report.streak} · Overall ${report.pctTotal}% · ${time}`,
    '',
    '## Completed',
    ...(report.done.length === 0
      ? ['_None._']
      : report.done.map((item) => {
          const how = item.how === undefined ? '' : `. How: ${item.how}`;
          const minutes = item.actualMin === undefined ? '' : ` (${item.actualMin}m)`;
          return `- [x] ${item.key} ${item.title}${how}${minutes}`;
        })),
    '',
    '## Not done',
    ...(report.missed.length === 0
      ? ['_None._']
      : report.missed.map((item) => {
          const why = item.why === undefined ? '' : `. Why: ${item.why}`;
          return `- [ ] ${item.key} ${item.title}${why}`;
        })),
    '',
    '## Skipped',
    ...(report.skipped.length === 0
      ? ['_None._']
      : report.skipped.map((item) => `- ${item.key} ${item.title}`)),
  ];

  if (report.userNote !== undefined) {
    lines.push('', '## Note', '', report.userNote);
  }
  return `${lines.join('\n')}\n`;
}

function renderCompact(report: DailyReport): string {
  const lines = [
    `D${report.day ?? '-'} ${report.date} | ${report.roadmapId} | today ${report.pctToday}% | total ${report.pctTotal}% | streak ${report.streak}`,
  ];

  for (const item of report.done) {
    const minutes = item.actualMin === undefined ? '' : ` (${item.actualMin}m)`;
    const how = item.how === undefined ? '' : ` how: ${clamp(item.how)}`;
    lines.push(`DONE ${item.key} "${quote(item.title)}"${minutes}${how}`);
  }
  for (const item of report.missed) {
    const why = item.why === undefined ? '' : ` why: ${clamp(item.why)}`;
    lines.push(`MISS ${item.key} "${quote(item.title)}"${why}`);
  }
  for (const item of report.skipped) {
    lines.push(`SKIP ${item.key} "${quote(item.title)}"`);
  }

  lines.push(
    `TIME est ${report.minutes.estimated}m${
      report.minutes.actual === undefined ? '' : ` act ${report.minutes.actual}m`
    }`,
  );
  if (report.userNote !== undefined) lines.push(`NOTE ${clamp(report.userNote)}`);

  const text = lines.join('\n');
  return text.length <= MAX_COMPACT_CHARS ? text : `${text.slice(0, MAX_COMPACT_CHARS - 3)}...`;
}

export function renderReport(report: DailyReport, format: ExportFormat): string {
  if (format === 'json') return `${JSON.stringify(report, null, 2)}\n`;
  if (format === 'compact') return renderCompact(report);
  return renderMarkdown(report);
}
