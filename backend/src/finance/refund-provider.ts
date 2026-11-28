import { ForbiddenException } from '@nestjs/common';

export type RefundExecutionStatus =
  | 'REQUESTED'
  | 'APPROVED_INTERNAL'
  | 'PROCESSING'
  | 'EXECUTED'
  | 'FAILED'
  | 'RECONCILIATION_REQUIRED';

export interface RefundExecutionRequest {
  internalReference: string;
  idempotencyKey: string;
  originalPaymentRef: string;
  amountXof: number;
}

export interface RefundExecutionResult {
  status: RefundExecutionStatus;
  externalRefundRef: string | null;
}

export interface RefundProvider {
  executeRefund(req: RefundExecutionRequest): Promise<RefundExecutionResult>;
  getRefundStatus(idempotencyKey: string): Promise<RefundExecutionResult>;
}

/**
 * Implémentation locale simulée pour l'architecture de remboursement.
 * Strictement interdite en production (fail-closed).
 */
export class SimulatedRefundProvider implements RefundProvider {
  private readonly records = new Map<string, RefundExecutionResult>();
  public mode: 'SUCCESS' | 'FAILED' | 'UNCERTAIN' = 'SUCCESS';

  private assertNotProduction() {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('SimulatedRefundProvider interdit en production.');
    }
  }

  async executeRefund(req: RefundExecutionRequest): Promise<RefundExecutionResult> {
    this.assertNotProduction();
    const existing = this.records.get(req.idempotencyKey);
    if (existing) return existing;

    if (this.mode === 'UNCERTAIN') {
      return { status: 'RECONCILIATION_REQUIRED', externalRefundRef: null };
    }
    const res: RefundExecutionResult =
      this.mode === 'FAILED'
        ? { status: 'FAILED', externalRefundRef: null }
        : { status: 'EXECUTED', externalRefundRef: `sim_refund_${req.internalReference}` };
    this.records.set(req.idempotencyKey, res);
    return res;
  }

  async getRefundStatus(idempotencyKey: string): Promise<RefundExecutionResult> {
    this.assertNotProduction();
    return (
      this.records.get(idempotencyKey) ?? {
        status: 'RECONCILIATION_REQUIRED',
        externalRefundRef: null,
      }
    );
  }
}
