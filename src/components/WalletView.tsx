import React, { useState, useEffect } from 'react';
import {
  Wallet,
  ArrowDownRight,
  ArrowUpRight,
  Plus,
  Minus,
  Clock,
  Filter,
  CheckCircle2,
  DollarSign,
  Undo2,
} from 'lucide-react';
import { UserFinancialState, TransactionType } from '../types/finance';
import type { IncomeParams } from '../App';
import { formatVND, todayLocalStr } from '../utils/calculations';
import {
  INFLOW_TYPES,
  OUTFLOW_TYPES,
  RANGE_PRESETS,
  RangePreset,
  inRange,
  isRangeInvalid,
  rangeForPreset,
  sortLedger,
  summarizeLedger,
  txEffect,
} from '../utils/ledger';
import { canVoidTx, checkTxDate } from '../utils/ops';
import { CurrencyInput } from './CurrencyInput';
import { Modal, ModalBody, ModalFooter, FieldError } from './ui/Modal';
import { PwaWalletHero, PwaLedgerFilters, PwaLedgerSummary, PwaTxList } from './pwa/PwaWalletParts';
import { PwaCard } from './pwa/pwaUi';

interface WalletViewProps {
  state: UserFinancialState;
  onDeposit: (amount: number, note?: string, date?: string) => void;
  onWithdraw: (amount: number, note?: string, date?: string) => void;
  onRecordIncome: (income: IncomeParams) => void;
  /** Hủy giao dịch nhập nhầm (bút toán đảo, không xóa). */
  onVoidTx: (txId: string) => void;
  autoOpenDeposit?: boolean;
  onAutoOpenConsumed?: () => void;
  /** 'pwa': bố cục gọn cho điện thoại khi mở như ứng dụng (cùng dữ liệu, cùng hộp thoại). Mặc định 'web' = bố cục cũ. */
  layout?: 'web' | 'pwa';
}

