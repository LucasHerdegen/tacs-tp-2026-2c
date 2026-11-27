import React from 'react';

export type ProgressVariant = 'primary' | 'success' | 'warning' | 'error' | 'info' | 'purple' | 'neutral';

interface ProgressBarProps {
  value: number;
  max?: number;
  variant?: ProgressVariant;
  label: string;
  className?: string;
}

const FILL_COLORS: Record<ProgressVariant, string> = {
  primary: '#4f46e5',
  success: '#059669',
  warning: '#d97706',
  error: '#e11d48',
  info: '#4f46e5',
  purple: '#7c3aed',
  neutral: '#64748b',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  variant = 'primary',
  label,
  className = '',
}) => {
  const safeMax = max > 0 ? max : 100;
  const clampedValue = Math.min(safeMax, Math.max(0, value));
  const style = {
    '--progress-fill': FILL_COLORS[variant],
  } as React.CSSProperties;

  return (
    <progress
      aria-label={label}
      className={`ui-progress ${className}`.trim()}
      max={safeMax}
      style={style}
      value={clampedValue}
    />
  );
};
