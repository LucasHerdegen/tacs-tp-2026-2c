import React from 'react';
import { CloudSun } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-white border-t border-slate-200/80 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm text-slate-500">
        <div className="inline-flex items-center gap-2 font-semibold text-slate-700">
          <CloudSun className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>404 Sol not found</span>
        </div>
        <p>TACS 2026-C2 · Organización climática de actividades grupales</p>
      </div>
    </footer>
  );
};
