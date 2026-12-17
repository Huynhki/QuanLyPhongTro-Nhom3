import { App } from 'antd';
import type { UseFormReturn } from 'react-hook-form';
import { ApiError } from '../api/client';
export function useApiError(form?: UseFormReturn<any>) {
  const { message } = App.useApp();
  return (e: unknown) => {
    const err = e as ApiError;
    let matched = false;
    if (form && err?.errors?.length) err.errors.forEach(x => { if (x.field) { form.setError(x.field as any, { message: x.message }); matched = true; } });
    if (!matched || err?.status !== 422) message.error(err?.message || 'Có lỗi xảy ra');
  };
}
export default useApiError;
