'use client';

import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { formatCompact } from '@/lib/formatters';

interface Slice {
  name: string;
  value: number;
  color: string;
}

interface Props {
  data: Slice[];
}

const COLORS = ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a78bfa'];

export function PortfolioDonut({ data }: Props) {
  const nonZero = data.filter((d) => d.value > 0);

  if (nonZero.length === 0) {
    return (
      <div className="h-40 flex items-center justify-center text-slate-500 text-sm">
        No assets recorded
      </div>
    );
  }

  const slices = nonZero.map((d, i) => ({
    ...d,
    color: d.color || COLORS[i % COLORS.length],
  }));

  return (
    <div className="flex items-center gap-4">
      <ResponsiveContainer width={140} height={140}>
        <PieChart>
          <Pie
            data={slices}
            cx="50%"
            cy="50%"
            innerRadius={42}
            outerRadius={62}
            paddingAngle={2}
            dataKey="value"
            strokeWidth={0}
          >
            {slices.map((entry, index) => (
              <Cell key={index} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              color: '#f1f5f9',
            }}
            formatter={(value) => [formatCompact(Number(value)), '']}
          />
        </PieChart>
      </ResponsiveContainer>

      <div className="flex flex-col gap-2 min-w-0">
        {slices.map((s, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ background: s.color }}
            />
            <span className="text-slate-400 truncate">{s.name}</span>
            <span className="text-slate-200 ml-auto pl-2 font-medium">
              {formatCompact(s.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
