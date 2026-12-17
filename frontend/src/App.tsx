import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Spin } from 'antd';
import OwnerLayout from './layouts/OwnerLayout';
import TenantLayout from './layouts/TenantLayout';
import { RequireRole } from './auth';
const L = (f: () => Promise<any>) => lazy(f);
const Landing = lazy(() => import('./pages/Landing'));
const Login = L(() => import('./pages/Login')), AcceptInvite = L(() => import('./pages/AcceptInvite')), About = L(() => import('./pages/About')), NotFound = L(() => import('./pages/NotFound')), Account = L(() => import('./pages/Account'));
const Settings = L(() => import('./pages/owner/Settings'));
const Branches = L(() => import('./pages/owner/Branches')), Rooms = L(() => import('./pages/owner/Rooms')), RoomDetail = L(() => import('./pages/owner/RoomDetail')), Tenants = L(() => import('./pages/owner/Tenants')), TenantDetail = L(() => import('./pages/owner/TenantDetail'));
const Contracts = L(() => import('./pages/owner/Contracts')), ContractCreate = L(() => import('./pages/owner/ContractCreate')), ContractDetail = L(() => import('./pages/owner/ContractDetail')), ContractTerminate = L(() => import('./pages/owner/ContractTerminate')), Services = L(() => import('./pages/owner/Services'));
const MeterReadings = L(() => import('./pages/owner/MeterReadings')), Invoices = L(() => import('./pages/owner/Invoices')), InvoiceDetail = L(() => import('./pages/owner/InvoiceDetail')), Payments = L(() => import('./pages/owner/Payments')), Expenses = L(() => import('./pages/owner/Expenses'));
const Dashboard = L(() => import('./pages/owner/Dashboard')), Reports = L(() => import('./pages/owner/Reports')), Requests = L(() => import('./pages/owner/Requests')), Notifications = L(() => import('./pages/owner/Notifications'));
const Home = L(() => import('./pages/tenant/Home')), MyContract = L(() => import('./pages/tenant/MyContract')), MyReadings = L(() => import('./pages/tenant/MyReadings')), MyInvoices = L(() => import('./pages/tenant/MyInvoices')), MyInvoiceDetail = L(() => import('./pages/tenant/MyInvoiceDetail')), MyRequests = L(() => import('./pages/tenant/MyRequests')), MyNotifications = L(() => import('./pages/tenant/MyNotifications'));

export default function App() {
  return (
    <Suspense fallback={<div style={{ padding: 80, textAlign: 'center' }}><Spin size="large" /></div>}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/invite" element={<AcceptInvite />} />
        <Route path="/about" element={<About />} />
        <Route path="/app" element={<RequireRole role="OWNER"><OwnerLayout /></RequireRole>}>
          <Route index element={<Dashboard />} />
          <Route path="branches" element={<Branches />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="rooms/:id" element={<RoomDetail />} />
          <Route path="tenants" element={<Tenants />} />
          <Route path="tenants/:id" element={<TenantDetail />} />
          <Route path="contracts" element={<Contracts />} />
          <Route path="contracts/new" element={<ContractCreate />} />
          <Route path="contracts/:id" element={<ContractDetail />} />
          <Route path="contracts/:id/terminate" element={<ContractTerminate />} />
          <Route path="services" element={<Services />} />
          <Route path="meters" element={<MeterReadings />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="invoices/:id" element={<InvoiceDetail />} />
          <Route path="payments" element={<Payments />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="reports" element={<Reports />} />
          <Route path="requests" element={<Requests />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<Settings />} />
          <Route path="account" element={<Account />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="/me" element={<RequireRole role="TENANT"><TenantLayout /></RequireRole>}>
          <Route index element={<Home />} />
          <Route path="contract" element={<MyContract />} />
          <Route path="meters" element={<MyReadings />} />
          <Route path="invoices" element={<MyInvoices />} />
          <Route path="invoices/:id" element={<MyInvoiceDetail />} />
          <Route path="requests" element={<MyRequests />} />
          <Route path="notifications" element={<MyNotifications />} />
          <Route path="account" element={<Account />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
