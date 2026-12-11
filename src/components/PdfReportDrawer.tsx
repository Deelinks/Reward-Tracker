import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Filter,
  Printer,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { StaffMemberRecord } from '../data/hotelLoyaltyData';
import {
  collectAdminLedgerEntries,
  generateManagementPdfReport,
  PdfLedgerStatusFilter,
  PdfLedgerTimeframe,
  PdfReportMode
} from '../utils/pdfReportExporter';

interface PdfReportDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  monthKey: string;
  monthLabel: string;
  selectedDateIso: string;
  staffRecords: StaffMemberRecord[];
  includeStaffIds?: boolean;
  viewerRole?: 'staff' | 'manager';
  currentStaffId?: string;
  initialReportMode?: PdfReportMode;
  onExportComplete: (filename: string) => void;
}

export const PdfReportDrawer: React.FC<PdfReportDrawerProps> = ({
  isOpen,
  onClose,
  monthKey,
  monthLabel,
  selectedDateIso,
  staffRecords,
  includeStaffIds = false,
  viewerRole = 'staff',
  currentStaffId,
  initialReportMode,
  onExportComplete
}) => {
  const isManager = viewerRole === 'manager';

  const [reportMode, setReportMode] = useState<PdfReportMode>(
    isManager ? initialReportMode || 'leaderboard_and_ledger' : 'leaderboard_only'
  );
  const [ledgerTimeframe, setLedgerTimeframe] = useState<PdfLedgerTimeframe>('all_time');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<PdfLedgerStatusFilter>('all');
  const [ledgerStaffFilter, setLedgerStaffFilter] = useState<string>('ALL');

  const [reportTitle, setReportTitle] = useState(
    isManager
      ? `Kimono Master Rewards & Reservations Audit Report (${monthLabel})`
      : `Front Desk Staff Daily Rewards Leaderboard & Monthly Audit (${monthLabel})`
  );
  const [preparedBy, setPreparedBy] = useState('Front Office Manager');
  const [executiveNotes, setExecutiveNotes] = useState(
    isManager
      ? 'Complete management audit listing all guest 16-digit rewards numbers, reservation numbers, and the assigned front desk staff member.'
      : 'Official monthly audit of verified 16-digit guest rewards numbers recorded across the front desk.'
  );

  // Sync mode when drawer opens with an explicit initialReportMode
  useEffect(() => {
    if (isOpen) {
      if (isManager) {
        setReportMode(initialReportMode || 'leaderboard_and_ledger');
      } else {
        setReportMode('leaderboard_only');
      }
    }
  }, [isOpen, isManager, initialReportMode]);

  const previewLedgerRows = useMemo(() => {
    if (!isManager || reportMode === 'leaderboard_only') return [];
    return collectAdminLedgerEntries(staffRecords, {
      monthKey,
      selectedDateIso,
      ledgerTimeframe,
      ledgerStatusFilter,
      ledgerStaffFilter
    });
  }, [
    isManager,
    reportMode,
    staffRecords,
    monthKey,
    selectedDateIso,
    ledgerTimeframe,
    ledgerStatusFilter,
    ledgerStaffFilter
  ]);

  const approvedCount = useMemo(
    () => previewLedgerRows.filter((r) => r.status === 'approved').length,
    [previewLedgerRows]
  );
  const pendingCount = useMemo(
    () => previewLedgerRows.filter((r) => r.status === 'pending').length,
    [previewLedgerRows]
  );
  const rejectedCount = useMemo(
    () => previewLedgerRows.filter((r) => r.status === 'rejected').length,
    [previewLedgerRows]
  );

  if (!isOpen) return null;

  const yearStr = selectedDateIso.slice(0, 4);

  const handleGeneratePdf = (e: React.FormEvent) => {
    e.preventDefault();
    const savedFilename = generateManagementPdfReport({
      reportTitle,
      monthKey,
      monthLabel,
      selectedDateIso,
      preparedBy,
      executiveNotes,
      staffRecords,
      includeStaffIds,
      viewerRole,
      currentStaffId,
      reportMode: isManager ? reportMode : 'leaderboard_only',
      ledgerTimeframe,
      ledgerStatusFilter,
      ledgerStaffFilter
    });
    onExportComplete(savedFilename);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/50 backdrop-blur-xs no-print">
      <div className="bg-white w-full max-w-xl h-full overflow-y-auto border-l border-slate-200 p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                {isManager && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />}
                <span>
                  {isManager
                    ? 'Admin Master Audit & Full Entries PDF Export'
                    : 'Management Audit & PDF Export'}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                {isManager
                  ? 'Export All Rewards, Reservations & Staff PDF'
                  : 'Export Staff Leaderboard & Monthly Rewards PDF'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              aria-label="Close report drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form id="pdf-export-form" onSubmit={handleGeneratePdf} className="mt-5 space-y-4 text-xs">
            {/* Admin-Only Full Entries Audit Controls */}
            {isManager && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                <div>
                  <label className="block font-bold text-slate-900 mb-1.5 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600" />
                    <span>Report Content &amp; Detail Level</span>
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => setReportMode('leaderboard_and_ledger')}
                      className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        reportMode === 'leaderboard_and_ledger'
                          ? 'bg-amber-50 border-amber-500 text-amber-950 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>Complete Audit (Leaderboard + All Rewards &amp; Reservations)</span>
                        {reportMode === 'leaderboard_and_ledger' && (
                          <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-normal text-slate-500 mt-0.5">
                        Page 1 summary leaderboard followed by the full multi-page ledger of every reward number, reservation number, and staff member.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportMode('ledger_only')}
                      className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        reportMode === 'ledger_only'
                          ? 'bg-amber-50 border-amber-500 text-amber-950 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>Master Entries Ledger Only (All Rewards &amp; Reservations)</span>
                        {reportMode === 'ledger_only' && (
                          <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-normal text-slate-500 mt-0.5">
                        Exports a direct audit table of every reward number, reservation number, entry date/time, status, and staff member.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportMode('leaderboard_only')}
                      className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        reportMode === 'leaderboard_only'
                          ? 'bg-amber-50 border-amber-500 text-amber-950 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>Monthly Leaderboard Summary Only</span>
                        {reportMode === 'leaderboard_only' && (
                          <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                      </div>
                    </button>
                  </div>
                </div>

                {reportMode !== 'leaderboard_only' && (
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1 flex items-center gap-1">
                          <Filter className="w-3 h-3 text-slate-500" />
                          <span>Date Range</span>
                        </label>
                        <select
                          value={ledgerTimeframe}
                          onChange={(e) =>
                            setLedgerTimeframe(e.target.value as PdfLedgerTimeframe)
                          }
                          className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-medium focus:outline-none focus:border-slate-900 cursor-pointer"
                        >
                          <option value="all_time">All Time (Every Entry in App)</option>
                          <option value="ytd">Year-To-Date ({yearStr})</option>
                          <option value="month">Selected Month ({monthLabel})</option>
                          <option value="day">Selected Date ({selectedDateIso})</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Approval Status Filter
                        </label>
                        <select
                          value={ledgerStatusFilter}
                          onChange={(e) =>
                            setLedgerStatusFilter(e.target.value as PdfLedgerStatusFilter)
                          }
                          className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-medium focus:outline-none focus:border-slate-900 cursor-pointer"
                        >
                          <option value="all">All Entries (Approved + Pending + Rejected)</option>
                          <option value="approved">Approved Only</option>
                          <option value="pending">Pending Approval Only</option>
                          <option value="rejected">Rejected Only</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-800 mb-1 flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-500" />
                        <span>Staff Member Filter</span>
                      </label>
                      <select
                        value={ledgerStaffFilter}
                        onChange={(e) => setLedgerStaffFilter(e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-900 font-medium focus:outline-none focus:border-slate-900 cursor-pointer"
                      >
                        <option value="ALL">All Front Desk Staff ({staffRecords.length})</option>
                        {staffRecords.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.staffName} ({s.staffLoginId}) — {s.entries.length} total entries
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Live Entry Match Preview */}
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold font-mono-tabular text-sm">
                          {previewLedgerRows.length}
                        </span>{' '}
                        <span className="font-medium">
                          reward &amp; reservation records ready to export
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono-tabular">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                          {approvedCount} Appr
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                          {pendingCount} Pend
                        </span>
                        {rejectedCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                            {rejectedCount} Rej
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block font-medium text-slate-800 mb-1">Report Document Title</label>
              <input
                type="text"
                required
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-800 mb-1">Prepared By</label>
              <input
                type="text"
                required
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-800 mb-1">
                Management Review Notes
              </label>
              <textarea
                rows={3}
                value={executiveNotes}
                onChange={(e) => setExecutiveNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-900 leading-relaxed"
              />
            </div>
          </form>
        </div>

        <div className="pt-4 mt-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              setTimeout(() => window.print(), 150);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Leaderboard</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="pdf-export-form"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>
                {isManager && reportMode !== 'leaderboard_only'
                  ? `Download PDF (${previewLedgerRows.length} Entries)`
                  : 'Download PDF Report'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
