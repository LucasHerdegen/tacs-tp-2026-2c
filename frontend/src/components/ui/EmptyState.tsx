import React from 'react';
import { Card, CardBody } from './Card';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <Card className={`border-dashed border-2 border-slate-200 bg-white/70 ${className}`.trim()}>
      <CardBody className="flex flex-col items-center justify-center text-center py-10 px-6">
        <div
          aria-hidden="true"
          className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3.5 border border-indigo-100"
        >
          {icon}
        </div>
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
        {description && (
          <p className="text-sm text-slate-500 mt-1.5 max-w-md">{description}</p>
        )}
        {action && <div className="mt-5">{action}</div>}
      </CardBody>
    </Card>
  );
};
