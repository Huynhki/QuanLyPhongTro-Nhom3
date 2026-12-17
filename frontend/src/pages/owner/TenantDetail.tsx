import { useState } from 'react';
import { Button, Card, Descriptions, Popconfirm, Space, Alert, Tag } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { PageHeader, QueryState, FormModal, DateText, ReasonModal, handleErr } from './_kit';
import { tenantSchema, tenantBlank, tenantFields, clean } from './Tenants';

const ID_TYPE: Record<string, string> = { cccd: 'CCCD', cmnd: 'CMND', ho_chieu: 'Hộ chiếu', khac: 'Khác' };
const LINK: Record<string, string> = { INVITED: 'Đã mời, chờ kích hoạt', PENDING: 'Chờ chủ trọ xác nhận', CONFIRMED: 'Đã liên kết', REVOKED: 'Đã thu hồi' };
export default function TenantDetail() {
  const { id } = useParams(); const qc = useQueryClient();
  const [edit, setEdit] = useState(false); const [invite, setInvite] = useState<any>(null); const [busy, setBusy] = useState(false); const [revoke, setRevoke] = useState(false);
  const q = useQuery({ queryKey: ['tenant', id], queryFn: () => api.get(`/tenants/${id}`) });
  const reload = () => qc.invalidateQueries({ queryKey: ['tenant', id] });
  const act = async (path: string, after?: (r: any) => void, extra?: object) => {
    setBusy(true);
    try { const r = await api.post(`/tenants/${id}/${path}`, { version: q.data?.version, ...extra }); after?.(r); reload(); } catch (e) { handleErr(e, undefined, reload); } finally { setBusy(false); }
  };
  const t = q.data;
  return (
    <QueryState query={q}>
      <PageHeader title={t?.full_name ?? 'Người thuê'} extra={t && !t.archived_at && <Space wrap>
        <Button onClick={() => setEdit(true)}>Sửa</Button>
        <Button loading={busy} onClick={() => act('invite', setInvite)}>Tạo mã mời</Button>
        <Button loading={busy} onClick={() => act('confirm-link')}>Xác nhận liên kết</Button>
        <Button loading={busy} onClick={() => setRevoke(true)}>Thu hồi liên kết</Button>
        <Popconfirm title="Lưu trữ hồ sơ?" onConfirm={() => act('archive')}><Button danger loading={busy}>Lưu trữ</Button></Popconfirm></Space>} />
      {invite && <Alert style={{ marginBottom: 16 }} type="success" showIcon closable onClose={() => setInvite(null)} message={`Mã mời: ${invite.invite_code}`} description={<>Hết hạn: <DateText value={invite.expires_at} /></>} />}
      {t && <Card><Descriptions column={{ xs: 1, md: 2 }} bordered size="small">
        <Descriptions.Item label="Họ tên">{t.full_name}{t.archived_at && <Tag style={{ marginLeft: 8 }}>Đã lưu trữ</Tag>}</Descriptions.Item>
        <Descriptions.Item label="Ngày sinh"><DateText value={t.date_of_birth} /></Descriptions.Item>
        <Descriptions.Item label="Quê quán">{t.hometown}</Descriptions.Item><Descriptions.Item label="Giấy tờ">{ID_TYPE[t.id_type] ?? ''} {t.id_number}</Descriptions.Item>
        <Descriptions.Item label="SĐT">{t.phone}</Descriptions.Item><Descriptions.Item label="Email">{t.email}</Descriptions.Item>
        <Descriptions.Item label="Người thân">{t.relative_contact}</Descriptions.Item><Descriptions.Item label="Ghi chú">{t.note}</Descriptions.Item>
        <Descriptions.Item label="Liên kết tài khoản" span={2}>{LINK[t.link_status] ?? 'Chưa liên kết'}</Descriptions.Item>
      </Descriptions></Card>}
      <ReasonModal open={revoke} title="Thu hồi liên kết tài khoản" loading={busy} onCancel={() => setRevoke(false)} onOk={reason => act('revoke-link', undefined, { reason }).then(() => setRevoke(false))} />
      <FormModal<any> title="Sửa người thuê" open={edit} onClose={() => setEdit(false)} schema={tenantSchema} defaults={{ ...tenantBlank, ...t }} onReload={reload}
        submit={async v => { await api.patch(`/tenants/${id}`, { ...clean(v), version: t.version }); reload(); }} render={tenantFields} />
    </QueryState>
  );
}
