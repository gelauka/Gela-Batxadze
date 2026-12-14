import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from './session.jsx';
import { useI18n } from './i18n.jsx';
import AppShell from './layout/AppShell.jsx';
import Login from './pages/Login.jsx';
import { EmptyState } from './ui/index.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Products = lazy(() => import('./pages/Products.jsx'));
const Warehouses = lazy(() => import('./pages/Warehouses.jsx'));
const Stock = lazy(() => import('./pages/Stock.jsx'));
const Suppliers = lazy(() => import('./pages/Suppliers.jsx'));
const Purchases = lazy(() => import('./pages/Purchases.jsx'));
const Employees = lazy(() => import('./pages/Employees.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Audit = lazy(() => import('./pages/Audit.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

function BootScreen() {
  return (
    <div className="boot">
      <div className="boot-mark">SF</div>
      <span className="spinner spinner-dark" />
    </div>
  );
}

function Guard({ perm, children }) {
  const { can } = useSession();
  const { t } = useI18n();
  if (perm && !can(perm)) {
    return (
      <div className="page">
        <EmptyState icon="lock" title={t('err.forbidden')} />
      </div>
    );
  }
  return children;
}

function Shell() {
  const { user, loading } = useSession();
  const location = useLocation();
  if (loading) return <BootScreen />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <AppShell />;
}

export default function App() {
  return (
    <Suspense fallback={<BootScreen />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Shell />}>
          <Route
            path="/"
            element={
              <Guard perm="dashboard.view">
                <Dashboard />
              </Guard>
            }
          />
          <Route
            path="/products"
            element={
              <Guard perm="products.view">
                <Products />
              </Guard>
            }
          />
          <Route
            path="/warehouses"
            element={
              <Guard perm="warehouses.view">
                <Warehouses />
              </Guard>
            }
          />
          <Route
            path="/stock"
            element={
              <Guard perm="stock.view">
                <Stock />
              </Guard>
            }
          />
          <Route
            path="/suppliers"
            element={
              <Guard perm="suppliers.view">
                <Suppliers />
              </Guard>
            }
          />
          <Route
            path="/purchases"
            element={
              <Guard perm="purchases.view">
                <Purchases />
              </Guard>
            }
          />
          <Route
            path="/employees"
            element={
              <Guard perm="users.view">
                <Employees />
              </Guard>
            }
          />
          <Route
            path="/reports"
            element={
              <Guard perm="reports.view">
                <Reports />
              </Guard>
            }
          />
          <Route
            path="/audit"
            element={
              <Guard perm="audit.view">
                <Audit />
              </Guard>
            }
          />
          <Route
            path="/settings"
            element={
              <Guard perm="settings.manage">
                <Settings />
              </Guard>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
