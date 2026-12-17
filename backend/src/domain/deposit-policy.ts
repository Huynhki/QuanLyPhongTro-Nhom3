/** Hoàn = max(C-K-B,0); phần còn phải thu = max(K+B-C,0). Mỗi khấu trừ phải có lý do. */
export function settleDeposit(deposit: number, deductions: { amount: number; reason: string }[], debt = 0) {
  if (deductions.some(d => !d.reason?.trim() || d.amount < 0)) throw new Error('Mỗi khoản khấu trừ cần lý do và số tiền không âm');
  const k = deductions.reduce((a, d) => a + d.amount, 0);
  return { refund: Math.max(deposit - k - debt, 0), still_owed: Math.max(k + debt - deposit, 0) };
}
