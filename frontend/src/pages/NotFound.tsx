import { Mascot } from '../components/brand/Mascot';
import { Button, Result } from 'antd';
import { Link } from 'react-router-dom';
export default function NotFound() {
  return <Result icon={<Mascot pose="error" size={180} />} title="Không tìm thấy trang" subTitle="Địa chỉ không tồn tại hoặc bạn không có quyền xem." extra={<Link to="/"><Button type="primary">Về trang chủ</Button></Link>} />;
}
