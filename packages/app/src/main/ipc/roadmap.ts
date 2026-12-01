import type { Core } from '@rm/core';
import { wrapHandler, validateInput } from './handlers';
import { z } from 'zod';

const MarkdownSchema = z.string().min(1, 'markdown is required');
const IdSchema = z.string().min(1, 'id is required');

export function makeRoadmapHandlers(core: Core) {
  return {
    validate: wrapHandler(async (markdown: unknown) => {
      const input = validateInput(MarkdownSchema, markdown);
      if (!input.ok) return input;
      return core.roadmaps.validate(input.data);
    }),
    import: wrapHandler(async (markdown: unknown) => {
      const input = validateInput(MarkdownSchema, markdown);
      if (!input.ok) return input;
      return core.roadmaps.import(input.data);
    }),
    list: wrapHandler(async () => core.roadmaps.list()),
    get: wrapHandler(async (id: unknown) => {
      const input = validateInput(IdSchema, id);
      if (!input.ok) return input;
      return core.roadmaps.get(input.data);
    }),
    archive: wrapHandler(async (id: unknown) => {
      const input = validateInput(IdSchema, id);
      if (!input.ok) return input;
      return core.roadmaps.archive(input.data);
    }),
    delete: wrapHandler(async (id: unknown) => {
      const input = validateInput(IdSchema, id);
      if (!input.ok) return input;
      return core.roadmaps.delete(input.data);
    }),
    shiftSchedule: wrapHandler(async (id: unknown, fromDay: unknown, days: unknown) => {
      const idInput = validateInput(IdSchema, id);
      if (!idInput.ok) return idInput;
      const schema = z.object({ fromDay: z.number().int().min(1), days: z.number().int() });
      const fdInput = validateInput(schema, { fromDay, days });
      if (!fdInput.ok) return fdInput;
      return core.roadmaps.shiftSchedule(idInput.data, fdInput.data.fromDay, fdInput.data.days);
    }),
    shifts: wrapHandler(async (id: unknown) => {
      const input = validateInput(IdSchema, id);
      if (!input.ok) return input;
      return core.roadmaps.shifts(input.data);
    }),
    clearShifts: wrapHandler(async (id: unknown) => {
      const input = validateInput(IdSchema, id);
      if (!input.ok) return input;
      return core.roadmaps.clearShifts(input.data);
    }),
  };
}

export type RoadmapHandlers = ReturnType<typeof makeRoadmapHandlers>;
