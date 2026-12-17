import { useEffect, useState } from 'react';
import { Button, Card, Descriptions, Form, Input, InputNumber, Radio, Select, Space, Steps, Alert } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, getAll } from '../../api/client';
import { PageHeader, Field, DatePick, DateText, handleErr, money, ROOM_STATUS } from './_kit';

const schema = z.object({
  room_id: z.number({ invalid_type_error: 'Chọn phòng' }),
  start_date: z.string({ invalid_type_error: 'Chọn ngày bắt đầu', required_error: 'Chọn ngày bắt đầu' }),
  end_date: z.string({ invalid_type_error: 'Chọn ngày kết thúc', required_error: 'Chọn ngày kết thúc' }),
  period_anchor_day: z.number({ invalid_type_error: 'Nhập 1–31' }).int().min(1, '1–31').max(31, '1–31'),
  members: z.array(z.object({ tenant_id: z.number({ invalid_type_error: 'Chọn người thuê' }), is_representative: z.boolean() })).min(1, 'Cần ít nhất 1 thành viên'),
  monthly_rent: z.number({ invalid_type_error: 'Nhập giá thuê' }).min(0, 'Không âm'),
  deposit_agreed: z.number({ invalid_type_error: 'Nhập tiền cọc' }).min(0, 'Không âm'),
  payment_due_days: z.number({ invalid_type_error: 'Nhập 0–60' }).int().min(0, '0–60').max(60, '0–60'),
  services: z.array(z.object({ service_id: z.number({ invalid_type_error: 'Chọn dịch vụ' }), unit_price: z.number({ invalid_type_error: 'Nhập đơn giá' }).min(0) })),
  note: z.string().nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.start_date && v.end_date && v.end_date < v.start_date) ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'Ngày hết hạn không trước ngày bắt đầu' });
  if (v.members.filter(m => m.is_representative).length !== 1) ctx.addIssue({ code: 'custom', path: ['members'], message: 'Chọn đúng 1 người đại diện' });
  if (new Set(v.members.map(m => m.tenant_id)).size !== v.members.length) ctx.addIssue({ code: 'custom', path: ['members'], message: 'Người thuê bị trùng' });
});
type V = z.infer<typeof schema>;
const STEP_FIELDS: any[][] = [['room_id', 'start_date', 'end_date', 'period_anchor_day'], ['members'], ['monthly_rent', 'deposit_agreed', 'payment_due_days', 'services'], []];

