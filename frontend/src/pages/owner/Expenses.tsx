import { Button, Form, Input, InputNumber, Modal, Select, Table, Tag } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../api/client';
import { PageHeader, QueryState, Money, DateText, ReasonModal, RHFField } from '../../components';
import { DateField, useErr, useOptions, usePaged } from '../shared34';

const CAT: Record<string, string> = { sua_chua: 'Sửa chữa', bao_tri: 'Bảo trì', dien_nuoc_chung: 'Điện nước chung', khac: 'Khác' };
const schema = z.object({
  category: z.enum(['sua_chua', 'bao_tri', 'dien_nuoc_chung', 'khac'], { required_error: 'Chọn nhóm chi' }),
  description: z.string().trim().min(1, 'Nhập nội dung').max(1000, 'Tối đa 1000 ký tự'),
  amount: z.number({ required_error: 'Nhập số tiền' }).int('Số nguyên').positive('Phải lớn hơn 0'),
  spent_on: z.string({ required_error: 'Chọn ngày chi' }),
  branch_id: z.number().nullable().optional(),
  performer: z.string().optional(), reference_no: z.string().optional(), label: z.string().optional(),
});
type FV = z.infer<typeof schema>;

export default function Expenses() {
  const { q, rows, pagination } = usePaged('/expenses');
  const branches = useOptions('/branches');
  const qc = useQueryClient();
  const [edit, setEdit] = useState<any | 'new' | null>(null);
  const [cancel, setCancel] = useState<any>(null);
  const form = useForm<FV>({ resolver: zodResolver(schema) });
  const onErr = useErr(form);
  const refresh = () => qc.invalidateQueries({ queryKey: ['/expenses'] });
  const save = useMutation({
    mutationFn: (v: FV) => edit !== 'new' && edit ? api.patch(`/expenses/${edit.id}`, { ...v, version: edit.version }) : api.post('/expenses', v),
    onSuccess: () => { setEdit(null); refresh(); }, onError: onErr,
  });
  const del = useMutation({
    mutationFn: (reason: string) => api.post(`/expenses/${cancel.id}/cancel`, { reason }),
    onSuccess: () => { setCancel(null); refresh(); }, onError: onErr,
  });
  const open = (r: any | 'new') => {
    form.reset(r === 'new' ? {} : { category: r.category, description: r.description, amount: Number(r.amount), spent_on: r.spent_on, branch_id: r.branch_id,
      performer: r.performer ?? '', reference_no: r.reference_no ?? '', label: r.label ?? '' });
    setEdit(r);
  };
  return (
    <>
      <PageHeader title="Chi phí" extra={<Button type="primary" onClick={() => open('new')}>Thêm khoản chi</Button>} />
      <QueryState query={q}>
        <Table rowKey="id" dataSource={rows} pagination={pagination} loading={q.isFetching} scroll={{ x: 760 }} columns={[
          { title: 'Ngày chi', dataIndex: 'spent_on', render: (v: string) => <DateText value={v} /> },
          { title: 'Nhóm', dataIndex: 'category', render: (v: string) => CAT[v] ?? v },
          { title: 'Nội dung', dataIndex: 'description', render: (v: string, r: any) => <>{v}{r.cancelled_at && <Tag color="error" style={{ marginLeft: 8 }}>Đã hủy</Tag>}</> },
          { title: 'Dãy', dataIndex: 'branch_name', render: (v: string) => v ?? 'Chi chung' },
          { title: 'Số tiền', dataIndex: 'amount', align: 'right', render: (v: number) => <Money value={v} /> },
          { title: '', key: 'a', render: (_: any, r: any) => r.cancelled_at ? null : (
            <>
              <Button size="small" onClick={() => open(r)}>Sửa</Button>{' '}
              <Button size="small" danger onClick={() => setCancel(r)}>Hủy</Button>
            </>) },
        ]} />
      </QueryState>
      <Modal open={!!edit} title={edit === 'new' ? 'Thêm khoản chi' : 'Sửa khoản chi'} okText="Lưu" cancelText="Đóng" onCancel={() => setEdit(null)}
        confirmLoading={save.isPending} onOk={form.handleSubmit(v => save.mutate(v))} destroyOnClose>
        <Form layout="vertical">
          <RHFField control={form.control} name="category" label="Nhóm chi" required>
            <Select options={Object.entries(CAT).map(([value, label]) => ({ value, label }))} /></RHFField>
          <RHFField control={form.control} name="description" label="Nội dung" required><Input.TextArea rows={2} /></RHFField>
          <RHFField control={form.control} name="amount" label="Số tiền (đồng)" required><InputNumber style={{ width: '100%' }} min={1} step={1000} /></RHFField>
          <DateField control={form.control} name="spent_on" label="Ngày chi" required />
          <RHFField control={form.control} name="branch_id" label="Dãy (để trống nếu chi chung)">
            <Select allowClear options={(branches.data?.items ?? []).map((b: any) => ({ value: b.id, label: b.name }))} /></RHFField>
          <RHFField control={form.control} name="performer" label="Người thực hiện"><Input /></RHFField>
          <RHFField control={form.control} name="reference_no" label="Mã chứng từ"><Input /></RHFField>
        </Form>
      </Modal>
      <ReasonModal open={!!cancel} title="Hủy khoản chi" loading={del.isPending} onCancel={() => setCancel(null)} onOk={r => del.mutate(r)} />
    </>
  );
}
