import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { reqCtx } from './ctx';
// Bảng thông điệp theo tên ràng buộc (dulieu.txt mục 2.7, Bảng 8); không phân tích câu chữ lỗi.
const MSG: Record<string, string> = {
  ex_hopdong_khong_giao_nhau: 'Phòng đã có hợp đồng trong khoảng thời gian này',
  uq_hoadon_ky_chua_huy: 'Hợp đồng đã có hóa đơn cho kỳ này',
  uq_taikhoan_ten_dn: 'Tên đăng nhập đã tồn tại',
  uq_khoa_chu_thao_tac: 'Yêu cầu trùng khóa chống lặp',
};
const MAP: Record<string, [number, string, string]> = {
  '23505': [409, 'DUPLICATE', 'Dữ liệu bị trùng'], '23P01': [409, 'OVERLAP', 'Dữ liệu giao nhau với bản ghi khác'],
  '23514': [422, 'CHECK_VIOLATION', 'Giá trị không hợp lệ'], '23502': [422, 'REQUIRED', 'Thiếu dữ liệu bắt buộc'],
  '23503': [422, 'REFERENCE_INVALID', 'Tham chiếu không hợp lệ hoặc còn dữ liệu liên quan'],
  '55P03': [409, 'BUSY', 'Hệ thống đang bận, vui lòng thử lại'], '40P01': [409, 'DEADLOCK', 'Xung đột xử lý, vui lòng thử lại'],
  'P0409': [409, 'VERSION_CONFLICT', 'Dữ liệu đã được người khác thay đổi, hãy tải lại'], 'P0403': [409, 'FORBIDDEN_STATE', 'Thao tác không được phép với bản ghi này'],
  'P0422': [422, 'BUSINESS_RULE', 'Vi phạm quy tắc nghiệp vụ'], '22P02': [400, 'BAD_REQUEST', 'Dữ liệu sai định dạng'], '22007': [400, 'BAD_REQUEST', 'Ngày không hợp lệ'],
};
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Error');
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse(), req = host.switchToHttp().getRequest();
    const requestId = reqCtx.getStore()?.requestId ?? req.requestId;
    let status = 500, code = 'INTERNAL', message = 'Lỗi hệ thống', errors: any[] = [];
    if (e instanceof HttpException) {
      status = e.getStatus(); const r: any = e.getResponse();
      if (r && r.code) { code = r.code; message = r.message; errors = r.errors ?? []; }
      else {
        code = ({ 400: 'BAD_REQUEST', 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 413: 'TOO_LARGE', 422: 'UNPROCESSABLE' } as any)[status] ?? 'ERROR';
        const m = r?.message; message = Array.isArray(m) ? 'Dữ liệu không hợp lệ' : (m ?? e.message);
        if (Array.isArray(m)) errors = m.map((x: string) => ({ field: x.split(' ')[0], message: x }));
      }
    } else if (e?.code && MAP[e.code]) {
      [status, code, message] = MAP[e.code];
      if (e.constraint && MSG[e.constraint]) message = MSG[e.constraint];
      else if (String(e.code).startsWith('P0') && e.message) message = String(e.message).replace(/^.*?:\s*/, '').slice(0, 300);
    } else if (e?.code === 'LIMIT_FILE_SIZE') { status = 422; code = 'FILE_TOO_LARGE'; message = 'Tệp tối đa 5 MB'; }
    else this.log.error(e?.stack ?? String(e));
    res.status(status).json({ code, message, errors, requestId });
  }
}
