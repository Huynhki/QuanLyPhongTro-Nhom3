import { App, Button, Card, Form, Input, InputNumber, Select, Switch } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../../api/client';
import { PageHeader } from '../../components/PageHeader';
import { QueryState } from '../../components/QueryState';

const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i, label: `${i} ngày` }));
const dayRule = [{ required: true, type: 'array' as const, min: 1, max: 5, message: 'Chọn từ 1 đến 5 mốc' }];

export default function Settings() {
  const q = useQuery<any>({ queryKey: ['settings'], queryFn: () => api.get('/settings') });
  const qc = useQueryClient(); const { message } = App.useApp(); const [f] = Form.useForm();
  useEffect(() => { if (q.data) f.setFieldsValue({ ...q.data.chutro, ...q.data.cauhinh }); }, [q.data, f]);
  const save = async (v: any) => {
    try {
      const body = { ...v, contact_email: v.contact_email || undefined, payment_note: v.payment_note ?? '', version: q.data.cauhinh.version };
      await api.patch('/settings', body); message.success('Đã lưu');
      qc.invalidateQueries({ queryKey: ['settings'] }); qc.invalidateQueries({ queryKey: ['me'] });
    } catch (e: any) { message.error(e.status === 409 ? 'Dữ liệu đã thay đổi, hãy tải lại' : e?.errors?.[0]?.message || e.message); }
  };
  return (
    <>
      <PageHeader title="Cài đặt" subtitle="Thông tin chủ trọ và cấu hình nhắc việc" />
      <QueryState query={q}><Form form={f} layout="vertical" onFinish={save} style={{ maxWidth: 720 }}>
        <Card title="Thông tin chủ trọ" style={{ marginBottom: 16 }}>
          <Form.Item name="full_name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="phone" label="Điện thoại" rules={[{ required: true, min: 6, max: 20, message: 'SĐT 6–20 ký tự' }]}><Input /></Form.Item>
          <Form.Item name="contact_email" label="Email liên hệ" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}><Input /></Form.Item>
          <Form.Item name="payment_note" label="Hướng dẫn thanh toán"><Input.TextArea rows={2} maxLength={500} showCount /></Form.Item>
        </Card>
        <Card title="Nhắc việc và hóa đơn" style={{ marginBottom: 16 }}>
          <Form.Item name="contract_reminder_days" label="Nhắc hợp đồng sắp hết hạn trước" rules={dayRule}><Select mode="multiple" options={DAYS} /></Form.Item>
          <Form.Item name="invoice_reminder_days" label="Nhắc hạn đóng hóa đơn trước" rules={dayRule}><Select mode="multiple" options={DAYS} /></Form.Item>
          <Form.Item name="default_payment_due_days" label="Hạn đóng mặc định (ngày sau cuối kỳ, 0–60)" rules={[{ required: true, message: 'Nhập 0–60' }]}><InputNumber min={0} max={60} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="email_enabled" label="Gửi nhắc việc qua email" valuePropName="checked"><Switch /></Form.Item>
        </Card>
        <Button type="primary" htmlType="submit">Lưu</Button></Form></QueryState>
    </>
  );
}
