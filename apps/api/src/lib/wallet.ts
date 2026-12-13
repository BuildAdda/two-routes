import { User, WalletTxn } from '@tworoutes/db';
import type { Types } from 'mongoose';
import { AppError } from './http';

interface Refs {
  payment?: Types.ObjectId | string;
  shipment?: Types.ObjectId | string;
  by?: string;
}

/** Atomic credit; ledger row records the balance after the change. */
export async function creditWallet(userId: string, amountINR: number, reason: string, refs: Refs = {}) {
  if (amountINR <= 0) throw AppError.badRequest('Amount must be positive');
  const user = await User.findByIdAndUpdate(userId, { $inc: { walletBalanceINR: amountINR } }, { new: true })
    .select('walletBalanceINR')
    .lean();
  if (!user) throw AppError.notFound('Customer');
  await WalletTxn.create({ user: userId, type: 'credit', amountINR, balanceAfterINR: user.walletBalanceINR, reason, ...refs });
  return user.walletBalanceINR;
}

/** Atomic debit: only succeeds when the balance is high enough (no negative balances). */
export async function debitWallet(userId: string, amountINR: number, reason: string, refs: Refs = {}) {
  if (amountINR <= 0) throw AppError.badRequest('Amount must be positive');
  const user = await User.findOneAndUpdate(
    { _id: userId, walletBalanceINR: { $gte: amountINR } },
    { $inc: { walletBalanceINR: -amountINR } },
    { new: true },
  )
    .select('walletBalanceINR')
    .lean();
  if (!user) throw AppError.badRequest('Not enough wallet balance');
  await WalletTxn.create({ user: userId, type: 'debit', amountINR, balanceAfterINR: user.walletBalanceINR, reason, ...refs });
  return user.walletBalanceINR;
}
