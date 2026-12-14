import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ArcadeProvider } from './store/arcade';
import { Navbar } from './components/Navbar';
import { PlayerModal } from './components/PlayerModal';
import { SettingsModal } from './components/SettingsModal';
import { HomePage } from './pages/HomePage';
import { GamePage } from './pages/GamePage';
import { RankingsPage } from './pages/RankingsPage';
import { ProfilePage } from './pages/ProfilePage';

export const App: React.FC = () => {
  return (
    <HashRouter>
      <ArcadeProvider>
        <div className="min-h-screen arcade-grid-bg flex flex-col">
          <Navbar />
          <div className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/jogar/:slug" element={<GamePage />} />
              <Route path="/rankings" element={<RankingsPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
          <footer className="border-t border-[#211c42] bg-[#07060f]/90 py-4 px-4 text-center text-sm text-[#8a86b0]">
            ARCADE RETRO – Central de Minigames • Os clássicos nunca saem de moda.
          </footer>
          <PlayerModal />
          <SettingsModal />
        </div>
      </ArcadeProvider>
    </HashRouter>
  );
};

export default App;
