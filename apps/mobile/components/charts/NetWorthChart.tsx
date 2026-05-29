import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { VictoryArea, VictoryChart, VictoryAxis } from 'victory-native';
import { C } from '@/constants/colors';
import { formatCompact } from '@/lib/formatters';
import type { NetWorthSnapshot } from '@/types/api';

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

export function NetWorthChart({ snapshots }: Props) {
  const [range, setRange] = useState<Range>('1Y');
  const { width } = useWindowDimensions();
  const chartWidth = width - 48;

  const filtered = useMemo(() => filterByRange(snapshots, range), [snapshots, range]);

  const chartData = filtered.map((s) => ({
    x: s.snapshot_date,
    y: parseFloat(s.net_worth),
  }));

  const ranges: Range[] = ['6M', '1Y', 'All'];

  return (
    <View>
      <View style={styles.toggleRow}>
        {ranges.map((r) => (
          <TouchableOpacity
            key={r}
            onPress={() => setRange(r)}
            style={[styles.toggleBtn, range === r && styles.toggleActive]}
          >
            <Text style={[styles.toggleText, range === r && styles.toggleTextActive]}>
              {r}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {chartData.length < 2 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No data for this period</Text>
        </View>
      ) : (
        <VictoryChart
          width={chartWidth}
          height={180}
          padding={{ top: 8, bottom: 36, left: 62, right: 8 }}
        >
          <VictoryAxis
            tickFormat={(d: string) =>
              new Date(d).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
            }
            style={{
              axis: { stroke: 'transparent' },
              tickLabels: { fill: C.slate500, fontSize: 10 },
            }}
            tickCount={4}
          />
          <VictoryAxis
            dependentAxis
            tickFormat={(v: number) => formatCompact(v)}
            style={{
              axis: { stroke: 'transparent' },
              tickLabels: { fill: C.slate500, fontSize: 10 },
              grid: { stroke: C.slate800, strokeDasharray: '4,4' },
            }}
            tickCount={4}
          />
          <VictoryArea
            data={chartData}
            interpolation="monotoneX"
            style={{
              data: {
                stroke: C.indigo,
                strokeWidth: 2,
                fill: 'rgba(99,102,241,0.15)',
              },
            }}
          />
        </VictoryChart>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
    marginBottom: 8,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: C.card,
  },
  toggleActive: {
    backgroundColor: C.indigo,
  },
  toggleText: {
    color: C.slate400,
    fontSize: 12,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: C.white,
  },
  empty: {
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: C.slate500,
    fontSize: 13,
  },
});
