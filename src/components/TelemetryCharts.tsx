import React from 'react';

interface AreaChartProps {
  values: number[];
  color?: string;
  unit?: string;
  height?: number;
}

export const AreaSparkChart: React.FC<AreaChartProps> = ({
  values,
  color = '#1F5BD8',
  unit = '',
  height = 200,
}) => {
  const safe = values.length > 1 ? values : [0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const width = 560;
  const padY = 18;
  const padX = 12;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const pts = safe.map((v, i) => {
    const x = padX + (i / (safe.length - 1)) * plotW;
    const y = padY + (1 - (v - min) / span) * plotH;
    return [x, y] as const;
  });

  const linePath = pts
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${(height - padY).toFixed(
    1
  )} L${pts[0][0].toFixed(1)},${(height - padY).toFixed(1)} Z`;

  const last = pts[pts.length - 1];
  const gradId = `grad_${color.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 mb-1.5 tabular-nums">
        <span>
          Min {min.toFixed(1)}
          {unit ? ` ${unit}` : ''}
        </span>
        <span>
          Latest {safe[safe.length - 1].toFixed(1)}
          {unit ? ` ${unit}` : ''}
        </span>
        <span>
          Max {max.toFixed(1)}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.2, 0.5, 0.8].map((ratio) => {
          const y = padY + ratio * plotH;
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#E2E8F0"
              strokeDasharray="4 4"
              strokeWidth={1}
            />
          );
        })}
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path d={linePath} fill="none" stroke={color} strokeWidth={2.4} strokeLinejoin="round" />
        <circle cx={last[0]} cy={last[1]} r={4.5} fill="#ffffff" stroke={color} strokeWidth={2.5} />
      </svg>
    </div>
  );
};

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export const DonutChart: React.FC<{
  segments: DonutSegment[];
  centerValue: string | number;
  centerLabel: string;
}> = ({ segments, centerValue, centerLabel }) => {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const radius = 44;
  const circ = 2 * Math.PI * radius;

  const slices = segments.reduce<Array<DonutSegment & { dash: number; offset: number }>>(
    (acc, seg) => {
      const prevLen = acc.reduce((sum, item) => sum + item.dash, 0);
      const dash = (seg.value / total) * circ;
      acc.push({ ...seg, dash, offset: -prevLen });
      return acc;
    },
    []
  );

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r={radius} fill="none" stroke="#EDF0F3" strokeWidth="14" />
          {slices.map((s) => (
            <circle
              key={s.label}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth="14"
              strokeDasharray={`${s.dash} ${circ - s.dash}`}
              strokeDashoffset={s.offset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {centerValue}
          </span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1.5 flex-1 min-w-0 max-h-48 overflow-y-auto pr-1">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 truncate text-slate-700">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
              {s.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
