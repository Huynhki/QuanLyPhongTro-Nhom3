import { Tag } from 'antd';
import { statusColors } from '../theme';
export const ROOM_STATUS: Record<string, string> = { VACANT: 'Trống', OCCUPIED: 'Đang thuê', RESERVED: 'Đã giữ', MAINTENANCE: 'Bảo trì' }; // RESERVED = có hợp đồng bắt đầu trong tương lai
type Kind = 'room' | 'contract' | 'invoice' | 'request' | 'deposit';
const M: Record<Kind, Record<string, [string, string]>> = {
  room: { VACANT: ['Trống', 'green'], OCCUPIED: ['Đang thuê', 'blue'], RESERVED: [ROOM_STATUS.RESERVED, 'gold'], MAINTENANCE: ['Bảo trì', 'red'] },
  contract: { UPCOMING: ['Sắp hiệu lực', 'gold'], ACTIVE: ['Đang hiệu lực', 'green'], EXPIRING: ['Sắp hết hạn', 'gold'], EXPIRED: ['Hết hạn', 'red'], ENDED: ['Đã kết thúc', 'default'], CANCELLED: ['Đã hủy', 'default'] },
  invoice: { DRAFT: ['Nháp', 'default'], ISSUED: ['Đã phát hành', 'blue'], OVERDUE: ['Quá hạn', 'red'], PAID: ['Đã thanh toán', 'green'], CANCELLED: ['Đã hủy', 'default'] },
  request: { PENDING: ['Chờ xử lý', 'gold'], IN_PROGRESS: ['Đang xử lý', 'blue'], DONE: ['Hoàn tất', 'green'], CANCELLED: ['Đã hủy', 'default'] },
  deposit: { HELD: ['Đang giữ', 'blue'], RECEIVED: ['Đã nhận', 'green'], REFUNDED: ['Đã hoàn', 'default'], FORFEITED: ['Khấu trừ', 'red'], PENDING: ['Chờ thu', 'gold'] },
};
export function StatusTag({ kind, value }: { kind: Kind; value?: string | null }) {
  if (!value) return <span>—</span>;
  const [label, c] = M[kind][value] ?? [value, 'default'];
  const col = statusColors[c] ?? statusColors.default;
  return <Tag style={{ color: col, borderColor: col, background: 'transparent', fontWeight: 600, margin: 0 }}>{label}</Tag>;
}
export default StatusTag;
