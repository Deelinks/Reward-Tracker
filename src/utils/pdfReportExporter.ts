import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ApprovalStatus, StaffMemberRecord } from '../data/hotelLoyaltyData';

export type PdfReportMode = 'leaderboard_and_ledger' | 'ledger_only' | 'leaderboard_only';
export type PdfLedgerTimeframe = 'all_time' | 'ytd' | 'month' | 'day';
export type PdfLedgerStatusFilter = 'all' | 'approved' | 'pending' | 'rejected';

export interface PdfExportOptions {
  reportTitle: string;
  monthKey: string;
  monthLabel: string;
  selectedDateIso: string;
  preparedBy: string;
  executiveNotes: string;
  staffRecords: StaffMemberRecord[];
  includeStaffIds?: boolean;
  viewerRole?: 'staff' | 'manager';
  currentStaffId?: string;
  reportMode?: PdfReportMode;
  ledgerTimeframe?: PdfLedgerTimeframe;
  ledgerStatusFilter?: PdfLedgerStatusFilter;
  ledgerStaffFilter?: string; // 'ALL' or staff.id
}

export interface AdminLedgerRow {
  entryId: string;
  dateIso: string;
  timestamp: string;
  staffId: string;
  staffName: string;
  staffLoginId: string;
  staffRole: string;
  reservationNumber: string;
  rewardsNumber: string;
  status: ApprovalStatus;
  reviewedBy: string;
}

export function collectAdminLedgerEntries(
  staffRecords: StaffMemberRecord[],
  options: {
    monthKey: string;
    selectedDateIso: string;
    ledgerTimeframe?: PdfLedgerTimeframe;
    ledgerStatusFilter?: PdfLedgerStatusFilter;
    ledgerStaffFilter?: string;
  }
): AdminLedgerRow[] {
  const timeframe = options.ledgerTimeframe || 'all_time';
  const statusFilter = options.ledgerStatusFilter || 'all';
  const staffFilter = options.ledgerStaffFilter || 'ALL';
  const yearPrefix = options.selectedDateIso.slice(0, 4);

  const rows: AdminLedgerRow[] = [];

  for (const staff of staffRecords) {
    if (staffFilter !== 'ALL' && staff.id !== staffFilter) continue;

    for (const entry of staff.entries) {
      if (timeframe === 'day' && entry.dateIso !== options.selectedDateIso) continue;
      if (timeframe === 'month' && !entry.dateIso.startsWith(options.monthKey)) continue;
      if (timeframe === 'ytd' && !entry.dateIso.startsWith(yearPrefix)) continue;

      if (statusFilter !== 'all' && entry.status !== statusFilter) continue;

      rows.push({
        entryId: entry.entryId,
        dateIso: entry.dateIso,
        timestamp: entry.timestamp || '—',
        staffId: staff.id,
        staffName: staff.staffName,
        staffLoginId: staff.staffLoginId,
        staffRole: staff.role,
        reservationNumber: entry.reservationNumber,
        rewardsNumber: entry.rewardsNumber,
        status: entry.status,
        reviewedBy: entry.reviewedBy || (entry.status === 'pending' ? 'Awaiting Review' : 'Manager')
      });
    }
  }

  // Sort newest date and time first; break ties by staff name then entryId
  rows.sort((a, b) => {
    if (b.dateIso !== a.dateIso) return b.dateIso.localeCompare(a.dateIso);
    if (b.timestamp !== a.timestamp) return b.timestamp.localeCompare(a.timestamp);
    return a.staffName.localeCompare(b.staffName);
  });

  return rows;
}

function getTimeframeLabel(
  timeframe: PdfLedgerTimeframe,
  monthLabel: string,
  selectedDateIso: string
): string {
  const yearStr = selectedDateIso.slice(0, 4);
  switch (timeframe) {
    case 'all_time':
      return 'All Time (Every Entry Recorded)';
    case 'ytd':
      return `Year-To-Date (${yearStr})`;
    case 'month':
      return `Selected Month (${monthLabel})`;
    case 'day':
      return `Selected Date (${selectedDateIso})`;
  }
}

