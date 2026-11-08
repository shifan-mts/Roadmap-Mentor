CREATE TABLE roadmaps (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT,
  start_date TEXT NOT NULL, duration_days INTEGER NOT NULL, version INTEGER NOT NULL,
  milestones_json TEXT NOT NULL DEFAULT '[]', source_md TEXT NOT NULL,
  imported_at TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE days (
  roadmap_id TEXT NOT NULL REFERENCES roadmaps(id), number INTEGER NOT NULL,
  title TEXT NOT NULL, objectives TEXT, resources_json TEXT NOT NULL DEFAULT '[]',
  completion_criteria TEXT, PRIMARY KEY (roadmap_id, number)
);
CREATE TABLE tasks (
  roadmap_id TEXT NOT NULL REFERENCES roadmaps(id), key TEXT NOT NULL,
  day_number INTEGER NOT NULL, ord INTEGER NOT NULL, title TEXT NOT NULL,
  estimate_min INTEGER, type TEXT NOT NULL, outcome TEXT,
  archived INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (roadmap_id, key)
);
CREATE TABLE task_state (
  roadmap_id TEXT NOT NULL, task_key TEXT NOT NULL, status TEXT NOT NULL,
  updated_at TEXT NOT NULL, completed_at TEXT, PRIMARY KEY (roadmap_id, task_key)
);
CREATE TABLE task_overrides (
  roadmap_id TEXT NOT NULL, task_key TEXT NOT NULL,
  title TEXT, estimate_min INTEGER, hidden INTEGER, PRIMARY KEY (roadmap_id, task_key)
);
CREATE TABLE custom_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, roadmap_id TEXT NOT NULL, date TEXT NOT NULL,
  title TEXT NOT NULL, estimate_min INTEGER, status TEXT NOT NULL DEFAULT 'pending',
  completed_at TEXT, from_feedback_id INTEGER, created_at TEXT NOT NULL
);
CREATE TABLE schedule_shifts (
  roadmap_id TEXT NOT NULL, from_day INTEGER NOT NULL, days INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE journal (
  roadmap_id TEXT NOT NULL, task_key TEXT NOT NULL, how_done TEXT, blockers TEXT,
  difficulty INTEGER, actual_min INTEGER, updated_at TEXT NOT NULL,
  PRIMARY KEY (roadmap_id, task_key)
);
CREATE TABLE reports (
  roadmap_id TEXT NOT NULL, date TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (roadmap_id, date)
);
CREATE TABLE mentor_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT, roadmap_id TEXT NOT NULL, date TEXT NOT NULL,
  json TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE adjustments (
  id TEXT PRIMARY KEY, feedback_id INTEGER NOT NULL REFERENCES mentor_feedback(id),
  text TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, decided_at TEXT
);
CREATE TABLE memory (
  roadmap_id TEXT NOT NULL, version INTEGER NOT NULL, as_of_date TEXT NOT NULL,
  summary_md TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (roadmap_id, version)
);
CREATE TABLE source_cache (key TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
