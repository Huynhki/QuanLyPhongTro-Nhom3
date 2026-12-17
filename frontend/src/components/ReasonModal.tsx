import { Form, Input, Modal } from 'antd';
import { useState } from 'react';
export function ReasonModal({ open, title, onOk, onCancel, loading }: { open: boolean; title: string; onOk: (reason: string) => void; onCancel: () => void; loading?: boolean }) {
  const [v, setV] = useState('');
  return (
    <Modal open={open} title={title} okText="Xác nhận" cancelText="Hủy" onCancel={onCancel} confirmLoading={loading}
      okButtonProps={{ disabled: !v.trim() }} onOk={() => onOk(v.trim())} afterClose={() => setV('')} destroyOnClose>
      <Form layout="vertical"><Form.Item label="Lý do" required>
        <Input.TextArea aria-label="Lý do" rows={3} value={v} onChange={e => setV(e.target.value)} maxLength={500} showCount />
      </Form.Item></Form>
    </Modal>
  );
}
export default ReasonModal;
