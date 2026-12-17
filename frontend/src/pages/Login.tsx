import Logo from '../components/brand/Logo';
import { Mascot } from '../components/brand/Mascot';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { LockOutlined, UserOutlined } from '../components/icons';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, fetchMe } from '../api/client';
import { Brand } from '../layouts/shared';

function Art() {
  return (
    <svg viewBox="0 0 420 300" width="100%" style={{ maxWidth: 420 }} role="img" aria-label="Minh họa dãy phòng trọ và hóa đơn">
      <rect x="0" y="250" width="420" height="6" rx="3" fill="#fff" opacity=".25" />
      <rect x="40" y="90" width="150" height="160" rx="12" fill="#fff" opacity=".95" />
      <rect x="190" y="130" width="130" height="120" rx="12" fill="#fff" opacity=".8" />
      <path d="M30 96 115 40 200 96z" fill="var(--c-accent)" />
      {[0, 1, 2].map(i => <rect key={i} x={58 + i * 44} y={112} width="32" height="36" rx="6" fill="var(--c-primary)" opacity=".85" />)}
      {[0, 1, 2].map(i => <rect key={i} x={58 + i * 44} y={166} width="32" height="36" rx="6" fill="var(--c-primary)" opacity=".5" />)}
      <rect x="92" y="214" width="26" height="36" rx="5" fill="var(--c-accent)" />
      {[0, 1].map(i => <rect key={i} x={208 + i * 52} y={150} width="36" height="40" rx="6" fill="var(--c-primary)" opacity=".7" />)}
      <g transform="translate(300 40)"><rect width="100" height="124" rx="10" fill="#fff" /><rect x="14" y="16" width="50" height="8" rx="4" fill="var(--c-primary)" />
        {[0, 1, 2, 3].map(i => <rect key={i} x="14" y={40 + i * 18} width={72 - i * 8} height="6" rx="3" fill="#CBD5E1" />)}<rect x="14" y="108" width="40" height="8" rx="4" fill="var(--c-accent)" /></g>
      <circle cx="372" cy="200" r="22" fill="var(--c-accent)" /><text x="372" y="208" textAnchor="middle" fontSize="22" fontWeight="700" fill="#fff">₫</text>
    </svg>
  );
}
export default function Login() {
  const nav = useNavigate(); const [sp] = useSearchParams(); const qc = useQueryClient();
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (v: { login_name: string; password: string }) => {
    setBusy(true); setErr('');
    try {
      await api.post('/auth/login', v);
      const me = await fetchMe(); qc.setQueryData(['me'], me);
      const next = sp.get('next'); const base = me.user.role === 'OWNER' ? '/app' : '/me';
      nav(next && next.startsWith(base) ? next : base, { replace: true });
    } catch (e: any) { setErr(e?.message || 'Đăng nhập thất bại'); } finally { setBusy(false); }
  };
  return (
    <div className="login-wrap">
      <section className="login-art" aria-hidden="false">
        <Brand light to="/" /><Mascot pose="hello" size={150} disc /><Art />
        <div style={{ maxWidth: 380, textAlign: 'center' }}>
          <Typography.Title level={2} style={{ color: '#fff', margin: 0 }}>Quản lý phòng trọ gọn gàng</Typography.Title>
          <p style={{ opacity: .9 }}>Hợp đồng, chỉ số điện nước, hóa đơn và thu chi trong một nơi, minh bạch cho cả chủ trọ và người thuê.</p>
        </div>
      </section>
      <main className="login-form">
        <div style={{ width: '100%', maxWidth: 380 }}>
          <Link to="/" className="login-mobile-brand" aria-label="TrọGọn, về trang chủ"><Logo size={30} /></Link>
          <Typography.Title level={2} style={{ marginTop: 0 }}>Đăng nhập</Typography.Title>
          <Typography.Paragraph type="secondary">Dùng tài khoản do chủ trọ cấp.</Typography.Paragraph>
          {err && <Alert type="error" showIcon message={err} style={{ marginBottom: 16 }} role="alert" />}
          <Form layout="vertical" onFinish={submit} requiredMark={false}>
            <Form.Item name="login_name" label="Tên đăng nhập" rules={[{ required: true, message: 'Nhập tên đăng nhập' }]}><Input prefix={<UserOutlined />} autoComplete="username" size="large" /></Form.Item>
            <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}><Input.Password prefix={<LockOutlined />} autoComplete="current-password" size="large" /></Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={busy}>Đăng nhập</Button>
          </Form>
          <div style={{ marginTop: 20, display: 'flex', justifyContent: 'space-between' }}>
            <Link to="/invite">Có mã mời?</Link><Link to="/about">Giới thiệu đồ án</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
