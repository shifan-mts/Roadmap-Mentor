import type { Core } from '@rm/core';
import { wrapHandler, validateInput } from './handlers';
import { z } from 'zod';

const IdSchema = z.string().min(1);
const DifficultySchema = z.number().int().min(1).max(5);
const JournalInputSchema = z.object({
  taskKey: z.string().min(1),
  howDone: z.string().optional(),
  blockers: z.string().optional(),
  difficulty: DifficultySchema.optional(),
  actualMin: z.number().int().positive().optional(),
});
const JournalListOptsSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  query: z.string().optional(),
});

export function makeJournalHandlers(core: Core) {
  return {
    save: wrapHandler(async (roadmapId: unknown, input: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const journalInput = validateInput(JournalInputSchema, input);
      if (!journalInput.ok) return journalInput;
      return core.journal.save(idInput.data, {
        ...journalInput.data,
        difficulty: journalInput.data.difficulty as (1 | 2 | 3 | 4 | 5) | undefined,
      });
    }),
    get: wrapHandler(async (roadmapId: unknown, taskKey: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const keyInput = validateInput(IdSchema, taskKey);
      if (!keyInput.ok) return keyInput;
      return core.journal.get(idInput.data, keyInput.data);
    }),
    list: wrapHandler(async (roadmapId: unknown, opts: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const parsed = validateInput(JournalListOptsSchema, opts ?? {});
      if (!parsed.ok) return parsed;
      return core.journal.list(idInput.data, parsed.data);
    }),
  };
}

export type JournalHandlers = ReturnType<typeof makeJournalHandlers>;
