import { Prisma } from '@prisma/client';

export const MIN_DELIVERY_HOURS = 48;

type Allocation = {
  status: string;
  netAmountFcfa: Prisma.Decimal;
  eligibleForReleaseAt: Date | null;
  shipment: { deliveredVerifiedAt: Date | null; conformityDeadlineAt: Date | null; status: string; disputes: { status: string }[] } | null;
  order: { paidAt: Date | null; refundRequest: { status: string } | null };
};

/** Le solde calculé est interne ; il ne prouve pas la disponibilité chez le PSP. */
export function calculateWalletSnapshot(balance: Prisma.Decimal, journalBalance: Prisma.Decimal, allocations: Allocation[], now = new Date()) {
  let held = new Prisma.Decimal(0);
  let eligible = new Prisma.Decimal(0);
  let pending = new Prisma.Decimal(0);
  let blocked = new Prisma.Decimal(0);
  let awaitingPayment = new Prisma.Decimal(0);
  const heldAllocations: Allocation[] = [];
  for (const allocation of allocations) {
    if (allocation.status === 'PENDING_PAYMENT') { awaitingPayment = awaitingPayment.plus(allocation.netAmountFcfa); continue; }
    if (['CANCELLED', 'REFUNDED'].includes(allocation.status)) continue;
    const delivered = allocation.shipment?.deliveredVerifiedAt;
    const refund = allocation.order.refundRequest?.status;
    const activeRefund = Boolean(refund && refund !== 'REJECTED');
    const activeDispute = allocation.shipment?.disputes.some(d => ['OPEN', 'UNDER_REVIEW'].includes(d.status));
    const releaseAllowed = ['ELIGIBLE_FOR_RELEASE', 'RELEASED_TO_WALLET'].includes(allocation.status)
      && Boolean(allocation.order.paidAt && delivered && allocation.eligibleForReleaseAt && allocation.shipment?.conformityDeadlineAt)
      && delivered!.getTime() + MIN_DELIVERY_HOURS * 3600000 <= now.getTime()
      && allocation.eligibleForReleaseAt!.getTime() <= now.getTime()
      && allocation.shipment!.conformityDeadlineAt!.getTime() <= now.getTime()
      && !activeRefund && !activeDispute
      && !['UNDER_REVIEW', 'CANCELLED'].includes(allocation.shipment?.status ?? '');
    if (releaseAllowed) eligible = eligible.plus(allocation.netAmountFcfa);
    else {
      held = held.plus(allocation.netAmountFcfa);
      if (allocation.status === 'ON_HOLD_DISPUTE' || activeRefund || activeDispute || !allocation.shipment) blocked = blocked.plus(allocation.netAmountFcfa);
      else pending = pending.plus(allocation.netAmountFcfa);
      heldAllocations.push(allocation);
    }
  }
  const reconciled = balance.equals(journalBalance) && !balance.isNegative();
  const available = reconciled ? Prisma.Decimal.max(0, Prisma.Decimal.min(balance.minus(held), eligible)) : new Prisma.Decimal(0);
  return { held, heldAllocations, eligible, reconciled, available, pending, blocked, awaitingPayment };
}
