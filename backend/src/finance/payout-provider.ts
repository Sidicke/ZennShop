import { ForbiddenException } from '@nestjs/common';

export type PayoutExecutionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'PROCESSING'
  | 'EXECUTED'
  | 'FAILED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'RECONCILIATION_REQUIRED';

export interface PayoutExecutionRequest {
  internalReference: string;
  idempotencyKey: string;
  amountXof: number;
  frozenBeneficiary: string;
}

export interface PayoutExecutionResult {
  status: PayoutExecutionStatus;
  externalTransactionRef: string | null;
  rawProof?: Record<string, unknown>;
}

export interface PayoutProvider {
  executePayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult>;
  getPayoutStatus(idempotencyKey: string): Promise<PayoutExecutionResult>;
}

/**
 * Implémentation locale simulée pour les tests d'architecture de décaissement.
 * Strictement interdite en production (fail-closed).
 */
export class SimulatedPayoutProvider implements PayoutProvider {
  private readonly records = new Map<string, PayoutExecutionResult>();
  public mode: 'SUCCESS' | 'FAILED' | 'TIMEOUT_BEFORE' | 'TIMEOUT_AFTER' = 'SUCCESS';

  private assertNotProduction() {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('SimulatedPayoutProvider interdit en production.');
    }
  }

  async executePayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult> {
    this.assertNotProduction();
    const existing = this.records.get(req.idempotencyKey);
    if (existing) return existing;

    if (this.mode === 'TIMEOUT_BEFORE') {
      throw new Error('PSP_TIMEOUT_BEFORE_EXECUTION');
    }
    if (this.mode === 'TIMEOUT_AFTER') {
      const delayed: PayoutExecutionResult = {
        status: 'EXECUTED',
        externalTransactionRef: `sim_payout_${req.internalReference}`,
      };
      this.records.set(req.idempotencyKey, delayed);
      throw new Error('PSP_TIMEOUT_AFTER_EXECUTION');
    }
    const result: PayoutExecutionResult =
      this.mode === 'FAILED'
        ? { status: 'FAILED', externalTransactionRef: null, rawProof: { reason: 'SIMULATED_FAILURE' } }
        : { status: 'EXECUTED', externalTransactionRef: `sim_payout_${req.internalReference}` };
    this.records.set(req.idempotencyKey, result);
    return result;
  }

  async getPayoutStatus(idempotencyKey: string): Promise<PayoutExecutionResult> {
    this.assertNotProduction();
    return (
      this.records.get(idempotencyKey) ?? {
        status: 'RECONCILIATION_REQUIRED',
        externalTransactionRef: null,
      }
    );
  }
}
