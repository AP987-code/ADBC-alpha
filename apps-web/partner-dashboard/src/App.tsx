import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/use-auth.ts';
import LoginPage from './pages/LoginPage.tsx';
import InboxPage from './pages/InboxPage.tsx';
import ThreadPage from './pages/ThreadPage.tsx';
import ServiceProfilePage from './pages/ServiceProfilePage.tsx';
import TeamPage from './pages/TeamPage.tsx';
import Layout from './components/Layout.tsx';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/inbox" replace />} />
        <Route path="inbox" element={<InboxPage />} />
        <Route path="inbox/:threadId" element={<ThreadPage />} />
        <Route path="service" element={<ServiceProfilePage />} />
        <Route path="team" element={<TeamPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
