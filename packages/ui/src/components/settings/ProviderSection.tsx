import type { AppSettings, ProviderId } from '@rm/contracts';
import { useState } from 'react';

import { useClearApiKey, useModels, useProviderStatus, useSetApiKey } from '../../api/hooks';
import { useToast } from '../toast';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Field } from '../ui/label';
import { Select } from '../ui/select';

const PROVIDERS: { id: ProviderId; label: string }[] = [
  { id: 'ollama', label: 'Ollama (local)' },
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'claude', label: 'Anthropic Claude' },
];

interface ProviderSectionProps {
  settings: AppSettings;
  secretAvailable: boolean;
  commit: (patch: Partial<AppSettings>) => void;
}

export function ProviderSection({ settings, secretAvailable, commit }: ProviderSectionProps) {
  const { toast } = useToast();
  const models = useModels(settings.provider);
  const status = useProviderStatus();
  const setKey = useSetApiKey();
  const clearKey = useClearApiKey();
  const [keyDraft, setKeyDraft] = useState('');

  const cloudProvider = settings.provider === 'ollama' ? null : settings.provider;
  const configured = cloudProvider ? (status.data?.[cloudProvider]?.configured ?? false) : false;
  const currentModel = settings.models[settings.provider] ?? '';
  const modelOptions = models.data ?? [];

  async function testConnection() {
    const result = await status.refetch();
    const entry = result.data?.[settings.provider];
    if (!entry) {
      toast('Could not check providers', 'error');
      return;
    }
    if (!entry.configured) {
      toast(`${settings.provider} is not configured yet`, 'error');
    } else if (entry.reachable === false) {
      toast(`${settings.provider} is configured but unreachable`, 'error');
    } else {
      toast(`${settings.provider} is ready`, 'success');
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>AI provider</CardTitle>
          <CardDescription>
            Ollama runs locally. Cloud providers send your report text off-device.
          </CardDescription>
        </div>
        {configured ? <Badge variant="success">Key saved</Badge> : null}
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Provider" htmlFor="settings-provider">
            <Select
              id="settings-provider"
              value={settings.provider}
              onChange={(event) => commit({ provider: event.target.value as ProviderId })}
            >
              {PROVIDERS.map((provider) => (
                <option
                  key={provider.id}
                  value={provider.id}
                  disabled={provider.id !== 'ollama' && !secretAvailable}
                >
                  {provider.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Model" htmlFor="settings-model" hint="Models come from the provider.">
            <Select
              id="settings-model"
              value={currentModel}
              onChange={(event) =>
                commit({ models: { ...settings.models, [settings.provider]: event.target.value } })
              }
            >
              {currentModel && !modelOptions.includes(currentModel) ? (
                <option value={currentModel}>{currentModel}</option>
              ) : null}
              {modelOptions.length === 0 ? <option value="">No models found</option> : null}
              {modelOptions.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {settings.provider === 'ollama' ? (
          <Field label="Ollama URL" htmlFor="settings-ollama-url">
            <Input
              id="settings-ollama-url"
              type="url"
              defaultValue={settings.ollamaUrl}
              onBlur={(event) => commit({ ollamaUrl: event.target.value.trim() })}
            />
          </Field>
        ) : null}

        {cloudProvider ? (
          <div className="flex flex-col gap-2 rounded-card border border-border p-3">
            <Field
              label={`${cloudProvider} API key`}
              htmlFor="settings-api-key"
              hint="Stored in the OS keyring. It is never shown again after saving."
            >
              <Input
                id="settings-api-key"
                type="password"
                autoComplete="off"
                value={keyDraft}
                placeholder={configured ? 'Enter a new key to replace it' : 'Paste your API key'}
                disabled={!secretAvailable || setKey.isPending}
                onChange={(event) => setKeyDraft(event.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={!secretAvailable || !keyDraft.trim() || setKey.isPending}
                onClick={() => {
                  setKey.mutate(
                    { provider: cloudProvider, key: keyDraft },
                    {
                      onSuccess: () => {
                        setKeyDraft('');
                        toast('API key saved', 'success');
                      },
                      onError: (error) =>
                        toast(
                          error instanceof Error ? error.message : 'Could not save key',
                          'error',
                        ),
                    },
                  );
                }}
              >
                Save key
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!configured || clearKey.isPending}
                onClick={() => {
                  clearKey.mutate(cloudProvider, {
                    onSuccess: () => toast('API key cleared', 'success'),
                    onError: (error) =>
                      toast(
                        error instanceof Error ? error.message : 'Could not clear key',
                        'error',
                      ),
                  });
                }}
              >
                Clear key
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void testConnection()}
            disabled={status.isFetching}
          >
            {status.isFetching ? 'Testing…' : 'Test connection'}
          </Button>
          {status.data ? (
            <span className="text-[11px] text-fg-muted">
              {status.data[settings.provider]?.message ??
                (status.data[settings.provider]?.configured ? 'Configured' : 'Not configured')}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
