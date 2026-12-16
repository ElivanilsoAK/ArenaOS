import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ToastProvider';
import { FirebaseProvider } from './context/FirebaseContext';
import { LandingPage } from './pages/LandingPage';

const AdminHubPage = lazy(() =>
  import('./pages/AdminHubPage').then((m) => ({ default: m.AdminHubPage }))
);
const ChampionshipAdminPage = lazy(() =>
  import('./pages/ChampionshipAdminPage').then((m) => ({ default: m.ChampionshipAdminPage }))
);
const LiveSpectatorPage = lazy(() =>
  import('./pages/LiveSpectatorPage').then((m) => ({ default: m.LiveSpectatorPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] flex flex-col items-center justify-center gap-4 px-4"
    >
      <div className="w-10 h-10 rounded-xl bg-[#171619] border border-[#2A282D] flex items-center justify-center">
        <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D2A] animate-pulse" />
      </div>
      <div className="w-36 h-1 rounded-full bg-[#2A282D] overflow-hidden">
        <div className="h-full w-1/2 bg-[#FF4D2A] animate-pulse" />
      </div>
      <p className="text-xs font-medium text-[#8E8985]">Carregando arena...</p>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <ToastProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/admin" element={<AdminHubPage />} />
                <Route path="/admin/:slug" element={<ChampionshipAdminPage />} />
                <Route path="/live/:slug" element={<LiveSpectatorPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
