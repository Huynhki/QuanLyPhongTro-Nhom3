import { List, Tag } from 'antd';
import { QueryState, PageHeader, DateText } from '../../components';
import { usePaged } from '../shared34';

export default function MyReadings() {
  const { q, rows, pagination } = usePaged('/my/meter-readings');
  return (
    <>
      <PageHeader title="Chỉ số điện nước" />
      <QueryState query={q}>
        <List dataSource={rows} pagination={{ ...pagination, align: 'center' }} renderItem={(r: any) => (
          <List.Item extra={<Tag color={r.status === 'FINALIZED' ? 'success' : undefined}>{r.status === 'FINALIZED' ? 'Đã chốt' : 'Nháp'}</Tag>}>
            <List.Item.Meta title={`${r.service_name ?? 'Dịch vụ'} · kỳ `} description={<>
              <DateText value={r.period_start} /> · {r.start_reading} → {r.end_reading ?? '…'} · dùng <b>{r.usage_qty ?? '—'}</b></>} />
          </List.Item>)} />
      </QueryState>
    </>
  );
}
