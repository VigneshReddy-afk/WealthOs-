'use client';

import { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { formatCompact } from '@/lib/formatters';
import type { NetWorthSnapshot } from '@/types/api';
import { cn } from '@/lib/utils';

type Range = '6M' | '1Y' | 'All';

interface Props {
  snapshots: NetWorthSnapshot[];
}

function filterByRange(data: NetWorthSnapshot[], range: Range): NetWorthSnapshot[] {
  if (range === 'All' || data.length === 0) return data;
  const now = new Date();
  const months = range === '6M' ? 6 : 12;
  const cutoff = new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
  return data.filter((s) => new Date(s.snapshot_date) >= cutoff);
}

function CustomTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="px-3 py-2 rounded-xl text-sm"
      style={{
        background: 'rgba(13,21,38,0.95)',
        border: '1px solid rgba(255,255,255,0.1)',
        backdropFilter: 'blur(12px)',
        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
      }}
    >
      <p className="text-slate-400 text-xs mb-1">
        {typeof label === 'string'
          ? new Date(label).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
          : ''}
      </p>
      <p className="text-white font-bold num-display">{formatCompact(payload[0].value)}</p>
    </div>
  );
}

export function NetWorthChart({ snapshots }: Props) {
  const [range, setRange] = useState<Range>('1Y');
  const filtered = useMemo(() => filterByRange(snapshots, range), [snapshots, range]);

  const chartData = filtered.map((s) => ({
    date: s.snapshot_date,
    value: parseFloat(s.net_worth),
  }));

  return (
    <div className="w-full">
      <div className="flex justify-end gap-1 mb-4">
        {(['6M', '1Y', 'All'] as Range[]).map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={cn(
              'px-3 py-1 rounded-lg text-xs font-semibold transition-all',
              range === r
                ? 'text-black bg-amber-400'
                : 'text-slate-500 hover:text-slate-300 hover:bg-white/[0.06]'
            )}
          >
            {r}
          </button>
        ))}
      </div>

      {chartData.length === 0 ? (
        <div className="h-40 flex items-center justify-center text-slate-600 text-sm">
          No data for this period
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="nwGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) =>
                new Date(v).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
              }
              tick={{ fill: '#475569', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tickFormatter={(v: number) => formatCompact(v)}
              tick={{ fill: '#475569', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#F59E0B"
              strokeWidth={2}
              fill="url(#nwGold)"
              dot={false}
              activeDot={{ r: 4, fill: '#F59E0B', stroke: 'rgba(245,158,11,0.3)', strokeWidth: 4 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
