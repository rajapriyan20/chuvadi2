import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { Account, Transaction } from '../../types';
import {
  formatCurrency,
  formatCurrencyExact,
  formatRecoDateTime12h,
  getLedgerBalanceAsOf,
  getTodayLocalDateString,
  getTodayLocalDateTimeString,
  parseRecoDateTimeParts
} from '../../utils/formatters';

interface RecoStripProps {
  account: Account;
  currentBalance: number;
  transactions: Transaction[];
  onUpdateAccount?: (updated: Account) => Promise<void> | void;
  balanceLabel?: string;
}

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function to12HourParts(time24: string): { hour12: string; minute: string; period: 'AM' | 'PM' } {
  const [hhStr = '0', mmStr = '00'] = time24.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (isNaN(hh) || isNaN(mm)) {
    return { hour12: '12', minute: '00', period: 'AM' };
  }
  const period: 'AM' | 'PM' = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return {
    hour12: String(h12).padStart(2, '0'),
    minute: String(mm).padStart(2, '0'),
    period
  };
}

function to24HourTime(hour12: string, minute: string, period: 'AM' | 'PM'): string {
  const hNum = Math.min(12, Math.max(1, Number(hour12) || 12));
  const mNum = Math.min(59, Math.max(0, Number(minute) || 0));
  let h24 = hNum % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(mNum).padStart(2, '0')}`;
}

export const RecoStrip: React.FC<RecoStripProps> = ({
  account,
  currentBalance,
  transactions,
  onUpdateAccount,
  balanceLabel = 'Current Balance:'
}) => {
  const [recoAmtText, setRecoAmtText] = useState<string>(() =>
    account.reconciledAmount !== undefined && account.reconciledAmount !== null
      ? String(account.reconciledAmount)
      : ''
  );
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setRecoAmtText(
        account.reconciledAmount !== undefined && account.reconciledAmount !== null
          ? String(account.reconciledAmount)
          : ''
      );
    }
  }, [account.id, account.reconciledAmount]);

  const { date: recoDate, time: recoTime, hasTime } = useMemo(
    () => parseRecoDateTimeParts(account.reconciledDate),
    [account.reconciledDate]
  );

  const time12 = useMemo(() => {
    if (!hasTime) return { hour12: '', minute: '', period: 'AM' as const };
    return to12HourParts(recoTime);
  }, [hasTime, recoTime]);

  const ledgerAtReco = useMemo(
    () => getLedgerBalanceAsOf(account, transactions, account.reconciledDate),
    [account, transactions]
  );

  const trimmedAmt = recoAmtText.trim();
  const parsedRecoAmt = trimmedAmt !== '' ? Number(trimmedAmt) : null;
  const hasValidRecoAmt = parsedRecoAmt !== null && Number.isFinite(parsedRecoAmt);
  const diff = hasValidRecoAmt ? parsedRecoAmt - ledgerAtReco : null;
  const isMatched = diff !== null && Math.abs(diff) < 0.01;

  const saveRecoDate = async (nextRecoDate: string) => {
    if (!onUpdateAccount) return;
    await onUpdateAccount({
      ...account,
      reconciledDate: nextRecoDate,
      updatedAt: Date.now()
    });
  };

  const handleDateChange = (newDate: string) => {
    if (!newDate) {
      saveRecoDate('');
      return;
    }
    const timePart = hasTime ? recoTime : getTodayLocalDateTimeString().slice(11, 16);
    saveRecoDate(`${newDate}T${timePart}`);
  };

  const handleTimePartChange = (
    nextHour12?: string,
    nextMinute?: string,
    nextPeriod?: 'AM' | 'PM'
  ) => {
    const baseDate = recoDate || getTodayLocalDateString();
    const now12 = to12HourParts(getTodayLocalDateTimeString().slice(11, 16));
    const h = nextHour12 !== undefined ? nextHour12 : (time12.hour12 || now12.hour12);
    const m =
      nextMinute !== undefined
        ? nextMinute
        : time12.minute || (nextHour12 !== undefined ? '00' : now12.minute);
    const p =
      nextPeriod !== undefined
        ? nextPeriod
        : hasTime
        ? time12.period
        : now12.period;
    if (!h) return;
    saveRecoDate(`${baseDate}T${to24HourTime(h, m || '00', p)}`);
  };

  const handleSetNow = () => {
    saveRecoDate(getTodayLocalDateTimeString());
  };

  const commitRecoAmount = async (rawText: string) => {
    if (!onUpdateAccount) return;
    const trimmed = rawText.trim();
    if (trimmed === '') {
      if (account.reconciledAmount !== null && account.reconciledAmount !== undefined) {
        await onUpdateAccount({
          ...account,
          reconciledAmount: null,
          updatedAt: Date.now()
        });
      }
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      setRecoAmtText(
        account.reconciledAmount !== undefined && account.reconciledAmount !== null
          ? String(account.reconciledAmount)
          : ''
      );
      return;
    }
    if (num !== account.reconciledAmount) {
      await onUpdateAccount({
        ...account,
        reconciledAmount: num,
        updatedAt: Date.now()
      });
    }
  };

  const isEditable = Boolean(onUpdateAccount);

  return (
    <div className="bg-[#121820] border-b border-slate-800/80 px-4 sm:px-8 py-2 shrink-0 flex items-center gap-2.5 sm:gap-3 overflow-x-auto whitespace-nowrap scrollbar-none">
      {/* Current Balance */}
      <div className="flex items-center gap-2 bg-[#0a0e14] px-3 py-1 rounded-xl border border-amber-500/30 bg-amber-500/5 shrink-0">
        <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider shrink-0">
          {balanceLabel}
        </span>
        <span className="text-sm sm:text-base font-extrabold text-amber-200 font-mono tabular-nums shrink-0">
          {formatCurrency(currentBalance)}
        </span>
      </div>

      {/* Date & Time of Reco + Reco Amount + Diff */}
      <div className="flex items-center gap-2 bg-[#0a0e14] px-3 py-1 rounded-xl border border-slate-800 shrink-0">
        <label
          htmlFor={`account-reco-date-${account.id}`}
          className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider shrink-0"
        >
          Date of Reco:
        </label>

        {isEditable ? (
          <>
            <input
              id={`account-reco-date-${account.id}`}
              type="date"
              value={recoDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="bg-[#121820] hover:bg-[#161f2b] border border-slate-700 rounded-lg px-2 py-0.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500 [color-scheme:dark]"
            />

            {/* 12-hour AM/PM time selector */}
            <div className="flex items-center gap-1 bg-[#121820] border border-slate-700 rounded-lg px-1.5 py-0.5">
              <select
                aria-label="Reco Hour"
                value={time12.hour12}
                onChange={(e) => handleTimePartChange(e.target.value, undefined, undefined)}
                className="bg-transparent text-xs text-white font-mono focus:outline-none cursor-pointer [color-scheme:dark]"
              >
                {!hasTime && (
                  <option value="" className="bg-[#121820] text-slate-400">
                    --
                  </option>
                )}
                {HOURS_12.map((h) => (
                  <option key={h} value={h} className="bg-[#121820] text-white">
                    {h}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500 font-mono select-none">:</span>
              <select
                aria-label="Reco Minute"
                value={time12.minute}
                onChange={(e) => handleTimePartChange(undefined, e.target.value, undefined)}
                className="bg-transparent text-xs text-white font-mono focus:outline-none cursor-pointer [color-scheme:dark]"
              >
                {!hasTime && (
                  <option value="" className="bg-[#121820] text-slate-400">
                    --
                  </option>
                )}
                {MINUTES_60.map((m) => (
                  <option key={m} value={m} className="bg-[#121820] text-white">
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  handleTimePartChange(
                    undefined,
                    undefined,
                    hasTime ? (time12.period === 'AM' ? 'PM' : 'AM') : 'PM'
                  )
                }
                className="ml-0.5 px-1.5 py-0.2 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-amber-300 border border-slate-700 transition cursor-pointer"
                title="Toggle AM / PM"
              >
                {hasTime ? time12.period : 'AM/PM'}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSetNow}
              className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-semibold transition cursor-pointer"
              title="Set Reco Date & Time to Now"
            >
              Now
            </button>
          </>
        ) : (
          <span className="text-xs text-slate-200 font-mono">
            {account.reconciledDate ? formatRecoDateTime12h(account.reconciledDate) : 'Not set'}
          </span>
        )}
      </div>

      {/* Reco Amount & Difference vs Ledger */}
      <div className="flex items-center gap-2 bg-[#0a0e14] px-3 py-1 rounded-xl border border-slate-800 shrink-0">
        <label
          htmlFor={`account-reco-amt-${account.id}`}
          className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider shrink-0"
        >
          Reco Amt:
        </label>

        {isEditable ? (
          <div className="flex items-center bg-[#121820] border border-slate-700 focus-within:border-amber-500 rounded-lg px-2 py-0.5 transition">
            <span className="text-xs text-slate-400 font-mono mr-1 select-none">₹</span>
            <input
              id={`account-reco-amt-${account.id}`}
              type="number"
              step="any"
              value={recoAmtText}
              onChange={(e) => setRecoAmtText(e.target.value)}
              onFocus={() => {
                isFocusedRef.current = true;
              }}
              onBlur={() => {
                isFocusedRef.current = false;
                commitRecoAmount(recoAmtText);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.currentTarget as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                  setRecoAmtText(
                    account.reconciledAmount !== undefined && account.reconciledAmount !== null
                      ? String(account.reconciledAmount)
                      : ''
                  );
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
              placeholder="Enter bal"
              className="w-24 sm:w-28 bg-transparent text-xs text-white font-mono tabular-nums focus:outline-none placeholder:text-slate-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
          </div>
        ) : (
          <span className="text-xs text-slate-200 font-mono tabular-nums">
            {hasValidRecoAmt ? formatCurrencyExact(parsedRecoAmt) : 'Not set'}
          </span>
        )}

        {hasValidRecoAmt && diff !== null ? (
          isMatched ? (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0"
              title={`Matches ledger balance (${formatCurrencyExact(ledgerAtReco)}) as of ${
                recoDate ? formatRecoDateTime12h(account.reconciledDate) : 'now'
              }`}
            >
              <CheckCircle2 size={11} />
              <span>Matched</span>
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-bold font-mono tabular-nums shrink-0"
              title={`Reco (${formatCurrencyExact(parsedRecoAmt)}) vs Ledger as of ${
                recoDate ? formatRecoDateTime12h(account.reconciledDate) : 'now'
              } (${formatCurrencyExact(ledgerAtReco)})`}
            >
              <AlertCircle size={11} className="shrink-0" />
              <span>
                Diff: {diff > 0 ? '+' : '-'}
                {formatCurrencyExact(Math.abs(diff))}
              </span>
              <span className="text-slate-400 font-normal">
                (Ledger: {formatCurrencyExact(ledgerAtReco)})
              </span>
            </span>
          )
        ) : (
          recoDate && (
            <span
              className="text-[10px] font-mono text-slate-400 shrink-0"
              title={`Ledger balance as of ${formatRecoDateTime12h(account.reconciledDate)}`}
            >
              Ledger: {formatCurrencyExact(ledgerAtReco)}
            </span>
          )
        )}
      </div>
    </div>
  );
};
