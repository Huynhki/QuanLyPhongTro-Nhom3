import { useRef, useState } from 'react';
import { Alert, Button, Card, Descriptions, Input, InputNumber, Modal, Space, Form } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, newKey } from '../../api/client';
import { PageHeader, QueryState, Field, DatePick, DateText, handleErr, money } from './_kit';

const schema = z.object({
  actual_end_date: z.string({ invalid_type_error: 'Chọn ngày trả phòng', required_error: 'Chọn ngày trả phòng' }).min(1, 'Chọn ngày trả phòng'),
  damages: z.array(z.object({ amount: z.number({ invalid_type_error: 'Nhập số tiền' }).gt(0, 'Phải lớn hơn 0'), reason: z.string().min(3, 'Nhập lý do thật (≥ 3 ký tự)') })),
});
type V = z.infer<typeof schema>;
const LABEL: Record<string, string> = { deposit_received: 'C - Cọc đã nhận', deduction_total: 'K - Khấu trừ hư hại', offset_total: 'B - Hóa đơn còn nợ', refund_amount: 'Hoàn lại cho người thuê', shortfall_amount: 'Còn phải thu thêm' };

export default function ContractTerminate() {
  const { id } = useParams(); const nav = useNavigate();
  const f = useForm<V>({ resolver: zodResolver(schema) as any, defaultValues: { actual_end_date: undefined as any, damages: [] } });
  const dmg = useFieldArray({ control: f.control, name: 'damages' });
  const date = f.watch('actual_end_date');
  const c = useQuery({ queryKey: ['contract', id], queryFn: () => api.get(`/contracts/${id}`) });
  const key = useRef(''); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const open = f.handleSubmit(() => { key.current = newKey(); setConfirm(true); }); // khóa sinh khi mở hộp xác nhận
  const damages = f.watch('damages') ?? [];
  const K = damages.reduce((s, d) => s + (Number(d?.amount) || 0), 0);
  const prev = useQuery({ queryKey: ['settle-preview', id, date, K], enabled: !!date, retry: false, placeholderData: (old: any) => old,
    queryFn: () => api.get(`/contracts/${id}/settlement-preview?actual_end_date=${date}&damages_total=${K}`) });
  const p = prev.data;
  const ok = async () => {
    setBusy(true);
    try {
      const v = f.getValues();
      await api.post(`/contracts/${id}/terminate`, { ...v, version: c.data.version }, { idempotencyKey: key.current });
      setConfirm(false); nav(`/app/contracts/${id}`);
    } catch (e) { setConfirm(false); handleErr(e, f.setError as any, () => { c.refetch(); prev.refetch(); }); } finally { setBusy(false); }
  };
  return (
    <QueryState query={c}>
      <PageHeader title={`Trả phòng - hợp đồng ${c.data?.code ?? ''}`} subtitle="Xem trước quyết toán cọc rồi xác nhận" />
      <Card><Form layout="vertical" onFinish={open}>
        <Field control={f.control} name="actual_end_date" label="Ngày trả phòng thực tế" required><DatePick /></Field>
        {dmg.fields.map((d, i) => (
          <Space key={d.id} align="start" style={{ display: 'flex' }}>
            <div style={{ width: 200 }}><Field control={f.control} name={`damages.${i}.amount`} label="Khấu trừ hư hại (đ)" required><InputNumber min={0} /></Field></div>
            <div style={{ width: 360 }}><Field control={f.control} name={`damages.${i}.reason`} label="Lý do" required><Input /></Field></div>
            <Button style={{ marginTop: 30 }} onClick={() => dmg.remove(i)}>Xóa</Button>
          </Space>))}
        <Button onClick={() => dmg.append({ amount: undefined as any, reason: '' })}>Thêm khoản khấu trừ</Button>
        <Card size="small" title="Xem trước quyết toán cọc" style={{ marginTop: 24 }} loading={prev.isLoading}>
          {!date && <Alert type="info" message="Chọn ngày trả phòng để xem trước." />}
          {prev.isError && <Alert type="error" showIcon message={(prev.error as any)?.message} action={<Button size="small" onClick={() => prev.refetch()}>Tải lại</Button>} />}
          {p && <Descriptions column={1} size="small" bordered>
            {Object.entries(p).filter(([, v]) => typeof v === 'number').map(([k, v]) => <Descriptions.Item key={k} label={LABEL[k] ?? k}>{money(v)}</Descriptions.Item>)}
          </Descriptions>}
        </Card>
        <Space style={{ marginTop: 24 }}><Button onClick={() => nav(`/app/contracts/${id}`)}>Quay lại</Button><Button type="primary" htmlType="submit" disabled={!p || prev.isFetching}>Tiếp tục xác nhận</Button></Space>
      </Form></Card>
      <Modal open={confirm} title="Xác nhận kết thúc hợp đồng" okText="Xác nhận trả phòng" cancelText="Hủy" onOk={ok} onCancel={() => setConfirm(false)} confirmLoading={busy} cancelButtonProps={{ disabled: busy }} maskClosable={false}>
        Kết thúc hợp đồng {c.data?.code} với ngày trả phòng <DateText value={date} />{K > 0 && `, khấu trừ ${money(K)}`}. Thao tác này không hoàn tác được.
      </Modal>
    </QueryState>
  );
}
