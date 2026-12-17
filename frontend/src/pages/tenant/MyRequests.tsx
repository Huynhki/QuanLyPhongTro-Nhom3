import { Button, Card, Form, Input, List, Select, Space } from 'antd';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, DateText, RHFField, ReasonModal } from '../../components';
import { useErr, usePaged } from '../shared34';

const schema = z.object({ kind: z.enum(['su_co', 'gop_y'], { required_error: 'Chọn loại' }), description: z.string().trim().min(1, 'Nhập nội dung').max(2000, 'Tối đa 2000 ký tự') });
type FV = z.infer<typeof schema>;
const KIND: Record<string, string> = { su_co: 'Sự cố', gop_y: 'Góp ý' };

export default function MyRequests() {
  const { q, rows, pagination } = usePaged('/requests');
  const qc = useQueryClient();
  const form = useForm<FV>({ resolver: zodResolver(schema), defaultValues: { kind: 'su_co', description: '' } });
  const onErr = useErr(form);
  const send = useMutation({
    mutationFn: (v: FV) => api.post('/requests', v),
    onSuccess: () => { form.reset({ kind: 'su_co', description: '' }); qc.invalidateQueries({ queryKey: ['/requests'] }); }, onError: onErr, // lỗi: giữ nguyên nội dung đã nhập
  });
  const [ask, setAsk] = useState<any>(null);
  const cancel = useMutation({ mutationFn: (reason: string) => api.post(`/requests/${ask.id}/cancel`, { version: ask.version, reason }), onSuccess: () => { setAsk(null); qc.invalidateQueries({ queryKey: ['/requests'] }); }, onError: onErr });
  return (
    <>
      <PageHeader title="Yêu cầu của tôi" />
      <Card size="small" title="Gửi yêu cầu mới" style={{ marginBottom: 12 }}>
        <Form layout="vertical">
          <RHFField control={form.control} name="kind" label="Loại" required><Select options={Object.entries(KIND).map(([value, label]) => ({ value, label }))} /></RHFField>
          <RHFField control={form.control} name="description" label="Nội dung" required><Input.TextArea rows={3} maxLength={2000} showCount /></RHFField>
          <Button type="primary" block loading={send.isPending} onClick={form.handleSubmit(v => send.mutate(v))}>Gửi</Button>
        </Form>
      </Card>
      <QueryState query={q}>
        <List dataSource={rows} pagination={{ ...pagination, align: 'center' }} renderItem={(r: any) => (
          <List.Item extra={<Space direction="vertical" align="end"><StatusTag kind="request" value={r.status} />{r.status === 'PENDING' && <Button size="small" danger onClick={() => setAsk(r)}>Hủy yêu cầu</Button>}</Space>}>
            <List.Item.Meta title={`${r.code} · ${KIND[r.kind] ?? r.kind}`} description={<>{r.description}<div><DateText value={r.submitted_at} withTime /></div></>} />
          </List.Item>)} />
      </QueryState>
      <ReasonModal open={!!ask} title="Hủy yêu cầu" loading={cancel.isPending} onCancel={() => setAsk(null)} onOk={r => cancel.mutate(r)} />
    </>
  );
}
