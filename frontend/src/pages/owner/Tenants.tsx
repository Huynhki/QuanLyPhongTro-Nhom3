import { useState } from 'react';
import { Button, Input, Table, Space, Tag } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { api, qs } from '../../api/client';
import { PageHeader, QueryState, FormModal, Field, DatePick, DateText } from './_kit';
import { Select } from 'antd';

export const tenantSchema = z.object({
  full_name: z.string().min(1, 'Nhập họ tên').max(100),
  date_of_birth: z.string().nullable().optional(), hometown: z.string().nullable().optional(),
  id_type: z.string().nullable().optional(), id_number: z.string().nullable().optional(),
  phone: z.string().nullable().optional(), email: z.string().email('Email không hợp lệ').or(z.literal('')).nullable().optional(),
  relative_contact: z.string().nullable().optional(), note: z.string().nullable().optional(),
}).superRefine((v, ctx) => {
  if (!!v.id_type !== !!v.id_number) ctx.addIssue({ code: 'custom', path: ['id_number'], message: 'Loại và số giấy tờ phải cùng có hoặc cùng trống' });
  else if (v.id_type === 'cccd' && !/^\d{12}$/.test(v.id_number || '')) ctx.addIssue({ code: 'custom', path: ['id_number'], message: 'CCCD gồm đủ 12 chữ số' });
  if (v.phone && (v.phone.length < 6 || v.phone.length > 20)) ctx.addIssue({ code: 'custom', path: ['phone'], message: 'SĐT 6–20 ký tự' });
});
export const tenantBlank = { full_name: '', date_of_birth: null, hometown: '', id_type: null, id_number: '', phone: '', email: '', relative_contact: '', note: '' };
export const tenantFields = (c: any) => <>
  <Field control={c} name="full_name" label="Họ tên" required><Input /></Field>
  <Field control={c} name="date_of_birth" label="Ngày sinh"><DatePick /></Field>
  <Field control={c} name="hometown" label="Quê quán"><Input /></Field>
  <Field control={c} name="id_type" label="Loại giấy tờ"><Select allowClear options={[{ value: 'cccd', label: 'CCCD' }, { value: 'cmnd', label: 'CMND' }, { value: 'ho_chieu', label: 'Hộ chiếu' }, { value: 'khac', label: 'Khác' }]} /></Field>
  <Field control={c} name="id_number" label="Số giấy tờ"><Input /></Field>
  <Field control={c} name="phone" label="Điện thoại"><Input /></Field>
  <Field control={c} name="email" label="Email"><Input /></Field>
  <Field control={c} name="relative_contact" label="Liên hệ người thân"><Input /></Field>
  <Field control={c} name="note" label="Ghi chú"><Input.TextArea rows={2} /></Field>
</>;

export default function Tenants() {
  const qc = useQueryClient(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [open, setOpen] = useState(false);
  const list = useQuery({ queryKey: ['tenants', q, page], queryFn: () => api.get(`/tenants${qs({ q, page, size: 20 })}`) });
  const reload = () => qc.invalidateQueries({ queryKey: ['tenants'] });
  return (
    <>
      <PageHeader title="Người thuê" extra={<Button type="primary" onClick={() => setOpen(true)}>Thêm người thuê</Button>} />
      <Input.Search placeholder="Tìm theo tên, SĐT, giấy tờ" allowClear onSearch={v => { setQ(v); setPage(1); }} style={{ maxWidth: 320, marginBottom: 16 }} />
      <QueryState query={list} empty={list.data && !list.data.items?.length}>
        <Table scroll={{ x: 'max-content' }} rowKey="id" dataSource={list.data?.items} onRow={(r: any) => ({ onClick: () => nav(`/app/tenants/${r.id}`), style: { cursor: 'pointer' } })}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: 'Họ tên', dataIndex: 'full_name', render: (v, r: any) => <Space>{v}{r.archived_at && <Tag>Đã lưu trữ</Tag>}</Space> },
            { title: 'SĐT', dataIndex: 'phone' }, { title: 'Giấy tờ', render: (_, r: any) => r.id_number }, { title: 'Ngày sinh', dataIndex: 'date_of_birth', render: v => <DateText value={v} /> },
          ]} />
      </QueryState>
      <FormModal<any> title="Thêm người thuê" open={open} onClose={() => setOpen(false)} schema={tenantSchema} defaults={tenantBlank}
        submit={async v => { const r = await api.post('/tenants', clean(v)); reload(); nav(`/app/tenants/${r.id}`); }} render={tenantFields} />
    </>
  );
}
export const clean = (v: any) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));
