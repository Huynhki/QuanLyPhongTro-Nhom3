import { Card, Col, Row, Space, Statistic, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText } from '../../components';
import { FeatureTile } from '../../components';
import { BellOutlined, FileTextOutlined, ProfileOutlined, ThunderboltOutlined, ToolOutlined } from '../../components/icons';
import Mascot from '../../components/brand/Mascot';
const SH = [[<FileTextOutlined />, '#3B4A8C', 'Hợp đồng', '/me/contract'], [<ThunderboltOutlined />, '#B45309', 'Chỉ số', '/me/meters'], [<ProfileOutlined />, '#0E7490', 'Hóa đơn', '/me/invoices'], [<ToolOutlined />, '#7C3AED', 'Yêu cầu', '/me/requests'], [<BellOutlined />, '#B91C1C', 'Thông báo', '/me/notifications']] as const;

export default function Home() {
  const contracts = useQuery({ queryKey: ['my-contracts'], queryFn: () => api.get<any[]>('/my/contracts') });
  const invoices = useQuery({ queryKey: ['my-invoices-home'], queryFn: () => api.get<any>('/my/invoices?page=1&size=5') });
  const unread = useQuery({ queryKey: ['my-unread'], queryFn: () => api.get<any>('/my/notifications/unread-count') });
  const rooms = useQuery({ queryKey: ['my-rooms'], queryFn: () => api.get<any[]>('/my/rooms') });
  const c = contracts.data?.[0];
  const open = (invoices.data?.items ?? []).filter((i: any) => i.status === 'ISSUED' || i.status === 'OVERDUE');
  return (
    <>
      <PageHeader title="Trang chủ" extra={<Mascot pose="hello" size={64} />} />
      <Row gutter={[10, 10]} style={{ marginBottom: 12 }}>{SH.map(([i, c, t, to]) => <Col xs={12} md={8} key={t}><FeatureTile icon={i} color={c} title={t} to={to} /></Col>)}</Row>
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <QueryState query={rooms} empty={false}>
          {(rooms.data ?? []).map((r: any) => (
            <Card key={r.id} size="small" title="Phòng của tôi" extra={<StatusTag kind="room" value={r.status} />}>
              <div><b>{r.code}</b>{r.floor_no != null ? ` · Tầng ${r.floor_no}` : ''}{r.area_m2 ? ` · ${r.area_m2} m²` : ''}</div>
              <div>{r.branch_name}{r.branch_address ? ` · ${r.branch_address}` : ''}</div>
            </Card>))}
        </QueryState>
        <QueryState query={contracts} empty={<Typography.Text type="secondary">Chưa có hợp đồng được liên kết.</Typography.Text>}>
          {c && <Link to="/me/contract"><Card size="small" title="Hợp đồng của tôi" extra={<StatusTag kind="contract" value={c.status} />}>
            <div>Phòng <b>{c.room_code}</b> · {c.branch_name}</div>
            <div>Tiền thuê: <Money value={c.monthly_rent} /> / tháng</div>
            <div>Đến hết: <DateText value={c.end_date} /></div></Card></Link>}
        </QueryState>
        <Row gutter={12}>
          <Col span={12}><Link to="/me/invoices"><Card size="small"><Statistic title="Hóa đơn chưa thanh toán" value={open.length} /></Card></Link></Col>
          <Col span={12}><Link to="/me/notifications"><Card size="small"><Statistic title="Thông báo chưa đọc" value={unread.data?.count ?? 0} /></Card></Link></Col>
        </Row>
        {open.length > 0 && (
          <Card size="small" title="Cần thanh toán">
            {open.map((i: any) => (
              <Link key={i.id} to={`/me/invoices/${i.id}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                <span>{i.code} · hạn <DateText value={i.due_date} /></span><b><Money value={i.total_amount} /></b></Link>))}
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Vui lòng thanh toán trực tiếp cho chủ trọ.</Typography.Text>
          </Card>)}
        <Link to="/me/requests"><Card size="small">Gửi yêu cầu hỗ trợ / góp ý</Card></Link>
      </Space>
    </>
  );
}
