import { Button, DatePicker, Select, Space, Table, Tabs, theme } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, qs } from '../../api/client';
import { PageHeader, QueryState, Money } from '../../components';
import { useOptions } from '../shared34';

const listOf = (d: any): any[] => Array.isArray(d) ? d : d?.months ?? d?.items ?? [];
const TITLE: Record<string, string> = { month: 'Tháng', income: 'Thực thu', expense: 'Thực chi', net: 'Chênh lệch', branch_id: 'Mã dãy', branch_name: 'Dãy', total_rooms: 'Tổng phòng', occupied: 'Đang thuê', vacant: 'Trống', maintenance: 'Bảo trì', occupancy_rate: 'Lấp đầy (%)' };
const isMoney = (k: string) => ['income', 'expense', 'net'].includes(k);
const cols = (rows: any[]) => Object.keys(rows[0] ?? {}).filter(k => k !== 'branch_id' && typeof rows[0][k] !== 'object').map(k => ({
  title: TITLE[k] ?? k, dataIndex: k, render: (v: any) => typeof v === 'number' && isMoney(k) ? <Money value={v} /> : String(v ?? '—'), align: typeof rows[0][k] === 'number' ? 'right' as const : undefined }));

export default function Reports() {
  const { token } = theme.useToken();
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(5, 'month').startOf('month'), dayjs().endOf('month')]);
  const [branch, setBranch] = useState<number>();
  const [type, setType] = useState('cashflow');
  const f = range[0].format('YYYY-MM-DD'), t = range[1].format('YYYY-MM-DD');
  const branches = useOptions('/branches');
  const flow = useQuery({ queryKey: ['rp-flow', f, t, branch], queryFn: () => api.get<any>('/reports/cashflow' + qs({ from: f, to: t, branch_id: branch })) });
  const rooms = useQuery({ queryKey: ['rp-rooms', f, t, branch], queryFn: () => api.get<any>('/reports/rooms' + qs({ from: f, to: t, branch_id: branch })) });
  const fr = listOf(flow.data), rr = listOf(rooms.data);
  const key = (r: any, ...k: string[]) => Number(k.map(x => r[x]).find(v => v != null) ?? 0);
  const bars = fr.map(r => ({ month: String(r.month ?? r.period ?? '').slice(0, 7), income: key(r, 'income', 'revenue', 'collected'), expense: key(r, 'expense', 'expenses', 'spent') }));
  return (
    <>
      <PageHeader title="Báo cáo" extra={
        <Space wrap>
          <Select value={type} onChange={setType} style={{ width: 150 }} options={[{ value: 'cashflow', label: 'CSV thu chi' }, { value: 'rooms', label: 'CSV phòng' }, { value: 'expenses', label: 'CSV chi phí' }, { value: 'payments', label: 'CSV thu tiền' }]} />
          <Button href={`/api/v1/reports/export.csv${qs({ type, from: f, to: t, branch_id: branch })}`}>Xuất CSV</Button>
        </Space>} />
      <Space wrap style={{ marginBottom: 12 }}>
        <DatePicker.RangePicker allowClear={false} format="DD/MM/YYYY" value={range} onChange={v => v?.[0] && v[1] && setRange([v[0], v[1]])} />
        <Select allowClear placeholder="Tất cả dãy" style={{ width: 180 }} value={branch} onChange={setBranch}
          options={(branches.data?.items ?? []).map((b: any) => ({ value: b.id, label: b.name }))} />
      </Space>
      <Tabs items={[
        { key: 'f', label: 'Thu – chi', children: (
          <QueryState query={flow}>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={bars}><CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} /><XAxis dataKey="month" /><YAxis tickFormatter={v => `${Math.round(v / 1e6)}tr`} />
                <Tooltip formatter={(v: any) => `${Number(v).toLocaleString('vi-VN')} ₫`} /><Legend />
                <Bar dataKey="income" name="Thu" fill={token.colorSuccess} /><Bar dataKey="expense" name="Chi" fill={token.colorError} /></BarChart>
            </ResponsiveContainer>
            <Table size="small" rowKey={(_, i) => String(i)} dataSource={fr} columns={cols(fr)} pagination={false} scroll={{ x: 600 }} style={{ marginTop: 16 }} />
          </QueryState>) },
        { key: 'r', label: 'Phòng', children: (
          <QueryState query={rooms}><Table size="small" rowKey={(_, i) => String(i)} dataSource={rr} columns={cols(rr)} pagination={{ pageSize: 20 }} scroll={{ x: 600 }} /></QueryState>) },
      ]} />
    </>
  );
}
