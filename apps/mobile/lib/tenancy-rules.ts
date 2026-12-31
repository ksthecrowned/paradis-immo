/** Premier jour de départ possible une fois le préavis passé. */
export function earliestExit(noticeMonths: number, from = new Date()): Date {
  const day = from.getDate();
  const date = new Date(from.getFullYear(), from.getMonth() + noticeMonths, 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, last));
  return date;
}

/** Contestable : payé, depuis moins de 30 jours, et pas un remboursement. */
export function canDispute(
  payment: { status: string; createdAt: string; isDepositRefund?: boolean },
  now = Date.now(),
): boolean {
  return (
    ['VALIDATED', 'PARTIALLY_REFUNDED'].includes(payment.status) &&
    !payment.isDepositRefund &&
    now - new Date(payment.createdAt).getTime() <= 30 * 86_400_000
  );
}
