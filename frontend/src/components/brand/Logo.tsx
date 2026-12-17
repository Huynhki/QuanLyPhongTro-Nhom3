export function LogoIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--c-brand)" />
      <path d="M6 16 16 7l10 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 15v10h14V15z" fill="#fff" /><circle cx="16" cy="19" r="2.2" fill="var(--c-accent)" /><rect x="15.2" y="19.5" width="1.6" height="4" rx=".8" fill="var(--c-accent)" />
    </svg>
  );
}
export function Logo({ size = 32, light }: { size?: number; light?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: size * 0.56, color: light ? '#fff' : 'var(--c-accent)' }} aria-label="TrọGọn">
      <LogoIcon size={size} />TrọGọn
    </span>
  );
}
export default Logo;
