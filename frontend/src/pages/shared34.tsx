// Tiện ích dùng chung cho trang FE-3/FE-4 (không sửa file của FE-CORE).
import { App, DatePicker, Form, Grid, Modal, Table, Typography } from 'antd';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Controller, type Control, type UseFormReturn } from 'react-hook-form';
import dayjs from 'dayjs';
import { api, getAll, newKey, qs } from '../api/client';
import { useApiError, Money, DateText } from '../components';

export type Paged<T = any> = { items: T[]; total: number; page: number; size: number };

/** Lỗi: 409 báo xung đột, 422 gắn vào trường, còn lại toast. */
export function useErr(form?: UseFormReturn<any>) {
  const base = useApiError(form);
  const { message } = App.useApp();
  return (e: any) => {
    if (e?.status === 409) message.warning(`Xung đột dữ liệu: ${e.message}. Hãy tải lại rồi thử lại.`);
    else base(e);
  };
}

/** Danh sách phân trang theo quy ước ?page&size. */
export function usePaged(path: string, extra: Record<string, any> = {}, size = 20) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: [path, page, size, extra],
    // một số API trả thẳng mảng (không phân trang): đưa về cùng dạng Paged, bảng tự chia trang
    queryFn: () => api.get<Paged | any[]>(path + qs({ page, size, ...extra })).then((d): Paged => Array.isArray(d) ? { items: d, total: d.length, page: 1, size } : d),
    placeholderData: keepPreviousData,
  });
  const pagination = { current: page, pageSize: size, total: q.data?.total ?? 0, onChange: setPage, showSizeChanger: false };
  return { q, rows: q.data?.items ?? [], pagination, setPage };
}

export const useOptions = (path: string) =>
  useQuery({ queryKey: ['opt', path], queryFn: () => getAll(path), staleTime: 60_000 });

/** Hộp xác nhận: khoá Idempotency-Key được sinh mỗi lần mở; thử lại sau lỗi dùng lại cùng khoá. */
export function IdemModal({ open, title, onOk, onCancel, loading, danger, okText, children }:
  { open: boolean; title: string; onOk: (key: string) => void; onCancel: () => void; loading?: boolean; danger?: boolean; okText?: string; children?: ReactNode }) {
  const [key, setKey] = useState('');
  useEffect(() => { if (open) setKey(newKey()); }, [open]);
  return (
    <Modal open={open} title={title} okText={okText ?? 'Xác nhận'} cancelText="Đóng" onCancel={onCancel} confirmLoading={loading}
      okButtonProps={{ danger }} onOk={() => onOk(key)} destroyOnClose maskClosable={!loading}>
      {children}
    </Modal>
  );
}

export function DateField({ control, name, label, required }: { control: any; name: string; label: string; required?: boolean }) {
  return (
    <Controller control={control} name={name} render={({ field, fieldState }) => (
      <Form.Item label={label} required={required} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
        <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" aria-label={label} value={field.value ? dayjs(field.value) : null}
          onChange={(_, s) => field.onChange(typeof s === 'string' && s ? dayjs(s, 'DD/MM/YYYY').format('YYYY-MM-DD') : undefined)} />
      </Form.Item>
    )} />
  );
}

export const METHOD: Record<string, string> = { tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản', tru_coc: 'Trừ cọc' };
export const METHOD_OPTS = Object.entries(METHOD).map(([value, label]) => ({ value, label }));
export const LINE_TYPE: Record<string, string> = { tien_phong: 'Tiền phòng', dien: 'Điện', nuoc: 'Nước', dich_vu_phong: 'Dịch vụ theo phòng', dich_vu_nguoi: 'Dịch vụ theo người' };

/** Tờ hóa đơn: dùng cho chủ trọ và người thuê. */
export function InvoiceSheet({ inv }: { inv: any }) {
  const lines: any[] = inv.lines ?? [];
  const hep = Grid.useBreakpoint().sm === false; // điện thoại: gộp số lượng, đơn giá vào cột nội dung để cột tiền luôn hiện
  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>HÓA ĐƠN TIỀN PHÒNG</Typography.Title>
          <Typography.Text type="secondary">Số: {inv.code || '(bản nháp)'}</Typography.Text>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div>Phòng: <b>{inv.room_code ?? '—'}</b></div>
          <div>Kỳ: <DateText value={inv.period_start} /> – <DateText value={inv.period_end} /></div>
        </div>
      </div>
      <div style={{ margin: '12px 0', display: 'flex', flexWrap: 'wrap', gap: '4px 24px' }}>
        {inv.tenant_name && <span>Người thuê: <b>{inv.tenant_name}</b></span>}
        {inv.contract_code && <span>Hợp đồng: <b>{inv.contract_code}</b></span>}
        <span>Tính tiền: <DateText value={inv.stay_from} /> – <DateText value={inv.stay_to} /> ({inv.stay_days} ngày)</span>
        <span>Hạn đóng: <b><DateText value={inv.due_date} /></b></span>
      </div>
      <Table size="small" bordered pagination={false} rowKey={(r: any) => r.line_no ?? r.description} dataSource={lines} scroll={hep ? undefined : { x: 520 }}
        columns={[
          { title: 'STT', dataIndex: 'line_no', width: 56, align: 'center' },
          { title: 'Nội dung', dataIndex: 'description', render: (v: string, r: any) => <>{v}<div><Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {LINE_TYPE[r.line_type] ?? ''}{r.days_charged ? ` · ${r.days_charged}/${r.days_in_period} ngày` : ''}{r.persons_charged ? ` · ${r.persons_charged} người` : ''}</Typography.Text>{hep && <div>{Number(r.quantity).toLocaleString('vi-VN')} {r.unit} × <Money value={Number(r.unit_price)} /></div>}</div></> },
          { title: 'Đơn vị', dataIndex: 'unit', width: 80, render: (v: string) => v || '—' },
          { title: 'Số lượng', dataIndex: 'quantity', width: 90, align: 'right', render: (v: any) => Number(v).toLocaleString('vi-VN') },
          { title: 'Đơn giá', dataIndex: 'unit_price', width: 120, align: 'right', render: (v: any) => <Money value={Number(v)} /> },
          { title: 'Thành tiền', dataIndex: 'amount', width: 130, align: 'right', render: (v: number) => <Money value={v} /> },
        ].filter(c => !hep || c.dataIndex === 'description' || c.dataIndex === 'amount') as any}
        summary={() => (
          <Table.Summary.Row>
            <Table.Summary.Cell index={0} colSpan={hep ? 1 : 5} align="right"><b>TỔNG CỘNG</b></Table.Summary.Cell>
            <Table.Summary.Cell index={1} align="right"><b><Money value={inv.total_amount} /></b></Table.Summary.Cell>
          </Table.Summary.Row>
        )} />
      {inv.due_note && <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>Ghi chú: {inv.due_note}</Typography.Paragraph>}
    </div>
  );
}
