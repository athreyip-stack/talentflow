import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { EmptyState } from './components/ui';
import { RoleProvider } from './hooks/useRole';
import './index.css';
import AppLayout from './layouts/AppLayout';
import ActivityPage from './pages/Activity';
import ApplicationDetail from './pages/ApplicationDetail';
import Applications from './pages/Applications';
import CandidateDetail from './pages/CandidateDetail';
import Candidates from './pages/Candidates';
import Dashboard from './pages/Dashboard';
import DataImport from './pages/DataImport';
import Recruiters from './pages/Recruiters';
import SettingsPage from './pages/Settings';
import Validation from './pages/Validation';
import Workflow from './pages/Workflow';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <RoleProvider>
        <ToastProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="candidates" element={<Candidates />} />
              <Route path="candidates/:ref" element={<CandidateDetail />} />
              <Route path="applications" element={<Applications />} />
              <Route path="applications/:id" element={<ApplicationDetail />} />
              <Route path="workflow" element={<Workflow />} />
              <Route path="recruiters" element={<Recruiters />} />
              <Route path="import" element={<DataImport />} />
              <Route path="validation" element={<Validation />} />
              <Route path="activity" element={<ActivityPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<EmptyState title="Page not found" message="This page does not exist." action={<Link className="text-sm font-medium text-forest hover:underline" to="/">Go to dashboard</Link>} />} />
            </Route>
          </Routes>
        </ToastProvider>
      </RoleProvider>
    </BrowserRouter>
  </StrictMode>,
);
