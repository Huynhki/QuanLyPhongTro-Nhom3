import PDFDocument from 'pdfkit';
import { join } from 'path';

const FONT = join(__dirname, '../../../assets/fonts/DejaVuSans.ttf'); // dev (src) và build (dist) đều cách gốc backend 3 cấp
const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + ' đ';
const dmy = (s?: string | null) => (s ? s.split('-').reverse().join('/') : '');

function make(draw: (d: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((res, rej) => {
    const d = new PDFDocument({ size: 'A4', margin: 50 });
    const bufs: Buffer[] = [];
    d.on('data', b => bufs.push(b)); d.on('end', () => res(Buffer.concat(bufs))); d.on('error', rej);
    d.registerFont('U', FONT).font('U');
    draw(d); d.end();
  });
}

/** Vẽ từ dữ liệu đã chụp (hoadon + chitiet_hoadon), không tính lại. */
export const invoicePdf = (h: any) => make(d => {
  d.fontSize(18).text(h.status === 'CANCELLED' ? 'HÓA ĐƠN (ĐÃ HỦY)' : h.code ? 'HÓA ĐƠN TIỀN PHÒNG' : 'HÓA ĐƠN NHÁP', { align: 'center' }).moveDown();
  d.fontSize(11).text(`Mã hóa đơn: ${h.code ?? '(nháp)'}`).text(`Phòng: ${h.room_code}   Hợp đồng: ${h.contract_code}`)
    .text(`Người thuê: ${h.tenant_name ?? ''}`).text(`Kỳ: ${dmy(h.period_start)} - ${dmy(h.period_end)}   Tính tiền: ${dmy(h.stay_from)} - ${dmy(h.stay_to)} (${h.stay_days} ngày)`)
    .text(`Hạn đóng: ${dmy(h.due_date)}`).moveDown();
  for (const l of h.lines) d.text(`${l.line_no}. ${l.description}  |  SL ${+l.quantity} x ${vnd(+l.unit_price)}  =  ${vnd(+l.amount)}`);
  d.moveDown().fontSize(14).text(`Tổng cộng: ${vnd(+h.total_amount)}`, { align: 'right' });
});

export const receiptPdf = (p: any) => make(d => {
  d.fontSize(18).text(p.reversed_on ? 'BIÊN LAI THU TIỀN (ĐÃ ĐẢO)' : 'BIÊN LAI THU TIỀN', { align: 'center' }).moveDown();
  d.fontSize(11).text(`Số biên lai: ${p.receipt_code}`).text(`Hóa đơn: ${p.invoice_code}   Phòng: ${p.room_code}`)
    .text(`Người thuê: ${p.tenant_name ?? ''}`).text(`Ngày nhận: ${dmy(p.received_on)}`)
    .text(`Hình thức: ${({ tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản', tru_coc: 'Trừ cọc' } as any)[p.method] ?? p.method}`)
    .moveDown().fontSize(14).text(`Số tiền: ${vnd(+p.amount)}`);
  if (p.reversed_on) d.moveDown().fontSize(11).text(`Đã đảo thu ngày ${dmy(p.reversed_on)}. Lý do: ${p.reversed_reason ?? ''}`);
});
