import { describe, it, expect, vi } from 'vitest';
// pdfkit nén nội dung nên thay bằng bản ghi lại các dòng chữ để kiểm tiêu đề.
const lines: string[] = [];
vi.mock('pdfkit', () => ({ default: class {
  on(e: string, f: any) { if (e === 'end') setTimeout(f, 0); return this; }
  registerFont() { return this; } font() { return this; } fontSize() { return this; } moveDown() { return this; } end() {}
  text(t: string) { lines.push(t); return this; }
} }));
import { invoicePdf, receiptPdf } from '../src/modules/invoices/pdf';
const inv = (o: any) => ({ code: 'HD-000001', room_code: 'A', contract_code: 'C', lines: [], total_amount: 0, ...o });
const rc = (o: any) => ({ receipt_code: 'PT-000001', invoice_code: 'HD-000001', room_code: 'A', method: 'tien_mat', amount: 1, ...o });
describe('pdf', () => {
  it('hóa đơn: tiêu đề theo trạng thái suy ra', async () => {
    for (const [o, t] of [[{ status: 'CANCELLED' }, 'HÓA ĐƠN (ĐÃ HỦY)'], [{ status: 'ISSUED' }, 'HÓA ĐƠN TIỀN PHÒNG'], [{ status: 'DRAFT', code: null }, 'HÓA ĐƠN NHÁP']] as any) {
      lines.length = 0; await invoicePdf(inv(o)); expect(lines[0]).toBe(t);
    }
  });
  it('biên lai: đã đảo có tiêu đề, ngày và lý do đảo', async () => {
    lines.length = 0; await receiptPdf(rc({})); expect(lines[0]).toBe('BIÊN LAI THU TIỀN');
    lines.length = 0; await receiptPdf(rc({ reversed_on: '2026-12-14', reversed_reason: 'Ghi nhầm' }));
    expect(lines[0]).toBe('BIÊN LAI THU TIỀN (ĐÃ ĐẢO)'); expect(lines.join('|')).toContain('14/12/2026. Lý do: Ghi nhầm');
  });
});
