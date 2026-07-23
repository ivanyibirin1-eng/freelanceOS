import { Routes, Route } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ClientsPage from './pages/ClientsPage.jsx';
import ClientDetailPage from './pages/ClientDetailPage.jsx';
import ProjectDetailPage from './pages/ProjectDetailPage.jsx';
import GenerateInvoicePage from './pages/GenerateInvoicePage.jsx';
import InvoicesPage from './pages/InvoicesPage.jsx';
import SessionsPage from './pages/SessionsPage.jsx';
import InvoiceDetailPage from './pages/InvoiceDetailPage.jsx';
import InvoicePrintPage from './pages/InvoicePrintPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">
        Cargando…
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route path="/facturas/:invoiceId/imprimir" element={<InvoicePrintPage />} />
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/clientes" element={<ClientsPage />} />
        <Route path="/clientes/:clientId" element={<ClientDetailPage />} />
        <Route path="/clientes/:clientId/facturar" element={<GenerateInvoicePage />} />
        <Route path="/proyectos/:projectId" element={<ProjectDetailPage />} />
        <Route path="/sesiones" element={<SessionsPage />} />
        <Route path="/facturas" element={<InvoicesPage />} />
        <Route path="/facturas/:invoiceId" element={<InvoiceDetailPage />} />
        <Route path="/ajustes" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
