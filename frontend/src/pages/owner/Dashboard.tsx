import { Card, Carousel, Col, Empty, List, Row, Statistic, theme } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, getAll, qs } from '../../api/client';
import { PageHeader, QueryState } from '../../components';
import { FeatureTile, ROOM_STATUS } from '../../components';
import { BankOutlined, DollarOutlined, FallOutlined, HomeOutlined, ProfileOutlined, ThunderboltOutlined, FileTextOutlined, ToolOutlined, WarningOutlined, PercentageOutlined } from '../../components/icons';
const STAT_ICON = [<DollarOutlined />, <FallOutlined />, <BankOutlined />, <WarningOutlined />, <PercentageOutlined />];
const SHORTCUTS = [[<HomeOutlined />, '#1EA860', 'Phòng', '/app/rooms'], [<FileTextOutlined />, '#3B4A8C', 'Hợp đồng', '/app/contracts'], [<ThunderboltOutlined />, '#B45309', 'Điện nước', '/app/meters'], [<ProfileOutlined />, '#0E7490', 'Hóa đơn', '/app/invoices'], [<ToolOutlined />, '#7C3AED', 'Yêu cầu', '/app/requests']] as const;

// Backend /dashboard chưa chốt trường; đọc nhiều tên khả dĩ, thiếu thì bỏ qua.
const num = (o: any, ...k: string[]) => { for (const x of k) if (o?.[x] != null && !isNaN(Number(o[x]))) return Number(o[x]); return undefined; };
const vnd = (v: any) => Number(v ?? 0).toLocaleString('vi-VN');
const ROOM_LABEL = ROOM_STATUS;
const ROOM_CLR: Record<string, string> = { VACANT: '#157A45', OCCUPIED: '#3B4A8C', RESERVED: '#B45309', MAINTENANCE: '#B91C1C' };
const BANNERS = [['Chốt chỉ số đúng kỳ', 'Ghi điện nước trước khi lập hóa đơn để tiền thu chính xác.', '#157A45'], ['Theo dõi hóa đơn quá hạn', 'Mục Hóa đơn lọc nhanh các khoản cần nhắc.', '#3B4A8C'], ['Hợp đồng sắp hết hạn', 'Gia hạn hoặc kết thúc sớm trong trang Hợp đồng.', '#B45309']];

