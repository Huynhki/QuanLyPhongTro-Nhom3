import { useState } from 'react';
import { Button, Card, Descriptions, Input, InputNumber, Select, Space, Table, Tabs } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { api, getAll, newKey } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText, ReasonModal, FormModal, Field, DatePick, handleErr } from './_kit';

const renewSchema = z.object({
  new_end_date: z.string({ invalid_type_error: 'Chọn ngày', required_error: 'Chọn ngày' }).min(1, 'Chọn ngày'),
  monthly_rent: z.number().min(0, 'Không âm').nullable().optional(), reason: z.string().min(3, 'Nhập lý do (≥ 3 ký tự)'),
});
const depSchema = z.object({ amount: z.number({ invalid_type_error: 'Nhập số tiền' }).gt(0, 'Phải lớn hơn 0'), txn_date: z.string({ invalid_type_error: 'Chọn ngày', required_error: 'Chọn ngày' }).min(1, 'Chọn ngày') });

const memSchema = z.object({ tenant_id: z.number({ invalid_type_error: 'Chọn người thuê', required_error: 'Chọn người thuê' }), joined_on: z.string({ invalid_type_error: 'Chọn ngày', required_error: 'Chọn ngày' }).min(1, 'Chọn ngày') });
const leaveSchema = z.object({ left_on: z.string({ invalid_type_error: 'Chọn ngày', required_error: 'Chọn ngày' }).min(1, 'Chọn ngày') });
const EVENT: Record<string, string> = { lap: 'Lập hợp đồng', sua_thong_tin: 'Sửa thông tin', gia_han: 'Gia hạn', doi_dieu_khoan: 'Đổi điều khoản', doi_thanh_vien: 'Đổi thành viên', ket_thuc: 'Kết thúc', huy: 'Hủy' };
const TXN: Record<string, string> = { nhan_coc: 'Nhận cọc', hoan_coc: 'Hoàn cọc', khau_tru: 'Khấu trừ', bu_no: 'Bù nợ', thu_bo_sung: 'Thu bổ sung', dao: 'Đảo giao dịch' };

