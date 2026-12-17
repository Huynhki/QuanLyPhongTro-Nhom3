import { Typography } from 'antd';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AppstoreOutlined, BarChartOutlined, BellOutlined, CreditCardOutlined, DashboardOutlined, FileTextOutlined, HomeOutlined, ProfileOutlined, SettingOutlined, ShopOutlined, TeamOutlined, ThunderboltOutlined, ToolOutlined, UserOutlined, WalletOutlined } from './icons';
const ICONS: [string, ReactNode][] = [['branches', <ShopOutlined />], ['rooms', <HomeOutlined />], ['tenants', <TeamOutlined />], ['contract', <FileTextOutlined />], ['services', <AppstoreOutlined />], ['meters', <ThunderboltOutlined />], ['invoices', <ProfileOutlined />], ['payments', <CreditCardOutlined />], ['expenses', <WalletOutlined />], ['reports', <BarChartOutlined />], ['requests', <ToolOutlined />], ['notifications', <BellOutlined />], ['settings', <SettingOutlined />], ['account', <UserOutlined />]];
export function PageHeader({ title, subtitle, extra }: { title: ReactNode; subtitle?: ReactNode; extra?: ReactNode }) {
  const { pathname } = useLocation();
  const icon = ICONS.find(([k]) => pathname.includes('/' + k))?.[1] ?? <DashboardOutlined />;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 13, background: 'var(--c-primary-soft)', color: 'var(--c-primary)', display: 'grid', placeItems: 'center', fontSize: 19 }}>{icon}</span>
        <div>
          <Typography.Title level={3} style={{ margin: 0, fontWeight: 700 }}>{title}</Typography.Title>
          {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
        </div>
      </div>
      {extra && <div>{extra}</div>}
    </div>
  );
}
export default PageHeader;
