import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getSystemDateIso,
  getWeekRangeMeta,
  StaffMemberRecord
} from '../data/hotelLoyaltyData';
import { FirestoreActiveSessionDoc, hashManagerPassword } from '../services/firebaseClient';
import { Staff3DAvatar, AvatarSelectionModal } from './Staff3DAvatar';
import { RankingReportModal } from './RankingReportModal';
import {
  ArrowRightLeft,
  ArrowUpDown,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  FileDown,
  FileSpreadsheet,
  FileText,
  Hash,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  X
} from 'lucide-react';

export type AuthenticatedSession =
  | { role: 'staff'; staffId: string; staffName: string; staffLoginId: string }
  | { role: 'manager'; email: string };

interface EnrollerLeaderboardProps {
  staffRecords: StaffMemberRecord[];
  session: AuthenticatedSession;
  onLogout: () => void;
  selectedMonthKey: string;
  selectedMonthLabel: string;
  daysInMonth: number;
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onSubmitStaffRewardNumber: (
    staffId: string,
    reservationNumber: string,
    rewardsNumber: string,
    dateIso: string
  ) => void;
  onEditStaffRewardNumber: (
    entryId: string,
    newReservationNumber: string,
    newRewardsNumber: string,
    newDateIso?: string
  ) => Promise<{ success: boolean; error?: string }>;
  onDeleteStaffRewardNumber: (
    entryId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onReassignRewardStaff: (
    entryId: string,
    newStaffId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onManagerDecision: (
    staffId: string,
    entryId: string,
    decision: 'approved' | 'rejected'
  ) => void;
  onManagerApproveAll: () => void;
  onCreateStaffMember: (
    staffName: string,
    staffLoginId: string,
    role: string,
    monthlyGoal: number
  ) => void;
  onUpdateStaffLoginId: (staffId: string, newLoginId: string) => void;
  onUpdateStaffRole: (staffId: string, newRole: string) => void;
  onUpdateStaffMonthlyGoal: (staffId: string, newMonthlyGoal: number) => void;
  onUpdateAllStaffMonthlyGoals: (newMonthlyGoal: number) => void;
  managerPasswordHash: string;
  onChangeManagerPassword: (newPassword: string) => void;
  onClearAllEntries: () => void;
  activeSessions: FirestoreActiveSessionDoc[];
  currentWorkstationSessionId: string;
  onForceSignOutSession: (targetSession: FirestoreActiveSessionDoc) => void;
  onUpdateStaffAvatar: (
    staffId: string,
    avatarId: string,
    avatarColor?: string
  ) => Promise<{ success: boolean; error?: string }>;
  onOpenAdminPdfAudit?: () => void;
}

type SortMode = 'monthTotal' | 'dayTotal' | 'pendingCount';

export const EnrollerLeaderboard: React.FC<EnrollerLeaderboardProps> = ({
  staffRecords,
  session,
  onLogout,
  selectedMonthKey,
  selectedMonthLabel,
  daysInMonth,
  selectedDateIso,
  onSelectDateIso,
  searchQuery,
  onSearchQueryChange,
  onSubmitStaffRewardNumber,
  onEditStaffRewardNumber,
  onDeleteStaffRewardNumber,
  onReassignRewardStaff,
  onManagerDecision,
  onManagerApproveAll,
  onCreateStaffMember,
  onUpdateStaffLoginId,
  onUpdateStaffRole,
  onUpdateStaffMonthlyGoal,
  onUpdateAllStaffMonthlyGoals,
  managerPasswordHash,
  onChangeManagerPassword,
  onClearAllEntries,
  activeSessions,
  currentWorkstationSessionId,
  onForceSignOutSession,
  onUpdateStaffAvatar,
  onOpenAdminPdfAudit
}) => {
  // Manager Console Active Tab ('approvals' | 'recordReward' | 'manageStaff' | 'signedInUsers' | 'security')
  const [managerTab, setManagerTab] = useState<
    'approvals' | 'recordReward' | 'manageStaff' | 'signedInUsers' | 'security'
  >('approvals');

  // Create Staff & Goal Management State
  const [newStaffName, setNewStaffName] = useState<string>('');
  const [newStaffLoginId, setNewStaffLoginId] = useState<string>('');
  const [newStaffRole, setNewStaffRole] = useState<string>('Front Desk Associate');
  const [newStaffGoal, setNewStaffGoal] = useState<number>(35);
  const [staffManageError, setStaffManageError] = useState<string | null>(null);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editingLoginIdValue, setEditingLoginIdValue] = useState<string>('');
  const [editingRoleStaffId, setEditingRoleStaffId] = useState<string | null>(null);
  const [editingRoleValue, setEditingRoleValue] = useState<string>('');
  const [editingGoalStaffId, setEditingGoalStaffId] = useState<string | null>(null);
  const [editingGoalValue, setEditingGoalValue] = useState<number>(40);
  const [bulkMonthlyGoalInput, setBulkMonthlyGoalInput] = useState<number>(45);

  // Manager Password Change State
  const [currentPasswordInput, setCurrentPasswordInput] = useState<string>('');
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  // Staff Self-Service Change Unique ID State (must use AUR- prefix)
  const [isStaffChangingOwnId, setIsStaffChangingOwnId] = useState<boolean>(false);
  const [staffCustomSuffixInput, setStaffCustomSuffixInput] = useState<string>('');
  const [staffOwnIdError, setStaffOwnIdError] = useState<string | null>(null);

  // Staff Rewards Number Entry State (Reservation Number + 16-digit Rewards Number)
  const [reservationNumberInput, setReservationNumberInput] = useState<string>('');
  const [rewardsNumberInput, setRewardsNumberInput] = useState<string>('');
  const [selectedEnrollerStaffId, setSelectedEnrollerStaffId] = useState<string>(
    session.role === 'staff' ? session.staffId : staffRecords[0]?.id || ''
  );
  const [formError, setFormError] = useState<string | null>(null);

  // Reassign / Transfer Reward Entry State (Allowed for both pending & approved entries)
  const [reassigningEntry, setReassigningEntry] = useState<{
    staffId: string;
    staffName: string;
    staffLoginId: string;
    entryId: string;
    reservationNumber: string;
    rewardsNumber: string;
    dateIso: string;
    timestamp: string;
    status: string;
  } | null>(null);
  const [targetReassignStaffId, setTargetReassignStaffId] = useState<string>('');
  const [reassignModalError, setReassignModalError] = useState<string | null>(null);
  const [isSubmittingReassign, setIsSubmittingReassign] = useState<boolean>(false);

  // Leaderboard Ranking Timeframe ('daily' | 'weekly' | 'monthly' | 'ytd')
  const [rankingTimeframe, setRankingTimeframe] = useState<
    'daily' | 'weekly' | 'monthly' | 'ytd'
  >('monthly');

  // Daily, Weekly, MTD & YTD Ranking Report Modal State
  const [isRankingReportOpen, setIsRankingReportOpen] = useState<boolean>(false);
  const [reportModalTab, setReportModalTab] = useState<'daily' | 'weekly' | 'mtd' | 'ytd'>('mtd');

  // Avatar Selection Modal State
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState<boolean>(false);
  const [avatarModalStaff, setAvatarModalStaff] = useState<StaffMemberRecord | null>(null);

  const handleOpenAvatarModal = (staff: StaffMemberRecord) => {
    setAvatarModalStaff(staff);
    setIsAvatarModalOpen(true);
  };

  const handleOpenReportModal = (tab: 'daily' | 'weekly' | 'mtd' | 'ytd') => {
    setReportModalTab(tab);
    setIsRankingReportOpen(true);
  };

  // Leaderboard Sorting & Expanded Row
  const [sortMode, setSortMode] = useState<SortMode>('monthTotal');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(
    session.role === 'staff' ? session.staffId : staffRecords[0]?.id || null
  );

  // Edit / Delete Reward Entry State (Allowed only when entry is not approved)
  const [editingEntry, setEditingEntry] = useState<{
    staffId: string;
    staffName: string;
    entryId: string;
    reservationNumber: string;
    rewardsNumber: string;
    dateIso: string;
  } | null>(null);
  const [editResInput, setEditResInput] = useState<string>('');
  const [editRewardsInput, setEditRewardsInput] = useState<string>('');
  const [editDateInput, setEditDateInput] = useState<string>('');
  const [editModalError, setEditModalError] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState<boolean>(false);

  // Delete Confirmation State
  const [deletingEntry, setDeletingEntry] = useState<{
    staffId: string;
    staffName: string;
    entryId: string;
    reservationNumber: string;
    rewardsNumber: string;
  } | null>(null);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState<boolean>(false);

  // Check if a rewards number is already recorded by ANY staff member at ANY time (unless rejected)
  const findExistingRewardsRecord = (rawNumber: string) => {
    const normalized = rawNumber.replace(/\s+/g, '');
    if (!normalized) return null;
    for (const staff of staffRecords) {
      for (const entry of staff.entries) {
        if (
          entry.status !== 'rejected' &&
          entry.rewardsNumber.replace(/\s+/g, '') === normalized
        ) {
          return { staff, entry };
        }
      }
    }
    return null;
  };

  const liveDuplicateMatch = findExistingRewardsRecord(rewardsNumberInput);

  // Open Edit Modal for an unapproved entry
  const handleOpenEditModal = (
    staffId: string,
    staffName: string,
    entry: { entryId: string; reservationNumber: string; rewardsNumber: string; dateIso: string; status: string }
  ) => {
    if (entry.status === 'approved') return;
    setEditingEntry({
      staffId,
      staffName,
      entryId: entry.entryId,
      reservationNumber: entry.reservationNumber,
      rewardsNumber: entry.rewardsNumber,
      dateIso: entry.dateIso
    });
    setEditResInput(entry.reservationNumber);
    setEditRewardsInput(entry.rewardsNumber);
    setEditDateInput(entry.dateIso);
    setEditModalError(null);
  };

  // Submit Edit for unapproved entry
  const handleSaveEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;

    const cleanRes = editResInput.trim().toUpperCase();
    const cleanRewards = editRewardsInput.replace(/\s+/g, '');

    if (!cleanRes) {
      setEditModalError('Reservation number cannot be empty.');
      return;
    }
    if (!/^\d{16}$/.test(cleanRewards)) {
      setEditModalError(`Rewards number must be exactly 16 digits (currently ${cleanRewards.length}).`);
      return;
    }

    // Check duplicate against other recorded numbers
    const dup = findExistingRewardsRecord(cleanRewards);
    if (dup && dup.entry.entryId !== editingEntry.entryId) {
      if (session.role === 'manager' || dup.staff.id === session.staffId) {
        setEditModalError(
          `Duplicate Blocked: Number ${cleanRewards} is already recorded by ${dup.staff.staffName} (Reservation ${dup.entry.reservationNumber}).`
        );
      } else {
        setEditModalError(
          `Duplicate Blocked: Number ${cleanRewards} is already recorded in the system. Each rewards number can only be entered once.`
        );
      }
      return;
    }

    setIsSubmittingEdit(true);
    setEditModalError(null);
    const res = await onEditStaffRewardNumber(
      editingEntry.entryId,
      cleanRes,
      cleanRewards,
      editDateInput
    );
    setIsSubmittingEdit(false);

    if (res.success) {
      setEditingEntry(null);
    } else {
      setEditModalError(res.error || 'Failed to update entry.');
    }
  };

