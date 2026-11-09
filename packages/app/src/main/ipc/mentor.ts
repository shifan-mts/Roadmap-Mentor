import type { Core } from '@rm/core';
import type { MentorService } from '@rm/contracts';
import { wrapHandler, validateInput } from './handlers';
import { z } from 'zod';

const IdSchema = z.string().min(1);
const DateSchema = z.string().min(1);
const MentorRunInputSchema = z.object({
  roadmapId: z.string().min(1),
  date: z.string().min(1),
  providerId: z.enum(['ollama', 'gemini', 'openai', 'claude']).optional(),
  withResearch: z.boolean().optional(),
});
const DecisionSchema = z.enum(['accepted', 'rejected']);
const MemorySaveSchema = z.object({
  roadmapId: z.string().min(1),
  asOfDate: z.string().min(1),
  summaryMd: z.string().min(1),
});

export function makeMentorHandlers(core: Core, mentor: MentorService) {
  return {
    preview: wrapHandler(async (input: unknown) => {
      const parsed = validateInput(MentorRunInputSchema, input);
      if (!parsed.ok) return parsed;
      return mentor.preview(parsed.data);
    }),
    run: wrapHandler(async (input: unknown) => {
      const parsed = validateInput(MentorRunInputSchema, input);
      if (!parsed.ok) return parsed;
      return mentor.run(parsed.data);
    }),
    get: wrapHandler(async (roadmapId: unknown, date: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const dateInput = validateInput(DateSchema, date);
      if (!dateInput.ok) return dateInput;
      const feedback = core.repos.mentor.getForDate(idInput.data, dateInput.data);
      return { ok: true, data: feedback ?? null };
    }),
    history: wrapHandler(async (roadmapId: unknown, n: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const count = n === undefined ? 10 : Number(n);
      return { ok: true, data: core.repos.mentor.recent(idInput.data, count) };
    }),
    decide: wrapHandler(async (adjustmentId: unknown, decision: unknown) => {
      const idInput = validateInput(IdSchema, adjustmentId);
      if (!idInput.ok) return idInput;
      const decInput = validateInput(DecisionSchema, decision);
      if (!decInput.ok) return decInput;
      core.repos.mentor.setAdjustmentStatus(idInput.data, decInput.data);
      return { ok: true, data: undefined };
    }),
    memory: {
      get: wrapHandler(async (roadmapId: unknown) => {
        const idInput = validateInput(IdSchema, roadmapId);
        if (!idInput.ok) return idInput;
        const mem = core.repos.mentor.latestMemory(idInput.data);
        return { ok: true, data: mem ?? null };
      }),
      save: wrapHandler(async (input: unknown) => {
        const parsed = validateInput(MemorySaveSchema, input);
        if (!parsed.ok) return parsed;
        const mem = core.repos.mentor.saveMemory({
          roadmapId: parsed.data.roadmapId,
          asOfDate: parsed.data.asOfDate,
          summaryMd: parsed.data.summaryMd,
        });
        return { ok: true, data: mem };
      }),
    },
  };
}

export type MentorHandlers = ReturnType<typeof makeMentorHandlers>;
