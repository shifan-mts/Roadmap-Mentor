import { describe, expect, it } from 'vitest';

import { ROADMAP_ID } from './data';
import { createMockApi } from './index';

const TODAY = '2026-11-08';

function mock() {
  return createMockApi({ latencyMs: 0, today: TODAY });
}

describe('mock api', () => {
  it('serves settings and the current day of the demo roadmap', async () => {
    const api = mock();
    const settings = await api.settings.get();
    if (!settings.ok) throw new Error(settings.error.message);
    expect(settings.data.activeRoadmapId).toBe(ROADMAP_ID);
    expect(settings.data.provider).toBe('ollama');

    const today = await api.tasks.today(ROADMAP_ID);
    if (!today.ok) throw new Error(today.error.message);
    expect(today.data.date).toBe(TODAY);
    expect(today.data.dayNumber).toBe(10);
    expect(today.data.tasks.length).toBeGreaterThan(3);
    expect(today.data.overdue.length).toBeGreaterThan(0);
    expect(today.data.nextDay?.number).toBe(11);
  });

  it('reflects a task status change in the next today view', async () => {
    const api = mock();
    const before = await api.tasks.today(ROADMAP_ID);
    if (!before.ok) throw new Error(before.error.message);
    const pending = before.data.tasks.find((task) => task.status === 'pending');
    if (!pending) throw new Error('expected a pending task');

    const changed = await api.tasks.setStatus(ROADMAP_ID, pending.key, 'done');
    expect(changed.ok).toBe(true);

    const after = await api.tasks.today(ROADMAP_ID);
    if (!after.ok) throw new Error(after.error.message);
    expect(after.data.tasks.find((task) => task.key === pending.key)?.status).toBe('done');
  });

  it('builds and renders a report for today', async () => {
    const api = mock();
    const report = await api.reports.build(ROADMAP_ID, TODAY);
    if (!report.ok) throw new Error(report.error.message);
    expect(report.data.day).toBe(10);
    expect(report.data.pctToday).toBeGreaterThan(0);

    const rendered = await api.reports.render(ROADMAP_ID, TODAY, 'markdown');
    if (!rendered.ok) throw new Error(rendered.error.message);
    expect(rendered.data).toContain('# Day 10');
  });

  it('records schedule shifts so the UI can show how far days moved', async () => {
    const api = mock();
    const before = await api.roadmap.shifts(ROADMAP_ID);
    if (!before.ok) throw new Error(before.error.message);
    expect(before.data).toEqual([]);

    const shifted = await api.roadmap.shiftSchedule(ROADMAP_ID, 10, 2);
    expect(shifted.ok).toBe(true);

    const after = await api.roadmap.shifts(ROADMAP_ID);
    if (!after.ok) throw new Error(after.error.message);
    expect(after.data).toEqual([{ fromDay: 10, days: 2, createdAt: `${TODAY}T12:00:00.000Z` }]);
  });

  it('clears schedule shifts and restores the original schedule', async () => {
    const api = mock();
    const before = await api.tasks.today(ROADMAP_ID);
    if (!before.ok) throw new Error(before.error.message);
    expect(before.data.dayNumber).toBe(10);

    expect((await api.roadmap.shiftSchedule(ROADMAP_ID, 8, 2)).ok).toBe(true);
    const shifted = await api.tasks.today(ROADMAP_ID);
    if (!shifted.ok) throw new Error(shifted.error.message);
    expect(shifted.data.dayNumber).toBe(8);

    expect((await api.roadmap.clearShifts(ROADMAP_ID)).ok).toBe(true);
    const listed = await api.roadmap.shifts(ROADMAP_ID);
    if (!listed.ok) throw new Error(listed.error.message);
    expect(listed.data).toEqual([]);

    const restored = await api.tasks.today(ROADMAP_ID);
    if (!restored.ok) throw new Error(restored.error.message);
    expect(restored.data.dayNumber).toBe(10);
  });

  it('runs the mentor and stores the feedback for the date', async () => {
    const api = mock();
    const run = await api.mentor.run({ roadmapId: ROADMAP_ID, date: TODAY });
    if (!run.ok) throw new Error(run.error.message);
    expect(run.data.sources.length).toBeGreaterThan(0);
    expect(run.data.provider).toBe('ollama');

    const stored = await api.mentor.get(ROADMAP_ID, TODAY);
    if (!stored.ok) throw new Error(stored.error.message);
    expect(stored.data?.summary).toBe(run.data.summary);
  });

  it('rejects unknown roadmaps with a Result error', async () => {
    const api = mock();
    const result = await api.tasks.today('nope');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('NOT_FOUND');
  });
});
