import { HttpException } from '@nestjs/common';
export interface FieldError { field: string; message: string }
export class AppError extends HttpException {
  constructor(status: number, public code: string, message: string, public errors: FieldError[] = []) { super({ code, message, errors }, status); }
}
export class NotFound extends AppError { constructor(msg = 'Không tìm thấy') { super(404, 'NOT_FOUND', msg); } }
export class Conflict extends AppError { constructor(code: string, msg: string) { super(409, code, msg); } }
export class Unprocessable extends AppError { constructor(code: string, msg: string, field?: string) { super(422, code, msg, field ? [{ field, message: msg }] : []); } }
export class Forbidden extends AppError { constructor(msg = 'Không có quyền thực hiện') { super(403, 'FORBIDDEN', msg); } }
export class BadRequest extends AppError { constructor(msg: string, errors: FieldError[] = []) { super(400, 'BAD_REQUEST', msg, errors); } }
export class Unauthorized extends AppError { constructor(msg = 'Chưa đăng nhập hoặc phiên đã hết hạn') { super(401, 'UNAUTHENTICATED', msg); } }
export class TooMany extends AppError { constructor(msg = 'Thử quá nhiều lần, vui lòng đợi rồi thử lại') { super(429, 'TOO_MANY_REQUESTS', msg); } }
