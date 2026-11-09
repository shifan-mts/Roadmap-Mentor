import type { Core } from '@rm/core';
import { wrapHandler, validateInput } from './handlers';
import { z } from 'zod';

const IdSchema = z.string().min(1);
const ProgressRangeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export function makeProgressHandlers(core: Core) {
  return {
    overview: wrapHandler(async (roadmapId: unknown) => {
      const input = validateInput(IdSchema, roadmapId);
      if (!input.ok) return input;
      return core.progress.overview(input.data);
    }),
    series: wrapHandler(async (roadmapId: unknown, range: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const parsed = validateInput(ProgressRangeSchema, range ?? {});
      if (!parsed.ok) return parsed;
      return core.progress.series(idInput.data, parsed.data);
    }),
  };
}

export type ProgressHandlers = ReturnType<typeof makeProgressHandlers>;
