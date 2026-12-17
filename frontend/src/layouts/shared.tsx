import { LogoIcon } from '../components/brand/Logo';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Avatar, Dropdown } from 'antd';
import { LogoutOutlined, UserOutlined, InfoCircleOutlined } from '../components/icons';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useMe } from '../auth';
export function Brand({ light, to }: { light?: boolean; to?: string }) {
  const b = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 17, color: light ? '#fff' : 'var(--c-primary)' }}>
      <LogoIcon size={30} />
      <span>TrọGọn</span>
    </div>
  );
  return to ? <Link to={to} aria-label="TrọGọn, về trang chủ" style={{ textDecoration: 'none' }}>{b}</Link> : b;
}
export function UserMenu({ base }: { base: string }) {
  const { data } = useMe(); const nav = useNavigate(); const qc = useQueryClient();
  const out = useMutation({ mutationFn: () => api.post('/auth/logout'), onSettled: () => { qc.clear(); nav('/login'); } });
  const name = data?.user.display_name || data?.user.login_name || '';
  return (
    <Dropdown trigger={['click']} menu={{ items: [
      { key: 'acc', icon: <UserOutlined />, label: 'Tài khoản', onClick: () => nav(base + '/account') },
      { key: 'about', icon: <InfoCircleOutlined />, label: 'Giới thiệu đồ án', onClick: () => nav('/about') },
      { key: 'out', icon: <LogoutOutlined />, label: 'Đăng xuất', onClick: () => out.mutate() },
    ] }}>
      <button aria-label="Menu tài khoản" style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 0, cursor: 'pointer', font: 'inherit', color: 'var(--c-text)' }}>
        <Avatar style={{ background: 'var(--c-primary)' }}>{name.charAt(0).toUpperCase()}</Avatar><span className="hide-sm">{name}</span>
      </button>
    </Dropdown>
  );
}