export default function ContractCreate() {
  const nav = useNavigate(); const [step, setStep] = useState(0);
  const f = useForm<V>({ resolver: zodResolver(schema) as any, mode: 'onTouched', defaultValues: { members: [{ tenant_id: undefined as any, is_representative: true }], services: [], payment_due_days: 5, period_anchor_day: 1, deposit_agreed: 0, monthly_rent: undefined as any, note: '' } });
  const mem = useFieldArray({ control: f.control, name: 'members' }); const svc = useFieldArray({ control: f.control, name: 'services' });
  const rooms = useQuery({ queryKey: ['rooms', 'pick'], queryFn: () => getAll('/rooms').then(r => r.items as any[]) });
  const tenants = useQuery({ queryKey: ['tenants', 'pick'], queryFn: () => getAll('/tenants').then(r => r.items as any[]) });
  const services = useQuery({ queryKey: ['services', 'pick'], queryFn: () => getAll('/services').then(r => r.items as any[]) });
  const cfg = useQuery({ queryKey: ['settings'], queryFn: () => api.get<any>('/settings') });
  useEffect(() => { const d = cfg.data?.cauhinh?.default_payment_due_days; if (d != null && !f.formState.dirtyFields.payment_due_days) f.setValue('payment_due_days', d); }, [cfg.data]); // điền sẵn theo Thiết lập
  const [err, setErr] = useState('');
  const next = async () => {
    let ok = await f.trigger(STEP_FIELDS[step]);
    const g = f.getValues(); // superRefine không chạy khi trường khác còn lỗi, nên kiểm tay theo bước
    if (step === 0 && ok && g.end_date < g.start_date) { f.setError('end_date', { message: 'Ngày hết hạn không trước ngày bắt đầu' }); ok = false; }
    if (step === 1 && ok) {
      if (g.members.filter(m => m.is_representative).length !== 1) { f.setError('members', { message: 'Chọn đúng 1 người đại diện' }); ok = false; }
      else if (new Set(g.members.map(m => m.tenant_id)).size !== g.members.length) { f.setError('members', { message: 'Người thuê bị trùng' }); ok = false; }
    }
    if (ok) setStep(step + 1);
  };
  const submit = f.handleSubmit(async v => {
    setErr('');
    try {
      const body = { ...v, members: v.members.map(m => ({ tenant_id: m.tenant_id, is_representative: m.is_representative, joined_on: v.start_date })), note: v.note || null };
      const r = await api.post('/contracts', body); nav(`/app/contracts/${r.id}`);
    } catch (e) { setErr((e as any)?.message ?? ''); handleErr(e, f.setError as any, () => window.location.reload()); }
  });
  const v = f.watch();
  const room = rooms.data?.find(r => r.id === v.room_id);
  const tName = (id: number) => tenants.data?.find(t => t.id === id)?.full_name ?? id;
  return (
    <>
      <PageHeader title="Lập hợp đồng" />
      <Steps current={step} style={{ marginBottom: 24 }} items={[{ title: 'Phòng & thời hạn' }, { title: 'Thành viên & đại diện' }, { title: 'Giá & dịch vụ' }, { title: 'Xem lại' }]} />
      <Card><Form layout="vertical" onFinish={submit}>
        {step === 0 && <>
          <Field control={f.control} name="room_id" label="Phòng" required><Select showSearch optionFilterProp="label" loading={rooms.isLoading} options={(rooms.data ?? []).filter(r => r.status !== 'MAINTENANCE').map(r => ({ value: r.id, label: `${r.branch_name} / ${r.code} (${ROOM_STATUS[r.status] ?? r.status})` }))} /></Field>
          <Field control={f.control} name="start_date" label="Ngày bắt đầu" required><DatePick /></Field>
          <Field control={f.control} name="end_date" label="Ngày hết hạn" required><DatePick /></Field>
          <Field control={f.control} name="period_anchor_day" label="Ngày gốc của kỳ thuê (1–31)" required><InputNumber min={1} max={31} /></Field>
        </>}
        {step === 1 && <>
          {mem.fields.map((m, i) => (
            <Space key={m.id} align="start" style={{ display: 'flex' }}>
              <div style={{ width: 320 }}><Field control={f.control} name={`members.${i}.tenant_id`} label="Người thuê" required><Select showSearch optionFilterProp="label" options={(tenants.data ?? []).map(t => ({ value: t.id, label: `${t.full_name} ${t.phone ?? ''}` }))} /></Field></div>
              <Controller control={f.control} name={`members.${i}.is_representative`} render={({ field }) => (
                <Form.Item label="Đại diện"><Radio checked={field.value} onChange={() => v.members.forEach((_, j) => f.setValue(`members.${j}.is_representative`, j === i))}>Đại diện</Radio></Form.Item>)} />
              {mem.fields.length > 1 && <Button style={{ marginTop: 30 }} onClick={() => mem.remove(i)}>Xóa</Button>}
            </Space>))}
          {f.formState.errors.members?.message && <Alert type="error" message={f.formState.errors.members.message as string} style={{ marginBottom: 12 }} />}
          <Button onClick={() => mem.append({ tenant_id: undefined as any, is_representative: false })}>Thêm thành viên</Button>
        </>}
        {step === 2 && <>
          <Field control={f.control} name="monthly_rent" label="Giá thuê tháng (đ)" required><InputNumber min={0} step={100000} /></Field>
          <Field control={f.control} name="deposit_agreed" label="Tiền cọc thỏa thuận (đ)" required><InputNumber min={0} step={100000} /></Field>
          <Field control={f.control} name="payment_due_days" label="Hạn đóng sau cuối kỳ (ngày, 0–60)" required><InputNumber min={0} max={60} /></Field>
          <Field control={f.control} name="note" label="Ghi chú"><Input.TextArea rows={2} /></Field>
          {svc.fields.map((s, i) => (
            <Space key={s.id} align="start" style={{ display: 'flex' }}>
              <div style={{ width: 260 }}><Field control={f.control} name={`services.${i}.service_id`} label="Dịch vụ" required><Select options={(services.data ?? []).filter(x => !x.archived_at).map(x => ({ value: x.id, label: `${x.name} (${x.unit})` }))} /></Field></div>
              <div style={{ width: 180 }}><Field control={f.control} name={`services.${i}.unit_price`} label="Đơn giá" required><InputNumber min={0} /></Field></div>
              <Button style={{ marginTop: 30 }} onClick={() => svc.remove(i)}>Xóa</Button>
            </Space>))}
          <Button onClick={() => svc.append({ service_id: undefined as any, unit_price: undefined as any })}>Thêm dịch vụ</Button>
        </>}
        {step === 3 && <>
          {err && <Alert type="error" showIcon message={err} style={{ marginBottom: 12 }} />}
          <Descriptions bordered size="small" column={1}>
            <Descriptions.Item label="Phòng">{room ? `${room.branch_name} / ${room.code}` : v.room_id}</Descriptions.Item>
            <Descriptions.Item label="Thời hạn"><DateText value={v.start_date} /> → <DateText value={v.end_date} /> (kỳ gốc ngày {v.period_anchor_day})</Descriptions.Item>
            <Descriptions.Item label="Thành viên">{v.members.map(m => `${tName(m.tenant_id)}${m.is_representative ? ' (đại diện)' : ''}`).join(', ')}</Descriptions.Item>
            <Descriptions.Item label="Giá thuê">{money(v.monthly_rent)}</Descriptions.Item><Descriptions.Item label="Tiền cọc">{money(v.deposit_agreed)}</Descriptions.Item>
            <Descriptions.Item label="Hạn đóng">{v.payment_due_days} ngày sau cuối kỳ</Descriptions.Item>
            <Descriptions.Item label="Dịch vụ">{v.services.map(s => `${services.data?.find(x => x.id === s.service_id)?.name ?? s.service_id}: ${money(s.unit_price)}`).join('; ') || 'Không'}</Descriptions.Item>
          </Descriptions>
        </>}
        <Space style={{ display: 'flex', marginTop: 16 }}>
          {step > 0 && <Button disabled={f.formState.isSubmitting} onClick={() => setStep(step - 1)}>Quay lại</Button>}
          {step < 3 ? <Button key="tiep" type="primary" onClick={next}>Tiếp</Button> : <Button key="tao" type="primary" htmlType="submit" loading={f.formState.isSubmitting}>Tạo hợp đồng</Button>}
        </Space>
      </Form></Card>
    </>
  );
}
