import { useEffect, useRef, useState } from 'react';
import { Button, Carousel, Col, Row, Typography } from 'antd';
import type { CarouselRef } from 'antd/es/carousel';
import { Link } from 'react-router-dom';
import { BarChartOutlined, BellOutlined, CreditCardOutlined, FileTextOutlined, HomeOutlined, LeftOutlined, ProfileOutlined, RightOutlined, ThunderboltOutlined, ToolOutlined, WalletOutlined } from '../components/icons';
import Logo from '../components/brand/Logo';
import Mascot from '../components/brand/Mascot';
import FeatureTile from '../components/FeatureTile';

const slides = [
  { t: 'Quản lý phòng và hợp đồng', d: 'Theo dõi phòng trống, đang thuê và hợp đồng ở một nơi.', c: 'var(--c-brand)' },
  { t: 'Điện nước và hóa đơn rõ ràng', d: 'Ghi chỉ số, tính tiền theo dịch vụ, phát hành hóa đơn.', c: 'var(--c-accent)' },
  { t: 'Thu tiền và chi phí', d: 'Ghi nhận thanh toán, biên lai, chi phí vận hành.', c: 'var(--c-primary)' },
  { t: 'Người thuê tự xem và gửi yêu cầu', d: 'Cổng riêng cho người thuê: hợp đồng, hóa đơn, thông báo.', c: 'var(--c-accent)' },
];
const tiles = [
  [<HomeOutlined />, '#1EA860', 'Phòng', 'Sơ đồ phòng, trạng thái trống hay đang thuê.'], [<FileTextOutlined />, '#3B4A8C', 'Hợp đồng', 'Lập, gia hạn, kết thúc và quyết toán cọc.'], [<ThunderboltOutlined />, '#B45309', 'Điện nước', 'Ghi chỉ số, chốt kỳ để tính tiền.'],
  [<ProfileOutlined />, '#0E7490', 'Hóa đơn', 'Tạo, phát hành và xuất PDF.'], [<CreditCardOutlined />, '#157A45', 'Thu tiền', 'Ghi nhận thanh toán, in biên lai.'], [<WalletOutlined />, '#9D174D', 'Chi phí', 'Sửa chữa, bảo trì, chi phí chung.'],
  [<BarChartOutlined />, '#4338CA', 'Báo cáo', 'Thu chi theo tháng, xuất CSV.'], [<BellOutlined />, '#B91C1C', 'Nhắc việc', 'Nhắc hạn thu và hợp đồng sắp hết.'], [<ToolOutlined />, '#7C3AED', 'Yêu cầu', 'Người thuê gửi, chủ trọ theo dõi xử lý.'],
] as const;
export default function Landing() {
  const ref = useRef<CarouselRef>(null);
  const [auto, setAuto] = useState(true); const [hover, setHover] = useState(false);
  useEffect(() => { setAuto(!window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 24px', background: '#fff', borderBottom: '1px solid var(--c-border)' }}>
        <Link to="/" aria-label="TrọGọn, về trang chủ"><Logo /></Link><Link to="/login"><Button type="primary">Đăng nhập</Button></Link>
      </header>
      <main style={{ flex: 1 }}>
        <section style={{ maxWidth: 1000, margin: '24px auto', padding: '0 16px', position: 'relative' }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} aria-roledescription="carousel" aria-label="Giới thiệu">
          <Carousel ref={ref} autoplay={auto && !hover} autoplaySpeed={4500} dots>
            {slides.map((s, i) => (
              <div key={i}><div style={{ background: s.c, color: '#fff', borderRadius: 16, padding: '40px 84px', minHeight: 240, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                <div style={{ maxWidth: 480 }}><Typography.Title level={2} style={{ color: '#fff', marginTop: 0 }}>{s.t}</Typography.Title><p style={{ fontSize: 16, margin: 0 }}>{s.d}</p></div>
                <Mascot pose={i === 2 ? 'done' : 'hello'} size={240} disc />
              </div></div>))}
          </Carousel>
          <Button aria-label="Slide trước" shape="circle" icon={<LeftOutlined />} onClick={() => ref.current?.prev()} style={{ position: 'absolute', left: 24, top: '45%' }} />
          <Button aria-label="Slide sau" shape="circle" icon={<RightOutlined />} onClick={() => ref.current?.next()} style={{ position: 'absolute', right: 24, top: '45%' }} />
        </section>
        <section style={{ maxWidth: 1000, margin: '32px auto', padding: '0 16px' }}>
          <Typography.Title level={3}>Chức năng chính</Typography.Title>
          <Row gutter={[16, 16]}>{tiles.map(([i, c, t, d]) => <Col xs={24} sm={12} md={8} key={t}><FeatureTile icon={i} color={c} title={t} desc={d} /></Col>)}</Row>
        </section>
        <section style={{ maxWidth: 1000, margin: '32px auto', padding: '0 16px' }}>
          <Typography.Title level={3}>Hai cổng, một hệ thống</Typography.Title>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}><div className="page-card"><Typography.Title level={4} style={{ marginTop: 0 }}>Cổng chủ trọ</Typography.Title><p>Quản lý dãy trọ, phòng, hợp đồng, hóa đơn, thu chi và báo cáo.</p><Link to="/login"><Button type="primary">Vào cổng chủ trọ</Button></Link></div></Col>
            <Col xs={24} md={12}><div className="page-card"><Typography.Title level={4} style={{ marginTop: 0 }}>Cổng người thuê</Typography.Title><p>Xem hợp đồng, chỉ số, hóa đơn, nhận thông báo và gửi yêu cầu.</p><Link to="/login"><Button>Vào cổng người thuê</Button></Link></div></Col>
          </Row>
        </section>
      </main>
      <footer style={{ textAlign: 'center', padding: 24, color: 'var(--c-text-muted)' }}><Link to="/about">Giới thiệu đồ án</Link> · <Link to="/login">Đăng nhập</Link></footer>
    </div>
  );
}
