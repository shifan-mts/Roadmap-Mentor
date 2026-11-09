import type { AppSettings } from '@rm/contracts';
import type { ReactNode } from 'react';

import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Toggle } from '../ui/toggle';

interface PreferencesSectionProps {
  settings: AppSettings;
  commit: (patch: Partial<AppSettings>) => void;
  onThemeChange: (theme: AppSettings['theme']) => void;
}

function Row({
  id,
  label,
  description,
  children,
}: {
  id?: string;
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div>
        <Label htmlFor={id} className="mb-0">
          {label}
        </Label>
        {description ? <p className="mt-0.5 text-[11px] text-fg-muted">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}

const THEMES: { value: AppSettings['theme']; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function PreferencesSection({ settings, commit, onThemeChange }: PreferencesSectionProps) {
  const { reminder, research } = settings;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Reminders</CardTitle>
            <CardDescription>Desktop nudges to keep the streak alive.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Row
            id="reminder-enabled"
            label="Daily reminder"
            description="Notify me at a fixed time."
          >
            <Toggle
              id="reminder-enabled"
              checked={reminder.enabled}
              onCheckedChange={(enabled) => commit({ reminder: { ...reminder, enabled } })}
            />
          </Row>
          <Row id="reminder-time" label="Reminder time">
            <Input
              id="reminder-time"
              type="time"
              className="w-32"
              defaultValue={reminder.time}
              disabled={!reminder.enabled}
              onBlur={(event) => {
                const time = event.target.value;
                if (!time) {
                  event.target.value = reminder.time;
                  return;
                }
                commit({ reminder: { ...reminder, time } });
              }}
            />
          </Row>
          <Row
            id="evening-check"
            label="Evening check-in"
            description="A second nudge to log what you did."
          >
            <Toggle
              id="evening-check"
              checked={reminder.eveningCheck}
              onCheckedChange={(eveningCheck) =>
                commit({ reminder: { ...reminder, eveningCheck } })
              }
            />
          </Row>
          <Row id="evening-time" label="Evening time">
            <Input
              id="evening-time"
              type="time"
              className="w-32"
              defaultValue={reminder.eveningTime}
              disabled={!reminder.enabled || !reminder.eveningCheck}
              onBlur={(event) => {
                const eveningTime = event.target.value;
                if (!eveningTime) {
                  event.target.value = reminder.eveningTime;
                  return;
                }
                commit({ reminder: { ...reminder, eveningTime } });
              }}
            />
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>One accent colour, two themes.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-1" role="group" aria-label="Theme">
            {THEMES.map((theme) => (
              <Button
                key={theme.value}
                size="sm"
                variant={settings.theme === theme.value ? 'primary' : 'outline'}
                aria-pressed={settings.theme === theme.value}
                onClick={() => onThemeChange(theme.value)}
              >
                {theme.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Research</CardTitle>
            <CardDescription>Where mentor evidence is gathered from.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Row
            id="research-enabled"
            label="Use external sources"
            description="Attach real links to mentor advice."
          >
            <Toggle
              id="research-enabled"
              checked={research.enabled}
              onCheckedChange={(enabled) => commit({ research: { ...research, enabled } })}
            />
          </Row>
          <Row id="research-se" label="Stack Exchange">
            <Toggle
              id="research-se"
              checked={research.stackexchange}
              disabled={!research.enabled}
              onCheckedChange={(stackexchange) =>
                commit({ research: { ...research, stackexchange } })
              }
            />
          </Row>
          <Row id="research-hn" label="Hacker News">
            <Toggle
              id="research-hn"
              checked={research.hackernews}
              disabled={!research.enabled}
              onCheckedChange={(hackernews) => commit({ research: { ...research, hackernews } })}
            />
          </Row>
          <Row label="Reddit" description="Coming in a later version.">
            <Badge variant="outline">Coming later</Badge>
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>App behaviour</CardTitle>
            <CardDescription>How Roadmap Mentor runs on your desktop.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <Row id="autostart" label="Start on login" description="Launch the app when you sign in.">
            <Toggle
              id="autostart"
              checked={settings.autostart}
              onCheckedChange={(autostart) => commit({ autostart })}
            />
          </Row>
          <Row
            id="hide-tray"
            label="Keep running in the tray"
            description="Closing the window hides it instead of quitting."
          >
            <Toggle
              id="hide-tray"
              checked={settings.hideToTrayOnClose}
              onCheckedChange={(hideToTrayOnClose) => commit({ hideToTrayOnClose })}
            />
          </Row>
          <Row
            id="confirm-cloud"
            label="Confirm before cloud send"
            description="Show the payload preview before sending to Gemini, OpenAI or Claude."
          >
            <Toggle
              id="confirm-cloud"
              checked={settings.confirmBeforeCloudSend}
              onCheckedChange={(confirmBeforeCloudSend) => commit({ confirmBeforeCloudSend })}
            />
          </Row>
        </CardContent>
      </Card>
    </div>
  );
}
