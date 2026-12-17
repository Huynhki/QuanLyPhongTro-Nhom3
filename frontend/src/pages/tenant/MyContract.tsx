import { Card, Descriptions, List, Space } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText } from '../../components';

export default function MyContract() {
  const list = useQuery({ queryKey: ['my-contracts'], queryFn: () => api.get<any[]>('/my/contracts') });
  const id = list.data?.[0]?.id;
  const det = useQuery({ queryKey: ['my-contract', id], enabled: !!id, queryFn: () => api.get<any>(`/my/contracts/${id}`) });
  const c = det.data;
  return (
    <>
      <PageHeader title="Hợp đồng của tôi" />
      <QueryState query={list}>
        <QueryState query={det} empty={false}>
          {c && (
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <Card size="small"><Descriptions column={1} size="small" labelStyle={{ width: 130 }} items={[
                { key: 'c', label: 'Mã', children: c.code }, { key: 's', label: 'Trạng thái', children: <StatusTag kind="contract" value={c.status} /> },
                { key: 'r', label: 'Phòng', children: `${c.room_code ?? ''} ${c.branch_name ? '· ' + c.branch_name : ''}` },
                { key: 'f', label: 'Bắt đầu', children: <DateText value={c.start_date} /> }, { key: 't', label: 'Kết thúc', children: <DateText value={c.end_date} /> },
                { key: 'm', label: 'Tiền thuê', children: <Money value={c.monthly_rent} /> }, { key: 'd', label: 'Tiền cọc', children: <Money value={c.deposit_agreed} /> },
                { key: 'p', label: 'Hạn đóng', children: `${c.payment_due_days ?? '—'} ngày sau cuối kỳ` }]} /></Card>
              <Card size="small" title="Người ở cùng"><List size="small" dataSource={c.members ?? []} locale={{ emptyText: 'Không có' }}
                renderItem={(m: any) => <List.Item>{m.full_name ?? m.tenant_name ?? `#${m.tenant_id}`}{m.is_representative ? ' (đại diện)' : ''}</List.Item>} /></Card>
              <Card size="small" title="Dịch vụ"><List size="small" dataSource={c.services ?? []} locale={{ emptyText: 'Không có' }}
                renderItem={(s: any) => <List.Item extra={<Money value={Number(s.unit_price)} />}>{s.service_name ?? s.name ?? `#${s.service_id}`}</List.Item>} /></Card>
            </Space>)}
        </QueryState>
      </QueryState>
    </>
  );
}
