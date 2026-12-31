import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import Login from './pages/Login';
import Register from './pages/Register';

// Agent Views
import AgentDashboard from './pages/agent/Dashboard';
import { ProfilePage } from './pages/ProfilePage';
import CreateReport from './pages/agent/CreateReport';
import MyReports from './pages/agent/MyReports';
import AgentReportView from './pages/agent/AgentReportView';
import EditReport from './pages/agent/EditReport';

// Authority Views
import AuthorityOverview from './pages/authority/Dashboard';
import IncomingVessels from './pages/authority/IncomingVessels';
import VesselDetails from './pages/authority/VesselDetails';
import { BerthsView } from './pages/authority/BerthsView';
import { CranesView } from './pages/authority/CranesView';
import { YardView } from './pages/authority/YardView';
import { PredictionsView } from './pages/authority/PredictionsView';
import { HistoryView } from './pages/authority/HistoryView';
import { PlannerView } from './pages/authority/PlannerView';
import { RecordsView } from './pages/authority/RecordsView';
import { ResultsView } from './pages/authority/ResultsView';

const ProtectedRoute = ({
  children,
  allowedRole,
}: {
  children: React.ReactNode;
  allowedRole: 'SHIPPING_AGENT' | 'PORT_AUTHORITY';
}) => {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  // After a refresh the sign-in is known a moment before the role is. Wait for it.
  if (!user) return null;
  if (user.role !== allowedRole) {
    return <Navigate to={user.role === 'SHIPPING_AGENT' ? '/agent' : '/authority'} replace />;
  }

  return <>{children}</>;
};

const AppRoutes = () => {
  const { isAuthenticated, user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/"
        element={
          isAuthenticated && !user ? null : isAuthenticated ? (
            <Navigate to={user?.role === 'SHIPPING_AGENT' ? '/agent' : '/authority'} replace />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      {/* Shipping Agent Routes */}
      <Route
        element={
          <ProtectedRoute allowedRole="SHIPPING_AGENT">
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/agent" element={<AgentDashboard />} />
        <Route path="/agent/create-report" element={<CreateReport />} />
        <Route path="/agent/submit" element={<CreateReport />} />
        <Route path="/agent/my-reports" element={<MyReports />} />
        <Route path="/agent/my-vessels" element={<MyReports />} />
        <Route path="/agent/reports/:id/edit" element={<EditReport />} />
        <Route path="/agent/reports/:id" element={<AgentReportView />} />
        <Route path="/agent/profile" element={<ProfilePage />} />
      </Route>

      {/* Port Authority Routes */}
      <Route
        element={
          <ProtectedRoute allowedRole="PORT_AUTHORITY">
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/authority" element={<AuthorityOverview />} />
        <Route path="/authority/vessels" element={<IncomingVessels />} />
        <Route path="/authority/vessels/:id" element={<VesselDetails />} />
        <Route path="/authority/berths" element={<BerthsView />} />
        <Route path="/authority/cranes" element={<CranesView />} />
        <Route path="/authority/yard" element={<YardView />} />
        <Route path="/authority/predictions" element={<PredictionsView />} />
        <Route path="/authority/history" element={<HistoryView />} />
        <Route path="/authority/planner" element={<PlannerView />} />
        <Route path="/authority/results" element={<ResultsView />} />
        <Route path="/authority/records" element={<RecordsView />} />
        <Route path="/authority/profile" element={<ProfilePage />} />
      </Route>

      {/* Catch-all fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
