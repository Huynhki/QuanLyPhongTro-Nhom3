import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import Logo from '../components/brand/Logo';
export default function AcceptInvite() {
  const nav = useNavigate(); const [sp] = useSearchParams(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (v: any) => {
    setBusy(true); setErr('');
    try { await api.post('/auth/accept-invite', { invite_code: v.invite_code, login_name: v.login_name, password: v.password }); nav('/login', { replace: true }); }
    catch (e: any) { setErr(e?.errors?.[0]?.message || e?.message || 'Không thể kích hoạt'); } finally { setBusy(false); }
  };
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <Card style={{ width: '100%', maxWidth: 420 }}>
        <Link to="/" aria-label="TrọGọn, về trang chủ" style={{ display: 'inline-block', marginBottom: 12 }}><Logo size={30} /></Link>
        <Typography.Title level={3} style={{ marginTop: 0 }}>Kích hoạt tài khoản</Typography.Title>
        {err && <Alert type="error" showIcon message={err} style={{ marginBottom: 16 }} role="alert" />}
        <Form layout="vertical" onFinish={submit} initialValues={{ invite_code: sp.get('code') ?? sp.get('invite_code') ?? '' }}>
          <Form.Item name="invite_code" label="Mã mời" rules={[{ required: true, message: 'Nhập mã mời' }]}><Input autoComplete="one-time-code" /></Form.Item>
          <Form.Item name="login_name" label="Tên đăng nhập" rules={[{ required: true, min: 4, message: 'Tối thiểu 4 ký tự' }]}><Input autoComplete="username" /></Form.Item>
          <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, min: 8, message: 'Tối thiểu 8 ký tự' }]}><Input.Password autoComplete="new-password" /></Form.Item>
          <Form.Item name="confirm" label="Nhập lại mật khẩu" dependencies={['password']} rules={[{ required: true, message: 'Nhập lại mật khẩu' }, ({ getFieldValue }) => ({ validator: (_, v) => !v || getFieldValue('password') === v ? Promise.resolve() : Promise.reject(new Error('Mật khẩu không khớp')) })]}><Input.Password autoComplete="new-password" /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={busy}>Kích hoạt</Button>
        </Form>
        <div style={{ marginTop: 16 }}><Link to="/login">Về đăng nhập</Link></div>
      </Card>
    </main>
  );
}
