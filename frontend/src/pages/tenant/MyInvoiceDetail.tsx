import { Card, Space, Table, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText } from '../../components';
import { InvoiceSheet, METHOD } from '../shared34';

export default function MyInvoiceDetail() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ['my-invoice', id], queryFn: () => api.get<any>(`/my/invoices/${id}`) });
  const pays: any[] = q.data?.payments ?? [];
  const reversed = new Set(pays.filter(p => p.kind === 'dao').map(p => p.reversed_payment_id));
  return (
    <>
      <PageHeader title="Chi tiết hóa đơn" subtitle={q.data && <StatusTag kind="invoice" value={q.data.status} />} />
      <QueryState query={q} empty={false}>{q.data && <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Card styles={{ body: { padding: 12 } }}><InvoiceSheet inv={q.data} /></Card>
        {pays.length > 0 && <Card size="small" title="Khoản thu">
          <Table size="small" rowKey="id" pagination={false} dataSource={pays} scroll={{ x: 520 }} columns={[
            { title: 'Biên lai', dataIndex: 'receipt_code', render: (v: string, r: any) => v ? <a href={`/api/v1/payments/${r.id}/receipt.pdf`} target="_blank" rel="noreferrer">{v}</a> : '—' },
            { title: 'Ngày', dataIndex: 'received_on', render: (v: string) => <DateText value={v} /> },
            { title: 'Hình thức', dataIndex: 'method', render: (v: string) => METHOD[v] ?? v },
            { title: 'Số tiền', dataIndex: 'amount', align: 'right', render: (v: number) => <Money value={v} /> },
            { title: 'Ghi chú', render: (_: any, r: any) => r.kind === 'dao' ? <Tag color="warning">Đảo thu</Tag> : reversed.has(r.id) ? <Tag color="warning">Đã đảo</Tag> : '' },
          ]} />
        </Card>}
      </Space>}</QueryState>
    </>
  );
}
