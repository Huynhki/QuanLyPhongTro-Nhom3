import { App, Button, Form, Input, Modal, Select, Table } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../api/client';
import { PageHeader, QueryState, DateText, RHFField } from '../../components';
import { useErr, useOptions, usePaged } from '../shared34';

const schema = z.object({
  title: z.string().trim().min(1, 'Nhập tiêu đề').max(150, 'Tối đa 150 ký tự'),
  body: z.string().trim().min(1, 'Nhập nội dung').max(5000, 'Tối đa 5000 ký tự'),
  audience_type: z.enum(['tat_ca', 'day', 'phong']),
  audience_branch_id: z.number().optional(), audience_room_id: z.number().optional(),
}).superRefine((v, c) => {
  if (v.audience_type === 'day' && !v.audience_branch_id) c.addIssue({ code: 'custom', path: ['audience_branch_id'], message: 'Chọn dãy' });
  if (v.audience_type === 'phong' && !v.audience_room_id) c.addIssue({ code: 'custom', path: ['audience_room_id'], message: 'Chọn phòng' });
});
type FV = z.infer<typeof schema>;
const AUD: Record<string, string> = { tat_ca: 'Tất cả', day: 'Theo dãy', phong: 'Theo phòng', tai_khoan: 'Một tài khoản', tu_dong: 'Tự động' };

export default function Notifications() {
  const { message } = App.useApp();
  const { q, rows, pagination } = usePaged('/notifications');
  const branches = useOptions('/branches'); const roomsQ = useOptions('/rooms');
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const form = useForm<FV>({ resolver: zodResolver(schema), defaultValues: { audience_type: 'tat_ca' } });
  const aud = useWatch({ control: form.control, name: 'audience_type' });
  const onErr = useErr(form);
  const send = useMutation({
    mutationFn: (v: FV) => api.post('/notifications', { kind: 'thu_cong', ...v }),
    onSuccess: () => { setOpen(false); message.success('Đã gửi thông báo'); qc.invalidateQueries({ queryKey: ['/notifications'] }); }, onError: onErr,
  });
  const run = useMutation({ mutationFn: () => api.post('/notifications/run-reminders'), onSuccess: () => { message.success('Đã chạy nhắc việc'); qc.invalidateQueries({ queryKey: ['/notifications'] }); }, onError: onErr });
  return (
    <>
      <PageHeader title="Thông báo" extra={<>
        <Button loading={run.isPending} onClick={() => run.mutate()} style={{ marginRight: 8 }}>Chạy nhắc việc</Button>
        <Button type="primary" onClick={() => { form.reset({ audience_type: 'tat_ca' }); setOpen(true); }}>Soạn thông báo</Button></>} />
      <QueryState query={q}>
        <Table rowKey="id" dataSource={rows} pagination={pagination} loading={q.isFetching} scroll={{ x: 640 }} columns={[
          { title: 'Tiêu đề', dataIndex: 'title' }, { title: 'Đối tượng', dataIndex: 'audience_type', render: (v: string) => AUD[v] ?? v },
          { title: 'Đã đọc', render: (_: any, r: any) => `${r.read_count ?? 0}/${r.recipient_count ?? 0}` },
          { title: 'Thời điểm', dataIndex: 'created_at', render: (v: string) => <DateText value={v} withTime /> }]}
          expandable={{ expandedRowRender: (r: any) => <div style={{ whiteSpace: 'pre-wrap' }}>{r.body}</div> }} />
      </QueryState>
      <Modal open={open} title="Soạn thông báo" okText="Gửi" cancelText="Đóng" onCancel={() => setOpen(false)} confirmLoading={send.isPending}
        onOk={form.handleSubmit(v => send.mutate(v))} destroyOnClose>
        <Form layout="vertical">
          <RHFField control={form.control} name="title" label="Tiêu đề" required><Input maxLength={150} /></RHFField>
          <RHFField control={form.control} name="body" label="Nội dung" required><Input.TextArea rows={4} /></RHFField>
          <RHFField control={form.control} name="audience_type" label="Gửi tới" required>
            <Select options={[{ value: 'tat_ca', label: 'Tất cả người thuê' }, { value: 'day', label: 'Theo dãy' }, { value: 'phong', label: 'Theo phòng' }]} /></RHFField>
          {aud === 'day' && <RHFField control={form.control} name="audience_branch_id" label="Dãy" required>
            <Select options={(branches.data?.items ?? []).map((b: any) => ({ value: b.id, label: b.name }))} /></RHFField>}
          {aud === 'phong' && <RHFField control={form.control} name="audience_room_id" label="Phòng" required>
            <Select showSearch optionFilterProp="label" options={(roomsQ.data?.items ?? []).map((b: any) => ({ value: b.id, label: b.code }))} /></RHFField>}
        </Form>
      </Modal>
    </>
  );
}
