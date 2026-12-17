import { useState } from 'react';
import { Button, Card, Input, InputNumber, Segmented, Select, Space, Table, Typography, theme, Row, Col, Switch } from 'antd';
import { AppstoreOutlined, UnorderedListOutlined } from '../../components/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { api, getAll } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, FormModal, Field, ROOM_STATUS, opts } from './_kit';

const schema = z.object({
  branch_id: z.number({ invalid_type_error: 'Chọn dãy' }),
  code: z.string().min(1, 'Nhập mã phòng').max(20, 'Tối đa 20 ký tự'),
  floor_no: z.number().nullable().optional(), room_type: z.string().nullable().optional(),
  area_m2: z.number({ invalid_type_error: 'Nhập diện tích' }).gt(0, 'Diện tích phải lớn hơn 0'),
  list_price: z.number().min(0, 'Không âm'), capacity: z.number().int().min(1, 'Tối thiểu 1'),
  description: z.string().nullable().optional(),
});
export const roomSchema = schema;
export const roomFields = (c: any, branches: any[], withBranch = true) => <>
  {withBranch && <Field control={c} name="branch_id" label="Dãy" required><Select options={branches.map(b => ({ value: b.id, label: b.name }))} /></Field>}
  <Field control={c} name="code" label="Mã phòng" required><Input /></Field>
  <Field control={c} name="floor_no" label="Tầng"><InputNumber /></Field>
  <Field control={c} name="room_type" label="Loại phòng"><Input /></Field>
  <Field control={c} name="area_m2" label="Diện tích (m²)" required><InputNumber min={0} /></Field>
  <Field control={c} name="list_price" label="Giá niêm yết (đ/tháng)" required><InputNumber min={0} step={100000} /></Field>
  <Field control={c} name="capacity" label="Sức chứa" required><InputNumber min={1} /></Field>
  <Field control={c} name="description" label="Mô tả"><Input.TextArea rows={2} /></Field>
</>;
export const useBranches = () => useQuery({ queryKey: ['branches', 'all'], queryFn: () => getAll('/branches').then(r => r.items as any[]) });

export default function Rooms() {
  const { token } = theme.useToken(); const nav = useNavigate(); const qc = useQueryClient();
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [f, setF] = useState<{ branch_id?: number; status?: string; q?: string }>({});
  const [open, setOpen] = useState(false);
  const branches = useBranches();
  const list = useQuery({ queryKey: ['rooms', f], queryFn: () => getAll('/rooms', f) });
  const reload = () => qc.invalidateQueries({ queryKey: ['rooms'] });
  const tint: Record<string, string> = { VACANT: token.colorSuccess, OCCUPIED: token.colorPrimary, RESERVED: token.colorWarning, MAINTENANCE: token.colorTextTertiary };
  const items: any[] = list.data?.items ?? [];
  const groups = items.reduce((m: Record<string, any[]>, r) => { (m[r.branch_name ?? ''] ||= []).push(r); return m; }, {});
  return (
    <>
      <PageHeader title="Phòng trọ" extra={<Button type="primary" onClick={() => setOpen(true)}>Thêm phòng</Button>} />
      <Space wrap style={{ marginBottom: 16 }}>
        <Select allowClear placeholder="Tất cả dãy" style={{ width: 200 }} options={(branches.data ?? []).map(b => ({ value: b.id, label: b.name }))} onChange={v => setF({ ...f, branch_id: v })} />
        <Select allowClear placeholder="Mọi trạng thái" style={{ width: 160 }} options={opts(ROOM_STATUS)} onChange={v => setF({ ...f, status: v })} />
        <Input.Search allowClear placeholder="Mã phòng" style={{ width: 200 }} onSearch={v => setF({ ...f, q: v })} />
        <Segmented value={view} onChange={v => setView(v as any)} options={[{ value: 'grid', icon: <AppstoreOutlined />, label: 'Lưới' }, { value: 'table', icon: <UnorderedListOutlined />, label: 'Bảng' }]} />
      </Space>
      <QueryState query={list} empty={list.data && !items.length}>
        {view === 'grid' ? Object.entries(groups).map(([b, rs]) => (
          <div key={b} style={{ marginBottom: 24 }}>
            <Typography.Title level={5}>{b}</Typography.Title>
            <Row gutter={[12, 12]}>{rs.map(r => (
              <Col key={r.id} xs={12} sm={8} md={6} xl={4}>
                <Card hoverable size="small" onClick={() => nav(`/app/rooms/${r.id}`)} style={{ borderTop: `4px solid ${tint[r.status] ?? token.colorBorder}` }}>
                  <Typography.Text strong>{r.code}</Typography.Text>
                  <div><StatusTag kind="room" value={r.status} /></div>
                  <Typography.Text type="secondary">{r.tenant_count ?? 0} người<br /><Money value={r.list_price} /></Typography.Text>
                </Card>
              </Col>))}
            </Row>
          </div>)) : (
          <Table rowKey="id" dataSource={items} pagination={{ pageSize: 20 }} onRow={(r: any) => ({ onClick: () => nav(`/app/rooms/${r.id}`), style: { cursor: 'pointer' } })} columns={[
            { title: 'Dãy', dataIndex: 'branch_name' }, { title: 'Phòng', dataIndex: 'code' }, { title: 'Tầng', dataIndex: 'floor_no' },
            { title: 'Diện tích', dataIndex: 'area_m2', render: v => v && `${v} m²` }, { title: 'Giá niêm yết', dataIndex: 'list_price', render: v => <Money value={v} /> },
            { title: 'Số người', dataIndex: 'tenant_count' }, { title: 'Trạng thái', dataIndex: 'status', render: v => <StatusTag kind="room" value={v} /> },
          ]} />)}
      </QueryState>
      <FormModal<any> title="Thêm phòng" open={open} onClose={() => setOpen(false)} schema={schema}
        defaults={{ branch_id: undefined, code: '', floor_no: null, room_type: '', area_m2: undefined, list_price: 0, capacity: 1, description: '' }}
        submit={async v => { const r = await api.post('/rooms', v); reload(); nav(`/app/rooms/${r.id}`); }} render={c => roomFields(c, branches.data ?? [])} />
    </>
  );
}
