import { Button, Card, Form, Select, Space, Table, Tag } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText, ReasonModal, RHFField } from '../../components';
import { DateField, IdemModal, InvoiceSheet, METHOD, METHOD_OPTS, useErr } from '../shared34';

const paySchema = z.object({ paid_on: z.string({ required_error: 'Chọn ngày thu' }), method: z.enum(['tien_mat', 'chuyen_khoan'], { required_error: 'Chọn hình thức' }) });
type Mode = null | 'issue' | 'pay' | 'reverse' | 'cancel';

export default function InvoiceDetail() {
  const { id } = useParams(); const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['invoice', id], queryFn: () => api.get<any>(`/invoices/${id}`) });
  const [mode, setMode] = useState<Mode>(null);
  const form = useForm<z.infer<typeof paySchema>>({ resolver: zodResolver(paySchema), defaultValues: { method: 'tien_mat' } });
  const onErr = useErr(form);
  const inv = q.data;
  const pays: any[] = inv?.payments ?? [];
  const reversed = new Set(pays.filter(p => p.kind === 'dao').map(p => p.reversed_payment_id));
  const active = [...pays].reverse().find(p => p.kind === 'thu' && !reversed.has(p.id));
  const after = () => {
    if (mode === 'cancel' && inv?.status === 'DRAFT') { qc.invalidateQueries({ queryKey: ['/invoices'] }); nav('/app/invoices'); return; } // hủy nháp là xóa hẳn
    setMode(null); qc.invalidateQueries({ queryKey: ['invoice', id] }); qc.invalidateQueries({ queryKey: ['/invoices'] }); };
  const act = useMutation({
    mutationFn: (a: { path: string; body?: any; key?: string }) => api.post(a.path, a.body, a.key ? { idempotencyKey: a.key } : undefined),
    onSuccess: after, onError: onErr,
  });
  const st = inv?.status as string;
  const pdf = (p: string) => window.open(`/api/v1${p}`, '_blank');
  return (
    <>
      <PageHeader title={`Hóa đơn ${inv?.code ?? ''}`} subtitle={inv && <StatusTag kind="invoice" value={st} />}
        extra={inv && (
          <Space wrap>
            <Button onClick={() => pdf(`/invoices/${id}/pdf`)}>Xuất PDF</Button>
            {st === 'DRAFT' && <Button type="primary" onClick={() => setMode('issue')}>Phát hành</Button>}
            {(st === 'ISSUED' || st === 'OVERDUE') && <Button type="primary" onClick={() => { form.reset({ method: 'tien_mat' }); setMode('pay'); }}>Ghi thu</Button>}
            {st === 'PAID' && active && <Button onClick={() => setMode('reverse')}>Đảo thu</Button>}
            {st !== 'CANCELLED' && st !== 'PAID' && <Button danger onClick={() => setMode('cancel')}>Hủy hóa đơn</Button>}
          </Space>)} />
      <QueryState query={q} empty={false}>
        {inv && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card><InvoiceSheet inv={inv} /></Card>
            {inv.cancel_reason && <Tag color="error">Lý do hủy: {inv.cancel_reason}</Tag>}
            {pays.length > 0 && (
              <Card title="Lịch sử thu tiền">
                <Table size="small" rowKey="id" pagination={false} dataSource={pays} scroll={{ x: 560 }} columns={[
                  { title: 'Loại', dataIndex: 'kind', render: (v: string) => v === 'dao' ? <Tag color="warning">Đảo thu</Tag> : <Tag color="success">Thu</Tag> },
                  { title: 'Ngày', dataIndex: 'received_on', render: (v: string) => <DateText value={v} /> },
                  { title: 'Hình thức', dataIndex: 'method', render: (v: string) => METHOD[v] ?? v },
                  { title: 'Biên lai', dataIndex: 'receipt_code', render: (v: string, r: any) => v ? <a onClick={() => pdf(`/payments/${r.id}/receipt.pdf`)}>{v}</a> : '—' },
                  { title: 'Số tiền', dataIndex: 'amount', align: 'right', render: (v: number) => <Money value={v} /> },
                  { title: 'Ghi chú', render: (_: any, r: any) => r.reason ?? r.note ?? '' },
                ]} />
              </Card>)}
          </Space>)}
      </QueryState>
      <IdemModal open={mode === 'issue'} title="Phát hành hóa đơn?" okText="Phát hành" loading={act.isPending} onCancel={() => setMode(null)}
        onOk={key => act.mutate({ path: `/invoices/${id}/issue`, key })}>
        Sau khi phát hành, hóa đơn không sửa được, chỉ hủy kèm lý do.
      </IdemModal>
      <IdemModal open={mode === 'pay'} title="Ghi thu tiền" okText="Ghi thu" loading={act.isPending} onCancel={() => setMode(null)}
        onOk={key => form.handleSubmit(v => act.mutate({ path: `/invoices/${id}/payments`, body: v, key }))()}>
        <p>Thu đủ một lần: <b><Money value={inv?.total_amount} /></b></p>
        <Form layout="vertical">
          <DateField control={form.control} name="paid_on" label="Ngày thu" required />
          <RHFField control={form.control} name="method" label="Hình thức" required><Select options={METHOD_OPTS} /></RHFField>
        </Form>
      </IdemModal>
      <ReasonModal open={mode === 'reverse'} title="Đảo khoản thu" loading={act.isPending} onCancel={() => setMode(null)}
        onOk={reason => act.mutate({ path: `/payments/${active?.id}/reverse`, body: { reason }, key: revKey(active?.id) })} />
      <ReasonModal open={mode === 'cancel'} title="Hủy hóa đơn" loading={act.isPending} onCancel={() => setMode(null)}
        onOk={reason => act.mutate({ path: `/invoices/${id}/cancel`, body: { reason } })} />
    </>
  );
}
// Khóa sinh một lần cho mỗi khoản thu bị đảo; thử lại sau lỗi dùng lại cùng khóa.
const revKeys = new Map<number, string>();
function revKey(pid?: number) { if (!pid) return undefined; if (!revKeys.has(pid)) revKeys.set(pid, crypto.randomUUID?.() ?? String(Date.now())); return revKeys.get(pid); }
