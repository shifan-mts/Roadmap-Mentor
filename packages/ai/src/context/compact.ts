import type { DailyReport } from '@rm/contracts';

export function formatCompactReport(report: DailyReport): string {
  const lines = [
    `D${report.day ?? '?'} ${report.date} | ${report.roadmapId} | today ${report.pctToday}% | total ${report.pctTotal}% | streak ${report.streak}`,
  ];

  for (const task of report.done) {
    const minutes = task.actualMin === undefined ? '' : ` (${task.actualMin}m)`;
    const how = task.how ? ` how: ${task.how}` : '';
    lines.push(`DONE ${task.key} "${task.title}"${minutes}${how}`);
  }
  for (const task of report.missed) {
    lines.push(`MISS ${task.key} "${task.title}"${task.why ? ` why: ${task.why}` : ''}`);
  }
  for (const task of report.skipped) {
    lines.push(`SKIP ${task.key} "${task.title}"`);
  }

  const actual = report.minutes.actual === undefined ? '' : ` act ${report.minutes.actual}m`;
  lines.push(`TIME est ${report.minutes.estimated}m${actual}`);
  if (report.userNote) lines.push(`NOTE ${report.userNote}`);

  return lines.join('\n');
}
