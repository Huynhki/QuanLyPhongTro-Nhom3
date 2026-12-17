import { useState } from 'react';
import { Button, Input, Switch, Table, Popconfirm, Space, Tag } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api, getAll } from '../../api/client';
import { PageHeader, QueryState, FormModal, Field, handleErr } from './_kit';

const schema = z.object({
  code: z.string().min(1, 'Nhập mã dãy').regex(/^[A-Za-z0-9_-]+$/, 'Chỉ chữ, số, _ và -'),
  name: z.string().min(1, 'Nhập tên dãy').max(100),
  address: z.string().min(1, 'Nhập địa chỉ'),
  contact_name: z.string().optional().nullable(), contact_phone: z.string().optional().nullable(),
  note: z.string().optional().nullable(), is_default: z.boolean(),
});
const blank = { code: '', name: '', address: '', contact_name: '', contact_phone: '', note: '', is_default: false };

export default function Branches() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<any | null | undefined>(undefined); // undefined=đóng, null=tạo mới
  const list = useQuery({ queryKey: ['branches', q], queryFn: () => getAll('/branches', { q }) });
  const reload = () => qc.invalidateQueries({ queryKey: ['branches'] });
  const archive = async (b: any) => { try { await api.post(`/branches/${b.id}/archive`, { version: b.version }); reload(); } catch (e) { handleErr(e, undefined, reload); } };
  return (
    <>
      <PageHeader title="Dãy trọ" subtitle="Các cơ sở của bạn" extra={<Button type="primary" onClick={() => setEdit(null)}>Thêm dãy</Button>} />
      <Input.Search placeholder="Tìm theo mã, tên" allowClear onSearch={setQ} style={{ maxWidth: 320, marginBottom: 16 }} />
      <QueryState query={list} empty={list.data && !list.data.items?.length}>
        <Table scroll={{ x: 'max-content' }} rowKey="id" dataSource={list.data?.items} pagination={false} columns={[
          { title: 'Mã', dataIndex: 'code' }, { title: 'Tên', dataIndex: 'name', render: (v, r: any) => <>{v} {r.is_default && <Tag>Mặc định</Tag>}{r.archived_at && <Tag>Đã lưu trữ</Tag>}</> },
          { title: 'Địa chỉ', dataIndex: 'address' }, { title: 'Liên hệ', render: (_, r: any) => [r.contact_name, r.contact_phone].filter(Boolean).join(' - ') },
          { title: '', render: (_, r: any) => !r.archived_at && <Space><Button size="small" onClick={() => setEdit(r)}>Sửa</Button>
            <Popconfirm title="Lưu trữ dãy này?" onConfirm={() => archive(r)}><Button size="small" danger>Lưu trữ</Button></Popconfirm></Space> },
        ]} />
      </QueryState>
      <FormModal<any> title={edit ? 'Sửa dãy' : 'Thêm dãy'} open={edit !== undefined} onClose={() => setEdit(undefined)} schema={schema}
        defaults={edit ? { ...blank, ...edit } : blank} onReload={reload}
        submit={async v => { if (edit) await api.patch(`/branches/${edit.id}`, { ...v, version: edit.version }); else await api.post('/branches', v); reload(); }}
        render={c => <>
          <Field control={c} name="code" label="Mã dãy" required><Input /></Field>
          <Field control={c} name="name" label="Tên dãy" required><Input /></Field>
          <Field control={c} name="address" label="Địa chỉ" required><Input /></Field>
          <Field control={c} name="contact_name" label="Người liên hệ"><Input /></Field>
          <Field control={c} name="contact_phone" label="SĐT liên hệ"><Input /></Field>
          <Field control={c} name="note" label="Ghi chú"><Input.TextArea rows={2} /></Field>
        </>} />
    </>
  );
}
