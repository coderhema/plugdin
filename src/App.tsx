import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { WorkspacePage } from './pages/WorkspacePage';
import { AiProvider } from './services/ai/AiProvider';
import { AppStoreProvider } from './state/AppStore';

export default function App() {
  return (
    <AiProvider>
      <AppStoreProvider>
        <HashRouter>
          <Routes>
            <Route path="/" element={<WorkspacePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </AppStoreProvider>
    </AiProvider>
  );
}
