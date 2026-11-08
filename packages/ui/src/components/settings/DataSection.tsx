import { AlertTriangle, FolderOpen } from 'lucide-react';

import { useAppInfo } from '../../api/hooks';
import { ErrorState, Loading } from '../states';
import { Badge } from '../ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

export function DataSection() {
  const info = useAppInfo();

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Data & privacy</CardTitle>
          <CardDescription>
            Everything stays on this machine unless you pick a cloud provider.
          </CardDescription>
        </div>
        {info.data ? <Badge variant="outline">v{info.data.version}</Badge> : null}
      </CardHeader>
      <CardContent>
        {info.isPending ? <Loading label="Loading app info…" /> : null}
        {info.isError ? (
          <ErrorState
            message={info.error instanceof Error ? info.error.message : undefined}
            onRetry={() => void info.refetch()}
          />
        ) : null}
        {info.data ? (
          <>
            <div className="flex items-start gap-2 text-xs">
              <FolderOpen aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 text-fg-muted" />
              <div>
                <p className="font-medium">Data folder</p>
                <p className="break-all font-mono text-[11px] text-fg-muted">{info.data.dataDir}</p>
              </div>
            </div>
            {!info.data.secretStoreAvailable ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-card border border-warning/40 bg-warning/10 p-3 text-xs text-warning"
              >
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  No OS keyring is available, so cloud API keys cannot be stored. Ollama works
                  offline without a key.
                </p>
              </div>
            ) : null}
            <p className="text-[11px] text-fg-muted">
              Journal text, roadmaps and reports are stored in SQLite on this device.
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