  // Open Delete Confirmation Modal for an unapproved entry
  const handleOpenDeleteModal = (
    staffId: string,
    staffName: string,
    entry: { entryId: string; reservationNumber: string; rewardsNumber: string; status: string }
  ) => {
    if (entry.status === 'approved') return;
    setDeletingEntry({
      staffId,
      staffName,
      entryId: entry.entryId,
      reservationNumber: entry.reservationNumber,
      rewardsNumber: entry.rewardsNumber
    });
    setDeleteModalError(null);
  };

  // Confirm Delete for unapproved entry
  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    setIsSubmittingDelete(true);
    setDeleteModalError(null);
    const res = await onDeleteStaffRewardNumber(deletingEntry.entryId);
    setIsSubmittingDelete(false);

    if (res.success) {
      setDeletingEntry(null);
    } else {
      setDeleteModalError(res.error || 'Failed to delete entry.');
    }
  };

  // Open Reassign Modal for any entry (Admin / Manager only)
  const handleOpenReassignModal = (
    staffId: string,
    staffName: string,
    staffLoginId: string,
    entry: {
      entryId: string;
      reservationNumber: string;
      rewardsNumber: string;
      dateIso: string;
      timestamp: string;
      status: string;
    }
  ) => {
    if (session.role !== 'manager') return;
    setReassigningEntry({
      staffId,
      staffName,
      staffLoginId,
      entryId: entry.entryId,
      reservationNumber: entry.reservationNumber,
      rewardsNumber: entry.rewardsNumber,
      dateIso: entry.dateIso,
      timestamp: entry.timestamp,
      status: entry.status
    });
    const otherStaff = staffRecords.find((s) => s.id !== staffId);
    setTargetReassignStaffId(otherStaff ? otherStaff.id : staffId);
    setReassignModalError(null);
  };

  // Confirm Reassign / Transfer entry to another staff member (Admin / Manager only)
  const handleConfirmReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (session.role !== 'manager') return;
    if (!reassigningEntry || !targetReassignStaffId) return;
    if (targetReassignStaffId === reassigningEntry.staffId) {
      setReassignModalError('Please select a different staff member to credit this reward to.');
      return;
    }

    setIsSubmittingReassign(true);
    setReassignModalError(null);
    const res = await onReassignRewardStaff(reassigningEntry.entryId, targetReassignStaffId);
    setIsSubmittingReassign(false);

    if (res.success) {
      setExpandedStaffId(targetReassignStaffId);
      setReassigningEntry(null);
    } else {
      setReassignModalError(res.error || 'Failed to reassign entry.');
    }
  };

  // Handle Submitting a New Rewards Number + Reservation Number (Staff strictly credits own user)
  const handleStaffRewardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const creditedStaffId =
      session.role === 'staff'
        ? session.staffId
        : selectedEnrollerStaffId || staffRecords[0]?.id;

    if (!creditedStaffId) {
      setFormError('Please select the staff member to credit.');
      return;
    }

    const cleanReservation = reservationNumberInput.trim().toUpperCase();
    const normalizedRewards = rewardsNumberInput.replace(/\s+/g, '');

    if (!cleanReservation) {
      setFormError('Please enter the Reservation Number.');
      return;
    }
    if (!normalizedRewards) {
      setFormError('Please enter the 16-digit Rewards Number (e.g., 6015995107986345).');
      return;
    }
    if (!/^\d{16}$/.test(normalizedRewards)) {
      setFormError(
        `Rewards Number must be exactly 16 digits (currently ${normalizedRewards.length} digits).`
      );
      return;
    }

    const existing = findExistingRewardsRecord(normalizedRewards);
    if (existing) {
      if (session.role === 'staff' && existing.staff.id === session.staffId) {
        setFormError(
          `Duplicate Blocked: Number ${normalizedRewards} was already recorded by you (Reservation ${existing.entry.reservationNumber}) on ${existing.entry.dateIso}.`
        );
      } else {
        setFormError(
          `Duplicate Blocked: Rewards Number ${normalizedRewards} is already recorded in the system under ${existing.staff.staffName} (Reservation ${existing.entry.reservationNumber}).`
        );
      }
      return;
    }

    setFormError(null);
    onSubmitStaffRewardNumber(
      creditedStaffId,
      cleanReservation,
      normalizedRewards,
      selectedDateIso
    );
    setReservationNumberInput('');
    setRewardsNumberInput('');
    setExpandedStaffId(creditedStaffId);
  };

  // Handle Logged-in Staff Member Changing Their Own Unique ID (with mandatory AUR- prefix)
  const handleStaffSaveOwnId = (e: React.FormEvent) => {
    e.preventDefault();
    if (session.role !== 'staff') return;

    const cleanSuffix = staffCustomSuffixInput
      .trim()
      .toUpperCase()
      .replace(/^AUR-?/, '')
      .replace(/[^A-Z0-9_-]/g, '');

    if (!cleanSuffix) {
      setStaffOwnIdError('Please enter your new ID code after the AUR- prefix.');
      return;
    }

    const fullNewId = `AUR-${cleanSuffix}`;
    const duplicate = staffRecords.some(
      (s) => s.id !== session.staffId && s.staffLoginId.toUpperCase() === fullNewId
    );
    if (duplicate) {
      setStaffOwnIdError(
        `Staff ID "${fullNewId}" is already in use by another staff member. Please choose a different code.`
      );
      return;
    }

    setStaffOwnIdError(null);
    onUpdateStaffLoginId(session.staffId, fullNewId);
    setIsStaffChangingOwnId(false);
    setStaffCustomSuffixInput('');
  };

  // Handle Manager Creating a New Staff Member & Login ID
  const handleCreateStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newStaffName.trim();
    const rawId = newStaffLoginId.trim().toUpperCase().replace(/^AUR-?/, '').replace(/[^A-Z0-9_-]/g, '');
    const cleanLoginId = rawId ? `AUR-${rawId}` : '';
    const cleanRole = newStaffRole.trim() || 'Front Desk Associate';

    if (!cleanName) {
      setStaffManageError('Please enter the new staff member’s name.');
      return;
    }
    if (!cleanLoginId) {
      setStaffManageError('Please enter a unique Login ID with the AUR- prefix.');
      return;
    }

    const nameExists = staffRecords.some(
      (s) => s.staffName.toLowerCase() === cleanName.toLowerCase()
    );
    if (nameExists) {
      setStaffManageError(`A staff member named "${cleanName}" already exists.`);
      return;
    }

    const idExists = staffRecords.some(
      (s) => s.staffLoginId.toUpperCase() === cleanLoginId
    );
    if (idExists) {
      setStaffManageError(
        `Staff Login ID "${cleanLoginId}" is already assigned to another staff member.`
      );
      return;
    }

    setStaffManageError(null);
    onCreateStaffMember(cleanName, cleanLoginId, cleanRole, Number(newStaffGoal) || 35);
    setNewStaffName('');
    setNewStaffLoginId('');
  };

  // Handle Manager Saving a Custom or Reset Staff Login ID
  const handleSaveEditedLoginId = (staffId: string) => {
    const rawSuffix = editingLoginIdValue
      .trim()
      .toUpperCase()
      .replace(/^AUR-?/, '')
      .replace(/[^A-Z0-9_-]/g, '');
    if (!rawSuffix) {
      setStaffManageError('Staff Login ID must have a valid code after AUR-.');
      return;
    }
    const cleanLoginId = `AUR-${rawSuffix}`;
    const duplicate = staffRecords.some(
      (s) => s.id !== staffId && s.staffLoginId.toUpperCase() === cleanLoginId
    );
    if (duplicate) {
      setStaffManageError(
        `Staff Login ID "${cleanLoginId}" is already in use by another staff member.`
      );
      return;
    }
    setStaffManageError(null);
    onUpdateStaffLoginId(staffId, cleanLoginId);
    setEditingStaffId(null);
    setEditingLoginIdValue('');
  };

  // Handle Manager One-Click Reset Staff ID (Generates a fresh unique ID immediately)
  const handleInstantResetStaffId = (staff: StaffMemberRecord) => {
    let candidate = '';
    do {
      const randDigits = Math.floor(200 + Math.random() * 799);
      candidate = `AUR-${randDigits}`;
    } while (staffRecords.some((s) => s.staffLoginId.toUpperCase() === candidate));

    setStaffManageError(null);
    onUpdateStaffLoginId(staff.id, candidate);
  };

  // Handle Manager Saving an Individual Staff Member's Monthly Goal
  const handleSaveStaffGoal = (staffId: string) => {
    const cleanGoal = Math.max(1, Math.round(Number(editingGoalValue) || 1));
    setStaffManageError(null);
    onUpdateStaffMonthlyGoal(staffId, cleanGoal);
    setEditingGoalStaffId(null);
  };

  // Handle Manager Applying a Monthly Goal to All Staff at Once
  const handleApplyBulkMonthlyGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBulkGoal = Math.max(1, Math.round(Number(bulkMonthlyGoalInput) || 1));
    setStaffManageError(null);
    onUpdateAllStaffMonthlyGoals(cleanBulkGoal);
  };

  // Suggest next available Staff Login ID
  const suggestNextStaffId = () => {
    const nextNum = 101 + staffRecords.length;
    setNewStaffLoginId(`AUR-${nextNum}`);
    setStaffManageError(null);
  };

  // Handle Manager Changing Their Own Password (verified via salted SHA-256 hash)
  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentHash = await hashManagerPassword(currentPasswordInput);
    if (currentHash !== managerPasswordHash) {
      setPasswordFormError('Current password does not match your active Manager password.');
      return;
    }
    if (newPasswordInput.trim().length < 6) {
      setPasswordFormError('New Manager password must be at least 6 characters long.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordFormError('New password and confirmation do not match.');
      return;
    }

    setPasswordFormError(null);
    onChangeManagerPassword(newPasswordInput);
    setCurrentPasswordInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
  };

  // Gather all pending entries across all staff for the Manager Approval Queue
  const allPendingEntries = staffRecords.flatMap((staff) =>
    staff.entries
      .filter((e) => e.status === 'pending')
      .map((entry) => ({
        staffId: staff.id,
        staffName: staff.staffName,
        staffLoginId: staff.staffLoginId,
        avatarColor: staff.avatarColor,
        entry
      }))
  );

  // Active week range meta for weekly ranking & reports
  const weekRange = getWeekRangeMeta(selectedDateIso);
  const currentYearStr = selectedDateIso.slice(0, 4);

  // Compute daily, weekly, monthly, and YTD APPROVED counts for each staff member
  const computedStaff = staffRecords.map((staff) => {
    const monthApproved = staff.entries.filter(
      (e) => e.dateIso.startsWith(selectedMonthKey) && e.status === 'approved'
    );
    const monthPending = staff.entries.filter(
      (e) => e.dateIso.startsWith(selectedMonthKey) && e.status === 'pending'
    );
    const dayApproved = staff.entries.filter(
      (e) => e.dateIso === selectedDateIso && e.status === 'approved'
    );
    const weekApproved = staff.entries.filter(
      (e) => weekRange.days.includes(e.dateIso) && e.status === 'approved'
    );
    const yearApproved = staff.entries.filter(
      (e) => e.dateIso.startsWith(currentYearStr) && e.status === 'approved'
    );

    const weeklyGoal = Math.max(
      1,
      Math.round(staff.monthlyGoal / 4) || (staff.dailyGoal || 2) * 6
    );
    const annualGoal = staff.monthlyGoal * 12;

    const timeframeApprovedCount =
      rankingTimeframe === 'daily'
        ? dayApproved.length
        : rankingTimeframe === 'weekly'
        ? weekApproved.length
        : rankingTimeframe === 'ytd'
        ? yearApproved.length
        : monthApproved.length;

    const timeframeGoal =
      rankingTimeframe === 'daily'
        ? (staff.dailyGoal || 2)
        : rankingTimeframe === 'weekly'
        ? weeklyGoal
        : rankingTimeframe === 'ytd'
        ? annualGoal
        : staff.monthlyGoal;

    const attainmentPct = Math.round((timeframeApprovedCount / (timeframeGoal || 1)) * 100);

    const dailyApprovedMap: Record<number, number> = {};
    for (let d = 1; d <= daysInMonth; d++) {
      dailyApprovedMap[d] = 0;
    }
    monthApproved.forEach((entry) => {
      const dayNum = parseInt(entry.dateIso.slice(8, 10), 10);
      if (!isNaN(dayNum)) {
        dailyApprovedMap[dayNum] = (dailyApprovedMap[dayNum] || 0) + 1;
      }
    });

    return {
      ...staff,
      monthApprovedCount: monthApproved.length,
      monthPendingCount: monthPending.length,
      dayApprovedCount: dayApproved.length,
      weekApprovedCount: weekApproved.length,
      yearApprovedCount: yearApproved.length,
      weeklyGoal,
      annualGoal,
      timeframeApprovedCount,
      timeframeGoal,
      attainmentPct,
      dailyApprovedMap,
      monthEntries: staff.entries.filter((e) => e.dateIso.startsWith(selectedMonthKey))
    };
  });

  // Top 3 Leaderboard Champions dynamically sorted by the active ranking timeframe (Daily, Weekly, Monthly, or YTD)
  const topThreeChampions = [...computedStaff]
    .sort((a, b) => {
      if (b.timeframeApprovedCount !== a.timeframeApprovedCount) {
        return b.timeframeApprovedCount - a.timeframeApprovedCount;
      }
      if (b.monthApprovedCount !== a.monthApprovedCount) {
        return b.monthApprovedCount - a.monthApprovedCount;
      }
      return b.dayApprovedCount - a.dayApprovedCount;
    })
    .slice(0, 3);

  const filteredStaff = computedStaff
    .filter((s) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const matchesStaffInfo =
        s.staffName.toLowerCase().includes(q) ||
        (session.role === 'manager' && s.staffLoginId.toLowerCase().includes(q));

      if (matchesStaffInfo) return true;

      // Only allow searching entries if Manager or if the entries belong to the logged-in staff member
      const canSearchEntries =
        session.role === 'manager' || (session.role === 'staff' && session.staffId === s.id);

      if (canSearchEntries) {
        return s.entries.some(
          (e) =>
            e.rewardsNumber.toLowerCase().includes(q) ||
            e.reservationNumber.toLowerCase().includes(q)
        );
      }

      return false;
    })
    .sort((a, b) => {
      let diff = 0;
      if (sortMode === 'monthTotal') diff = a.monthApprovedCount - b.monthApprovedCount;
      else if (sortMode === 'dayTotal') diff = a.dayApprovedCount - b.dayApprovedCount;
      else diff = a.monthPendingCount - b.monthPendingCount;
      return sortAsc ? diff : -diff;
    });

  const handleSortClick = (mode: SortMode) => {
    if (sortMode === mode) setSortAsc(!sortAsc);
    else {
      setSortMode(mode);
      setSortAsc(false);
    }
  };

  const selectedDayNum = parseInt(selectedDateIso.slice(8, 10), 10) || 1;
  const shortMonthLabel = selectedMonthLabel.split(' ')[0].slice(0, 3);

  // Dynamic window of up to 10 days in the month centered around selected day
  const windowSize = Math.min(10, daysInMonth);
  let startDay = Math.max(1, selectedDayNum - 4);
  if (startDay + windowSize - 1 > daysInMonth) {
    startDay = Math.max(1, daysInMonth - windowSize + 1);
  }
  const visibleDays = Array.from({ length: windowSize }, (_, i) => startDay + i);

  return (
    <div className="space-y-8">
      {/* SECTION 1: ACTIVE ROLE WORKSPACE (STAFF SUBMISSION OR MANAGER CONTROL CENTER) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {session.role === 'staff' ? (
          /* LOGGED-IN STAFF WORKSPACE: SUBMIT RESERVATION NUMBER & REWARDS NUMBER + CHANGE OWN AUR- ID */
          (() => {
            const currentLoggedInStaff = staffRecords.find((s) => s.id === session.staffId);
            return (
              <div>
                <div className="bg-indigo-950 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {currentLoggedInStaff && (
                      <Staff3DAvatar
                        avatarId={currentLoggedInStaff.avatarId}
                        avatarColor={currentLoggedInStaff.avatarColor}
                        staffName={currentLoggedInStaff.staffName}
                        size="md"
                        withRing={true}
                        ringTier="gold"
                        interactive={true}
                        onClick={() => handleOpenAvatarModal(currentLoggedInStaff)}
                      />
                    )}
                    <div>
                      <h2 className="text-lg font-semibold flex items-center gap-2">
                        <span>Welcome, {session.staffName}</span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-bold font-mono-tabular">
                          {session.staffLoginId}
                        </span>
                      </h2>
                      <p className="text-xs text-indigo-200">
                        Enter the Reservation Number and 16-digit Guest Rewards Number below. Entries
                        require Manager approval.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {currentLoggedInStaff && (
                      <button
                        type="button"
                        onClick={() => handleOpenAvatarModal(currentLoggedInStaff)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-900/90 hover:bg-indigo-850 text-amber-300 border border-indigo-700 rounded-lg cursor-pointer transition-colors shadow-xs"
                      >
                        <Palette className="w-3.5 h-3.5 text-amber-400" />
                        <span>Choose My Avatar</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsStaffChangingOwnId(!isStaffChangingOwnId);
                        setStaffCustomSuffixInput('');
                        setStaffOwnIdError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-500 text-slate-950 rounded-lg cursor-pointer transition-colors shadow-xs"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{isStaffChangingOwnId ? 'Close ID Editor' : 'Change My Staff ID'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>

            {isStaffChangingOwnId && (
              <div className="bg-indigo-50/90 border-b border-indigo-200 px-6 py-4">
                <form
                  onSubmit={handleStaffSaveOwnId}
                  className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-indigo-700" />
                      <span>Change Your Unique Staff ID (Fixed AUR- Prefix)</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Your Staff ID always starts with <strong className="font-mono-tabular">AUR-</strong>. Enter your preferred characters or numbers after the prefix.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center rounded-lg border border-indigo-300 bg-white overflow-hidden">
                      <span className="px-3 py-2 bg-indigo-900 text-amber-300 font-mono-tabular text-sm font-bold select-none">
                        AUR-
                      </span>
                      <input
                        type="text"
                        maxLength={24}
                        value={staffCustomSuffixInput}
                        onChange={(e) => {
                          setStaffCustomSuffixInput(
                            e.target.value.toUpperCase().replace(/^AUR-?/, '').replace(/[^A-Z0-9_-]/g, '')
                          );
                          setStaffOwnIdError(null);
                        }}
                        placeholder="Enter new code"
                        className="w-36 px-3 py-2 text-sm font-mono-tabular font-bold text-slate-900 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer"
                    >
                      Save New ID
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsStaffChangingOwnId(false);
                        setStaffOwnIdError(null);
                      }}
                      className="px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>

                {staffOwnIdError && (
                  <p className="mt-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                    {staffOwnIdError}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleStaffRewardSubmit} className="p-6">
              {/* Enroller Credit Indicator (Strictly attributed to logged-in user account) */}
              <div className="mb-5 p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-xs"
                    style={{
                      backgroundColor:
                        staffRecords.find((s) => s.id === session.staffId)?.avatarColor || '#4f46e5'
                    }}
                  >
                    {session.staffName.slice(0, 1)}
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Credited Staff Member / Enroller
                    </div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>{session.staffName}</span>
                      <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-indigo-900 text-amber-300">
                        {session.staffLoginId}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                        Your Active Session
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-semibold text-slate-800">
                      1. Date Received
                    </label>
                    <button
                      type="button"
                      onClick={() => onSelectDateIso(getSystemDateIso())}
                      className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                      title="Sync to Today's date"
                    >
                      Sync Today
                    </button>
                  </div>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={selectedDateIso}
                      onChange={(e) => onSelectDateIso(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono-tabular font-semibold border border-slate-300 rounded-lg bg-white text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    2. Reservation Number
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={reservationNumberInput}
                    onChange={(e) => {
                      setReservationNumberInput(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                      );
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g. RES-840105"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    3. 16-Digit Guest Rewards Number
                  </label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      minLength={16}
                      maxLength={16}
                      value={rewardsNumberInput}
                      onChange={(e) => {
                        setRewardsNumberInput(e.target.value.replace(/[^\d]/g, '').slice(0, 16));
                        if (formError) setFormError(null);
                      }}
                      placeholder="e.g. 6015995107986345"
                      className={`w-full pl-9 pr-3 py-2.5 text-sm font-mono-tabular font-semibold border rounded-lg text-slate-900 focus:outline-none ${
                        liveDuplicateMatch
                          ? 'border-rose-500 bg-rose-50 text-rose-900'
                          : 'border-amber-400 bg-amber-50/40 focus:border-amber-600'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={Boolean(liveDuplicateMatch)}
                    className={`w-full py-2.5 px-5 text-sm font-semibold text-white rounded-lg flex items-center justify-center gap-2 transition-colors ${
                      liveDuplicateMatch
                        ? 'bg-rose-400 cursor-not-allowed'
                        : 'bg-amber-600 hover:bg-amber-700 cursor-pointer'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {liveDuplicateMatch
                        ? 'Duplicate Blocked'
                        : 'Submit for Manager Approval'}
                    </span>
                  </button>
                </div>
              </div>

              {liveDuplicateMatch && (
                <div className="mt-3 p-3 bg-rose-50 border border-rose-300 rounded-lg text-xs font-medium text-rose-900">
                  {liveDuplicateMatch.staff.id === session.staffId ? (
                    <>
                      Duplicate Blocked: Rewards Number{' '}
                      <strong className="font-mono-tabular">
                        {liveDuplicateMatch.entry.rewardsNumber}
                      </strong>{' '}
                      was already recorded by you (Reservation{' '}
                      <strong>{liveDuplicateMatch.entry.reservationNumber}</strong>) on{' '}
                      <span className="font-mono-tabular">{liveDuplicateMatch.entry.dateIso}</span>.
                    </>
                  ) : (
                    <>
                      Duplicate Blocked: Rewards Number{' '}
                      <strong className="font-mono-tabular">
                        {liveDuplicateMatch.entry.rewardsNumber}
                      </strong>{' '}
                      is already recorded in the system. Each rewards number can only be entered once.
                    </>
                  )}
                </div>
              )}

              {formError && !liveDuplicateMatch && (
                <p className="mt-3 text-xs font-semibold text-rose-700">{formError}</p>
              )}
            </form>
          </div>
            );
          })()
        ) : (
          /* LOGGED-IN MANAGER WORKSPACE: APPROVE ENTRIES, CREATE/RESET STAFF IDS, CHANGE PASSWORD */
          <div>
            <div className="bg-emerald-950 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <h2 className="text-lg font-semibold">
                    Welcome, Manager · Control Center
                  </h2>
                  <p className="text-xs text-emerald-200">
                    Approve staff entries, create staff &amp; reset Staff IDs, or update your
                    Manager password.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center bg-emerald-900/80 p-1 rounded-lg border border-emerald-700">
                  <button
                    type="button"
                    onClick={() => setManagerTab('approvals')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      managerTab === 'approvals'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Approve Entries ({allPendingEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManagerTab('recordReward')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      managerTab === 'recordReward'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Record Reward
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setManagerTab('manageStaff');
                      if (!newStaffLoginId) {
                        setNewStaffLoginId(`AUR-${101 + staffRecords.length}`);
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      managerTab === 'manageStaff'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Staff IDs &amp; Monthly Goals ({staffRecords.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManagerTab('signedInUsers')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      managerTab === 'signedInUsers'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Signed-In Users ({activeSessions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManagerTab('security')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                      managerTab === 'security'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Change Manager Password
                  </button>
                </div>

                {onOpenAdminPdfAudit && (
                  <button
                    type="button"
                    onClick={onOpenAdminPdfAudit}
                    title="Download PDF of all reward numbers, reservation numbers, and staff entries"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg cursor-pointer transition-colors"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>All Entries PDF</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            {managerTab === 'approvals' && (
              <div className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="text-xs font-semibold text-slate-600">
                    Pending Staff Entries Awaiting Your Approval ({allPendingEntries.length}):
                  </div>
                  {allPendingEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={onManagerApproveAll}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve All ({allPendingEntries.length}) Pending</span>
                    </button>
                  )}
                </div>

                {allPendingEntries.length === 0 ? (
                  <div className="py-6 text-center bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600">
                    All staff reward number submissions have been reviewed! There are 0 pending
                    entries right now.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {allPendingEntries.map(({ staffId, staffName, staffLoginId, entry }) => (
                      <div
                        key={entry.entryId}
                        className="p-3.5 bg-amber-50/70 border border-amber-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex flex-wrap items-center gap-3 text-sm">
                          <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                            {staffLoginId}
                          </span>
                          <span className="font-semibold text-slate-900">{staffName}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-xs font-semibold text-slate-700">
                            Reservation:{' '}
                            <strong className="font-mono-tabular text-slate-900">
                              {entry.reservationNumber}
                            </strong>
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono-tabular font-bold text-indigo-950 bg-white px-2.5 py-0.5 rounded border border-slate-300">
                            {entry.rewardsNumber}
                          </span>
                          <span className="text-xs font-mono-tabular text-slate-600">
                            Date: {entry.dateIso} at {entry.timestamp}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(staffId, staffName, entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-md cursor-pointer transition-colors"
                            title="Edit reservation or rewards number before approval"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenReassignModal(staffId, staffName, staffLoginId, entry)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-300 rounded-md cursor-pointer transition-colors"
                            title="Reassign or transfer this reward to another staff member"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Reassign</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDeleteModal(staffId, staffName, entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 rounded-md cursor-pointer transition-colors"
                            title="Delete this pending entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onManagerDecision(staffId, entry.entryId, 'approved')}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onManagerDecision(staffId, entry.entryId, 'rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 rounded-md cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {managerTab === 'recordReward' && (
              <div className="p-6">
                <div className="max-w-3xl bg-slate-50 border border-slate-200 rounded-xl p-5 shadow-xs">
                  <div className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-emerald-600" />
                    <span>Record Reward Entry on Behalf of Staff Member</span>
                  </div>
                  <p className="text-xs text-slate-600 mb-5">
                    Select which staff member enrolled the guest and enter the reservation details.
                    This immediately creates and submits the entry for that staff member.
                  </p>

                  <form onSubmit={handleStaffRewardSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Credited Staff Member / Enroller
                      </label>
                      <select
                        value={selectedEnrollerStaffId || staffRecords[0]?.id}
                        onChange={(e) => setSelectedEnrollerStaffId(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm font-semibold border border-indigo-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                      >
                        {staffRecords.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.staffName} ({s.staffLoginId}) — {s.role}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-semibold text-slate-700">
                            1. Date Received
                          </label>
                          <button
                            type="button"
                            onClick={() => onSelectDateIso(getSystemDateIso())}
                            className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                          >
                            Sync Today
                          </button>
                        </div>
                        <input
                          type="date"
                          value={selectedDateIso}
                          onChange={(e) => onSelectDateIso(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono-tabular font-medium border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          2. Reservation Number
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={reservationNumberInput}
                          onChange={(e) => {
                            setReservationNumberInput(
                              e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                            );
                            if (formError) setFormError(null);
                          }}
                          placeholder="e.g. 27251324"
                          className="w-full px-3 py-2 text-sm font-mono-tabular font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          3. 16-Digit Guest Rewards #
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          minLength={16}
                          maxLength={16}
                          value={rewardsNumberInput}
                          onChange={(e) => {
                            setRewardsNumberInput(
                              e.target.value.replace(/[^\d]/g, '').slice(0, 16)
                            );
                            if (formError) setFormError(null);
                          }}
                          placeholder="e.g. 6015998219011417"
                          className={`w-full px-3 py-2 text-sm font-mono-tabular font-bold border rounded-lg text-slate-900 focus:outline-none ${
                            liveDuplicateMatch
                              ? 'border-rose-500 bg-rose-50 text-rose-900'
                              : 'border-amber-400 bg-amber-50/40 focus:border-amber-600'
                          }`}
                        />
                      </div>
                    </div>

                    {liveDuplicateMatch && (
                      <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg text-xs font-medium text-rose-900">
                        Duplicate Blocked: Rewards Number{' '}
                        <strong className="font-mono-tabular">
                          {liveDuplicateMatch.entry.rewardsNumber}
                        </strong>{' '}
                        is already recorded in the system under {liveDuplicateMatch.staff.staffName}{' '}
                        (Reservation {liveDuplicateMatch.entry.reservationNumber}).
                      </div>
                    )}

                    {formError && !liveDuplicateMatch && (
                      <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg">
                        {formError}
                      </p>
                    )}

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={Boolean(liveDuplicateMatch)}
                        className={`inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white rounded-lg transition-colors ${
                          liveDuplicateMatch
                            ? 'bg-rose-400 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                        <span>Record &amp; Credit to Selected Staff Member</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {managerTab === 'manageStaff' && (
              <div className="p-6 space-y-6">
                <form
                  onSubmit={handleCreateStaffSubmit}
                  className="p-5 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <div className="text-sm font-bold text-slate-900 mb-1">
                    Create New Staff Member &amp; Assign Login ID
                  </div>
                  <p className="text-xs text-slate-600 mb-4">
                    All staff members must sign in on the Auth page using the Name and Staff ID you
                    create here.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        1. Staff Name
                      </label>
                      <input
                        type="text"
                        value={newStaffName}
                        onChange={(e) => {
                          setNewStaffName(e.target.value);
                          setStaffManageError(null);
                        }}
                        placeholder="e.g. Kehinde"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          2. Staff Login ID
                        </label>
                        <button
                          type="button"
                          onClick={suggestNextStaffId}
                          className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          Suggest ID
                        </button>
                      </div>
                      <input
                        type="text"
                        value={newStaffLoginId}
                        onChange={(e) => {
                          setNewStaffLoginId(e.target.value.toUpperCase());
                          setStaffManageError(null);
                        }}
                        placeholder="e.g. AUR-112"
                        className="w-full px-3 py-2 text-sm font-mono-tabular font-bold border border-amber-400 bg-amber-50/40 rounded-lg text-slate-900 focus:outline-none focus:border-amber-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        3. Role / Title
                      </label>
                      <input
                        type="text"
                        value={newStaffRole}
                        onChange={(e) => setNewStaffRole(e.target.value)}
                        placeholder="Front Desk Associate"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        4. Monthly Goal
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={newStaffGoal}
                        onChange={(e) => setNewStaffGoal(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <div>
                      <button
                        type="submit"
                        className="w-full py-2 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Staff</span>
                      </button>
                    </div>
                  </div>

                  {staffManageError && (
                    <p className="mt-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg">
                      {staffManageError}
                    </p>
                  )}
                </form>

                {/* Set Monthly Goal for ALL Staff at Once */}
                <form
                  onSubmit={handleApplyBulkMonthlyGoal}
                  className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-bold text-indigo-950">
                      Set Monthly Goal for All {staffRecords.length} Staff Members
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Update the monthly target for the entire team at once, or edit each staff
                      member’s goal individually below.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      All-Staff Goal:
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={bulkMonthlyGoalInput}
                      onChange={(e) => setBulkMonthlyGoalInput(Number(e.target.value))}
                      className="w-24 px-3 py-2 text-sm font-mono-tabular font-bold border border-indigo-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                    />
                    <button
                      type="submit"
                      className="py-2 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Apply to All Staff
                    </button>
                  </div>
                </form>

                {/* Directory of All Staff with Instant Reset ID, Custom Edit ID, and Individual Monthly Goal Editor */}
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2.5">
                    Active Staff Roster · Edit Staff Roles, Individual Monthly Goals &amp; Reset Staff Login IDs (
                    {staffRecords.length} Staff):
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {staffRecords.map((s) => {
                      const isEditingId = editingStaffId === s.id;
                      const isEditingRole = editingRoleStaffId === s.id;
                      const isEditingGoal = editingGoalStaffId === s.id;
                      return (
                        <div
                          key={s.id}
                          className="p-3.5 border border-slate-200 rounded-lg bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Staff3DAvatar
                              avatarId={s.avatarId}
                              avatarColor={s.avatarColor}
                              staffName={s.staffName}
                              size="sm"
                              withRing={true}
                              interactive={true}
                              onClick={() => handleOpenAvatarModal(s)}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 text-sm truncate flex items-center gap-2">
                                <span>{s.staffName}</span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenAvatarModal(s)}
                                  className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer inline-flex items-center gap-1"
                                  title="Customize 3D Avatar"
                                >
                                  <Palette className="w-3 h-3 text-amber-500" />
                                  <span>Avatar</span>
                                </button>
                              </div>
                            {isEditingRole ? (
                              <div className="mt-1 flex items-center gap-1 bg-slate-50 p-1 rounded border border-slate-300">
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={editingRoleValue}
                                  onChange={(e) => setEditingRoleValue(e.target.value)}
                                  placeholder="Enter staff role..."
                                  className="w-40 px-2 py-0.5 text-xs font-medium border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const cleanRole = editingRoleValue.trim();
                                    if (!cleanRole) {
                                      setStaffManageError('Staff role cannot be empty.');
                                      return;
                                    }
                                    setStaffManageError(null);
                                    onUpdateStaffRole(s.id, cleanRole);
                                    setEditingRoleStaffId(null);
                                    setEditingRoleValue('');
                                  }}
                                  className="px-2 py-0.5 text-xs font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingRoleStaffId(null)}
                                  className="px-1.5 py-0.5 text-xs font-semibold text-slate-600 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs text-slate-500 truncate">{s.role}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRoleStaffId(s.id);
                                    setEditingRoleValue(s.role);
                                    setStaffManageError(null);
                                  }}
                                  title="Click to edit this staff member's Role"
                                  className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer shrink-0"
                                >
                                  Edit Role ✎
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {/* Monthly Goal Editor per Staff */}
                            {isEditingGoal ? (
                              <div className="flex items-center gap-1 bg-amber-50 p-1 rounded border border-amber-300">
                                <input
                                  type="number"
                                  min={1}
                                  max={1000}
                                  value={editingGoalValue}
                                  onChange={(e) => setEditingGoalValue(Number(e.target.value))}
                                  className="w-16 px-2 py-0.5 text-xs font-mono-tabular font-bold border border-amber-400 rounded bg-white text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveStaffGoal(s.id)}
                                  className="px-2 py-0.5 text-xs font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingGoalStaffId(null)}
                                  className="px-1.5 py-0.5 text-xs font-semibold text-slate-600 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGoalStaffId(s.id);
                                  setEditingGoalValue(s.monthlyGoal);
                                }}
                                title="Click to edit this staff member's Monthly Goal"
                                className="px-2.5 py-1 text-xs font-mono-tabular font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 rounded cursor-pointer"
                              >
                                Goal: {s.monthlyGoal} ✎
                              </button>
                            )}

                            {/* Login ID Editor / Reset per Staff */}
                            {isEditingId ? (
                              <div className="flex items-center gap-1 bg-indigo-50 p-1 rounded border border-indigo-300">
                                <input
                                  type="text"
                                  value={editingLoginIdValue}
                                  onChange={(e) =>
                                    setEditingLoginIdValue(e.target.value.toUpperCase())
                                  }
                                  className="w-20 px-2 py-0.5 text-xs font-mono-tabular font-bold border border-indigo-400 rounded bg-white text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditedLoginId(s.id)}
                                  className="px-2 py-0.5 text-xs font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingStaffId(null)}
                                  className="px-1.5 py-0.5 text-xs font-semibold text-slate-600 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded bg-slate-100 text-indigo-900 border border-slate-200">
                                  {s.staffLoginId}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleInstantResetStaffId(s)}
                                  title="Generate a new random Staff ID for this staff member"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Reset ID</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStaffId(s.id);
                                    setEditingLoginIdValue(s.staffLoginId);
                                    setStaffManageError(null);
                                  }}
                                  className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                                >
                                  Edit ID
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {managerTab === 'signedInUsers' && (
              <div className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Users className="w-4 h-4 text-emerald-600" />
                      <span>Currently Signed-In Users Across Workstations ({activeSessions.length})</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Live list of all Staff and Manager sessions currently signed in. Updates
                      automatically when a user signs in or signs out.
                    </p>
                  </div>
                </div>

                {activeSessions.length === 0 ? (
                  <div className="py-6 text-center bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600">
                    No active user sessions detected right now.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeSessions.map((act) => {
                      const isCurrentWorkstation = act.sessionId === currentWorkstationSessionId;
                      return (
                        <div
                          key={act.sessionId}
                          className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                              <span className="font-bold text-slate-900 text-sm truncate">
                                {act.displayName}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                  act.role === 'manager'
                                    ? 'bg-amber-200 text-amber-950'
                                    : 'bg-indigo-100 text-indigo-900'
                                }`}
                              >
                                {act.role}
                              </span>
                              {isCurrentWorkstation && (
                                <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-xs text-slate-600 font-mono-tabular">
                              {act.role === 'staff' ? (
                                <>
                                  ID: <strong className="text-slate-900">{act.loginIdentifier}</strong> ·{' '}
                                </>
                              ) : null}
                              Signed in at {act.signedInAt}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onForceSignOutSession(act)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-300 rounded-lg transition-colors cursor-pointer shrink-0"
                            title={
                              isCurrentWorkstation
                                ? 'Sign out your current session'
                                : `Remotely sign out ${act.displayName}`
                            }
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>{isCurrentWorkstation ? 'Sign Out' : 'Sign Out User'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {managerTab === 'security' && (
              <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleChangePasswordSubmit}
                  className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-600" />
                      <span>Change Manager Unique Password</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Update the password required for Manager sign-in across all
                      workstations.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Current Manager Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPasswordInput}
                      onChange={(e) => {
                        setCurrentPasswordInput(e.target.value);
                        setPasswordFormError(null);
                      }}
                      placeholder="Enter current password..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        New Manager Password
                      </label>
                      <input
                        type="password"
                        required
                        value={newPasswordInput}
                        onChange={(e) => {
                          setNewPasswordInput(e.target.value);
                          setPasswordFormError(null);
                        }}
                        placeholder="At least 6 characters"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        required
                        value={confirmPasswordInput}
                        onChange={(e) => {
                          setConfirmPasswordInput(e.target.value);
                          setPasswordFormError(null);
                        }}
                        placeholder="Re-enter new password"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                      />
                    </div>
                  </div>

                  {passwordFormError && (
                    <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg">
                      {passwordFormError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="py-2.5 px-5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-lg cursor-pointer"
                  >
                    Update Manager Password
                  </button>
                </form>

                {/* Clear All Reward Data Card */}
                <div className="p-5 bg-rose-50/60 border border-rose-200 rounded-xl flex flex-col justify-between space-y-4">
                  <div>
                    <div className="text-sm font-bold text-rose-950 flex items-center gap-2">
                      <Trash2 className="w-4 h-4 text-rose-600" />
                      <span>Clear All Recorded Reward Entries</span>
                    </div>
                    <p className="text-xs text-rose-800 mt-1">
                      Permanently deletes all recorded guest reward entries across all workstations
                      and resets every staff member’s count to 0 while keeping staff accounts, Login
                      IDs, and monthly goals intact.
                    </p>
                  </div>

                  {!confirmClearAll ? (
                    <div>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(true)}
                        className="py-2.5 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear All Entries Across Workstations</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-3.5 bg-white border border-rose-300 rounded-lg space-y-2.5">
                      <div className="text-xs font-bold text-rose-900">
                        Are you sure you want to wipe all reward entries from the database?
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClearAllEntries();
                            setConfirmClearAll(false);
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-md cursor-pointer"
                        >
                          Yes, Wipe All Entries Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: SIMPLE-TO-READ LEADERBOARD & DAILY COUNT PER MONTH */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        {/* LEADERBOARD TOP CONTROL BAR */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-indigo-700 font-semibold mb-1">
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                Manager-Verified Standings
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-600">
                {rankingTimeframe === 'daily'
                  ? `Daily View · ${selectedDateIso}`
                  : rankingTimeframe === 'weekly'
                  ? `Weekly View · ${weekRange.shortLabel} (${weekRange.label})`
                  : rankingTimeframe === 'ytd'
                  ? `Year-To-Date View · ${currentYearStr} Overall Annual Standings`
                  : `Monthly View · ${selectedMonthLabel}`}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-950 flex items-center gap-2 tracking-tight">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              <span>Kimono Staff 3D Load-Board & Real-Time Rankings</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print">
            {/* Dedicated Daily, Weekly, MTD & YTD Ranking Report Modal Trigger */}
            <button
              type="button"
              onClick={() =>
                handleOpenReportModal(
                  rankingTimeframe === 'ytd'
                    ? 'ytd'
                    : rankingTimeframe === 'weekly'
                    ? 'weekly'
                    : rankingTimeframe === 'daily'
                    ? 'daily'
                    : 'mtd'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer border border-amber-300"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Daily, Weekly, MTD &amp; YTD Report</span>
              <span className="w-2 h-2 rounded-full bg-slate-950 animate-pulse ml-0.5" />
            </button>

            {/* 3D Segmented Timeframe Switcher */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-inner">
              <button
                type="button"
                onClick={() => setRankingTimeframe('daily')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  rankingTimeframe === 'daily'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                <span>Daily</span>
              </button>
              <button
                type="button"
                onClick={() => setRankingTimeframe('weekly')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  rankingTimeframe === 'weekly'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                <span>Weekly ({weekRange.shortLabel})</span>
              </button>
              <button
                type="button"
                onClick={() => setRankingTimeframe('monthly')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  rankingTimeframe === 'monthly'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Award className="w-3.5 h-3.5 text-indigo-600" />
                <span>Monthly</span>
              </button>
              <button
                type="button"
                onClick={() => setRankingTimeframe('ytd')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                  rankingTimeframe === 'ytd'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>YTD (Annual)</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search staff, RES-#, or 601599..."
                className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white text-slate-900 w-52 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-inner"
              />
            </div>
          </div>
        </div>

        {/* 3D TIERED OLYMPIC PODIUM STAGE */}
        <div className="relative my-8 pt-2 pb-6 px-2 sm:px-4">
          {/* Ambient Lighting Behind Stage */}
          <div className="absolute inset-x-8 top-10 h-40 bg-gradient-to-r from-indigo-500/10 via-amber-400/20 to-purple-500/10 blur-3xl rounded-full pointer-events-none" />

          {/* Timeframe Ranking Banner */}
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold bg-slate-900 text-amber-400 shadow-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {rankingTimeframe === 'daily'
                  ? `Today's Daily Podium Champions · ${selectedDateIso}`
                  : rankingTimeframe === 'weekly'
                  ? `Weekly Podium Champions · ${weekRange.shortLabel} (${weekRange.label})`
                  : rankingTimeframe === 'ytd'
                  ? `Year-To-Date (YTD ${currentYearStr}) Overall Podium Grand Champions`
                  : `Month of ${selectedMonthLabel} · All-Time Podium Leaders`}
              </span>
            </span>
          </div>

          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
            {/* 2ND PLACE — SILVER PEDESTAL (LEFT) */}
            {topThreeChampions[1] && (() => {
              const champ2 = topThreeChampions[1];
              return (
                <div
                  key={champ2.id}
                  onClick={() => setExpandedStaffId(champ2.id)}
                  className="group relative cursor-pointer transform hover:-translate-y-2 transition-all duration-300"
                >
                  <div
                    className="bg-gradient-to-t from-slate-200 via-slate-100 to-white rounded-2xl p-5 border-t-2 border-white/90 text-center relative flex flex-col items-center"
                    style={{
                      boxShadow: '0 12px 0 0 #64748b, 0 20px 28px rgba(71,85,105,0.3)'
                    }}
                  >
                    {/* Silver Badge */}
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 text-slate-800 text-[11px] font-black shadow-xs border border-slate-300 mb-3 uppercase tracking-wider">
                      <Award className="w-3.5 h-3.5 text-slate-600" />
                      <span>#2 Silver</span>
                    </div>

                    {/* 3D Avatar */}
                    <div className="relative mb-3">
                      <Staff3DAvatar
                        avatarId={champ2.avatarId}
                        avatarColor={champ2.avatarColor}
                        staffName={champ2.staffName}
                        size="lg"
                        withRing={true}
                        ringTier="silver"
                        interactive={true}
                        onClick={() => handleOpenAvatarModal(champ2)}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenAvatarModal(champ2);
                        }}
                        title="Customize Avatar"
                        className="absolute -bottom-1 -right-1 p-1 rounded-full bg-white text-slate-700 shadow-md border border-slate-200 hover:bg-slate-50 transition-colors"
                      >
                        <Palette className="w-3 h-3 text-indigo-600" />
                      </button>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 group-hover:text-indigo-900 transition-colors">
                      {champ2.staffName}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium truncate max-w-[180px]">
                      {champ2.role}
                    </p>

                    {/* 3D Stat Embossed Counter */}
                    <div className="mt-4 pt-3 border-t border-slate-200/80 w-full flex flex-col items-center">
                      <div className="text-3xl font-black font-mono-tabular text-slate-800">
                        {champ2.timeframeApprovedCount}
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {rankingTimeframe === 'daily'
                          ? 'Approved Today'
                          : rankingTimeframe === 'weekly'
                          ? 'Approved in Week'
                          : rankingTimeframe === 'ytd'
                          ? `Approved in ${currentYearStr} (YTD)`
                          : 'Approved in Month'}
                      </div>
                      <div className="mt-2 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-800">
                        {champ2.attainmentPct}% of {champ2.timeframeGoal} {rankingTimeframe === 'ytd' ? 'Annual ' : ''}Goal
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 1ST PLACE — GOLD PEDESTAL (CENTER — HIGHEST ELEVATION) */}
            {topThreeChampions[0] && (() => {
              const champ1 = topThreeChampions[0];
              return (
                <div
                  key={champ1.id}
                  onClick={() => setExpandedStaffId(champ1.id)}
                  className="group relative cursor-pointer transform hover:-translate-y-2.5 transition-all duration-300 md:-translate-y-3"
                >
                  {/* Glowing Aura Ring */}
                  <div className="absolute -inset-1 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 rounded-3xl blur-md opacity-40 group-hover:opacity-75 transition duration-500 pointer-events-none" />

                  <div
                    className="bg-gradient-to-t from-amber-100 via-amber-50/90 to-white rounded-3xl p-6 border-2 border-amber-300 text-center relative flex flex-col items-center"
                    style={{
                      boxShadow: '0 18px 0 0 #b45309, 0 30px 42px rgba(180,83,9,0.38)'
                    }}
                  >
                    {/* Gold Crown Badge */}
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-black shadow-md border border-amber-300 mb-3.5 uppercase tracking-wider">
                      <Crown className="w-4 h-4 fill-slate-950 text-slate-950" />
                      <span>#1 Gold Champion</span>
                    </div>

                    {/* 3D Avatar with Gold Halos */}
                    <div className="relative mb-3">
                      <Staff3DAvatar
                        avatarId={champ1.avatarId}
                        avatarColor={champ1.avatarColor}
                        staffName={champ1.staffName}
                        size="xl"
                        withRing={true}
                        ringTier="gold"
                        interactive={true}
                        onClick={() => handleOpenAvatarModal(champ1)}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenAvatarModal(champ1);
                        }}
                        title="Customize Avatar"
                        className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-amber-400 text-slate-950 shadow-md border border-amber-300 hover:bg-amber-300 transition-colors"
                      >
                        <Palette className="w-3.5 h-3.5 text-slate-950" />
                      </button>
                    </div>

                    <h3 className="text-xl font-extrabold text-slate-950 group-hover:text-amber-900 transition-colors">
                      {champ1.staffName}
                    </h3>
                    <p className="text-xs text-amber-900/80 font-semibold truncate max-w-[200px]">
                      {champ1.role}
                    </p>

                    {/* 3D Stat Embossed Counter */}
                    <div className="mt-4 pt-3 border-t border-amber-200/80 w-full flex flex-col items-center">
                      <div className="text-4xl font-black font-mono-tabular text-amber-950 drop-shadow-xs">
                        {champ1.timeframeApprovedCount}
                      </div>
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                        {rankingTimeframe === 'daily'
                          ? 'Approved Today'
                          : rankingTimeframe === 'weekly'
                          ? 'Approved in Week'
                          : rankingTimeframe === 'ytd'
                          ? `Approved in ${currentYearStr} (YTD)`
                          : 'Approved in Month'}
                      </div>
                      <div className="mt-2 text-xs font-bold px-3 py-1 rounded-full bg-amber-400/30 text-amber-950 border border-amber-400/50">
                        {champ1.attainmentPct}% of {champ1.timeframeGoal} {rankingTimeframe === 'ytd' ? 'Annual ' : ''}Goal
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 3RD PLACE — BRONZE PEDESTAL (RIGHT) */}
            {topThreeChampions[2] && (() => {
              const champ3 = topThreeChampions[2];
              return (
                <div
                  key={champ3.id}
                  onClick={() => setExpandedStaffId(champ3.id)}
                  className="group relative cursor-pointer transform hover:-translate-y-2 transition-all duration-300"
                >
                  <div
                    className="bg-gradient-to-t from-orange-100 via-orange-50/70 to-white rounded-2xl p-5 border-t-2 border-white/90 text-center relative flex flex-col items-center"
                    style={{
                      boxShadow: '0 10px 0 0 #9a3412, 0 16px 24px rgba(154,52,18,0.28)'
                    }}
                  >
                    {/* Bronze Badge */}
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-200 text-orange-950 text-[11px] font-black shadow-xs border border-orange-300 mb-3 uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5 text-orange-800" />
                      <span>#3 Bronze</span>
                    </div>

                    {/* 3D Avatar */}
                    <div className="relative mb-3">
                      <Staff3DAvatar
                        avatarId={champ3.avatarId}
                        avatarColor={champ3.avatarColor}
                        staffName={champ3.staffName}
                        size="lg"
                        withRing={true}
                        ringTier="bronze"
                        interactive={true}
                        onClick={() => handleOpenAvatarModal(champ3)}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenAvatarModal(champ3);
                        }}
                        title="Customize Avatar"
                        className="absolute -bottom-1 -right-1 p-1 rounded-full bg-white text-slate-700 shadow-md border border-slate-200 hover:bg-slate-50 transition-colors"
                      >
                        <Palette className="w-3 h-3 text-orange-700" />
                      </button>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 group-hover:text-orange-900 transition-colors">
                      {champ3.staffName}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium truncate max-w-[180px]">
                      {champ3.role}
                    </p>

                    {/* 3D Stat Embossed Counter */}
                    <div className="mt-4 pt-3 border-t border-orange-200/80 w-full flex flex-col items-center">
                      <div className="text-3xl font-black font-mono-tabular text-orange-950">
                        {champ3.timeframeApprovedCount}
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-orange-900">
                        {rankingTimeframe === 'daily'
                          ? 'Approved Today'
                          : rankingTimeframe === 'weekly'
                          ? 'Approved in Week'
                          : rankingTimeframe === 'ytd'
                          ? `Approved in ${currentYearStr} (YTD)`
                          : 'Approved in Month'}
                      </div>
                      <div className="mt-2 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-orange-200/80 text-orange-950">
                        {champ3.attainmentPct}% of {champ3.timeframeGoal} {rankingTimeframe === 'ytd' ? 'Annual ' : ''}Goal
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* CLEAN LEADERBOARD TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200 text-xs font-semibold text-slate-600 bg-slate-50">
                <th className="py-3 pl-3 pr-2">Rank</th>
                {session.role === 'manager' && <th className="py-3 px-2">Staff ID</th>}
                <th className="py-3 pr-4">Staff Name</th>
                {visibleDays.map((dayNum) => (
                  <th
                    key={dayNum}
                    onClick={() => onSelectDateIso(`${selectedMonthKey}-${String(dayNum).padStart(2, '0')}`)}
                    className={`py-3 px-2 text-center font-mono-tabular cursor-pointer transition-colors ${
                      dayNum === selectedDayNum ? 'bg-amber-100/80 text-amber-950 font-bold' : 'hover:bg-slate-100 text-slate-700'
                    }`}
                    title={`Click to select ${shortMonthLabel} ${dayNum}`}
                  >
                    {shortMonthLabel} {dayNum}
                  </th>
                ))}
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSortClick('dayTotal')}
                    className="inline-flex items-center gap-1 hover:text-indigo-700 cursor-pointer"
                  >
                    <span>Today ({selectedDateIso.slice(5)})</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSortClick('monthTotal')}
                    className="inline-flex items-center gap-1 hover:text-indigo-700 cursor-pointer"
                  >
                    <span>Approved Month Total</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-indigo-950 font-bold">
                    <span>YTD Approved</span>
                  </span>
                </th>
                <th className="py-3 px-3 text-right">Monthly Goal</th>
                <th className="py-3 px-3 text-right">Pending</th>
                <th className="py-3 pl-3 pr-3 text-right no-print">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredStaff.map((staff, idx) => {
                const canViewEntries =
                  session.role === 'manager' || (session.role === 'staff' && session.staffId === staff.id);
                const isExpanded = canViewEntries && expandedStaffId === staff.id;
                const isCurrentStaff =
                  session.role === 'staff' && session.staffId === staff.id;
                const isEditingRowGoal = editingGoalStaffId === staff.id;

                return (
                  <React.Fragment key={staff.id}>
                    <tr
                      onClick={() => {
                        if (canViewEntries) {
                          setExpandedStaffId(isExpanded ? null : staff.id);
                        }
                      }}
                      className={`transition-colors ${
                        canViewEntries ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        isCurrentStaff
                          ? 'bg-indigo-50/70'
                          : isExpanded
                          ? 'bg-slate-50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 pl-3 pr-2 text-center">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-xl font-mono-tabular font-bold text-xs shadow-xs border ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950 border-amber-300 ring-2 ring-amber-300/60'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-900 border-slate-200 ring-2 ring-slate-200'
                              : idx === 2
                              ? 'bg-orange-300 text-orange-950 border-orange-200 ring-2 ring-orange-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                      </td>
                      {session.role === 'manager' && (
                        <td className="py-3.5 px-2 font-mono-tabular text-xs font-semibold text-slate-500">
                          {staff.staffLoginId}
                        </td>
                      )}
                      <td className="py-3.5 pr-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-3">
                          <Staff3DAvatar
                            avatarId={staff.avatarId}
                            avatarColor={staff.avatarColor}
                            staffName={staff.staffName}
                            size="sm"
                            withRing={idx < 3}
                            ringTier={idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : 'none'}
                            interactive={true}
                            onClick={() => handleOpenAvatarModal(staff)}
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span>{staff.staffName}</span>
                              {isCurrentStaff && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-normal">
                              {staff.role}
                            </div>
                          </div>
                        </div>
                      </td>

                      {visibleDays.map((dayNum) => {
                        const count = staff.dailyApprovedMap[dayNum] || 0;
                        const isSelected = dayNum === selectedDayNum;
                        return (
                          <td
                            key={dayNum}
                            className={`py-3.5 px-2 text-center font-mono-tabular text-xs ${
                              isSelected ? 'bg-amber-50/70 font-bold text-amber-950' : ''
                            }`}
                          >
                            {count > 0 ? (
                              <span className="inline-block w-6 py-0.5 rounded bg-indigo-50 text-indigo-900 font-bold">
                                {count}
                              </span>
                            ) : (
                              <span className="text-slate-300">0</span>
                            )}
                          </td>
                        );
                      })}

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-emerald-700">
                        {staff.dayApprovedCount}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-bold text-slate-900 text-base">
                        {staff.monthApprovedCount}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-bold text-indigo-950 text-base bg-indigo-50/30">
                        {staff.yearApprovedCount}
                      </td>

                      <td
                        className="py-3.5 px-3 text-right font-mono-tabular text-xs"
                        onClick={(e) => {
                          if (session.role === 'manager') e.stopPropagation();
                        }}
                      >
                        {session.role === 'manager' && isEditingRowGoal ? (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min={1}
                              max={1000}
                              value={editingGoalValue}
                              onChange={(e) => setEditingGoalValue(Number(e.target.value))}
                              className="w-16 px-1.5 py-0.5 text-xs font-mono-tabular font-bold border border-indigo-500 rounded bg-white text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveStaffGoal(staff.id)}
                              className="px-2 py-0.5 text-xs font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <span className="font-semibold text-slate-700">
                              {staff.monthApprovedCount}/{staff.monthlyGoal}
                            </span>
                            {session.role === 'manager' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGoalStaffId(staff.id);
                                  setEditingGoalValue(staff.monthlyGoal);
                                }}
                                className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer no-print"
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular text-xs">
                        {staff.monthPendingCount > 0 ? (
                          <span className="text-amber-700 font-semibold">
                            {staff.monthPendingCount} pending
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>

                      <td className="py-3.5 pl-3 pr-3 text-right no-print">
                        {canViewEntries ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedStaffId(isExpanded ? null : staff.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
                          >
                            <span>{isCurrentStaff ? 'My Numbers' : 'View Numbers'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-400 bg-slate-100 rounded-md select-none"
                            title="Only the assigned user and Manager can view individual rewards and reservation numbers"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Private</span>
                          </span>
                        )}
                      </td>
                    </tr>

                    {/* EXPANDED LIST OF REWARDS NUMBERS & RESERVATION NUMBERS */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.tr
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="bg-slate-50 border-b border-slate-200"
                        >
                          <td colSpan={15} className="p-4">
                            <div className="bg-white border border-slate-200 rounded-lg p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                                <div className="text-xs font-semibold text-slate-800">
                                  Rewards Numbers Logged by {staff.staffName}
                                  {session.role === 'manager' ? ` (ID: ${staff.staffLoginId})` : ''} in{' '}
                                  {selectedMonthLabel}
                                </div>
                                <div className="text-xs text-slate-500">
                                  Only Manager-Approved numbers count toward leaderboard rank
                                </div>
                              </div>

                              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-60 overflow-y-auto">
                                {staff.monthEntries.map((entry) => (
                                  <div
                                    key={entry.entryId}
                                    className={`p-2.5 border rounded-lg flex items-center justify-between text-xs ${
                                      entry.status === 'approved'
                                        ? 'border-slate-200 bg-white'
                                        : entry.status === 'pending'
                                        ? 'border-amber-300 bg-amber-50/60'
                                        : 'border-rose-200 bg-rose-50/40 opacity-75'
                                    }`}
                                  >
                                    <div>
                                      <div className="font-mono-tabular font-bold text-slate-900">
                                        {entry.rewardsNumber}
                                      </div>
                                      <div className="text-xs font-mono-tabular font-medium text-slate-700 mt-0.5">
                                        Res #: {entry.reservationNumber}
                                      </div>
                                      <div className="text-[11px] font-mono-tabular text-slate-500">
                                        {entry.dateIso} · {entry.timestamp}
                                      </div>
                                    </div>

                                    {entry.status === 'approved' ? (
                                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                        <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                                          <UserCheck className="w-3.5 h-3.5" /> Approved
                                        </span>
                                        {session.role === 'manager' && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleOpenReassignModal(
                                                staff.id,
                                                staff.staffName,
                                                staff.staffLoginId,
                                                entry
                                              );
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded cursor-pointer transition-colors"
                                            title="Admin only: Reassign / transfer this reward to another staff member"
                                          >
                                            <ArrowRightLeft className="w-3 h-3" />
                                            <span>Reassign</span>
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                        {/* Edit, Reassign (Admin Only), & Delete for unapproved entry */}
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleOpenEditModal(staff.id, staff.staffName, entry);
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded cursor-pointer transition-colors"
                                          title="Edit reservation or rewards number before approval"
                                        >
                                          <Pencil className="w-3 h-3" />
                                          <span>Edit</span>
                                        </button>

                                        {session.role === 'manager' && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleOpenReassignModal(
                                                staff.id,
                                                staff.staffName,
                                                staff.staffLoginId,
                                                entry
                                              );
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded cursor-pointer transition-colors"
                                            title="Admin only: Reassign / transfer this reward to another staff member"
                                          >
                                            <ArrowRightLeft className="w-3 h-3" />
                                            <span>Reassign</span>
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleOpenDeleteModal(staff.id, staff.staffName, entry);
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 rounded cursor-pointer transition-colors"
                                          title="Delete this entry before approval"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          <span>Delete</span>
                                        </button>

                                        {entry.status === 'pending' ? (
                                          session.role === 'manager' ? (
                                            <div className="flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onManagerDecision(
                                                    staff.id,
                                                    entry.entryId,
                                                    'approved'
                                                  )
                                                }
                                                className="px-2 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold cursor-pointer"
                                              >
                                                Approve
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onManagerDecision(
                                                    staff.id,
                                                    entry.entryId,
                                                    'rejected'
                                                  )
                                                }
                                                className="px-2 py-1 bg-rose-100 text-rose-800 rounded text-[11px] font-semibold cursor-pointer"
                                              >
                                                Reject
                                              </button>
                                            </div>
                                          ) : (
                                            <span className="text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                                              <Clock className="w-3.5 h-3.5" /> Pending
                                            </span>
                                          )
                                        ) : (
                                          <span className="text-[11px] font-semibold text-rose-700">
                                            Rejected
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </motion.tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {/* EDIT MODAL (Only for non-approved entries) */}
      <AnimatePresence>
        {editingEntry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden"
            >
              <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-amber-400" />
                  <span className="font-bold text-sm">
                    Edit Entry ({editingEntry.staffName})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isSubmittingEdit) setEditingEntry(null);
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditSubmit} className="p-5 space-y-4">
                <p className="text-xs text-slate-600">
                  You can edit the Reservation Number, 16-Digit Guest Rewards Number, and
                  Date anytime before it is approved by the Manager.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date Received
                  </label>
                  <input
                    type="date"
                    required
                    value={editDateInput}
                    onChange={(e) => setEditDateInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular font-medium border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reservation Number
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={editResInput}
                    onChange={(e) =>
                      setEditResInput(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                      )
                    }
                    placeholder="e.g. RES-840105"
                    className="w-full px-3 py-2 text-sm font-mono-tabular font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    16-Digit Guest Rewards Number
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    minLength={16}
                    maxLength={16}
                    value={editRewardsInput}
                    onChange={(e) =>
                      setEditRewardsInput(
                        e.target.value.replace(/[^\d]/g, '').slice(0, 16)
                      )
                    }
                    placeholder="e.g. 6015995107986345"
                    className="w-full px-3 py-2 text-sm font-mono-tabular font-bold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                {editModalError && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg">
                    {editModalError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingEdit}
                    onClick={() => setEditingEntry(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingEdit}
                    className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL (Only for non-approved entries) */}
      <AnimatePresence>
        {deletingEntry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl border border-rose-200 shadow-2xl max-w-sm w-full overflow-hidden"
            >
              <div className="bg-rose-950 text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-400" />
                  <span className="font-bold text-sm">Delete Entry</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isSubmittingDelete) setDeletingEntry(null);
                  }}
                  className="text-rose-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3">
                <p className="text-xs text-slate-700">
                  Are you sure you want to delete this submission for{' '}
                  <strong>{deletingEntry.staffName}</strong>?
                </p>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                  <div>
                    <span className="text-slate-500">Reservation: </span>
                    <strong className="font-mono-tabular text-slate-900">
                      {deletingEntry.reservationNumber}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Rewards #: </span>
                    <strong className="font-mono-tabular text-indigo-950">
                      {deletingEntry.rewardsNumber}
                    </strong>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Note: Entries can only be deleted before they are approved by the Manager.
                </p>

                {deleteModalError && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg">
                    {deleteModalError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingDelete}
                    onClick={() => setDeletingEntry(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingDelete}
                    onClick={handleConfirmDelete}
                    className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingDelete ? 'Deleting...' : 'Delete Entry'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* REASSIGN / TRANSFER REWARD ENTRY MODAL (Admin / Manager Only) */}
      <AnimatePresence>
        {session.role === 'manager' && reassigningEntry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-2xl border border-indigo-200 shadow-2xl max-w-md w-full overflow-hidden"
            >
              <div className="bg-indigo-950 text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-amber-400" />
                  <span className="font-bold text-sm">Transfer / Reassign Reward Entry</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isSubmittingReassign) setReassigningEntry(null);
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmReassign} className="p-5 space-y-4">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5 font-mono-tabular">
                  <div className="flex justify-between text-slate-600">
                    <span>Reservation Number:</span>
                    <strong className="text-slate-900 font-bold">
                      {reassigningEntry.reservationNumber}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>16-Digit Rewards Number:</span>
                    <strong className="text-indigo-950 font-bold">
                      {reassigningEntry.rewardsNumber}
                    </strong>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Date &amp; Time Logged:</span>
                    <span className="text-slate-700">
                      {reassigningEntry.dateIso} at {reassigningEntry.timestamp}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Current Status:</span>
                    <span
                      className={`font-semibold capitalize ${
                        reassigningEntry.status === 'approved'
                          ? 'text-emerald-700'
                          : reassigningEntry.status === 'pending'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {reassigningEntry.status}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 pt-2 border-t border-slate-200">
                    <span>Currently Credited To:</span>
                    <strong className="text-amber-800 font-bold font-sans">
                      {reassigningEntry.staffName} ({reassigningEntry.staffLoginId})
                    </strong>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Select Correct Enroller / Staff Member to Credit:
                  </label>
                  <select
                    value={targetReassignStaffId}
                    onChange={(e) => {
                      setTargetReassignStaffId(e.target.value);
                      setReassignModalError(null);
                    }}
                    className="w-full px-3 py-2 text-sm font-semibold border border-indigo-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                  >
                    {staffRecords.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.staffName} ({s.staffLoginId}) — {s.role}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-[11px] text-slate-500">
                  Transferring this entry immediately updates leaderboard counts and daily tallies
                  across all workstations so the right person is officially credited.
                </p>

                {reassignModalError && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-lg">
                    {reassignModalError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingReassign}
                    onClick={() => setReassigningEntry(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReassign}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>{isSubmittingReassign ? 'Transferring...' : 'Transfer Credit Now'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Daily, Weekly, MTD & YTD Ranking Report Modal */}
      <RankingReportModal
        isOpen={isRankingReportOpen}
        onClose={() => setIsRankingReportOpen(false)}
        staffRecords={staffRecords}
        selectedDateIso={selectedDateIso}
        selectedMonthKey={selectedMonthKey}
        selectedMonthLabel={selectedMonthLabel}
        initialTab={reportModalTab}
      />

      {/* Select 3D Avatar Modal */}
      {avatarModalStaff && (
        <AvatarSelectionModal
          isOpen={isAvatarModalOpen}
          onClose={() => {
            setIsAvatarModalOpen(false);
            setAvatarModalStaff(null);
          }}
          staff={avatarModalStaff}
          onSaveAvatar={onUpdateStaffAvatar}
        />
      )}
    </div>
  );
};
