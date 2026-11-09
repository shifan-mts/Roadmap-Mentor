import { mkdir, mkdtemp, readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, '..');
const repoRoot = join(appDir, '..', '..');
const electronPath = createRequire(import.meta.url)('electron');
const fixture = await readFile(join(repoRoot, 'fixtures', 'roadmaps', 'valid-small.md'), 'utf8');
const dataDir = await mkdtemp(join(tmpdir(), 'rm-e2e-'));
const today = new Date().toISOString().slice(0, 10);

async function launch() {
  const app = await electron.launch({
    executablePath: electronPath,
    args: [appDir, '--no-sandbox', `--user-data-dir=${dataDir}`],
    env: { ...process.env, ELECTRON_DISABLE_SANDBOX: '1' },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const first = await launch();

const state = await first.page.evaluate(
  async ({ fixture, today }) => {
    if (!window.api) return { step: 'bridge' };
    const imported = await window.api.roadmap.import(fixture);
    if (!imported.ok) return { step: 'import', imported };
    const roadmapId = imported.data.id;

    const todayView = await window.api.tasks.today(roadmapId);
    if (!todayView.ok) return { step: 'today', todayView };
    const task = todayView.data.tasks[0] ?? todayView.data.overdue[0];
    if (!task) return { step: 'no-task' };

    const done = await window.api.tasks.setStatus(roadmapId, task.key, 'done');
    const journal = await window.api.journal.save(roadmapId, {
      taskKey: task.key,
      howDone: 'e2e smoke',
      difficulty: 2,
      actualMin: 15,
    });
    const report = await window.api.reports.build(roadmapId, today);
    const settings = await window.api.settings.patch({ activeRoadmapId: roadmapId });

    return {
      step: 'done',
      roadmapId,
      taskKey: task.key,
      done: done.ok,
      journal: journal.ok,
      report: report.ok,
      settings: settings.ok,
    };
  },
  { fixture, today },
);

assert(
  state.step === 'done',
  `first launch failed at step ${state.step}: ${JSON.stringify(state)}`,
);
for (const key of ['done', 'journal', 'report', 'settings']) {
  assert(state[key] === true, `${key} failed: ${JSON.stringify(state)}`);
}

await first.app.close();

const second = await launch();
const persisted = await second.page.evaluate(async ({ roadmapId, taskKey }) => {
  const todayView = await window.api.tasks.today(roadmapId);
  const task = todayView.ok
    ? [...todayView.data.tasks, ...todayView.data.overdue].find((item) => item.key === taskKey)
    : undefined;
  const journal = await window.api.journal.get(roadmapId, taskKey);
  return { status: task?.status, hasJournal: journal.ok && journal.data !== null };
}, state);

const exportDir = join(dataDir, 'exports');
await mkdir(exportDir, { recursive: true });
await second.app.evaluate(async ({ dialog }, target) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
}, exportDir);

const exported = await second.page.evaluate(
  async ({ roadmapId, today }) => window.api.reports.exportToFolder(roadmapId, today, 'markdown'),
  { roadmapId: state.roadmapId, today },
);

await second.app.evaluate(async ({ safeStorage }) => {
  safeStorage.isEncryptionAvailable = () => false;
  safeStorage.getSelectedStorageBackend = () => 'basic_text';
});

const keyring = await second.page.evaluate(async () => {
  const key = await window.api.settings.setApiKey('openai', 'sk-not-a-real-key');
  const ollama = await window.api.settings.patch({ ollamaUrl: 'http://127.0.0.1:11434' });
  const info = await window.api.system.appInfo();
  return {
    keyRefused: !key.ok && key.error.code === 'SECRET_STORE_UNAVAILABLE',
    ollamaSaved: ollama.ok,
    secretStoreAvailable: info.ok ? info.data.secretStoreAvailable : true,
  };
});

await second.app.close();

assert(persisted.status === 'done', `task status did not persist: ${JSON.stringify(persisted)}`);
assert(persisted.hasJournal === true, `journal did not persist: ${JSON.stringify(persisted)}`);
assert(exported.ok && exported.data?.path, `export failed: ${JSON.stringify(exported)}`);
const exportedFiles = await readdir(exportDir);
assert(exportedFiles.length > 0, 'export folder is empty');
assert(
  keyring.keyRefused,
  `cloud key was not refused without a keyring: ${JSON.stringify(keyring)}`,
);
assert(keyring.ollamaSaved, `ollama settings did not save: ${JSON.stringify(keyring)}`);
assert(keyring.secretStoreAvailable === false, 'appInfo still reports a secret store');

process.stdout.write(
  `[roadmap-mentor] e2e ok: ${JSON.stringify({ ...state, persisted, exportDir, keyring })}\n`,
);
