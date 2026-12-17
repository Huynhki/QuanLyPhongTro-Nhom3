import { Mascot } from '../components/brand/Mascot';
import { Alert, Card, Table, Typography } from 'antd';
import { Link } from 'react-router-dom';
const members = [
  ['24520900', 'Huỳnh Tấn Kiệt'], ['24520789', 'Nguyễn Chí Khanh'], ['24520964', 'Nguyễn Nhật Linh'], ['24521651', 'Trần Thị Thanh Thảo'], ['24521732', 'Trần Anh Thư'],
].map(([mssv, name]) => ({ key: mssv, mssv, name, share: '20%' }));
export default function About() {
  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '32px 16px' }}>
      <Link to="/">← Quay lại</Link><div style={{ textAlign: 'center' }}><Mascot pose="done" /></div>
      <Typography.Title style={{ marginTop: 12 }}>Giới thiệu đồ án</Typography.Title>
      <Typography.Paragraph>Hệ thống Quản lý phòng trọ, môn Công nghệ phần mềm, lớp SE104.R12. Giảng viên hướng dẫn: <b>TS. Huỳnh Ngọc Tín</b>.</Typography.Paragraph>
      <Card title="Nhóm 3 (5 thành viên, đóng góp mỗi người 20%)" style={{ marginBottom: 16 }}>
        <Table size="small" pagination={false} dataSource={members} columns={[{ title: 'MSSV', dataIndex: 'mssv' }, { title: 'Họ và tên', dataIndex: 'name' }, { title: 'Đóng góp', dataIndex: 'share' }]} />
      </Card>
      <Alert type="info" showIcon message="AI hỗ trợ" description="Mã nguồn, giao diện, script SQL dựng lại (schema được dựng lại từ từ điển dữ liệu, không phải bản gốc) và tài liệu do Claude tạo. Nhóm kiểm tra và chịu trách nhiệm về sản phẩm." />
    </main>
  );
}
