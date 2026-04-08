export type TransactionStatus =
  | 'created'
  | 'pending'
  | 'in_escrow'
  | 'disputed'
  | 'released'
  | 'refunded'
  | 'failed';

export type DisputeStatus = 'open' | 'under_review' | 'resolved_client' | 'resolved_partner' | 'closed';

export interface Transaction {
  id: string;
  tenant_id: string;
  thread_id: string;
  client_id: string;
  partner_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount_paise: number;
  platform_fee_paise: number;
  partner_payout_paise: number;
  currency: string;
  status: TransactionStatus;
  escrow_release_at: string | null;
  released_at: string | null;
  refunded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Dispute {
  id: string;
  transaction_id: string;
  tenant_id: string;
  raised_by: string;
  reason: string;
  evidence_urls: string[];
  status: DisputeStatus;
  ops_notes: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

// Platform fee computation
export function computePlatformFee(amountPaise: number, isFreePlan: boolean): number {
  const amount = amountPaise / 100;
  let feePercent: number;

  if (amount <= 500) {
    feePercent = 1000 / amountPaise; // flat ₹10
    return 1000;
  } else if (amount <= 5000) {
    feePercent = 0.025;
  } else if (amount <= 50000) {
    feePercent = 0.02;
  } else {
    feePercent = 0.015;
  }

  if (isFreePlan) feePercent += 0.01;

  return Math.round(amountPaise * feePercent);
}
