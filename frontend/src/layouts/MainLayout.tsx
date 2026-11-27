import React, { useSyncExternalStore } from 'react';
import { Loader2 } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { getIsSlowRequestSnapshot, subscribeSlowRequest } from '../lib/api';

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const isSlowRequest = useSyncExternalStore(
    subscribeSlowRequest,
    getIsSlowRequestSnapshot,
    () => false,
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <a href="#contenido-principal" className="skip-link">
        Saltar al contenido principal
      </a>

      <Navbar />

      {isSlowRequest && (
        <div
          role="status"
          aria-live="polite"
          className="bg-indigo-50 border-b border-indigo-200/80 text-indigo-950"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-center gap-2.5 text-xs sm:text-sm font-medium">
            <Loader2
              className="h-4 w-4 text-indigo-600 animate-spin motion-reduce:animate-none shrink-0"
              aria-hidden="true"
            />
            <span>
              El servidor está iniciando (puede demorar unos segundos la primera vez). Aguardá un instante…
            </span>
          </div>
        </div>
      )}

      <main
        id="contenido-principal"
        tabIndex={-1}
        className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 w-full focus:outline-none"
      >
        {children}
      </main>

      <Footer />
    </div>
  );
};
