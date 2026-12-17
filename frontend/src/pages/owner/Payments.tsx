import { Button, Table, Tag } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { PageHeader, QueryState, Money, DateText } from '../../components';
import { IdemModal, METHOD, useErr, usePaged } from '../shared34';
import { Input } from 'antd';

export default function Payments() {
  const { q, rows, pagination } = usePaged('/payments');
  const qc = useQueryClient();
  const [target, setTarget] = useState<any>(null);
  const [reason, setReason] = useState('');
  const onErr = useErr();
  const rev = useMutation({
    mutationFn: (key: string) => api.post(`/payments/${target.id}/reverse`, { reason: reason.trim() }, { idempotencyKey: key }),
    onSuccess: () => { setTarget(null); qc.invalidateQueries({ queryKey: ['/payments'] }); }, onError: onErr,
  });
  const reversedIds = new Set(rows.filter(r => r.kind === 'dao').map(r => r.reversed_payment_id));
  return (
    <>
      <PageHeader title="Sổ thu tiền" subtitle="Chỉ thêm; ghi nhầm thì đảo thu rồi thu lại" />
      <QueryState query={q}>
        <Table rowKey="id" dataSource={rows} pagination={pagination} loading={q.isFetching} scroll={{ x: 760 }} columns={[
          { title: 'Ngày', dataIndex: 'received_on', render: (v: string) => <DateText value={v} /> },
          { title: 'Loại', dataIndex: 'kind', render: (v: string) => v === 'dao' ? <Tag color="warning">Đảo thu</Tag> : <Tag color="success">Thu</Tag> },
          { title: 'Hóa đơn', dataIndex: 'invoice_id', render: (v: number, r: any) => <Link to={`/app/invoices/${v}`}>{r.invoice_code ?? `#${v}`}</Link> },
          { title: 'Biên lai', dataIndex: 'receipt_code', render: (v: string, r: any) => v ? <a href={`/api/v1/payments/${r.id}/receipt.pdf`} target="_blank" rel="noreferrer">{v}</a> : '—' },
          { title: 'Hình thức', dataIndex: 'method', render: (v: string) => METHOD[v] ?? v },
          { title: 'Số tiền', dataIndex: 'amount', align: 'right', render: (v: number, r: any) => <Money value={r.kind === 'dao' ? -v : v} /> },
          { title: 'Lý do / ghi chú', render: (_: any, r: any) => r.reason ?? r.note ?? '' },
          { title: '', key: 'a', render: (_: any, r: any) => r.kind === 'thu' && !reversedIds.has(r.id) && !r.reversed
            ? <Button size="small" onClick={() => { setReason(''); setTarget(r); }}>Đảo thu</Button> : null },
        ]} />
      </QueryState>
      <IdemModal open={!!target} title="Đảo khoản thu" danger loading={rev.isPending} onCancel={() => setTarget(null)} onOk={k => reason.trim() && rev.mutate(k)}>
        <Input.TextArea aria-label="Lý do" rows={3} maxLength={500} showCount placeholder="Lý do đảo (bắt buộc)" value={reason} onChange={e => setReason(e.target.value)} />
      </IdemModal>
    </>
  );
}
