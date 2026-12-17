import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, Tag } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../api/client';
import { PageHeader, QueryState, RHFField, DateText } from '../../components';
import { DateField, useErr, useOptions, usePaged } from '../shared34';

const schema = z.object({
  contract_id: z.number({ required_error: 'Chọn hợp đồng' }),
  service_id: z.number({ required_error: 'Chọn dịch vụ' }),
  period_start: z.string({ required_error: 'Chọn đầu kỳ' }),
  start_reading: z.number({ required_error: 'Nhập chỉ số đầu' }).min(0, 'Không âm'),
  end_reading: z.number({ required_error: 'Nhập chỉ số cuối' }).min(0, 'Không âm'),
  note: z.string().optional(),
}).refine(v => v.end_reading >= v.start_reading, { path: ['end_reading'], message: 'Chỉ số cuối không nhỏ hơn chỉ số đầu' });
type FV = z.infer<typeof schema>;

export default function MeterReadings() {
  const [contractId, setContractId] = useState<number>();
  const { q, rows, pagination } = usePaged('/meter-readings', { contract_id: contractId });
  const contracts = useOptions('/contracts');
  const services = useOptions('/services');
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const qc = useQueryClient();
  const form = useForm<FV>({ resolver: zodResolver(schema) });
  const onErr = useErr(form);
  const done = () => { qc.invalidateQueries({ queryKey: ['/meter-readings'] }); setEdit(null); };
  const save = useMutation({
    mutationFn: (v: FV) => edit && edit !== 'new'
      ? api.patch(`/meter-readings/${edit.id}`, { start_reading: v.start_reading, end_reading: v.end_reading, note: v.note, version: edit.version })
      : api.post('/meter-readings', v),
    onSuccess: done, onError: onErr,
  });
  const fin = useMutation({
    mutationFn: (r: any) => api.post(`/meter-readings/${r.id}/finalize`, { version: r.version }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['/meter-readings'] }), onError: onErr,
  });
  const open = (r: any | 'new') => {
    form.reset(r === 'new' ? { contract_id: contractId } as any : { contract_id: r.contract_id, service_id: r.service_id, period_start: r.period_start,
      start_reading: Number(r.start_reading), end_reading: r.end_reading == null ? undefined : Number(r.end_reading), note: r.note ?? '' } as any);
    setEdit(r);
  };
  const isNew = edit === 'new';
  const svcOpts = (services.data?.items ?? []).filter((s: any) => !s.billing_method || s.billing_method === 'theo_chi_so')
    .map((s: any) => ({ value: s.id, label: s.name ?? s.code ?? s.id }));
  const ctOpts = (contracts.data?.items ?? []).map((c: any) => ({ value: c.id, label: `${c.code ?? c.id} · ${c.room_code ?? ''}` }));
  return (
    <>
      <PageHeader title="Chỉ số điện nước" subtitle="Ghi chỉ số, sau đó chốt để đưa vào hóa đơn"
        extra={<Button type="primary" onClick={() => open('new')}>Ghi chỉ số</Button>} />
      <Space style={{ marginBottom: 12 }}>
        <Select allowClear showSearch optionFilterProp="label" placeholder="Lọc theo hợp đồng" style={{ minWidth: 240 }} options={ctOpts}
          value={contractId} onChange={setContractId} loading={contracts.isLoading} />
      </Space>
      <QueryState query={q}>
        <Table rowKey="id" dataSource={rows} pagination={pagination} loading={q.isFetching} scroll={{ x: 900 }}
          columns={[
            { title: 'Phòng', dataIndex: 'room_code', render: (v: any, r: any) => v ?? r.room_id },
            { title: 'Hợp đồng', dataIndex: 'contract_code', render: (v: any, r: any) => v ?? r.contract_id },
            { title: 'Dịch vụ', dataIndex: 'service_name', render: (v: any, r: any) => v ?? r.service_id },
            { title: 'Kỳ', dataIndex: 'period_start', render: (v: string) => <DateText value={v} /> },
            { title: 'Đoạn', dataIndex: 'segment_no', width: 64 },
            { title: 'Chỉ số đầu', dataIndex: 'start_reading', align: 'right' },
            { title: 'Chỉ số cuối', dataIndex: 'end_reading', align: 'right' },
            { title: 'Mức dùng', dataIndex: 'usage_qty', align: 'right' },
            { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => v === 'FINALIZED' ? <Tag color="success">Đã chốt</Tag> : <Tag>Nháp</Tag> },
            { title: '', key: 'a', render: (_: any, r: any) => r.status === 'FINALIZED' ? null : (
              <Space>
                <Button size="small" onClick={() => open(r)}>Sửa</Button>
                <Button size="small" type="primary" ghost loading={fin.isPending && fin.variables?.id === r.id} disabled={r.end_reading == null || fin.isPending}
                  onClick={() => fin.mutate(r)}>Chốt</Button>
              </Space>) },
          ]} />
      </QueryState>
      <Modal open={!!edit} title={isNew ? 'Ghi chỉ số' : 'Sửa chỉ số'} onCancel={() => setEdit(null)} okText="Lưu" cancelText="Đóng"
        confirmLoading={save.isPending} onOk={form.handleSubmit(v => save.mutate(v))} destroyOnClose>
        <Form layout="vertical">
          <RHFField control={form.control} name="contract_id" label="Hợp đồng" required><Select disabled={!isNew} showSearch optionFilterProp="label" options={ctOpts} /></RHFField>
          <RHFField control={form.control} name="service_id" label="Dịch vụ" required><Select disabled={!isNew} options={svcOpts} /></RHFField>
          <DateField control={form.control} name="period_start" label="Đầu kỳ" required />
          <Space style={{ width: '100%' }} align="start">
            <RHFField control={form.control} name="start_reading" label="Chỉ số đầu" required><InputNumber min={0} style={{ width: 160 }} /></RHFField>
            <RHFField control={form.control} name="end_reading" label="Chỉ số cuối" required><InputNumber min={0} style={{ width: 160 }} /></RHFField>
          </Space>
          <RHFField control={form.control} name="note" label="Ghi chú (bắt buộc khi thay đồng hồ)"><Input.TextArea rows={2} /></RHFField>
        </Form>
      </Modal>
    </>
  );
}
