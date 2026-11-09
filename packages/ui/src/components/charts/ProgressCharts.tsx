import type { DailyPoint, WeeklyPoint } from '@rm/contracts';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const AXIS = { fontSize: 10, fill: 'var(--fg-muted)' } as const;
const TOOLTIP_STYLE = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  fontSize: 12,
} as const;

interface DailyChartProps {
  data: DailyPoint[];
}

export function DailyChart({ data }: DailyChartProps) {
  const points = data.map((point, index) => ({
    day: index + 1,
    planned: point.planned,
    done: point.done,
  }));
  const totalDone = points.reduce((sum, point) => sum + point.done, 0);
  const totalPlanned = points.reduce((sum, point) => sum + point.planned, 0);

  return (
    <div
      role="img"
      aria-label={`Daily planned versus done tasks. ${totalDone} of ${totalPlanned} tasks done across ${data.length} days.`}
    >
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="day" tick={AXIS} interval={4} stroke="var(--border)" />
          <YAxis allowDecimals={false} tick={AXIS} stroke="var(--border)" width={40} />
          <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(day) => `Day ${day}`} />
          <Bar dataKey="planned" name="Planned" fill="var(--border)" radius={[2, 2, 0, 0]} />
          <Bar dataKey="done" name="Done" fill="var(--accent)" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <p className="sr-only">
        Planned tasks are shown in grey, completed tasks in the accent colour. {totalDone} of{' '}
        {totalPlanned} tasks are done.
      </p>
    </div>
  );
}

interface WeeklyChartProps {
  data: WeeklyPoint[];
}

export function WeeklyChart({ data }: WeeklyChartProps) {
  return (
    <div
      role="img"
      aria-label={`Weekly completion percentage for ${data.length} weeks: ${data
        .map((point) => `week ${point.week} ${point.pct}%`)
        .join(', ')}.`}
    >
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="week" tick={AXIS} stroke="var(--border)" />
          <YAxis domain={[0, 100]} tick={AXIS} stroke="var(--border)" width={40} unit="%" />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [`${value}%`, 'Done']} />
          <Line
            type="monotone"
            dataKey="pct"
            name="Completion"
            stroke="var(--accent)"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
      <p className="sr-only">
        {data.map((point) => `Week ${point.week}: ${point.pct}% complete.`).join(' ')}
      </p>
    </div>
  );
}
