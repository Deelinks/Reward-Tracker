import React, { useMemo, useState, useEffect } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  X,
  Crown,
  Medal,
  Flame
} from 'lucide-react';
import {
  getWeekRangeMeta,
  StaffMemberRecord,
  WeekRangeMeta
} from '../data/hotelLoyaltyData';
import { Staff3DAvatar } from './Staff3DAvatar';

interface RankingReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffRecords: StaffMemberRecord[];
  selectedDateIso: string;
  selectedMonthKey: string;
  selectedMonthLabel: string;
  initialTab?: 'daily' | 'weekly' | 'mtd' | 'ytd';
}

export const RankingReportModal: React.FC<RankingReportModalProps> = ({
  isOpen,
  onClose,
  staffRecords,
  selectedDateIso,
  selectedMonthKey,
  selectedMonthLabel,
  initialTab = 'mtd'
}) => {
  const [activeTab, setActiveTab] = useState<'daily' | 'weekly' | 'mtd' | 'ytd'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  const yearStr = selectedMonthKey.split('-')[0] || '2026';
  const currentMonthNum = parseInt(selectedMonthKey.split('-')[1] || '11', 10);
  const currentDayNum = Math.max(1, parseInt(selectedDateIso.split('-')[2] || '1', 10));

  const weekRange: WeekRangeMeta = useMemo(() => {
    return getWeekRangeMeta(selectedDateIso);
  }, [selectedDateIso]);

  // 1. Daily Ranking
  const dailyRanking = useMemo(() => {
    return staffRecords
      .map((staff) => {
        const approvedToday = staff.entries.filter(
          (e) => e.dateIso === selectedDateIso && e.status === 'approved'
        );
        const pendingToday = staff.entries.filter(
          (e) => e.dateIso === selectedDateIso && e.status === 'pending'
        );
        const goal = staff.dailyGoal || 2;
        const attainmentPct = Math.round((approvedToday.length / goal) * 100);

        return {
          ...staff,
          dayApprovedCount: approvedToday.length,
          dayPendingCount: pendingToday.length,
          dailyGoal: goal,
          attainmentPct,
          lastEntryTime: approvedToday[approvedToday.length - 1]?.timestamp || '—'
        };
      })
      .sort((a, b) => {
        if (b.dayApprovedCount !== a.dayApprovedCount) {
          return b.dayApprovedCount - a.dayApprovedCount;
        }
        return b.attainmentPct - a.attainmentPct;
      });
  }, [staffRecords, selectedDateIso]);

  // 2. Weekly Ranking
  const weeklyRanking = useMemo(() => {
    return staffRecords
      .map((staff) => {
        const approvedInWeek = staff.entries.filter(
          (e) => weekRange.days.includes(e.dateIso) && e.status === 'approved'
        );
        const pendingInWeek = staff.entries.filter(
          (e) => weekRange.days.includes(e.dateIso) && e.status === 'pending'
        );

        const dayCounts: Record<string, number> = {};
        weekRange.days.forEach((dayIso) => {
          dayCounts[dayIso] = staff.entries.filter(
            (e) => e.dateIso === dayIso && e.status === 'approved'
          ).length;
        });

        const weeklyTarget = Math.max(
          1,
          Math.round(staff.monthlyGoal / 4) || (staff.dailyGoal || 2) * 6
        );
        const attainmentPct = Math.round((approvedInWeek.length / weeklyTarget) * 100);

        return {
          ...staff,
          weekApprovedCount: approvedInWeek.length,
          weekPendingCount: pendingInWeek.length,
          weeklyTarget,
          attainmentPct,
          dayCounts
        };
      })
      .sort((a, b) => {
        if (b.weekApprovedCount !== a.weekApprovedCount) {
          return b.weekApprovedCount - a.weekApprovedCount;
        }
        return b.attainmentPct - a.attainmentPct;
      });
  }, [staffRecords, weekRange]);

  // 3. MTD (Month-To-Date) Ranking
  const mtdRanking = useMemo(() => {
    return staffRecords
      .map((staff) => {
        const approvedInMonth = staff.entries.filter(
          (e) => e.dateIso.startsWith(selectedMonthKey) && e.status === 'approved'
        );
        const pendingInMonth = staff.entries.filter(
          (e) => e.dateIso.startsWith(selectedMonthKey) && e.status === 'pending'
        );
        const goal = staff.monthlyGoal || 35;
        const attainmentPct = Math.round((approvedInMonth.length / goal) * 100);
        const dailyRunRate = currentDayNum > 0 ? (approvedInMonth.length / currentDayNum).toFixed(1) : '0.0';

        return {
          ...staff,
          monthApprovedCount: approvedInMonth.length,
          monthPendingCount: pendingInMonth.length,
          monthlyGoal: goal,
          attainmentPct,
          dailyRunRate
        };
      })
      .sort((a, b) => {
        if (b.monthApprovedCount !== a.monthApprovedCount) {
          return b.monthApprovedCount - a.monthApprovedCount;
        }
        return b.attainmentPct - a.attainmentPct;
      });
  }, [staffRecords, selectedMonthKey, currentDayNum]);

  // 4. YTD (Year-To-Date) Ranking
  const ytdRanking = useMemo(() => {
    return staffRecords
      .map((staff) => {
        const approvedInYear = staff.entries.filter(
          (e) => e.dateIso.startsWith(yearStr) && e.status === 'approved'
        );
        const pendingInYear = staff.entries.filter(
          (e) => e.dateIso.startsWith(yearStr) && e.status === 'pending'
        );
        const annualGoal = (staff.monthlyGoal || 35) * 12;
        const attainmentPct = Math.round((approvedInYear.length / annualGoal) * 100);
        const elapsedMonths = Math.max(1, currentMonthNum);
        const monthlyRunRate = (approvedInYear.length / elapsedMonths).toFixed(1);

        return {
          ...staff,
          yearApprovedCount: approvedInYear.length,
          yearPendingCount: pendingInYear.length,
          annualGoal,
          attainmentPct,
          monthlyRunRate
        };
      })
      .sort((a, b) => {
        if (b.yearApprovedCount !== a.yearApprovedCount) {
          return b.yearApprovedCount - a.yearApprovedCount;
        }
        return b.attainmentPct - a.attainmentPct;
      });
  }, [staffRecords, yearStr, currentMonthNum]);

  // Aggregates
  const totalDailyApproved = dailyRanking.reduce((sum, s) => sum + s.dayApprovedCount, 0);
  const totalDailyTarget = dailyRanking.reduce((sum, s) => sum + s.dailyGoal, 0);
  const topDailyPerformer = dailyRanking[0];

  const totalWeeklyApproved = weeklyRanking.reduce((sum, s) => sum + s.weekApprovedCount, 0);
  const totalWeeklyTarget = weeklyRanking.reduce((sum, s) => sum + s.weeklyTarget, 0);
  const topWeeklyPerformer = weeklyRanking[0];

  const totalMtdApproved = mtdRanking.reduce((sum, s) => sum + s.monthApprovedCount, 0);
  const totalMtdTarget = mtdRanking.reduce((sum, s) => sum + s.monthlyGoal, 0);
  const topMtdPerformer = mtdRanking[0];

  const totalYtdApproved = ytdRanking.reduce((sum, s) => sum + s.yearApprovedCount, 0);
  const totalYtdTarget = ytdRanking.reduce((sum, s) => sum + s.annualGoal, 0);
  const topYtdPerformer = ytdRanking[0];

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadCsv = () => {
    let headers = '';
    let rows: string[] = [];
    let filename = '';

    if (activeTab === 'daily') {
      headers = 'Rank,Staff Name,Login ID,Role,Today Approved,Daily Goal,Attainment %,Status';
      rows = dailyRanking.map((s, idx) =>
        [
          idx + 1,
          `"${s.staffName}"`,
          `"${s.staffLoginId}"`,
          `"${s.role}"`,
          s.dayApprovedCount,
          s.dailyGoal,
          `${s.attainmentPct}%`,
          s.dayApprovedCount >= s.dailyGoal ? 'Goal Met' : 'In Progress'
        ].join(',')
      );
      filename = `kimono-daily-ranking-${selectedDateIso}.csv`;
    } else if (activeTab === 'weekly') {
      headers = 'Rank,Staff Name,Login ID,Role,Week Total,Weekly Target,Attainment %,Status';
      rows = weeklyRanking.map((s, idx) =>
        [
          idx + 1,
          `"${s.staffName}"`,
          `"${s.staffLoginId}"`,
          `"${s.role}"`,
          s.weekApprovedCount,
          s.weeklyTarget,
          `${s.attainmentPct}%`,
          s.attainmentPct >= 100 ? 'Exceeded' : 'On Track'
        ].join(',')
      );
      filename = `kimono-weekly-ranking-${weekRange.shortLabel}.csv`;
    } else if (activeTab === 'mtd') {
      headers = 'Rank,Staff Name,Login ID,Role,MTD Approved,Monthly Goal,Attainment %,Daily Run-rate';
      rows = mtdRanking.map((s, idx) =>
        [
          idx + 1,
          `"${s.staffName}"`,
          `"${s.staffLoginId}"`,
          `"${s.role}"`,
          s.monthApprovedCount,
          s.monthlyGoal,
          `${s.attainmentPct}%`,
          s.dailyRunRate
        ].join(',')
      );
      filename = `kimono-mtd-ranking-${selectedMonthKey}.csv`;
    } else {
      headers = 'Rank,Staff Name,Login ID,Role,YTD Approved,Annual Target,Attainment %,Monthly Run-rate';
      rows = ytdRanking.map((s, idx) =>
        [
          idx + 1,
          `"${s.staffName}"`,
          `"${s.staffLoginId}"`,
          `"${s.role}"`,
          s.yearApprovedCount,
          s.annualGoal,
          `${s.attainmentPct}%`,
          s.monthlyRunRate
        ].join(',')
      );
      filename = `kimono-ytd-ranking-${yearStr}.csv`;
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Official Staff Ranking &amp; Performance
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Kimono Front Desk Loyalty Program
              </span>
            </div>
            <h2 className="text-2xl font-bold text-slate-950 mt-1 tracking-tight flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-500" />
              <span>Staff Performance &amp; Overall Winners Report</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified Daily, Weekly, Month-to-Date (MTD), and Year-to-Date (YTD) front desk guest reward enrollments.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 4 Tab Switcher: Daily, Weekly, MTD, YTD */}
        <div className="flex flex-wrap items-center gap-2 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`flex-1 min-w-[130px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'daily'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
            <span>Daily ({selectedDateIso.slice(5)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('weekly')}
            className={`flex-1 min-w-[130px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'weekly'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            <span>Weekly ({weekRange.shortLabel})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mtd')}
            className={`flex-1 min-w-[130px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'mtd'
                ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-indigo-200'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span>MTD ({selectedMonthLabel})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ytd')}
            className={`flex-1 min-w-[130px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'ytd'
                ? 'bg-white text-amber-800 shadow-xs ring-1 ring-amber-300'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Medal className="w-3.5 h-3.5 text-amber-600" />
            <span>YTD ({yearStr} Annual)</span>
          </button>
        </div>

        {/* TAB 1: DAILY RANKING REPORT */}
        {activeTab === 'daily' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white p-4 rounded-xl border border-indigo-900 shadow-xs">
                <div className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                  Today&apos;s Verified Rewards
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-amber-400 mt-1">
                  {totalDailyApproved}
                </div>
                <div className="text-[11px] text-slate-300 mt-1">Date: {selectedDateIso}</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Team Daily Goal
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-slate-900 mt-1">
                  {totalDailyTarget}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Pace:{' '}
                  <strong className="text-emerald-700">
                    {Math.round((totalDailyApproved / (totalDailyTarget || 1)) * 100)}%
                  </strong>{' '}
                  attainment
                </div>
              </div>

              <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200 shadow-xs sm:col-span-2 flex items-center gap-4">
                <Staff3DAvatar
                  avatarId={topDailyPerformer?.avatarId}
                  avatarColor={topDailyPerformer?.avatarColor}
                  staffName={topDailyPerformer?.staffName}
                  size="lg"
                  withRing={true}
                  ringTier="gold"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400 text-slate-950">
                      🥇 Daily Champion
                    </span>
                    <span className="text-xs text-amber-800 font-semibold font-mono-tabular">
                      {topDailyPerformer?.dayApprovedCount || 0} approved
                    </span>
                  </div>
                  <div className="text-lg font-bold text-slate-950 mt-0.5">
                    {topDailyPerformer?.staffName || '—'}
                  </div>
                  <div className="text-xs text-slate-600">
                    {topDailyPerformer?.role} · Goal: {topDailyPerformer?.dailyGoal}
                  </div>
                </div>
              </div>
            </div>

            {/* Daily Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Daily Staff Rankings for {selectedDateIso}
                </div>
                <span className="text-xs text-slate-300">
                  All {staffRecords.length} Staff Members Listed
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4 text-center">Rank</th>
                      <th className="py-3 px-3">Avatar &amp; Staff</th>
                      <th className="py-3 px-3">Role &amp; ID</th>
                      <th className="py-3 px-3 text-right">Today Approved</th>
                      <th className="py-3 px-3 text-right">Daily Goal</th>
                      <th className="py-3 px-3 text-right">Attainment %</th>
                      <th className="py-3 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dailyRanking.map((staff, idx) => {
                      const rank = idx + 1;
                      const isTop3 = rank <= 3;
                      const ringTier =
                        rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'none';

                      return (
                        <tr
                          key={staff.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            rank === 1 ? 'bg-amber-50/40 font-medium' : ''
                          }`}
                        >
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                rank === 1
                                  ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300'
                                  : rank === 2
                                  ? 'bg-slate-300 text-slate-900 ring-2 ring-slate-200'
                                  : rank === 3
                                  ? 'bg-orange-300 text-orange-950 ring-2 ring-orange-200'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {rank}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <Staff3DAvatar
                                avatarId={staff.avatarId}
                                avatarColor={staff.avatarColor}
                                staffName={staff.staffName}
                                size="sm"
                                withRing={isTop3}
                                ringTier={ringTier}
                              />
                              <span className="font-bold text-slate-900">{staff.staffName}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-slate-600">{staff.role}</div>
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              {staff.staffLoginId}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span className="text-base font-bold font-mono-tabular text-slate-900">
                              {staff.dayApprovedCount}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-500">
                            {staff.dailyGoal}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-700">
                            {staff.attainmentPct}%
                          </td>
                          <td className="py-3 px-4 text-center">
                            {staff.dayApprovedCount >= staff.dailyGoal ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Goal Met</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                                <span>In Progress</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WEEKLY RANKING REPORT */}
        {activeTab === 'weekly' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white p-4 rounded-xl border border-indigo-900 shadow-xs">
                <div className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                  Weekly Verified Rewards
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-amber-400 mt-1">
                  {totalWeeklyApproved}
                </div>
                <div className="text-[11px] text-slate-300 mt-1 truncate">{weekRange.label}</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Team Weekly Target
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-slate-900 mt-1">
                  {totalWeeklyTarget}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Pace:{' '}
                  <strong className="text-indigo-700">
                    {Math.round((totalWeeklyApproved / (totalWeeklyTarget || 1)) * 100)}%
                  </strong>
                </div>
              </div>

              <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200 shadow-xs sm:col-span-2 flex items-center gap-4">
                <Staff3DAvatar
                  avatarId={topWeeklyPerformer?.avatarId}
                  avatarColor={topWeeklyPerformer?.avatarColor}
                  staffName={topWeeklyPerformer?.staffName}
                  size="lg"
                  withRing={true}
                  ringTier="gold"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400 text-slate-950">
                      🥇 Weekly Champion
                    </span>
                    <span className="text-xs text-amber-800 font-semibold font-mono-tabular">
                      {topWeeklyPerformer?.weekApprovedCount || 0} approved
                    </span>
                  </div>
                  <div className="text-lg font-bold text-slate-950 mt-0.5">
                    {topWeeklyPerformer?.staffName || '—'}
                  </div>
                  <div className="text-xs text-slate-600">
                    {topWeeklyPerformer?.role} · Target: {topWeeklyPerformer?.weeklyTarget}
                  </div>
                </div>
              </div>
            </div>

            {/* Weekly Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Weekly Staff Rankings ({weekRange.label})
                </div>
                <span className="text-xs text-slate-300">
                  7-Day Cumulative Activity
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-3 text-center">Rank</th>
                      <th className="py-3 px-3">Avatar &amp; Staff</th>
                      <th className="py-3 px-3 text-right">Week Total</th>
                      <th className="py-3 px-3 text-right">Target</th>
                      <th className="py-3 px-3 text-right">Attainment %</th>
                      <th className="py-3 px-3 text-center">Pace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {weeklyRanking.map((staff, idx) => {
                      const rank = idx + 1;
                      const isTop3 = rank <= 3;
                      const ringTier =
                        rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'none';

                      return (
                        <tr
                          key={staff.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            rank === 1 ? 'bg-amber-50/30 font-medium' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                rank === 1
                                  ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300'
                                  : rank === 2
                                  ? 'bg-slate-300 text-slate-900 ring-2 ring-slate-200'
                                  : rank === 3
                                  ? 'bg-orange-300 text-orange-950 ring-2 ring-orange-200'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {rank}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <Staff3DAvatar
                                avatarId={staff.avatarId}
                                avatarColor={staff.avatarColor}
                                staffName={staff.staffName}
                                size="sm"
                                withRing={isTop3}
                                ringTier={ringTier}
                              />
                              <div>
                                <span className="font-bold text-slate-900">{staff.staffName}</span>
                                <div className="text-[10px] text-slate-500 font-mono-tabular">
                                  {staff.staffLoginId} · {staff.role}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span className="text-base font-bold font-mono-tabular text-slate-900">
                              {staff.weekApprovedCount}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-500">
                            {staff.weeklyTarget}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-800">
                            {staff.attainmentPct}%
                          </td>
                          <td className="py-3 px-3 text-center">
                            {staff.attainmentPct >= 100 ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Exceeded
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                In Progress
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MTD (MONTH-TO-DATE) OVERALL WINNER & PERFORMANCE */}
        {activeTab === 'mtd' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white p-4 rounded-xl border border-indigo-900 shadow-xs">
                <div className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                  MTD Verified Rewards
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-amber-400 mt-1">
                  {totalMtdApproved}
                </div>
                <div className="text-[11px] text-slate-300 mt-1">Month: {selectedMonthLabel}</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Team Monthly Target
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-slate-900 mt-1">
                  {totalMtdTarget}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Pacing:{' '}
                  <strong className="text-indigo-700">
                    {Math.round((totalMtdApproved / (totalMtdTarget || 1)) * 100)}%
                  </strong>{' '}
                  achieved
                </div>
              </div>

              {/* MTD Champion Podium Card */}
              <div className="bg-gradient-to-br from-amber-50 via-white to-amber-100/60 p-4 rounded-xl border border-amber-300 shadow-xs sm:col-span-2 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <Staff3DAvatar
                    avatarId={topMtdPerformer?.avatarId}
                    avatarColor={topMtdPerformer?.avatarColor}
                    staffName={topMtdPerformer?.staffName}
                    size="lg"
                    withRing={true}
                    ringTier="gold"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-xs flex items-center gap-1">
                        <Crown className="w-3 h-3" />
                        <span>MTD Overall Winner</span>
                      </span>
                      <span className="text-xs text-amber-900 font-black font-mono-tabular">
                        {topMtdPerformer?.monthApprovedCount || 0} rewards
                      </span>
                    </div>
                    <div className="text-xl font-black text-slate-950 mt-1">
                      {topMtdPerformer?.staffName || '—'}
                    </div>
                    <div className="text-xs text-slate-600 font-medium">
                      {topMtdPerformer?.role} · Goal: {topMtdPerformer?.monthlyGoal} ({topMtdPerformer?.attainmentPct}%)
                    </div>
                  </div>
                </div>

                {/* 2nd & 3rd place mini podium */}
                <div className="hidden md:flex flex-col gap-1.5 border-l border-amber-200/80 pl-4 text-xs font-mono-tabular">
                  {mtdRanking[1] && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <span>🥈</span>
                      <span className="font-bold">{mtdRanking[1].staffName}</span>
                      <span className="text-amber-800 font-bold">({mtdRanking[1].monthApprovedCount})</span>
                    </div>
                  )}
                  {mtdRanking[2] && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <span>🥉</span>
                      <span className="font-bold">{mtdRanking[2].staffName}</span>
                      <span className="text-amber-800 font-bold">({mtdRanking[2].monthApprovedCount})</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* MTD Full Ranking Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                  <Crown className="w-4 h-4" />
                  <span>Month-to-Date (MTD) Overall Rankings for {selectedMonthLabel}</span>
                </div>
                <span className="text-xs text-slate-300 font-mono-tabular">
                  Team Total: {totalMtdApproved} / {totalMtdTarget} ({Math.round((totalMtdApproved / (totalMtdTarget || 1)) * 100)}%)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4 text-center">Rank</th>
                      <th className="py-3 px-3">Avatar &amp; Staff</th>
                      <th className="py-3 px-3">Role &amp; ID</th>
                      <th className="py-3 px-3 text-right">MTD Approved</th>
                      <th className="py-3 px-3 text-right">Monthly Goal</th>
                      <th className="py-3 px-3 text-right">Attainment %</th>
                      <th className="py-3 px-3 text-right">Daily Run-Rate</th>
                      <th className="py-3 px-4 text-center">Pacing Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mtdRanking.map((staff, idx) => {
                      const rank = idx + 1;
                      const isTop3 = rank <= 3;
                      const ringTier =
                        rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'none';

                      return (
                        <tr
                          key={staff.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            rank === 1 ? 'bg-amber-50/50 font-medium' : ''
                          }`}
                        >
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                rank === 1
                                  ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300 font-black'
                                  : rank === 2
                                  ? 'bg-slate-300 text-slate-900 ring-2 ring-slate-200 font-black'
                                  : rank === 3
                                  ? 'bg-orange-300 text-orange-950 ring-2 ring-orange-200 font-black'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <Staff3DAvatar
                                avatarId={staff.avatarId}
                                avatarColor={staff.avatarColor}
                                staffName={staff.staffName}
                                size="sm"
                                withRing={isTop3}
                                ringTier={ringTier}
                              />
                              <div>
                                <span className="font-bold text-slate-900">{staff.staffName}</span>
                                {rank === 1 && (
                                  <span className="ml-1.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-extrabold text-[9px] uppercase border border-amber-300">
                                    MTD Winner
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-slate-600">{staff.role}</div>
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              {staff.staffLoginId}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span className="text-base font-bold font-mono-tabular text-slate-900">
                              {staff.monthApprovedCount}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-500">
                            {staff.monthlyGoal}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 bg-slate-100 rounded-full h-2 overflow-hidden shadow-inner">
                                <div
                                  className={`h-full rounded-full ${
                                    staff.attainmentPct >= 100
                                      ? 'bg-emerald-500'
                                      : staff.attainmentPct >= 60
                                      ? 'bg-indigo-600'
                                      : 'bg-amber-500'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, staff.attainmentPct)}%`
                                  }}
                                />
                              </div>
                              <span className="font-mono-tabular font-bold text-slate-800">
                                {staff.attainmentPct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-indigo-700">
                            {staff.dailyRunRate} / day
                          </td>
                          <td className="py-3 px-4 text-center">
                            {staff.attainmentPct >= 100 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Goal Achieved</span>
                              </span>
                            ) : staff.attainmentPct >= 60 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                                <TrendingUp className="w-3 h-3 text-indigo-600" />
                                <span>On Track</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>In Progress</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: YTD (YEAR-TO-DATE) OVERALL WINNER & PERFORMANCE */}
        {activeTab === 'ytd' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white p-4 rounded-xl border border-indigo-900 shadow-xs">
                <div className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                  YTD Annual Verified
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-amber-400 mt-1">
                  {totalYtdApproved}
                </div>
                <div className="text-[11px] text-slate-300 mt-1">Calendar Year: {yearStr}</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Team Annual Target
                </div>
                <div className="text-3xl font-extrabold font-mono-tabular text-slate-900 mt-1">
                  {totalYtdTarget}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Pacing:{' '}
                  <strong className="text-amber-700">
                    {Math.round((totalYtdApproved / (totalYtdTarget || 1)) * 100)}%
                  </strong>{' '}
                  achieved
                </div>
              </div>

              {/* YTD Grand Champion Podium Card */}
              <div className="bg-gradient-to-br from-amber-50 via-white to-yellow-100/70 p-4 rounded-xl border border-amber-300 shadow-xs sm:col-span-2 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <Staff3DAvatar
                    avatarId={topYtdPerformer?.avatarId}
                    avatarColor={topYtdPerformer?.avatarColor}
                    staffName={topYtdPerformer?.staffName}
                    size="lg"
                    withRing={true}
                    ringTier="gold"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-xs flex items-center gap-1">
                        <Trophy className="w-3 h-3" />
                        <span>YTD Grand Champion</span>
                      </span>
                      <span className="text-xs text-amber-900 font-black font-mono-tabular">
                        {topYtdPerformer?.yearApprovedCount || 0} rewards YTD
                      </span>
                    </div>
                    <div className="text-xl font-black text-slate-950 mt-1">
                      {topYtdPerformer?.staffName || '—'}
                    </div>
                    <div className="text-xs text-slate-600 font-medium">
                      {topYtdPerformer?.role} · Annual Target: {topYtdPerformer?.annualGoal} ({topYtdPerformer?.attainmentPct}%)
                    </div>
                  </div>
                </div>

                {/* 2nd & 3rd place mini podium */}
                <div className="hidden md:flex flex-col gap-1.5 border-l border-amber-200/80 pl-4 text-xs font-mono-tabular">
                  {ytdRanking[1] && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <span>🥈</span>
                      <span className="font-bold">{ytdRanking[1].staffName}</span>
                      <span className="text-amber-800 font-bold">({ytdRanking[1].yearApprovedCount})</span>
                    </div>
                  )}
                  {ytdRanking[2] && (
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <span>🥉</span>
                      <span className="font-bold">{ytdRanking[2].staffName}</span>
                      <span className="text-amber-800 font-bold">({ytdRanking[2].yearApprovedCount})</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* YTD Full Ranking Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                  <Trophy className="w-4 h-4" />
                  <span>Year-to-Date (YTD) Cumulative Rankings for Year {yearStr}</span>
                </div>
                <span className="text-xs text-slate-300 font-mono-tabular">
                  Team YTD Total: {totalYtdApproved} / {totalYtdTarget} ({Math.round((totalYtdApproved / (totalYtdTarget || 1)) * 100)}%)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4 text-center">Rank</th>
                      <th className="py-3 px-3">Avatar &amp; Staff</th>
                      <th className="py-3 px-3">Role &amp; ID</th>
                      <th className="py-3 px-3 text-right">YTD Total</th>
                      <th className="py-3 px-3 text-right">Annual Target</th>
                      <th className="py-3 px-3 text-right">Attainment %</th>
                      <th className="py-3 px-3 text-right">Monthly Velocity</th>
                      <th className="py-3 px-4 text-center">Annual Pace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ytdRanking.map((staff, idx) => {
                      const rank = idx + 1;
                      const isTop3 = rank <= 3;
                      const ringTier =
                        rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'none';

                      return (
                        <tr
                          key={staff.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            rank === 1 ? 'bg-amber-50/50 font-medium' : ''
                          }`}
                        >
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                rank === 1
                                  ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300 font-black'
                                  : rank === 2
                                  ? 'bg-slate-300 text-slate-900 ring-2 ring-slate-200 font-black'
                                  : rank === 3
                                  ? 'bg-orange-300 text-orange-950 ring-2 ring-orange-200 font-black'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <Staff3DAvatar
                                avatarId={staff.avatarId}
                                avatarColor={staff.avatarColor}
                                staffName={staff.staffName}
                                size="sm"
                                withRing={isTop3}
                                ringTier={ringTier}
                              />
                              <div>
                                <span className="font-bold text-slate-900">{staff.staffName}</span>
                                {rank === 1 && (
                                  <span className="ml-1.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-extrabold text-[9px] uppercase border border-amber-300">
                                    Grand Champion
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-slate-600">{staff.role}</div>
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              {staff.staffLoginId}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span className="text-base font-bold font-mono-tabular text-slate-900">
                              {staff.yearApprovedCount}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-slate-500">
                            {staff.annualGoal}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 bg-slate-100 rounded-full h-2 overflow-hidden shadow-inner">
                                <div
                                  className={`h-full rounded-full ${
                                    staff.attainmentPct >= 100
                                      ? 'bg-emerald-500'
                                      : staff.attainmentPct >= 50
                                      ? 'bg-amber-500'
                                      : 'bg-indigo-600'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, staff.attainmentPct)}%`
                                  }}
                                />
                              </div>
                              <span className="font-mono-tabular font-bold text-slate-800">
                                {staff.attainmentPct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-amber-800">
                            {staff.monthlyRunRate} / mo
                          </td>
                          <td className="py-3 px-4 text-center">
                            {staff.attainmentPct >= 100 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Target Exceeded</span>
                              </span>
                            ) : staff.attainmentPct >= 50 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <TrendingUp className="w-3 h-3 text-amber-600" />
                                <span>High Pace</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                <span>In Progress</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 text-xs text-slate-500">
          <span>
            Report Reference: <strong>{selectedMonthLabel}</strong> · Year <strong>{yearStr}</strong> · Kimono Loyalty System
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Export This View (CSV)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              Close Report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
