import { Badge, List, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { PageHeader, QueryState, DateText } from '../../components';
import { useErr, usePaged } from '../shared34';

export default function MyNotifications() {
  const { q, rows, pagination } = usePaged('/my/notifications');
  const qc = useQueryClient();
  const read = useMutation({
    mutationFn: (id: number) => api.post(`/my/notifications/${id}/read`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['/my/notifications'] }); qc.invalidateQueries({ queryKey: ['my-unread'] }); }, onError: useErr(),
  });
  return (
    <>
      <PageHeader title="Thông báo" />
      <QueryState query={q}>
        <List dataSource={rows} pagination={{ ...pagination, align: 'center' }} renderItem={(n: any) => (
          <List.Item onClick={() => !n.read_at && read.mutate(n.id)} style={{ cursor: n.read_at ? 'default' : 'pointer' }}>
            <List.Item.Meta title={<>{!n.read_at && <Badge status="processing" style={{ marginRight: 8 }} />}<span style={{ fontWeight: n.read_at ? 400 : 600 }}>{n.title}</span></>}
              description={<><Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{n.body}</Typography.Paragraph><DateText value={n.delivered_at} withTime /></>} />
          </List.Item>)} />
      </QueryState>
    </>
  );
}
