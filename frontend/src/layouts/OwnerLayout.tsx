import { useState } from 'react';
import { Button, Drawer, Grid, Layout, Menu } from 'antd';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ApartmentOutlined, AppstoreOutlined, BarChartOutlined, BellOutlined, DashboardOutlined, DollarOutlined, FileTextOutlined, HomeOutlined, MenuOutlined, SettingOutlined, TeamOutlined, ThunderboltOutlined, ToolOutlined, WalletOutlined, ProfileOutlined, CreditCardOutlined, ShopOutlined } from '../components/icons';
import { Brand, UserMenu } from './shared';
const g = (label: string, children: any[]) => ({ type: 'group' as const, label, children });
const items = [
  { key: '/app', icon: <DashboardOutlined />, label: 'Tổng quan' },
  g('Tài sản', [
    { key: '/app/branches', icon: <ShopOutlined />, label: 'Dãy trọ' },
    { key: '/app/rooms', icon: <HomeOutlined />, label: 'Phòng' },
    { key: '/app/tenants', icon: <TeamOutlined />, label: 'Người thuê' },
  ]),
  g('Hợp đồng', [
    { key: '/app/contracts', icon: <FileTextOutlined />, label: 'Hợp đồng' },
    { key: '/app/services', icon: <AppstoreOutlined />, label: 'Dịch vụ & giá' },
  ]),
  g('Thu chi', [
    { key: '/app/meters', icon: <ThunderboltOutlined />, label: 'Chỉ số điện nước' },
    { key: '/app/invoices', icon: <ProfileOutlined />, label: 'Hóa đơn' },
    { key: '/app/payments', icon: <CreditCardOutlined />, label: 'Thanh toán' },
    { key: '/app/expenses', icon: <WalletOutlined />, label: 'Chi phí' },
  ]),
  g('Vận hành', [
    { key: '/app/requests', icon: <ToolOutlined />, label: 'Yêu cầu' },
    { key: '/app/notifications', icon: <BellOutlined />, label: 'Thông báo' },
    { key: '/app/reports', icon: <BarChartOutlined />, label: 'Báo cáo' },
  ]),
  g('Hệ thống', [{ key: '/app/settings', icon: <SettingOutlined />, label: 'Cài đặt' }]),
];
const keys = ['/app/branches', '/app/rooms', '/app/tenants', '/app/contracts', '/app/services', '/app/meters', '/app/invoices', '/app/payments', '/app/expenses', '/app/requests', '/app/notifications', '/app/reports', '/app/settings'];
export default function OwnerLayout() {
  const { pathname } = useLocation(); const nav = useNavigate(); const [open, setOpen] = useState(false);
  const wide = Grid.useBreakpoint().lg !== false; // <992px => Drawer
  const sel = keys.find(k => pathname.startsWith(k)) ?? '/app';
  const menu = <Menu theme="dark" mode="inline" selectedKeys={[sel]} items={items} onClick={e => { nav(e.key); setOpen(false); }} style={{ borderInlineEnd: 0 }} aria-label="Điều hướng chính" />;
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <a className="skip-link" href="#main">Bỏ qua điều hướng</a>
      {wide ? <Layout.Sider width={248} style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}>
        <div style={{ padding: '20px 20px 12px' }}><Brand light to="/app" /></div>{menu}
      </Layout.Sider> :
        <Drawer placement="left" open={open} onClose={() => setOpen(false)} width={260} styles={{ body: { padding: 0, background: 'var(--c-sider-bg)' }, header: { display: 'none' } }}>
          <div style={{ padding: '20px 20px 12px' }}><Brand light to="/app" /></div>{menu}
        </Drawer>}
      <Layout>
        <Layout.Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', borderBottom: '1px solid var(--c-border)' }}>
          {wide ? <span /> : <Button type="text" aria-label="Mở menu" icon={<MenuOutlined />} onClick={() => setOpen(true)} />}
          <UserMenu base="/app" />
        </Layout.Header>
        <Layout.Content id="main" style={{ padding: wide ? 28 : 14, maxWidth: 1400, width: '100%', margin: '0 auto' }}><Outlet /></Layout.Content>
      </Layout>
    </Layout>
  );
}
