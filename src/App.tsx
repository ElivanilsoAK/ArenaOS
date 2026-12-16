import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ToastProvider';
import { FirebaseProvider } from './context/FirebaseContext';
import { LandingPage } from './pages/LandingPage';
import { AdminHubPage } from './pages/AdminHubPage';
import { ChampionshipAdminPage } from './pages/ChampionshipAdminPage';
import { LiveSpectatorPage } from './pages/LiveSpectatorPage';
import { NotFoundPage } from './pages/NotFoundPage';

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/admin" element={<AdminHubPage />} />
              <Route path="/admin/:slug" element={<ChampionshipAdminPage />} />
              <Route path="/live/:slug" element={<LiveSpectatorPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
