import { z } from 'zod';

import type { MentorModelOutput } from './mentor';
import type { AppSettings } from './settings';
import type { JournalInput } from './tasks';

const providerIdSchema = z.enum(['ollama', 'gemini', 'openai', 'claude']);

const modelsSchema = z.object({
  ollama: z.string().optional(),
  gemini: z.string().optional(),
  openai: z.string().optional(),
  claude: z.string().optional(),
});

const clockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const appSettingsSchema: z.ZodType<AppSettings> = z.object({
  activeRoadmapId: z.string().optional(),
  provider: providerIdSchema,
  models: modelsSchema,
  ollamaUrl: z.string().url(),
  reminder: z.object({
    enabled: z.boolean(),
    time: clockTimeSchema,
    eveningCheck: z.boolean(),
    eveningTime: clockTimeSchema,
  }),
  research: z.object({
    enabled: z.boolean(),
    stackexchange: z.boolean(),
    hackernews: z.boolean(),
    reddit: z.boolean(),
  }),
  theme: z.enum(['system', 'light', 'dark']),
  autostart: z.boolean(),
  hideToTrayOnClose: z.boolean(),
  confirmBeforeCloudSend: z.boolean(),
});

export const journalInputSchema: z.ZodType<JournalInput> = z.object({
  taskKey: z.string().min(1),
  howDone: z.string().optional(),
  blockers: z.string().optional(),
  difficulty: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
    .optional(),
  actualMin: z.number().int().nonnegative().optional(),
});

const wordCount = (value: string): number => value.trim().split(/\s+/).filter(Boolean).length;

export const mentorModelOutputSchema: z.ZodType<MentorModelOutput> = z.object({
  summary: z.string().min(1).max(400),
  wins: z.array(z.string()).max(4),
  gaps: z.array(z.string()).max(4),
  advice: z
    .array(
      z.object({
        text: z.string().min(1).max(300),
        basis: z.enum(['source', 'interpretation']),
        sourceIds: z.array(z.string()),
      }),
    )
    .max(4),
  tomorrow: z.object({
    focus: z.string().min(1).max(200),
    adjustments: z
      .array(
        z.object({
          text: z.string().min(1).max(200),
          kind: z.enum(['add_task', 'reduce_scope', 'move_task', 'focus']),
        }),
      )
      .max(3),
  }),
  memoryUpdate: z.string().refine((value) => wordCount(value) <= 150, {
    message: 'memoryUpdate must be at most 150 words',
  }),
});