function getStatusFilterLabel(statusFilter: PdfLedgerStatusFilter): string {
  switch (statusFilter) {
    case 'all':
      return 'All Statuses (Approved, Pending & Rejected)';
    case 'approved':
      return 'Approved Entries Only';
    case 'pending':
      return 'Pending Approval Only';
    case 'rejected':
      return 'Rejected Entries Only';
  }
}

export function generateManagementPdfReport(options: PdfExportOptions): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4'
  });

  const isManager = options.viewerRole === 'manager';
  const effectiveMode: PdfReportMode = isManager
    ? options.reportMode || 'leaderboard_and_ledger'
    : 'leaderboard_only';
  const ledgerTimeframe: PdfLedgerTimeframe = options.ledgerTimeframe || 'all_time';
  const ledgerStatusFilter: PdfLedgerStatusFilter = options.ledgerStatusFilter || 'all';
  const ledgerStaffFilter: string = options.ledgerStaffFilter || 'ALL';

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const currentYearStr = options.selectedDateIso.slice(0, 4);

  // Collect ledger rows if manager report includes the detailed ledger
  const ledgerRows =
    effectiveMode !== 'leaderboard_only'
      ? collectAdminLedgerEntries(options.staffRecords, {
          monthKey: options.monthKey,
          selectedDateIso: options.selectedDateIso,
          ledgerTimeframe,
          ledgerStatusFilter,
          ledgerStaffFilter
        })
      : [];

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 82, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const defaultTitle =
    effectiveMode === 'ledger_only'
      ? 'Master Rewards & Reservations Audit Report (All Staff Entries)'
      : effectiveMode === 'leaderboard_and_ledger'
      ? `Front Desk Rewards Leaderboard & Full Entries Audit (${options.monthLabel})`
      : `Approved Staff Rewards Leaderboard & Monthly Report (${options.monthLabel})`;
  doc.text(options.reportTitle.trim() || defaultTitle, 40, 35);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const timestampStr = new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
  const headerMetaLine =
    effectiveMode === 'ledger_only'
      ? `Scope: ${getTimeframeLabel(ledgerTimeframe, options.monthLabel, options.selectedDateIso)}   |   Total Entries: ${ledgerRows.length}   |   Prepared by: ${options.preparedBy}   |   Generated: ${timestampStr}`
      : `Month: ${options.monthLabel}   |   Target Day: ${options.selectedDateIso}   |   Prepared by: ${options.preparedBy}   |   Generated: ${timestampStr}`;
  doc.text(headerMetaLine, 40, 57);

  let cursorY = 104;

  // SECTION 1: LEADERBOARD SUMMARY (if leaderboard_and_ledger or leaderboard_only)
  if (effectiveMode === 'leaderboard_and_ledger' || effectiveMode === 'leaderboard_only') {
    const rankedStaff = [...options.staffRecords]
      .map((staff) => {
        const approvedMonthEntries = staff.entries.filter(
          (e) => e.dateIso.startsWith(options.monthKey) && e.status === 'approved'
        );
        const approvedYearEntries = staff.entries.filter(
          (e) => e.dateIso.startsWith(currentYearStr) && e.status === 'approved'
        );
        const pendingMonthEntries = staff.entries.filter(
          (e) => e.dateIso.startsWith(options.monthKey) && e.status === 'pending'
        );
        const approvedDayEntries = staff.entries.filter(
          (e) => e.dateIso === options.selectedDateIso && e.status === 'approved'
        );

        return {
          ...staff,
          monthCount: approvedMonthEntries.length,
          yearCount: approvedYearEntries.length,
          pendingCount: pendingMonthEntries.length,
          dayCount: approvedDayEntries.length,
          approvedMonthEntries
        };
      })
      .sort((a, b) =>
        b.monthCount !== a.monthCount ? b.monthCount - a.monthCount : b.dayCount - a.dayCount
      );

    const totalMonthRewards = rankedStaff.reduce((acc, s) => acc + s.monthCount, 0);
    const totalYearRewards = rankedStaff.reduce((acc, s) => acc + s.yearCount, 0);
    const totalDayRewards = rankedStaff.reduce((acc, s) => acc + s.dayCount, 0);
    const totalPendingRewards = rankedStaff.reduce((acc, s) => acc + s.pendingCount, 0);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(
      `1. Official Manager-Approved Staff Leaderboard (${options.monthLabel})`,
      40,
      cursorY
    );
    cursorY += 12;

    autoTable(doc, {
      startY: cursorY,
      head: [
        [
          'Rank',
          'Staff ID',
          'Staff Name',
          `Approved (${options.selectedDateIso})`,
          `${options.monthLabel} MTD`,
          `${currentYearStr} YTD`,
          'Pending',
          'Monthly Goal',
          'Latest Approved 16-Digit Rewards Numbers'
        ]
      ],
      body: rankedStaff.map((s, idx) => {
        const isOwner = options.viewerRole === 'staff' && options.currentStaffId === s.id;
        const canViewNumbers = isManager || isOwner;

        const numbersSummary = canViewNumbers
          ? s.approvedMonthEntries
              .slice(0, 2)
              .map((e) => `${e.rewardsNumber} (${e.reservationNumber})`)
              .join(', ') || 'None'
          : 'Private (Assigned Staff Only)';

        return [
          `#${idx + 1}`,
          options.includeStaffIds ? s.staffLoginId : 'Protected',
          s.staffName,
          s.dayCount.toString(),
          s.monthCount.toString(),
          s.yearCount.toString(),
          s.pendingCount.toString(),
          s.monthlyGoal.toString(),
          numbersSummary
        ];
      }),
      foot: [
        [
          'TOTAL',
          '-',
          `${rankedStaff.length} Staff Members`,
          totalDayRewards.toString(),
          totalMonthRewards.toString(),
          totalYearRewards.toString(),
          totalPendingRewards.toString(),
          '-',
          'Manager Verified & Audited'
        ]
      ],
      theme: 'striped',
      headStyles: {
        fillColor: [180, 83, 9],
        textColor: [255, 255, 255],
        fontSize: 8
      },
      footStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 7.8,
        textColor: [30, 41, 59]
      },
      margin: { left: 40, right: 40 }
    });

    // @ts-expect-error jspdf-autotable attaches lastAutoTable
    cursorY = doc.lastAutoTable.finalY + 22;
  }

  // SECTION 2: ADMIN FULL REWARDS & RESERVATIONS LEDGER (Manager Only)
  if (
    isManager &&
    (effectiveMode === 'leaderboard_and_ledger' || effectiveMode === 'ledger_only')
  ) {
    if (effectiveMode === 'leaderboard_and_ledger') {
      doc.addPage();
      cursorY = 44;
    }

    const approvedCount = ledgerRows.filter((r) => r.status === 'approved').length;
    const pendingCount = ledgerRows.filter((r) => r.status === 'pending').length;
    const rejectedCount = ledgerRows.filter((r) => r.status === 'rejected').length;

    const selectedStaffObj =
      ledgerStaffFilter !== 'ALL'
        ? options.staffRecords.find((s) => s.id === ledgerStaffFilter)
        : null;
    const staffScopeText = selectedStaffObj
      ? `${selectedStaffObj.staffName} (${selectedStaffObj.staffLoginId})`
      : `All Staff (${options.staffRecords.length})`;

    const sectionPrefix = effectiveMode === 'leaderboard_and_ledger' ? '2. ' : '1. ';
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(
      `${sectionPrefix}Complete Rewards & Reservations Audit Ledger (All Entered Records)`,
      40,
      cursorY
    );
    cursorY += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Timeframe: ${getTimeframeLabel(ledgerTimeframe, options.monthLabel, options.selectedDateIso)}   |   Filter: ${getStatusFilterLabel(ledgerStatusFilter)}   |   Staff: ${staffScopeText}`,
      40,
      cursorY
    );
    cursorY += 13;

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Matched Entries: ${ledgerRows.length}   (Approved: ${approvedCount}  ·  Pending: ${pendingCount}  ·  Rejected: ${rejectedCount})`,
      40,
      cursorY
    );
    cursorY += 12;

    const ledgerBody =
      ledgerRows.length > 0
        ? ledgerRows.map((row, idx) => [
            (idx + 1).toString(),
            row.dateIso,
            row.timestamp,
            row.staffName,
            row.staffLoginId,
            row.reservationNumber,
            row.rewardsNumber,
            row.status.toUpperCase(),
            row.reviewedBy
          ])
        : [['—', '—', '—', 'No matching reward entries found for selected filters.', '—', '—', '—', '—', '—']];

    autoTable(doc, {
      startY: cursorY,
      head: [
        [
          '#',
          'Entry Date',
          'Time',
          'Staff Entered By',
          'Staff ID',
          'Reservation No.',
          '16-Digit Rewards No.',
          'Status',
          'Reviewed By'
        ]
      ],
      body: ledgerBody,
      foot: [
        [
          'TOTAL',
          `${ledgerRows.length} Entries`,
          '',
          staffScopeText,
          '',
          'All Reservation Nos.',
          'All Rewards Nos.',
          `${approvedCount} Appr / ${pendingCount} Pend`,
          'Admin Audit Log'
        ]
      ],
      theme: 'striped',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold'
      },
      footStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 7.8,
        textColor: [30, 41, 59],
        cellPadding: 4.5
      },
      columnStyles: {
        0: { cellWidth: 28, halign: 'center' },
        1: { cellWidth: 64 },
        2: { cellWidth: 52 },
        3: { cellWidth: 96, fontStyle: 'bold' },
        4: { cellWidth: 64 },
        5: { cellWidth: 88, fontStyle: 'bold' },
        6: { cellWidth: 118, fontStyle: 'bold' },
        7: { cellWidth: 64, halign: 'center', fontStyle: 'bold' },
        8: { cellWidth: 'auto' }
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 7) {
          const val = String(data.cell.raw || '').toLowerCase();
          if (val === 'approved') {
            data.cell.styles.textColor = [4, 120, 87];
          } else if (val === 'pending') {
            data.cell.styles.textColor = [180, 83, 9];
          } else if (val === 'rejected') {
            data.cell.styles.textColor = [190, 18, 60];
          }
        }
      },
      margin: { left: 40, right: 40, bottom: 38 }
    });

    // @ts-expect-error jspdf-autotable attaches lastAutoTable
    cursorY = doc.lastAutoTable.finalY + 20;
  }

  // Executive / Management Audit Notes
  if (options.executiveNotes.trim()) {
    if (cursorY > pageHeight - 70) {
      doc.addPage();
      cursorY = 44;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Manager Audit Notes:', 40, cursorY);
    cursorY += 13;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const splitNotes = doc.splitTextToSize(options.executiveNotes.trim(), pageWidth - 80);
    doc.text(splitNotes, 40, cursorY);
  }

  // Add page numbers & footer across every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Kimono Front Desk Rewards System   ·   Page ${p} of ${totalPages}`,
      40,
      pageHeight - 18
    );
    if (isManager) {
      doc.text(
        'Confidential Management Audit Report',
        pageWidth - 40,
        pageHeight - 18,
        { align: 'right' }
      );
    }
  }

  const filename =
    isManager && effectiveMode !== 'leaderboard_only'
      ? `kimono-admin-rewards-reservations-audit-${ledgerTimeframe}-${options.selectedDateIso}.pdf`
      : `approved-staff-rewards-leaderboard-${options.monthKey}.pdf`;

  doc.save(filename);
  return filename;
}
