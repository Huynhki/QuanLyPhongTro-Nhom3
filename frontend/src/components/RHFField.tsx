import { Form } from 'antd';
import { cloneElement, type ReactElement } from 'react';
import { Controller } from 'react-hook-form';
// control: any để nhận Control<T> của mọi form (tránh lỗi variance).
export function RHFField({ control, name, label, required, children }: { control: any; name: string; label: string; required?: boolean; children: ReactElement<any> }) {
  return (
    <Controller control={control} name={name} render={({ field, fieldState }) => (
      <Form.Item label={label} required={required} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
        {cloneElement(children, {
          ...field, 'aria-label': label,
          onChange: (e: any) => field.onChange(e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e),
        })}
      </Form.Item>
    )} />
  );
}
export default RHFField;
