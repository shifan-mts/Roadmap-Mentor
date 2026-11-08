import type {
  AppSettings,
  DayDef,
  JournalEntry,
  MentorFeedback,
  RoadmapMeta,
  Source,
} from '@rm/contracts';

import { addDays } from '../../lib/dates';

export const ROADMAP_ID = 'fullstack-30';

export const TOPICS = [
  'HTML semantics and accessibility',
  'CSS layout with Flexbox',
  'Grid and responsive design',
  'JavaScript fundamentals',
  'Functions, scope and closures',
  'Arrays, objects and iteration',
  'The DOM and event handling',
  'Async JavaScript and promises',
  'Fetch and REST APIs',
  'Project: interactive quiz',
  'TypeScript basics and types',
  'Interfaces, generics and narrowing',
  'Node.js runtime and modules',
  'Express routing and middleware',
  'Validation and error handling',
  'SQL and relational modelling',
  'PostgreSQL queries and indexes',
  'Migrations and seed data',
  'Authentication and sessions',
  'Project: task API',
  'React components and props',
  'React state and effects',
  'Forms and data fetching',
  'Routing and layouts',
  'Testing with Vitest',
  'Debugging and dev tools',
  'Performance and caching',
  'Accessibility audit',
  'Docker and deployment',
  'Project: portfolio release',
] as const;

export function createMeta(today: string): RoadmapMeta {
  return {
    id: ROADMAP_ID,
    title: 'Full-stack in 30 days',
    description: 'One focused month from HTML to a deployed full-stack project.',
    startDate: addDays(today, -9),
    durationDays: TOPICS.length,
    version: 1,
    milestones: [
      { day: 7, title: 'Frontend fundamentals' },
      { day: 14, title: 'TypeScript and Node' },
      { day: 21, title: 'APIs and persistence' },
      { day: 30, title: 'Portfolio release' },
    ],
  };
}

export function createDays(): DayDef[] {
  return TOPICS.map((topic, index) => {
    const day = index + 1;
    const prefix = `D${String(day).padStart(2, '0')}`;
    const isProject = topic.startsWith('Project:');
    return {
      number: day,
      title: topic,
      objectives: `Be able to explain and use ${topic.toLowerCase()} without a tutorial.`,
      resources: ['https://developer.mozilla.org/en-US/docs/Web', 'https://roadmap.sh/full-stack'],
      completionCriteria: `You can rebuild the ${topic.toLowerCase()} exercise from an empty file.`,
      tasks: [
        {
          key: `${prefix}-T01`,
          dayNumber: day,
          order: 1,
          title: `Study notes: ${topic}`,
          estimateMin: 45,
          type: 'learning',
        },
        {
          key: `${prefix}-T02`,
          dayNumber: day,
          order: 2,
          title: `Exercises: ${topic}`,
          estimateMin: 60,
          type: 'practical',
          outcome: 'Working solution committed to the practice repo.',
        },
        {
          key: `${prefix}-T03`,
          dayNumber: day,
          order: 3,
          title: isProject ? 'Write the retro and demo notes' : `Apply: ${topic}`,
          estimateMin: 30,
          type: isProject ? 'project' : 'revision',
        },
      ],
    };
  });
}

export function createSettings(today: string): AppSettings {
  void today;
  return {
    activeRoadmapId: ROADMAP_ID,
    provider: 'ollama',
    models: { ollama: 'llama3.1:8b' },
    ollamaUrl: 'http://127.0.0.1:11434',
    reminder: { enabled: true, time: '19:00', eveningCheck: true, eveningTime: '21:30' },
    research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
    theme: 'system',
    autostart: false,
    hideToTrayOnClose: true,
    confirmBeforeCloudSend: true,
  };
}

export const SOURCES: Source[] = [
  {
    id: 'S1',
    url: 'https://stackoverflow.com/questions/43871637/no-access-control-allow-origin-header-is-present',
    title: 'No Access-Control-Allow-Origin header on a preflight request',
    site: 'stackoverflow',
    excerpt:
      'The browser sends an OPTIONS preflight before the real request. The server must answer it with the allowed origin, methods and headers, otherwise the actual call never runs.',
    score: 412,
    answered: true,
    createdAt: '2024-03-11',
  },
  {
    id: 'S2',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS',
    title: 'Cross-Origin Resource Sharing (CORS)',
    site: 'other',
    excerpt:
      'CORS is an HTTP-header based mechanism that lets a server indicate which origins may load resources from it. Misconfigured allowed origins are the usual cause of blocked fetches.',
    createdAt: '2025-06-02',
  },
  {
    id: 'S3',
    url: 'https://news.ycombinator.com/item?id=39012345',
    title: 'Ask HN: how do you actually learn debugging?',
    site: 'hackernews',
    excerpt:
      'Most replies agree: reproduce the bug in the smallest possible program, then change one variable at a time. Reading stack traces top-down covers most cases.',
    score: 87,
    createdAt: '2025-11-20',
  },
];

export function createJournalSeed(today: string): JournalEntry[] {
  return [
    {
      taskKey: 'D05-T01',
      howDone: 'Wrote closure examples by hand, then explained them out loud.',
      difficulty: 3,
      actualMin: 50,
      updatedAt: `${addDays(today, -5)}T18:20:00.000Z`,
    },
    {
      taskKey: 'D06-T01',
      howDone: 'Used map/filter/reduce on the exercises dataset.',
      blockers: 'Kept mixing up reduce accumulator order until I wrote the types out.',
      difficulty: 4,
      actualMin: 75,
      updatedAt: `${addDays(today, -4)}T20:05:00.000Z`,
    },
    {
      taskKey: 'D08-T02',
      howDone: 'Built the fetch wrapper and handled the error path.',
      blockers: 'CORS blocked the local API; adding the dev proxy fixed it.',
      difficulty: 4,
      actualMin: 95,
      updatedAt: `${addDays(today, -2)}T19:40:00.000Z`,
    },
  ];
}

export function createFeedbackSeed(today: string): MentorFeedback {
  return {
    v: 1,
    id: 1,
    roadmapId: ROADMAP_ID,
    date: addDays(today, -2),
    summary:
      'Solid week: you finished the async block but lost time to a CORS problem that a proxy would have avoided.',
    wins: [
      'Closed eight of nine planned tasks across days 7 and 8.',
      'Debugging notes are specific enough to revisit later.',
    ],
    gaps: [
      'Fetch tasks take ~35% longer than estimated.',
      'No revision task completed since day 5.',
    ],
    advice: [
      {
        text: 'Route local API calls through the Vite dev proxy instead of enabling CORS on every server.',
        basis: 'source',
        sourceIds: ['S1', 'S2'],
      },
      {
        text: 'Cap fetch exercises at 45 minutes and move the rest to the next day.',
        basis: 'interpretation',
        sourceIds: [],
      },
    ],
    tomorrow: {
      focus: 'Finish the quiz project and write the retro before starting React.',
      adjustments: [
        {
          id: 'adj-1',
          text: 'Split the quiz project into two 45-minute sessions.',
          kind: 'reduce_scope',
          status: 'proposed',
        },
        {
          id: 'adj-2',
          text: 'Add a 20-minute revision task on promises.',
          kind: 'add_task',
          status: 'proposed',
        },
      ],
    },
    memoryUpdate:
      'Prefers building small projects over reading docs. CORS and async error handling are the recurring weak spots; estimates for fetch tasks run long.',
    sources: SOURCES,
    provider: 'ollama',
    model: 'llama3.1:8b',
    promptVersion: 'v1',
    createdAt: `${addDays(today, -2)}T21:10:00.000Z`,
  };
}
