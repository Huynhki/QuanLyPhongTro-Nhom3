import { App, Button, Card, Col, Form, Input, Row } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useMe } from '../auth';
import { PageHeader } from '../components/PageHeader';
export default function Account() {
  const { data } = useMe(); const qc = useQueryClient(); const { message } = App.useApp();
  const [pf] = Form.useForm(); const [pw] = Form.useForm();
  const saveProfile = async (v: any) => { try { await api.patch('/me/profile', v); message.success('Đã lưu hồ sơ'); qc.invalidateQueries({ queryKey: ['me'] }); } catch (e: any) { message.error(e.message); } };
  const changePw = async (v: any) => { try { await api.post('/auth/change-password', { current_password: v.current_password, new_password: v.new_password }); message.success('Đã đổi mật khẩu'); pw.resetFields(); qc.invalidateQueries({ queryKey: ['me'] }); } catch (e: any) { message.error(e?.errors?.[0]?.message || e.message); } };
  if (!data) return null;
  return (
    <>
      <PageHeader title="Tài khoản" subtitle={`Đăng nhập: ${data.user.login_name}`} />
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}><Card title="Hồ sơ">
          <Form form={pf} layout="vertical" onFinish={saveProfile} initialValues={{ full_name: data.user.display_name, phone: data.user.phone ?? '' }}>
            {data.user.role === 'OWNER'
              ? <Form.Item name="full_name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}><Input maxLength={100} /></Form.Item>
              : <Form.Item label="Họ tên" extra="Cần đổi họ tên, hãy liên hệ chủ trọ."><Input value={data.user.display_name} disabled aria-label="Họ tên" /></Form.Item>}
            <Form.Item name="phone" label="Điện thoại" rules={[{ required: true, min: 6, max: 20, message: 'SĐT 6–20 ký tự' }]}><Input /></Form.Item>
            <Button type="primary" htmlType="submit">Lưu</Button>
          </Form></Card></Col>
        <Col xs={24} lg={12}><Card title="Đổi mật khẩu">
          {data.user.must_change_password && <p role="alert" style={{ color: 'var(--c-danger)' }}>Bạn cần đổi mật khẩu trước khi tiếp tục.</p>}
          <Form form={pw} layout="vertical" onFinish={changePw}>
            <Form.Item name="current_password" label="Mật khẩu hiện tại" rules={[{ required: true, message: 'Bắt buộc' }]}><Input.Password autoComplete="current-password" /></Form.Item>
            <Form.Item name="new_password" label="Mật khẩu mới" rules={[{ required: true, min: 8, message: 'Tối thiểu 8 ký tự' }]}><Input.Password autoComplete="new-password" /></Form.Item>
            <Form.Item name="confirm" label="Nhập lại" dependencies={['new_password']} rules={[{ required: true, message: 'Bắt buộc' }, ({ getFieldValue }) => ({ validator: (_, v) => !v || getFieldValue('new_password') === v ? Promise.resolve() : Promise.reject(new Error('Không khớp')) })]}><Input.Password autoComplete="new-password" /></Form.Item>
            <Button type="primary" htmlType="submit">Đổi mật khẩu</Button>
          </Form></Card></Col>
      </Row>
    </>
  );
}
