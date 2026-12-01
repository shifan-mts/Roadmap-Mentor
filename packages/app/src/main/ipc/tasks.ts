import type { Core } from '@rm/core';
import { wrapHandler, validateInput } from './handlers';
import { z } from 'zod';

const IdSchema = z.string().min(1);
const DaySchema = z.number().int().min(1);
const StatusSchema = z.enum(['pending', 'done', 'skipped'] as const);
const OverrideSchema = z.object({
  title: z.string().optional(),
  estimateMin: z.number().int().positive().optional(),
  hidden: z.boolean().optional(),
});
const CustomTaskSchema = z.object({
  roadmapId: z.string().min(1),
  date: z.string().min(1),
  title: z.string().min(1),
  estimateMin: z.number().int().positive().optional(),
  fromFeedbackId: z.number().int().optional(),
});

export function makeTaskHandlers(core: Core) {
  return {
    today: wrapHandler(async (roadmapId: unknown) => {
      const input = validateInput(IdSchema, roadmapId);
      if (!input.ok) return input;
      return core.tasks.today(input.data);
    }),
    forDay: wrapHandler(async (roadmapId: unknown, dayNumber: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const dayInput = validateInput(DaySchema, dayNumber);
      if (!dayInput.ok) return dayInput;
      return core.tasks.forDay(idInput.data, dayInput.data);
    }),
    setStatus: wrapHandler(async (roadmapId: unknown, taskKey: unknown, status: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const keyInput = validateInput(IdSchema, taskKey);
      if (!keyInput.ok) return keyInput;
      const statusInput = validateInput(StatusSchema, status);
      if (!statusInput.ok) return statusInput;
      return core.tasks.setStatus(idInput.data, keyInput.data, statusInput.data);
    }),
    override: wrapHandler(async (roadmapId: unknown, taskKey: unknown, o: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const keyInput = validateInput(IdSchema, taskKey);
      if (!keyInput.ok) return keyInput;
      const oInput = validateInput(OverrideSchema, o);
      if (!oInput.ok) return oInput;
      return core.tasks.override(idInput.data, keyInput.data, oInput.data);
    }),
    addCustom: wrapHandler(async (input: unknown) => {
      const parsed = validateInput(CustomTaskSchema, input);
      if (!parsed.ok) return parsed;
      return core.tasks.addCustom(parsed.data);
    }),
    removeCustom: wrapHandler(async (roadmapId: unknown, taskKey: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const keyInput = validateInput(IdSchema, taskKey);
      if (!keyInput.ok) return keyInput;
      return core.tasks.removeCustom(idInput.data, keyInput.data);
    }),
  };
}

export type TaskHandlers = ReturnType<typeof makeTaskHandlers>;
