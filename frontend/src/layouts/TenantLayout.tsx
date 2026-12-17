import { Grid, Layout } from 'antd';
import { BellOutlined, FileTextOutlined, HomeOutlined, ProfileOutlined, ThunderboltOutlined, ToolOutlined } from '../components/icons';
import { NavLink, Outlet } from 'react-router-dom';
import { Brand, UserMenu } from './shared';
const nav = [
  { to: '/me', end: true, icon: <HomeOutlined />, label: 'Trang chủ' },
  { to: '/me/contract', icon: <FileTextOutlined />, label: 'Hợp đồng' },
  { to: '/me/meters', icon: <ThunderboltOutlined />, label: 'Chỉ số' },
  { to: '/me/invoices', icon: <ProfileOutlined />, label: 'Hóa đơn' },
  { to: '/me/requests', icon: <ToolOutlined />, label: 'Yêu cầu' },
  { to: '/me/notifications', icon: <BellOutlined />, label: 'Thông báo' },
];
export default function TenantLayout() {
  const wide = Grid.useBreakpoint().md !== false;
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <a className="skip-link" href="#main">Bỏ qua điều hướng</a>
      <Layout.Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', borderBottom: '1px solid var(--c-border)', position: 'sticky', top: 0, zIndex: 50 }}>
        <Brand to="/me" />
        {wide && <nav aria-label="Điều hướng chính" style={{ display: 'flex', gap: 4 }}>
          {nav.map(n => <NavLink key={n.to} to={n.to} end={n.end} style={({ isActive }) => ({ padding: '6px 12px', borderRadius: 10, textDecoration: 'none', fontWeight: 600, color: isActive ? 'var(--c-primary)' : 'var(--c-text-muted)', background: isActive ? 'var(--c-primary-soft)' : 'transparent' })}>{n.label}</NavLink>)}
        </nav>}
        <UserMenu base="/me" />
      </Layout.Header>
      <Layout.Content id="main" style={{ padding: wide ? 28 : 14, paddingBottom: wide ? 28 : 84, maxWidth: 1100, width: '100%', margin: '0 auto' }}><Outlet /></Layout.Content>
      {!wide && <nav className="tenant-bottom" aria-label="Điều hướng dưới">
        {nav.map(n => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>{n.icon}<span>{n.label}</span></NavLink>)}
      </nav>}
    </Layout>
  );
}