export const WalletView: React.FC<WalletViewProps> = ({
  state,
  onDeposit,
  onWithdraw,
  onRecordIncome,
  onVoidTx,
  autoOpenDeposit,
  onAutoOpenConsumed,
  layout = 'web',
}) => {
  const isPwa = layout === 'pwa';
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  // Bộ lọc thời gian: mặc định "Tháng này" (xem tháng/kỳ khác thì chọn nhanh hoặc bấm "Tùy chọn" để tự chọn Từ ngày – Đến ngày).
  const [rangePreset, setRangePreset] = useState<RangePreset>('this_month');
  const [dateFrom, setDateFrom] = useState(() => rangeForPreset('this_month', todayLocalStr()).from);
  const [dateTo, setDateTo] = useState(() => rangeForPreset('this_month', todayLocalStr()).to);
  const [isIncomeOpen, setIsIncomeOpen] = useState(false);
  const [incomeType, setIncomeType] = useState<IncomeParams['type']>('dividend');
  const [incomeAssetId, setIncomeAssetId] = useState('');
  const [incomeAmount, setIncomeAmount] = useState(0);
  const [incomeDate, setIncomeDate] = useState(todayLocalStr());
  const [incomeNote, setIncomeNote] = useState('');

  useEffect(() => {
    if (autoOpenDeposit) {
      setIsDepositModalOpen(true);
      onAutoOpenConsumed?.();
    }
  }, [autoOpenDeposit]);

  const incomeAssets = state.assets.filter((a) =>
    a.status === 'active' &&
    (incomeType === 'dividend' ? a.category === 'stock' || a.category === 'fund'
      : incomeType === 'rental_income' ? a.category === 'real_estate' || a.category === 'other'
      : a.category === 'savings')
  );

  const handleConfirmIncome = (e: React.FormEvent) => {
    e.preventDefault();
    if (incomeAmount <= 0 || !incomeDate || incomeDate > todayLocalStr()) return;
    onRecordIncome({ type: incomeType, assetId: incomeAssetId || undefined, amount: incomeAmount, date: incomeDate, note: incomeNote || undefined });
    closeIncome();
  };

  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [depositNote, setDepositNote] = useState('');
  const [depositDate, setDepositDate] = useState(todayLocalStr());

  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);
  const [withdrawNote, setWithdrawNote] = useState('');
  const [withdrawDate, setWithdrawDate] = useState(todayLocalStr());

  // ---- Ràng buộc tiền: không cho bấm xác nhận khi số tiền sai ----
  const today = todayLocalStr();
  const available = state.wallet.availableCash;
  const withdrawError =
    withdrawAmount > available
      ? available <= 0
        ? 'Ví không còn tiền khả dụng để rút.'
        : `Vượt số dư khả dụng. Bạn chỉ có thể rút tối đa ${formatVND(available)}.`
      : '';
  const depositDateError = checkTxDate(depositDate, undefined, todayLocalStr());
  const withdrawDateError = checkTxDate(withdrawDate, undefined, todayLocalStr());
  const canDeposit = depositAmount > 0 && !depositDateError;
  const canWithdraw = withdrawAmount > 0 && !withdrawError && !withdrawDateError;
  const incomeDateError = !incomeDate ? 'Chọn ngày nhận.' : incomeDate > today ? 'Ngày nhận không được ở tương lai.' : '';
  const canSubmitIncome = incomeAmount > 0 && !incomeDateError;

  const closeDeposit = () => {
    setIsDepositModalOpen(false);
    setDepositAmount(0);
    setDepositNote('');
    setDepositDate(todayLocalStr());
  };
  const closeWithdraw = () => {
    setIsWithdrawModalOpen(false);
    setWithdrawAmount(0);
    setWithdrawNote('');
    setWithdrawDate(todayLocalStr());
  };
  const closeIncome = () => {
    setIsIncomeOpen(false);
    setIncomeAmount(0);
    setIncomeNote('');
    setIncomeAssetId('');
  };

  const POSITIVE_TYPES: string[] = INFLOW_TYPES;

  const pickPreset = (preset: Exclude<RangePreset, 'custom'>) => {
    const r = rangeForPreset(preset, todayLocalStr());
    setRangePreset(preset);
    setDateFrom(r.from);
    setDateTo(r.to);
  };
  const dateRange = { from: dateFrom, to: dateTo };
  const rangeInvalid = isRangeInvalid(dateRange);

  const handleConfirmDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDeposit) return;
    onDeposit(depositAmount, depositNote || 'Nạp vốn bổ sung vào ví đầu tư', depositDate);
    closeDeposit();
  };

  const handleConfirmWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWithdraw) return;
    onWithdraw(withdrawAmount, withdrawNote || 'Rút vốn từ ví đầu tư', withdrawDate);
    closeWithdraw();
  };

  // Calculate running balance for each transaction backwards from current wallet available cash
  const transactionsWithRunningBalance = React.useMemo(() => {
    let running = state.wallet.availableCash;
    // Sổ luôn theo ngày giao dịch (mới → cũ), cùng ngày theo thứ tự nhập; bút toán đảo ngược chiều dòng gốc
    return sortLedger(state.transactions).map((tx) => {
      const balanceAfter = running;
      running = running - txEffect(tx);
      return {
        ...tx,
        balanceAfter,
      };
    });
  }, [state.transactions, state.wallet.availableCash]);

  // "Số dư sau biến động" đã tính trên TOÀN BỘ sổ ở trên; lọc chỉ ẩn bớt dòng, không đổi số dư.
  const filteredTransactions = transactionsWithRunningBalance.filter((tx) => {
    if (!inRange(tx.date, dateRange)) return false;
    if (filterType === 'all') return true;
    if (filterType === 'inflow') {
      return txEffect(tx) > 0;
    }
    if (filterType === 'outflow') {
      return txEffect(tx) < 0;
    }
    return tx.type === filterType;
  });
  const ledgerSummary = summarizeLedger(state.transactions, filteredTransactions, state.wallet.availableCash, dateRange);

  const getTxTypeBadge = (type: TransactionType) => {
    switch (type) {
      case 'deposit':
        return { label: 'Nạp vốn', isPositive: true, color: 'text-emerald-700 bg-emerald-50' };
      case 'withdraw':
        return { label: 'Rút vốn', isPositive: false, color: 'text-slate-700 bg-slate-100' };
      case 'buy_asset':
        return { label: 'Mua tài sản', isPositive: false, color: 'text-sky-700 bg-sky-50' };
      case 'sell_asset':
        return { label: 'Bán tài sản', isPositive: true, color: 'text-emerald-700 bg-emerald-50' };
      case 'dividend':
        return { label: 'Cổ tức', isPositive: true, color: 'text-purple-700 bg-purple-50' };
      case 'rental_income':
        return { label: 'Tiền thuê', isPositive: true, color: 'text-teal-700 bg-teal-50' };
      case 'debt_payment':
        return { label: 'Trả nợ vay', isPositive: false, color: 'text-amber-800 bg-amber-50' };
      case 'interest_income':
        return { label: 'Lãi tiền gửi', isPositive: true, color: 'text-teal-700 bg-teal-50' };
      case 'loan_disbursement':
        return { label: 'Giải ngân vay', isPositive: true, color: 'text-sky-700 bg-sky-50' };
    }
  };

  return (
    <div className={isPwa ? 'space-y-3' : 'space-y-6 pb-12'}>
      {/* 1. WALLET BALANCE CARD */}
      {isPwa && (
        <PwaWalletHero
          available={state.wallet.availableCash}
          totalDeposited={state.wallet.totalDeposited}
          totalWithdrawn={state.wallet.totalWithdrawn}
          onDeposit={() => setIsDepositModalOpen(true)}
          onWithdraw={() => setIsWithdrawModalOpen(true)}
          onIncome={() => setIsIncomeOpen(true)}
        />
      )}
      {isPwa && (
        <PwaCard className="space-y-3 p-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Nhật ký dòng tiền đầu tư thực tế</h3>
            <span className="text-[11px] text-slate-500">{filteredTransactions.length}/{state.transactions.length} giao dịch</span>
          </div>
          <PwaLedgerFilters
            filterType={filterType}
            onFilterType={setFilterType}
            rangePreset={rangePreset}
            onPreset={pickPreset}
            onCustom={() => setRangePreset('custom')}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFrom={(v) => {
              setDateFrom(v);
              setRangePreset('custom');
            }}
            onDateTo={(v) => {
              setDateTo(v);
              setRangePreset('custom');
            }}
            rangeInvalid={rangeInvalid}
          />
          {!rangeInvalid && <PwaLedgerSummary summary={ledgerSummary} showBalances={filterType === 'all'} />}
        </PwaCard>
      )}
      {isPwa && (
        <PwaTxList
          rows={filteredTransactions.map((tx) => ({ tx, badge: getTxTypeBadge(tx.type), voidable: canVoidTx(state, tx.id).ok }))}
          onVoid={onVoidTx}
        />
      )}
      {!isPwa && (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Available Cash (Hero) */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
              <span className="font-medium">Tiền Khả Dụng Ví Đầu Tư</span>
              <Wallet className="w-4 h-4 text-slate-500" />
            </div>
            <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900">
              {formatVND(state.wallet.availableCash)}
            </div>
          </div>

          <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-200">
            <button
              onClick={() => setIsDepositModalOpen(true)}
              className="flex-1 py-2 px-3 bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>Nạp tiền</span>
            </button>
            <button
              onClick={() => setIsWithdrawModalOpen(true)}
              disabled={available <= 0}
              title={available <= 0 ? 'Ví không còn tiền khả dụng' : undefined}
              className="flex-1 py-2 px-3 bg-white hover:bg-slate-100 text-slate-900 text-xs font-medium rounded-lg border border-slate-200 transition-colors flex items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Rút vốn</span>
            </button>
          </div>
        </div>

        {/* Total Deposited */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium block mb-1">
              Tổng Vốn Đã Nạp
            </span>
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatVND(state.wallet.totalDeposited)}
            </div>
          </div>
        </div>

        {/* Total Withdrawn */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium block mb-1">
              Tổng Vốn Đã Rút
            </span>
            <div className="text-2xl font-semibold text-slate-700 font-mono tabular-nums">
              {formatVND(state.wallet.totalWithdrawn)}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* 2. TRANSACTIONS LEDGER */}
      {!isPwa && (
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Nhật Ký Dòng Tiền Đầu Tư Thực Tế
            </h3>
          </div>

          <button
            onClick={() => setIsIncomeOpen(true)}
            className="px-3 py-1.5 text-xs font-medium text-on-accent bg-accent hover:bg-accent-hover rounded-lg whitespace-nowrap"
          >
            Ghi nhận thu nhập (cổ tức / tiền thuê / lãi)
          </button>

          {/* Filter Pills */}
          <div className="flex items-center gap-1 text-xs bg-slate-100 p-1 rounded-lg">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'inflow', label: 'Dòng tiền vào (+)' },
              { id: 'outflow', label: 'Dòng tiền ra (-)' },
              { id: 'debt_payment', label: 'Trả nợ' },
              { id: 'dividend', label: 'Cổ tức' },
              { id: 'rental_income', label: 'Tiền thuê' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  filterType === f.id
                    ? 'bg-white text-slate-900 font-semibold '
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bộ lọc thời gian: các kỳ nhanh + "Tùy chọn" mở Từ ngày/Đến ngày ngay tại đây (không hiện hai ô ngày khi đã chọn một kỳ có sẵn) */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 text-xs bg-slate-100 p-1 rounded-lg w-fit">
            {RANGE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                data-range={p.id}
                onClick={() => pickPreset(p.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  rangePreset === p.id
                    ? 'bg-white text-slate-900 font-semibold '
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              data-range="custom"
              onClick={() => setRangePreset('custom')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                rangePreset === 'custom' ? 'bg-white text-slate-900 font-semibold ' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Tùy chọn…
            </button>
          </div>

          {rangePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="ledger-from" className="font-semibold text-slate-700">
                Từ ngày
              </label>
              <input
                id="ledger-from"
                type="date"
                value={dateFrom}
                max={todayLocalStr()}
                aria-invalid={rangeInvalid ? true : undefined}
                onChange={(e) => setDateFrom(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <label htmlFor="ledger-to" className="font-semibold text-slate-700">
                Đến ngày
              </label>
              <input
                id="ledger-to"
                type="date"
                value={dateTo}
                max={todayLocalStr()}
                aria-invalid={rangeInvalid ? true : undefined}
                onChange={(e) => setDateTo(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              {rangeInvalid && (
                <span role="alert" className="text-[11px] font-medium text-rose-600">
                  Ngày bắt đầu phải trước ngày kết thúc.
                </span>
              )}
            </div>
          )}
        </div>

        {/* Dòng tổng cho khoảng đã lọc */}
        {!rangeInvalid && (
          <div
            data-ledger-summary
            className={`grid grid-cols-2 ${filterType === 'all' ? 'md:grid-cols-5' : 'md:grid-cols-3'} gap-px bg-slate-100 border-b border-slate-200 text-xs`}
          >
            <div className="bg-white px-4 py-2.5">
              <span className="block text-[11px] text-slate-500">Tổng vào</span>
              <span className="font-mono font-semibold tabular-nums text-emerald-600">+{formatVND(ledgerSummary.inflow)}</span>
            </div>
            <div className="bg-white px-4 py-2.5">
              <span className="block text-[11px] text-slate-500">Tổng ra</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">-{formatVND(ledgerSummary.outflow)}</span>
            </div>
            <div className="bg-white px-4 py-2.5">
              <span className="block text-[11px] text-slate-500">Chênh lệch</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  ledgerSummary.net >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {ledgerSummary.net >= 0 ? '+' : '-'}
                {formatVND(Math.abs(ledgerSummary.net))}
              </span>
            </div>
            {filterType === 'all' && (
              <>
                <div className="bg-white px-4 py-2.5">
                  <span className="block text-[11px] text-slate-500">Số dư đầu kỳ</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatVND(ledgerSummary.openingBalance)}
                  </span>
                </div>
                <div className="bg-white px-4 py-2.5">
                  <span className="block text-[11px] text-slate-500">Số dư cuối kỳ</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatVND(ledgerSummary.closingBalance)}
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Ledger Table */}
        {filteredTransactions.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            Chưa có giao dịch dòng tiền nào thuộc bộ lọc này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-3 px-4">Ngày giao dịch</th>
                  <th className="py-3 px-3">Phân loại</th>
                  <th className="py-3 px-4">Nội dung / Đối tác</th>
                  <th className="py-3 px-4 text-right">Biến động dòng tiền</th>
                  <th className="py-3 px-4 text-right">Số dư sau biến động</th>
                  <th className="py-3 px-3 w-16" aria-label="Thao tác"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.map((tx) => {
                  const badge = getTxTypeBadge(tx.type);
                  const isVoided = tx.status === 'voided';
                  const isReversal = !!tx.reversalOf;
                  const effect = txEffect(tx);
                  const voidable = canVoidTx(state, tx.id).ok;
                  return (
                    <tr
                      key={tx.id}
                      data-tx={tx.id}
                      data-voided={isVoided ? 'true' : undefined}
                      data-reversal={isReversal ? 'true' : undefined}
                      className={`hover:bg-slate-50/70 transition-colors ${isVoided || isReversal ? 'text-slate-400' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.color}`}
                        >
                          {badge.label}
                        </span>
                        {isVoided && (
                          <span className="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700">
                            Đã hủy
                          </span>
                        )}
                        {isReversal && (
                          <span className="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-600">
                            Bút toán đảo
                          </span>
                        )}
                      </td>
                      <td className={`py-3 px-4 font-medium ${isVoided || isReversal ? 'text-slate-400' : 'text-slate-900'} ${isVoided ? 'line-through' : ''}`}>
                        {tx.title}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap tabular-nums">
                        <span
                          className={
                            isVoided || isReversal ? 'text-slate-400' : effect > 0 ? 'text-emerald-600' : 'text-slate-900'
                          }
                        >
                          {effect > 0 ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {formatVND(tx.balanceAfter)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {voidable && (
                          <button
                            type="button"
                            data-void-tx={tx.id}
                            onClick={() => onVoidTx(tx.id)}
                            title="Hủy bản ghi nhập nhầm"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Undo2 className="w-3 h-3" />
                            <span>Hủy</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* INCOME MODAL */}
      {isIncomeOpen && (
        <Modal
          title="Ghi nhận thu nhập từ tài sản"
          onClose={closeIncome}
        >
          <form onSubmit={handleConfirmIncome} noValidate className="flex min-h-0 flex-1 flex-col">
            <ModalBody>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Loại thu nhập</label>
                <select value={incomeType} onChange={(e) => { setIncomeType(e.target.value as IncomeParams['type']); setIncomeAssetId(''); }} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg">
                  <option value="dividend">Cổ tức (CP / CCQ)</option>
                  <option value="rental_income">Tiền thuê bất động sản</option>
                  <option value="interest_income">Lãi tiền gửi / trái phiếu</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Tài sản phát sinh</label>
                <select value={incomeAssetId} onChange={(e) => setIncomeAssetId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg">
                  <option value="">— Không gắn với tài sản cụ thể —</option>
                  {incomeAssets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Số tiền thực nhận (VND) *</label>
                <CurrencyInput value={incomeAmount} onChange={setIncomeAmount} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Ngày nhận</label>
                <input
                  type="date"
                  value={incomeDate}
                  max={today}
                  aria-invalid={incomeDateError ? true : undefined}
                  onChange={(e) => setIncomeDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <FieldError>{incomeDateError}</FieldError>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Ghi chú</label>
                <input type="text" value={incomeNote} onChange={(e) => setIncomeNote(e.target.value)} className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
              </div>
            </ModalBody>
            <ModalFooter>
              <button type="button" onClick={closeIncome} className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Hủy</button>
              <button type="submit" disabled={!canSubmitIncome} className="px-4 py-1.5 text-xs font-medium text-on-accent bg-accent hover:bg-accent-hover rounded-lg disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-accent">Xác nhận ghi nhận</button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {/* DEPOSIT MODAL */}
      {isDepositModalOpen && (
        <Modal
          title="Nạp Vốn Vào Ví Đầu Tư"
          onClose={closeDeposit}
        >
          <form onSubmit={handleConfirmDeposit} noValidate className="flex min-h-0 flex-1 flex-col">
            <ModalBody>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Số tiền nạp (VND) *
                </label>
                <CurrencyInput
                  value={depositAmount}
                  onChange={setDepositAmount}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <span className="text-[11px] text-slate-500 font-mono block mt-1">
                  {depositAmount > 0 ? formatVND(depositAmount) : ''}
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Ngày nạp</label>
                <input
                  type="date"
                  data-testid="deposit-date"
                  value={depositDate}
                  max={today}
                  aria-invalid={depositDateError ? true : undefined}
                  onChange={(e) => setDepositDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <FieldError>{depositDateError}</FieldError>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Nguồn tiền / Ghi chú
                </label>
                <input
                  type="text"
                  value={depositNote}
                  onChange={(e) => setDepositNote(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            </ModalBody>
            <ModalFooter>
              <button
                type="button"
                onClick={closeDeposit}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!canDeposit}
                className="px-4 py-1.5 text-xs font-medium text-on-accent bg-accent hover:bg-accent-hover rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-accent"
              >
                Xác nhận Nạp Tiền
              </button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {/* WITHDRAW MODAL */}
      {isWithdrawModalOpen && (
        <Modal
          title="Rút Vốn Khỏi Ví Đầu Tư"
          onClose={closeWithdraw}
        >
          <form onSubmit={handleConfirmWithdraw} noValidate className="flex min-h-0 flex-1 flex-col">
            <ModalBody>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Số tiền rút (VND) *
                </label>
                <CurrencyInput
                  value={withdrawAmount}
                  onChange={setWithdrawAmount}
                  invalid={!!withdrawError}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <div className="flex items-center justify-between gap-2 text-[11px] mt-1.5 font-mono">
                  <span className="text-slate-600">
                    Khả dụng: <strong>{formatVND(available)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(available)}
                    disabled={available <= 0}
                    className="px-2 py-0.5 font-sans font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Rút tối đa
                  </button>
                </div>
                <FieldError>{withdrawError}</FieldError>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Ngày rút</label>
                <input
                  type="date"
                  data-testid="withdraw-date"
                  value={withdrawDate}
                  max={today}
                  aria-invalid={withdrawDateError ? true : undefined}
                  onChange={(e) => setWithdrawDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <FieldError>{withdrawDateError}</FieldError>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Mục đích rút / Ghi chú
                </label>
                <input
                  type="text"
                  value={withdrawNote}
                  onChange={(e) => setWithdrawNote(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            </ModalBody>
            <ModalFooter>
              <button
                type="button"
                onClick={closeWithdraw}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!canWithdraw}
                className="px-4 py-1.5 text-xs font-medium text-on-accent bg-accent hover:bg-accent-hover rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-accent"
              >
                Xác nhận Rút Vốn
              </button>
            </ModalFooter>
          </form>
        </Modal>
      )}
    </div>
  );
};
