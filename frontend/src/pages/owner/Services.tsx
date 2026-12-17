import { useState } from 'react';
import { Button, Input, InputNumber, Select, Space, Table, Tag, Modal } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api, getAll } from '../../api/client';
import { PageHeader, QueryState, FormModal, Field, DatePick, DateText, Money, opts } from './_kit';
import { useBranches } from './Rooms';

const TYPE = { dien: 'Điện', nuoc: 'Nước', khac: 'Khác' };
const METHOD = { theo_chi_so: 'Theo chỉ số', theo_phong: 'Theo phòng', theo_nguoi: 'Theo người' };
const UNIT: Record<string, string[]> = { theo_chi_so: ['kWh', 'm³'], theo_phong: ['phòng/kỳ'], theo_nguoi: ['người/kỳ'] };
const schema = z.object({ name: z.string().min(1, 'Nhập tên').max(100), service_type: z.string().min(1, 'Chọn loại'), billing_method: z.string().min(1, 'Chọn cách tính'), unit: z.string().min(1, 'Chọn đơn vị') })
  .superRefine((v, ctx) => {
    if (['dien', 'nuoc'].includes(v.service_type) && v.billing_method !== 'theo_chi_so') ctx.addIssue({ code: 'custom', path: ['billing_method'], message: 'Điện/nước bắt buộc tính theo chỉ số' });
    if (v.billing_method && v.unit && !UNIT[v.billing_method]?.includes(v.unit)) ctx.addIssue({ code: 'custom', path: ['unit'], message: `Đơn vị phải là ${UNIT[v.billing_method]?.join(' hoặc ')}` });
  });
const pschema = z.object({ branch_id: z.number({ invalid_type_error: 'Chọn dãy' }), unit_price: z.number({ invalid_type_error: 'Nhập đơn giá' }).min(0, 'Không âm'), effective_from: z.string({ invalid_type_error: 'Chọn ngày', required_error: 'Chọn ngày' }).min(1, 'Chọn ngày') });

export default function Services() {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<any | null | undefined>(undefined); const [price, setPrice] = useState<any>(null);
  const list = useQuery({ queryKey: ['services'], queryFn: () => getAll('/services') });
  const prices = useQuery({ queryKey: ['service-prices', price?.id], enabled: !!price, queryFn: () => api.get(`/services/${price.id}/prices`) });
  const branches = useBranches();
  const reload = () => qc.invalidateQueries({ queryKey: ['services'] });
  const pl = Array.isArray(prices.data) ? prices.data : prices.data?.items ?? [];
  return (
    <>
      <PageHeader title="Dịch vụ" subtitle="Điện, nước, internet... và bảng giá theo dãy" extra={<Button type="primary" onClick={() => setEdit(null)}>Thêm dịch vụ</Button>} />
      <QueryState query={list} empty={list.data && !list.data.items?.length}>
        <Table scroll={{ x: 'max-content' }} rowKey="id" pagination={false} dataSource={list.data?.items} columns={[
          { title: 'Tên', dataIndex: 'name', render: (v, r: any) => <>{v}{r.archived_at && <Tag style={{ marginLeft: 8 }}>Ngừng dùng</Tag>}</> },
          { title: 'Loại', dataIndex: 'service_type', render: v => (TYPE as any)[v] ?? v }, { title: 'Cách tính', dataIndex: 'billing_method', render: v => (METHOD as any)[v] ?? v }, { title: 'Đơn vị', dataIndex: 'unit' },
          { title: '', render: (_, r: any) => <Space><Button size="small" onClick={() => setEdit(r)}>Sửa</Button><Button size="small" onClick={() => setPrice(r)}>Bảng giá</Button></Space> },
        ]} />
      </QueryState>
      <FormModal<any> title={edit ? 'Sửa dịch vụ' : 'Thêm dịch vụ'} open={edit !== undefined} onClose={() => setEdit(undefined)} schema={schema} onReload={reload}
        defaults={edit ?? { name: '', service_type: 'khac', billing_method: 'theo_phong', unit: 'phòng/kỳ' }}
        submit={async v => { if (edit) await api.patch(`/services/${edit.id}`, { ...v, version: edit.version }); else await api.post('/services', v); reload(); }}
        render={c => <>
          <Field control={c} name="name" label="Tên dịch vụ" required><Input /></Field>
          <Field control={c} name="service_type" label="Loại" required><Select options={opts(TYPE)} /></Field>
          <Field control={c} name="billing_method" label="Cách tính" required><Select options={opts(METHOD)} /></Field>
          <Field control={c} name="unit" label="Đơn vị" required><Select options={['kWh', 'm³', 'phòng/kỳ', 'người/kỳ'].map(v => ({ value: v, label: v }))} /></Field>
        </>} />
      <Modal open={!!price} title={`Bảng giá: ${price?.name ?? ''}`} footer={null} onCancel={() => setPrice(null)} width={720} destroyOnClose>
        <Table scroll={{ x: 'max-content' }} rowKey="id" size="small" loading={prices.isLoading} dataSource={pl} pagination={false} style={{ marginBottom: 16 }} columns={[
          { title: 'Dãy', dataIndex: 'branch_id', render: v => branches.data?.find(b => b.id === v)?.name ?? v }, { title: 'Đơn giá', dataIndex: 'unit_price', render: v => <Money value={Number(v)} /> },
          { title: 'Từ', dataIndex: 'effective_from', render: v => <DateText value={v} /> }, { title: 'Đến', dataIndex: 'effective_to', render: v => <DateText value={v} /> }]} />
        <PriceForm serviceId={price?.id} branches={branches.data ?? []} done={() => prices.refetch()} />
      </Modal>
    </>
  );
}
function PriceForm({ serviceId, branches, done }: { serviceId?: number; branches: any[]; done: () => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button onClick={() => setOpen(true)}>Thêm giá mới</Button>
    <FormModal<any> title="Thêm giá (giá cũ tự đóng lại)" open={open} onClose={() => setOpen(false)} schema={pschema} defaults={{ branch_id: undefined, unit_price: undefined, effective_from: undefined }}
      submit={async v => { await api.post(`/services/${serviceId}/prices`, v); done(); }}
      render={c => <>
        <Field control={c} name="branch_id" label="Dãy" required><Select options={branches.map(b => ({ value: b.id, label: b.name }))} /></Field>
        <Field control={c} name="unit_price" label="Đơn giá (đ)" required><InputNumber min={0} /></Field>
        <Field control={c} name="effective_from" label="Hiệu lực từ" required><DatePick /></Field>
      </>} />
  </>;
}
