import dayjs from 'dayjs';
export function DateText({ value, withTime }: { value?: string | null; withTime?: boolean }) {
  if (!value) return <span>—</span>;
  const d = dayjs(value);
  return <span>{d.isValid() ? d.format(withTime || value.length > 10 ? 'DD/MM/YYYY HH:mm' : 'DD/MM/YYYY') : value}</span>;
}
export default DateText;
