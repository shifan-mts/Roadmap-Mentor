import type { ParseIssue, RoadmapSummary } from '@rm/contracts';
import { FileUp, Upload } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';

import { useImportRoadmap, usePickMarkdownFile, useValidateRoadmap } from '../../api/hooks';
import { useToast } from '../toast';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Field } from '../ui/label';
import { Textarea } from '../ui/input';

interface ValidationState {
  issues: ParseIssue[];
  summary?: RoadmapSummary;
}

function IssueList({ title, issues }: { title: string; issues: ParseIssue[] }) {
  if (issues.length === 0) return null;
  const isError = issues[0]?.severity === 'error';
  return (
    <div role={isError ? 'alert' : 'status'}>
      <h3 className="text-xs font-semibold text-fg-muted">{title}</h3>
      <ul className="mt-1 space-y-1">
        {issues.map((issue) => (
          <li
            key={`${issue.line}-${issue.code}`}
            className="flex flex-wrap items-baseline gap-2 rounded-card bg-surface-muted px-2 py-1 text-xs"
          >
            <Badge variant={isError ? 'danger' : 'warning'}>Line {issue.line}</Badge>
            <span>{issue.message}</span>
            <span className="ml-auto font-mono text-[10px] text-fg-muted">{issue.code}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ImportPanel() {
  const { toast } = useToast();
  const validate = useValidateRoadmap();
  const importRoadmap = useImportRoadmap();
  const pick = usePickMarkdownFile();
  const fileInput = useRef<HTMLInputElement>(null);

  const [markdown, setMarkdown] = useState('');
  const [validation, setValidation] = useState<ValidationState | null>(null);
  const [dragging, setDragging] = useState(false);

  const errors = validation?.issues.filter((issue) => issue.severity === 'error') ?? [];
  const warnings = validation?.issues.filter((issue) => issue.severity === 'warning') ?? [];
  const canImport = validation !== null && errors.length === 0;

  async function runValidation(text: string) {
    if (!text.trim()) {
      setValidation(null);
      return;
    }
    try {
      setValidation(await validate.mutateAsync(text));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Validation failed', 'error');
    }
  }

  async function loadFile(file: File) {
    const text = await file.text();
    setMarkdown(text);
    setValidation(null);
    await runValidation(text);
  }

  async function chooseFile() {
    try {
      const result = await pick.mutateAsync();
      if (result) {
        setMarkdown(result.content);
        setValidation(null);
        await runValidation(result.content);
        return;
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not open the file', 'error');
      return;
    }
    // No native dialog (browser demo): fall back to a hidden file input.
    fileInput.current?.click();
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files.item(0);
    if (!file) return;
    void loadFile(file);
  }

  async function handleImport() {
    try {
      const summary = await importRoadmap.mutateAsync(markdown);
      toast(`Imported ${summary.title} · ${summary.addedTasks} tasks`, 'success');
      setMarkdown('');
      setValidation(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Import failed', 'error');
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Import a roadmap</CardTitle>
          <CardDescription>
            Paste Markdown or drop a .md file. Validate before importing.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={
            dragging
              ? 'rounded-card border border-dashed border-accent bg-accent/5 p-2'
              : 'rounded-card border border-dashed border-transparent p-2'
          }
        >
          <Field label="Roadmap Markdown" htmlFor="roadmap-markdown">
            <Textarea
              id="roadmap-markdown"
              rows={10}
              value={markdown}
              placeholder={
                '# My roadmap\n\n## Day 1 — Basics\n- [ ] Read the intro\n- [ ] Build a demo'
              }
              onChange={(event) => {
                setMarkdown(event.target.value);
                setValidation(null);
              }}
            />
          </Field>
          <p className="mt-1 text-[11px] text-fg-muted">Drop a .md file anywhere in this box.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={chooseFile} disabled={pick.isPending}>
            <FileUp aria-hidden="true" className="h-4 w-4" />
            Choose file…
          </Button>
          <Button
            variant="secondary"
            onClick={() => void runValidation(markdown)}
            disabled={!markdown.trim() || validate.isPending}
          >
            {validate.isPending ? 'Validating…' : 'Validate'}
          </Button>
          <Button onClick={handleImport} disabled={!canImport || importRoadmap.isPending}>
            <Upload aria-hidden="true" className="h-4 w-4" />
            {importRoadmap.isPending ? 'Importing…' : 'Import roadmap'}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".md,text/markdown,text/plain"
            className="hidden"
            aria-label="Roadmap file"
            onChange={(event) => {
              const file = event.target.files?.item(0);
              if (file) void loadFile(file);
              event.target.value = '';
            }}
          />
        </div>

        {validation ? (
          <div className="space-y-3">
            <IssueList title={`Errors (${errors.length})`} issues={errors} />
            <IssueList title={`Warnings (${warnings.length})`} issues={warnings} />
            {errors.length === 0 ? (
              <p className="text-xs text-success" role="status">
                Looks good — {validation.summary?.totalTasks ?? 0} tasks in{' '}
                {validation.summary?.durationDays ?? 0} days. Ready to import.
              </p>
            ) : (
              <p className="text-xs text-fg-muted">Fix the errors above to enable importing.</p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
