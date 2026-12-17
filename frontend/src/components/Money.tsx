export function Money({ value }: { value?: number | string | null }) {
  if (value === null || value === undefined || value === '') return <span>—</span>;
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{Number(value).toLocaleString('vi-VN')} ₫</span>;
}
export default Money;
