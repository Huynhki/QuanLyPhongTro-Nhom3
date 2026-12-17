import { Button, Card, Drawer, Input, List, Select, Space, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, DateText, ReasonModal } from '../../components';
import { useErr, usePaged } from '../shared34';

const STATUS = [['PENDING', 'Chờ'], ['IN_PROGRESS', 'Đang xử lý'], ['DONE', 'Hoàn tất']].map(([value, label]) => ({ value, label }));
const KIND: Record<string, string> = { su_co: 'Sự cố', gop_y: 'Góp ý' };
const NEXT: Record<string, [string, string]> = { PENDING: ['IN_PROGRESS', 'Tiếp nhận'], IN_PROGRESS: ['DONE', 'Hoàn tất'], DONE: ['IN_PROGRESS', 'Mở lại'] };

export default function Requests() {
  const [status, setStatus] = useState<string>();
  const { q, rows, pagination, setPage } = usePaged('/requests', { status });
  const [sel, setSel] = useState<number | null>(null);
  const [reopen, setReopen] = useState(false);
  const [reply, setReply] = useState('');
  const qc = useQueryClient();
  const onErr = useErr();
  const det = useQuery({ queryKey: ['request', sel], enabled: !!sel, queryFn: () => api.get<any>(`/requests/${sel}`) });
  const r = det.data;
  const refresh = () => { qc.invalidateQueries({ queryKey: ['request', sel] }); qc.invalidateQueries({ queryKey: ['/requests'] }); };
  const move = useMutation({
    mutationFn: (v: { status: string; reason?: string }) => api.post(`/requests/${sel}/status`, { ...v, version: r.version }),
    onSuccess: () => { setReopen(false); refresh(); }, onError: (e: any) => { onErr(e); if (e?.status === 409) refresh(); },
  });
  const send = useMutation({
    mutationFn: () => api.post(`/requests/${sel}/replies`, { body: reply.trim() }),
    onSuccess: () => { setReply(''); refresh(); }, onError: onErr,
  });
  return (
    <>
      <PageHeader title="Yêu cầu hỗ trợ" />
      <Select allowClear placeholder="Trạng thái" style={{ width: 180, marginBottom: 12 }} options={STATUS} value={status} onChange={v => { setStatus(v); setPage(1); }} />
      <QueryState query={q}>
        <Table rowKey="id" dataSource={rows} pagination={pagination} loading={q.isFetching} scroll={{ x: 700 }}
          onRow={x => ({ onClick: () => setSel(x.id), style: { cursor: 'pointer' } })} columns={[
            { title: 'Mã', dataIndex: 'code' }, { title: 'Loại', dataIndex: 'kind', render: (v: string) => KIND[v] ?? v },
            { title: 'Phòng', dataIndex: 'room_code' }, { title: 'Người gửi', dataIndex: 'tenant_name' },
            { title: 'Nội dung', dataIndex: 'description', ellipsis: true },
            { title: 'Gửi lúc', dataIndex: 'submitted_at', render: (v: string) => <DateText value={v} withTime /> },
            { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <StatusTag kind="request" value={v} /> }]} />
      </QueryState>
      <Drawer open={!!sel} onClose={() => setSel(null)} width={480} title={r ? `Yêu cầu ${r.code}` : 'Yêu cầu'} destroyOnClose>
        <QueryState query={det} empty={false}>
          {r && (
            <Space direction="vertical" style={{ width: '100%' }} size={12}>
              <Space wrap><StatusTag kind="request" value={r.status} /><Tag>{KIND[r.kind] ?? r.kind}</Tag><span>Phòng {r.room_code} · {r.tenant_name}</span></Space>
              <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{r.description}</Typography.Paragraph>
              {NEXT[r.status] && (
                <Button type="primary" loading={move.isPending} onClick={() => r.status === 'DONE' ? setReopen(true) : move.mutate({ status: NEXT[r.status][0] })}>{NEXT[r.status][1]}</Button>)}
              <Card size="small" title="Phản hồi">
                <List size="small" dataSource={r.replies ?? []} locale={{ emptyText: 'Chưa có phản hồi' }} renderItem={(x: any) => (
                  <List.Item><div><div>{x.body}</div><Typography.Text type="secondary"><DateText value={x.created_at} withTime /></Typography.Text></div></List.Item>)} />
                <Input.TextArea rows={2} value={reply} onChange={e => setReply(e.target.value)} maxLength={2000} style={{ marginTop: 8 }} aria-label="Nội dung phản hồi" />
                <Button style={{ marginTop: 8 }} disabled={!reply.trim()} loading={send.isPending} onClick={() => send.mutate()}>Gửi phản hồi</Button>
              </Card>
            </Space>)}
        </QueryState>
      </Drawer>
      <ReasonModal open={reopen} title="Mở lại yêu cầu" loading={move.isPending} onCancel={() => setReopen(false)} onOk={reason => move.mutate({ status: 'IN_PROGRESS', reason })} />
    </>
  );
}
