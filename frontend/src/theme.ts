import type { ThemeConfig } from 'antd';
// Mọi màu ở đây; đổi mẫu = sửa palette. CSS variables được đặt trong applyCssVars().
export const palette = {
  primary: '#157A45', primaryHover: '#0F6137', primarySoft: '#E3F5EB', brand: '#1EA860', brandAlt: '#28AF62',
  accent: '#3B4A8C', accentSoft: '#EEF0FA',
  bg: '#F7F8FD', surface: '#FFFFFF', border: '#E3E6F3',
  text: '#0F172A', textMuted: '#475569',
  success: '#157A45', warning: '#B45309', danger: '#B91C1C', info: '#1D4ED8',
  siderBg: '#14291F', siderText: '#D3EBDD',
};
export const statusColors: Record<string, string> = {
  green: palette.success, gold: palette.warning, red: palette.danger, blue: palette.info, default: palette.textMuted,
};
export const font = "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif";
export function applyCssVars() {
  const r = document.documentElement.style;
  Object.entries(palette).forEach(([k, v]) => r.setProperty('--c-' + k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), v));
}
export const theme: ThemeConfig = {
  token: {
    colorPrimary: palette.primary, colorInfo: palette.info, colorSuccess: palette.success, colorWarning: palette.warning, colorError: palette.danger,
    colorSuccessBg: '#E3F5EB', colorSuccessBorder: '#9BD3B2', colorWarningBg: '#FDF1E3', colorWarningBorder: '#E9BE8E', colorErrorBg: '#FCEBEB', colorErrorBorder: '#E9A9A9',
    colorBgLayout: palette.bg, colorBgContainer: palette.surface, colorText: palette.text, colorTextSecondary: palette.textMuted,
    colorBorder: palette.border, borderRadius: 10, borderRadiusLG: 12, fontFamily: font, controlHeight: 38,
  },
  components: {
    Layout: { siderBg: palette.siderBg, headerBg: palette.surface, bodyBg: palette.bg },
    Menu: { darkItemBg: palette.siderBg, darkItemColor: palette.siderText, darkItemSelectedBg: palette.primary, darkGroupTitleColor: '#8FC9A8', iconSize: 16, collapsedIconSize: 18 },
    Card: { borderRadiusLG: 12 }, Table: { headerBg: palette.primarySoft, headerColor: palette.text },
  },
};