export default function ContractDetail() {
  const { id } = useParams(); const nav = useNavigate(); const qc = useQueryClient();
  const [renew, setRenew] = useState(false); const [cancel, setCancel] = useState(false); const [busy, setBusy] = useState(false); const [dep, setDep] = useState<string | null>(null); const [add, setAdd] = useState(false); const [leave, setLeave] = useState<any>(null);
  const tenants = useQuery({ queryKey: ['tenants', 'pick'], enabled: add, queryFn: () => getAll('/tenants').then(r => r.items as any[]) });
  const q = useQuery({ queryKey: ['contract', id], queryFn: () => api.get(`/contracts/${id}`) });
  const deps = useQuery({ queryKey: ['contract', id, 'deposits'], queryFn: () => api.get(`/contracts/${id}/deposits`) });
  const reload = () => qc.invalidateQueries({ queryKey: ['contract', id] });
  const c = q.data;
  const live = c && !['CANCELLED', 'ENDED'].includes(c.status);
  const doCancel = async (reason: string) => {
    setBusy(true);
    try { await api.post(`/contracts/${id}/cancel`, { reason, version: c.version }); setCancel(false); reload(); } catch (e) { handleErr(e, undefined, () => { setCancel(false); reload(); }); } finally { setBusy(false); }
  };
  const dl = (d: any) => (Array.isArray(d) ? d : d?.items ?? d?.transactions ?? []);
  return (
    <QueryState query={q}>
      <PageHeader title={c ? `Hợp đồng ${c.code}` : 'Hợp đồng'} subtitle={c && `${c.branch_name ?? ''} / ${c.room_code ?? ''}`} extra={c && live && <Space wrap>
        <Button onClick={() => setRenew(true)}>Gia hạn</Button>
        <Button type="primary" onClick={() => nav(`/app/contracts/${id}/terminate`)}>Trả phòng / kết thúc</Button>
        <Button danger onClick={() => setCancel(true)}>Hủy hợp đồng</Button></Space>} />
      {c && <Card style={{ marginBottom: 16 }}><Descriptions size="small" column={{ xs: 1, sm: 3 }}>
        <Descriptions.Item label="Trạng thái"><StatusTag kind="contract" value={c.status} /></Descriptions.Item>
        <Descriptions.Item label="Bắt đầu"><DateText value={c.start_date} /></Descriptions.Item><Descriptions.Item label="Hết hạn"><DateText value={c.end_date} /></Descriptions.Item>
        <Descriptions.Item label="Trả thực tế"><DateText value={c.actual_end_date} /></Descriptions.Item><Descriptions.Item label="Ngày gốc kỳ">{c.period_anchor_day}</Descriptions.Item>
        {c.cancel_reason && <Descriptions.Item label="Lý do hủy">{c.cancel_reason}</Descriptions.Item>}
        <Descriptions.Item label="Ghi chú" span={3}>{c.note}</Descriptions.Item></Descriptions></Card>}
      <Tabs items={[
        { key: 't', label: 'Điều khoản', children: <Table scroll={{ x: 'max-content' }} rowKey="id" size="small" pagination={false} dataSource={c?.terms} columns={[
          { title: 'Phiên bản', dataIndex: 'version_no' }, { title: 'Áp dụng từ', dataIndex: 'effective_from', render: v => <DateText value={v} /> }, { title: 'Giá thuê', dataIndex: 'monthly_rent', render: v => <Money value={v} /> },
          { title: 'Cọc', dataIndex: 'deposit_agreed', render: v => <Money value={v} /> }, { title: 'Hạn đóng (ngày)', dataIndex: 'payment_due_days' }, { title: 'Lý do đổi', dataIndex: 'change_reason' }]} /> },
        { key: 'm', label: 'Thành viên', children: <>{live && <Button style={{ marginBottom: 12 }} onClick={() => setAdd(true)}>Thêm thành viên</Button>}<Table scroll={{ x: 'max-content' }} rowKey={(r: any) => r.id ?? r.tenant_id} size="small" pagination={false} dataSource={c?.members} columns={[
          { title: 'Họ tên', render: (_, r: any) => r.full_name ?? r.tenant_name ?? r.tenant_id }, { title: 'Đại diện', dataIndex: 'is_representative', render: v => (v ? 'Có' : '') },
          { title: 'Vào', dataIndex: 'joined_on', render: v => <DateText value={v} /> }, { title: 'Rời', dataIndex: 'left_on', render: v => <DateText value={v} /> },
          { title: '', render: (_, r: any) => live && !r.is_representative && !r.left_on && <Button size="small" onClick={() => setLeave(r)}>Ghi ngày rời</Button> }]} /></> },
        { key: 's', label: 'Dịch vụ', children: <Table scroll={{ x: 'max-content' }} rowKey={(r: any) => r.id ?? r.service_id} size="small" pagination={false} dataSource={c?.services} columns={[
          { title: 'Dịch vụ', render: (_, r: any) => r.name ?? r.service_name ?? r.service_id }, { title: 'Đơn giá', dataIndex: 'unit_price', render: v => <Money value={Number(v)} /> }, { title: 'Đơn vị', dataIndex: 'unit' }]} /> },
        { key: 'h', label: 'Lịch sử', children: <Table scroll={{ x: 'max-content' }} rowKey={(r: any) => r.id ?? JSON.stringify(r)} size="small" pagination={false} dataSource={c?.history} columns={[
          { title: 'Thời điểm', render: (_, r: any) => <DateText value={r.occurred_at} /> }, { title: 'Sự kiện', dataIndex: 'event_type', render: (v: string) => EVENT[v] ?? v }, { title: 'Lý do', dataIndex: 'reason' }]} /> },
        { key: 'd', label: 'Cọc', children: <>
          {live && <Button style={{ marginBottom: 12 }} onClick={() => setDep(newKey())}>Ghi nhận nhận cọc</Button>}
          <QueryState query={deps}><Table scroll={{ x: 'max-content' }} rowKey="id" size="small" pagination={false} dataSource={dl(deps.data)} columns={[
            { title: 'Ngày', dataIndex: 'txn_date', render: v => <DateText value={v} /> }, { title: 'Loại', dataIndex: 'txn_type', render: (v: string) => TXN[v] ?? v }, { title: 'Số tiền', dataIndex: 'amount', render: v => <Money value={v} /> }, { title: 'Lý do', dataIndex: 'reason' }]} /></QueryState></> },
      ]} />
      <FormModal<any> title="Gia hạn hợp đồng" open={renew} onClose={() => setRenew(false)} schema={renewSchema} defaults={{ new_end_date: undefined, monthly_rent: null, reason: '' }} onReload={reload}
        submit={async v => { await api.post(`/contracts/${id}/renew`, { ...v, version: c.version }); reload(); }}
        render={ct => <>
          <Field control={ct} name="new_end_date" label="Ngày hết hạn mới" required><DatePick /></Field>
          <Field control={ct} name="monthly_rent" label="Giá thuê mới (để trống = giữ nguyên)"><InputNumber min={0} step={100000} /></Field>
          <Field control={ct} name="reason" label="Lý do" required><Input.TextArea rows={2} /></Field></>} />
      <FormModal<any> title="Ghi nhận nhận cọc" open={!!dep} onClose={() => setDep(null)} schema={depSchema} defaults={{ amount: undefined, txn_date: undefined }}
        submit={async v => { await api.post(`/contracts/${id}/deposits`, { ...v, txn_type: 'nhan_coc' }, { idempotencyKey: dep! }); deps.refetch(); }}
        render={ct => <><Field control={ct} name="amount" label="Số tiền (đ)" required><InputNumber min={0} step={100000} /></Field>
          <Field control={ct} name="txn_date" label="Ngày nhận" required><DatePick /></Field></>} />
      <FormModal<any> title="Thêm thành viên" open={add} onClose={() => setAdd(false)} schema={memSchema} defaults={{ tenant_id: undefined, joined_on: undefined }}
        submit={async v => { await api.post(`/contracts/${id}/members`, { ...v, is_representative: false }); reload(); }}
        render={ct => <><Field control={ct} name="tenant_id" label="Người thuê" required><Select showSearch optionFilterProp="label" options={(tenants.data ?? []).map(t => ({ value: t.id, label: `${t.full_name} ${t.phone ?? ''}` }))} /></Field>
          <Field control={ct} name="joined_on" label="Ngày vào ở" required><DatePick /></Field></>} />
      <FormModal<any> title={`Ghi ngày rời: ${leave?.full_name ?? ''}`} open={!!leave} onClose={() => setLeave(null)} schema={leaveSchema} defaults={{ left_on: undefined }}
        submit={async v => { await api.post(`/contracts/${id}/members/${leave.id}/leave`, v); reload(); }}
        render={ct => <Field control={ct} name="left_on" label="Ngày rời" required><DatePick /></Field>} />
      <ReasonModal open={cancel} title="Hủy hợp đồng" onOk={doCancel} onCancel={() => setCancel(false)} loading={busy} />
    </QueryState>
  );
}
