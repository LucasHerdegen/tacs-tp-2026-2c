import React from 'react';
import { Card, CardBody } from './Card';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse motion-reduce:animate-none rounded-lg bg-slate-200/80 ${className}`.trim()}
  />
);

export const ActivityCardSkeleton: React.FC = () => (
  <Card className="flex flex-col">
    <CardBody className="flex-grow space-y-4">
      <div className="flex justify-between items-start gap-3">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <div className="space-y-2 pt-1">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </CardBody>
    <div className="bg-slate-50/80 px-5 py-3.5 border-t border-slate-100 flex justify-between items-center">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-8 w-24 rounded-lg" />
    </div>
  </Card>
);

export const ActivityDetailSkeleton: React.FC = () => (
  <div className="max-w-6xl mx-auto space-y-6" aria-label="Cargando detalle de actividad" role="status">
    <Skeleton className="h-4 w-44" />
    <Card>
      <CardBody className="space-y-4">
        <div className="flex gap-2">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-4 w-48" />
      </CardBody>
    </Card>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-6">
        <Card>
          <CardBody className="space-y-4">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </CardBody>
        </Card>
      </div>
      <div className="lg:col-span-5 space-y-6">
        <Card>
          <CardBody className="space-y-4">
            <Skeleton className="h-6 w-40" />
            <div className="grid grid-cols-3 gap-3">
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-20 rounded-xl" />
            </div>
            <Skeleton className="h-24 rounded-xl" />
          </CardBody>
        </Card>
      </div>
    </div>
  </div>
);

export const AdminStatsSkeleton: React.FC = () => (
  <div className="space-y-8" aria-label="Cargando estadísticas" role="status">
    <div className="flex justify-between items-end">
      <div className="space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-80" />
      </div>
      <Skeleton className="h-10 w-28 rounded-xl" />
    </div>
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <Card key={idx}>
          <CardBody className="space-y-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-20" />
            <Skeleton className="h-2 w-full rounded-full" />
          </CardBody>
        </Card>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {Array.from({ length: 2 }).map((_, idx) => (
        <Card key={idx}>
          <CardBody className="space-y-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </CardBody>
        </Card>
      ))}
    </div>
  </div>
);

export const AdminUsersSkeleton: React.FC = () => (
  <div className="space-y-6" aria-label="Cargando usuarios" role="status">
    <div className="space-y-2">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80" />
    </div>
    <Card>
      <CardBody className="space-y-4">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 py-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-9 w-36 rounded-xl" />
          </div>
        ))}
      </CardBody>
    </Card>
  </div>
);