export default function Dashboard() {
  const { token } = theme.useToken();
  const from = dayjs().subtract(5, 'month').startOf('month').format('YYYY-MM-DD');
  const to = dayjs().endOf('month').format('YYYY-MM-DD');
  const dash = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<any>('/dashboard') });
  const roomsQ = useQuery({ queryKey: ['rooms-map'], queryFn: () => getAll('/rooms') });
  const flow = useQuery({ queryKey: ['cashflow', from, to], queryFn: () => api.get<any>('/reports/cashflow' + qs({ from, to })) });
  const d = dash.data ?? {};
  const r0 = d.rooms ?? {};
  const usable = (r0.total ?? 0) - (r0.maintenance ?? 0); // cùng công thức với báo cáo: không tính phòng bảo trì
  const rate = usable > 0 ? Math.round(((r0.occupied ?? 0) / usable) * 1000) / 10 : 0;
  const stats: [string, any, string?][] = [
    ['Thực thu tháng này', d.month_income, '₫'], ['Chi phí tháng này', d.month_expense, '₫'], ['Chênh lệch thu chi', d.month_net, '₫'],
    ['Hóa đơn quá hạn', d.overdue_invoices], ['Tỉ lệ lấp đầy', rate, '%'],
  ];
  const pie = [['OCCUPIED', r0.occupied], ['VACANT', r0.vacant], ['MAINTENANCE', r0.maintenance]].filter(([, v]) => (v as number) > 0).map(([k, v]) => ({ name: ROOM_LABEL[k as string], value: v as number, color: ROOM_CLR[k as string] }));
  const rowsRaw: any[] = flow.data?.months ?? [];
  const bars = rowsRaw.map((r: any) => ({ month: String(r.month ?? r.period ?? r.label ?? '').slice(0, 7),
    income: num(r, 'income', 'revenue', 'collected', 'thu', 'received') ?? 0, expense: num(r, 'expense', 'expenses', 'spent', 'chi') ?? 0 }));
  const todo = [
    { label: 'Hóa đơn quá hạn cần nhắc thu', count: d.overdue_invoices, link: '/app/invoices' },
    { label: 'Yêu cầu đang chờ tiếp nhận', count: d.pending_requests, link: '/app/requests' },
    { label: 'Yêu cầu đang xử lý', count: d.in_progress_requests, link: '/app/requests' },
    { label: 'Hợp đồng sắp hết hạn', count: d.expiring_contracts, link: '/app/contracts' },
  ].filter(t => t.count > 0);
  return (
    <>
      <PageHeader title="Tổng quan" subtitle={dayjs().format('[Tháng] MM/YYYY')} />
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>{SHORTCUTS.map(([i, c, t, to]) => <Col xs={12} md={8} xl={{ flex: '20%' }} key={t}><FeatureTile icon={i} color={c} title={t} to={to} /></Col>)}</Row>
      <QueryState query={dash} empty={false}>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={16}><Card title="Sơ đồ phòng" extra={<span style={{ fontSize: 12 }}>{Object.entries(ROOM_CLR).map(([k, c]) => <span key={k} style={{ marginLeft: 10 }}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: c, marginRight: 4 }} />{ROOM_LABEL[k]}</span>)}</span>}>
            {Object.entries(((roomsQ.data?.items ?? []) as any[]).reduce((m: any, r: any) => { (m[r.branch_name ?? 'Phòng'] ||= []).push(r); return m; }, {})).map(([b, rs]: any) => (
              <div key={b} style={{ marginBottom: 12 }}><b>{b}</b>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>{rs.map((r: any) => (
                  <Link key={r.id} to={`/app/rooms/${r.id}`} aria-label={`Phòng ${r.code}: ${ROOM_LABEL[r.status] ?? r.status}`} style={{ minWidth: 64, textAlign: 'center', padding: '8px 10px', borderRadius: 10, background: ROOM_CLR[r.status] ?? '#64748B', color: '#fff', fontWeight: 600 }}>{r.code}</Link>))}</div></div>))}
            {(roomsQ.data?.items ?? []).length === 0 && <Empty description="Chưa có phòng" />}
          </Card></Col>
          <Col xs={24} lg={8}><Carousel autoplay autoplaySpeed={5000}>{BANNERS.map(([t, d, c]) => <div key={t}><div style={{ background: c, color: '#fff', borderRadius: 12, padding: 20, minHeight: 150 }}><b style={{ fontSize: 16 }}>{t}</b><p style={{ margin: '8px 0 0' }}>{d}</p></div></div>)}</Carousel></Col>
        </Row>
        <Row gutter={[16, 16]}>
          {stats.map((s, idx) => [s[0], s[1], s[2], idx] as const).filter(s => s[1] !== undefined).map(([t, v, suf, idx]) => (
            <Col xs={12} md={8} xl={{ flex: '20%' }} key={t}><Card style={{ height: '100%' }} styles={{ body: { padding: 16 } }}><Statistic valueStyle={{ fontSize: 20, whiteSpace: 'nowrap' }} prefix={<span style={{ color: 'var(--c-primary)' }}>{STAT_ICON[idx]}</span>} title={t} value={suf === '₫' ? vnd(v) : v} suffix={suf} /></Card></Col>))}
        </Row>
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} lg={16}>
            <Card title="Thu – chi theo tháng">
              {bars.length === 0 ? <Empty description="Chưa có dữ liệu" /> : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={bars}>
                    <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                    <XAxis dataKey="month" stroke={token.colorTextSecondary} /><YAxis tickFormatter={v => `${Math.round(v / 1e6)}tr`} stroke={token.colorTextSecondary} />
                    <Tooltip formatter={(v: any) => `${vnd(v)} ₫`} /><Legend />
                    <Bar dataKey="income" name="Thu" fill={token.colorSuccess} /><Bar dataKey="expense" name="Chi" fill={token.colorError} />
                  </BarChart>
                </ResponsiveContainer>)}
            </Card>
          </Col>
          <Col xs={24} lg={8}>
            <Card title="Tình trạng phòng">
              {pie.length === 0 ? <Empty description="Chưa có dữ liệu" /> : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} label>
                    {pie.map((p) => <Cell key={p.name} fill={p.color} />)}</Pie><Tooltip /><Legend /></PieChart>
                </ResponsiveContainer>)}
            </Card>
          </Col>
        </Row>
        <Card title="Việc cần làm" style={{ marginTop: 16 }}>
          <List dataSource={todo} locale={{ emptyText: 'Không có việc tồn đọng' }} renderItem={(t: any) => (
            <List.Item extra={t.count != null ? <b>{t.count}</b> : undefined}>
              {t.link || t.path ? <Link to={String(t.link ?? t.path).replace(/^\/(?!app)/, '/app/')}>{t.label ?? t.title ?? t.type}</Link> : (t.label ?? t.title ?? t.type)}
            </List.Item>)} />
        </Card>
      </QueryState>
    </>
  );
}
