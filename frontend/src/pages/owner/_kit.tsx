// Tiện ích dùng chung của các trang chủ trọ FE-1/FE-2. Bọc component FE-CORE (default hoặc named export đều nhận).
import React, { useEffect } from 'react';
import { Form, DatePicker, Modal, message } from 'antd';
import dayjs from 'dayjs';
import { useForm, Controller, type Control, type FieldValues, type UseFormSetError, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodTypeAny } from 'zod';
import { ApiError } from '../../api/client';
import * as PH from '../../components/PageHeader';
import * as ST from '../../components/StatusTag';
import * as MO from '../../components/Money';
import * as DT from '../../components/DateText';
import * as QS from '../../components/QueryState';
import * as RM from '../../components/ReasonModal';

const pick = (m: any, n: string) => m.default ?? m[n];
export const PageHeader: React.FC<{ title: string; subtitle?: string; extra?: React.ReactNode }> = pick(PH, 'PageHeader');
export const StatusTag: React.FC<{ kind: 'room' | 'contract' | 'invoice' | 'request' | 'deposit'; value: string }> = pick(ST, 'StatusTag');
export const Money: React.FC<{ value: number | null | undefined }> = pick(MO, 'Money');
export const DateText: React.FC<{ value?: string | null }> = pick(DT, 'DateText');
export const QueryState: React.FC<{ query: any; empty?: boolean | React.ReactNode; children: React.ReactNode }> = pick(QS, 'QueryState');
export const ReasonModal: React.FC<{ open: boolean; title: string; onOk: (reason: string) => void; onCancel: () => void; loading?: boolean }> = pick(RM, 'ReasonModal');

export const ROOM_STATUS = ST.ROOM_STATUS;
export const CONTRACT_STATUS: Record<string, string> = { UPCOMING: 'Sắp hiệu lực', ACTIVE: 'Hiệu lực', EXPIRING: 'Sắp hết hạn', EXPIRED: 'Hết hạn', ENDED: 'Đã kết thúc', CANCELLED: 'Đã hủy' };
export const opts = (m: Record<string, string>) => Object.entries(m).map(([value, label]) => ({ value, label }));

/** Lỗi API: 409 → báo xung đột + tải lại; lỗi trường → gắn vào trường; còn lại → toast. Không xóa dữ liệu đang nhập. */
export function handleErr(e: unknown, setError?: UseFormSetError<any>, onReload?: () => void) {
  if (!(e instanceof ApiError)) { message.error('Không kết nối được máy chủ'); return; }
  if (e.status === 409) {
    Modal.confirm({ title: 'Xung đột dữ liệu', content: e.message || 'Bản ghi đã bị người khác thay đổi.', okText: 'Tải lại', cancelText: 'Giữ nguyên', onOk: () => onReload?.() });
    return;
  }
  let shown = false;
  e.errors?.forEach(x => { if (setError && x.field) { setError(x.field as any, { message: x.message }); shown = true; } });
  if (!shown || e.status !== 422) message.error(e.message);
}

export function Field<T extends FieldValues>({ control, name, label, required, children }: { control: Control<T>; name: any; label: string; required?: boolean; children: React.ReactElement }) {
  return (
    <Controller control={control} name={name} render={({ field, fieldState }) => (
      <Form.Item label={label} required={required} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
        {React.cloneElement(children, { ...field, 'aria-label': label, style: { width: '100%', ...(children.props as any).style } } as any)}
      </Form.Item>
    )} />
  );
}

/** DatePicker nhận/trả chuỗi yyyy-MM-dd. */
export const DatePick = React.forwardRef<any, { value?: string | null; onChange?: (v: string | null) => void; [k: string]: any }>(({ value, onChange, ...r }, ref) => (
  <DatePicker ref={ref} {...r} format="DD/MM/YYYY" value={value ? dayjs(value) : null} onChange={(d) => onChange?.(d ? d.format('YYYY-MM-DD') : null)} />
));

/** Modal chứa form RHF+Zod; nút khóa khi gửi; lỗi thì giữ nguyên dữ liệu. */
export function FormModal<T extends FieldValues>({ title, open, onClose, schema, defaults, render, submit, onReload, width }: {
  title: string; open: boolean; onClose: () => void; schema: ZodTypeAny; defaults: DefaultValues<T>;
  render: (c: Control<T>) => React.ReactNode; submit: (v: T) => Promise<any>; onReload?: () => void; width?: number;
}) {
  const f = useForm<T>({ resolver: zodResolver(schema) as any, defaultValues: defaults });
  useEffect(() => { if (open) f.reset(defaults); /* eslint-disable-next-line */ }, [open]);
  const go = f.handleSubmit(async v => {
    try { await submit(v); onClose(); } catch (e) { handleErr(e, f.setError as any, () => { onClose(); onReload?.(); }); }
  });
  return (
    <Modal title={title} open={open} onCancel={onClose} onOk={go} okText="Lưu" cancelText="Hủy" width={width ?? 560}
      confirmLoading={f.formState.isSubmitting} cancelButtonProps={{ disabled: f.formState.isSubmitting }} maskClosable={false} destroyOnClose>
      <Form layout="vertical" onFinish={go}>{render(f.control)}</Form>
    </Modal>
  );
}
export const money = (v: any) => (v == null ? '' : Number(v).toLocaleString('vi-VN') + ' đ');
