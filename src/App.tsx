/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import {
  AVAILABLE_MONTHS,
  generateAvailableMonths,
  getMonthMeta,
  getSystemDateIso,
  getSystemMonthKey,
  INITIAL_MANAGER_PASSWORD_HASH,
  INITIAL_STAFF_RECORDS,
  normalizeAvatarId,
  RewardNumberEntry,
  StaffMemberRecord
} from './data/hotelLoyaltyData';
import {
  ACTIVE_SESSION_TTL_MS,
  approveAllPendingEntriesInDb,
  clearAllRewardEntriesInDb,
  createRewardEntryInDb,
  createStaffMemberInDb,
  db,
  deleteRewardEntryInDb,
  editRewardEntryInDb,
  ensureOfficeSeeded,
  FirestoreActiveSessionDoc,
  FirestoreOfficeConfigDoc,
  FirestoreRewardEntryDoc,
  FirestoreStaffDoc,
  formatAurStaffId,
  handleFirestoreError,
  isSessionActive,
  OperationType,
  purgeStaleSessionsInDb,
  reassignRewardEntryStaffInDb,
  registerActiveSessionInDb,
  removeActiveSessionInDb,
  sendActiveSessionHeartbeatInDb,
  updateActiveSessionIdentifierInDb,
  updateAllStaffMonthlyGoalsInDb,
  updateManagerPasswordInDb,
  updateRewardEntryStatusInDb,
  updateStaffAvatarInDb,
  updateStaffLoginIdInDb,
  updateStaffMonthlyGoalInDb,
  updateStaffRoleInDb,
  WORKSPACE_ID
} from './services/firebaseClient';
import { AuthGatePage } from './components/AuthGatePage';
import { CustomizableTelemetryChart } from './components/CustomizableTelemetryChart';
import { AuthenticatedSession, EnrollerLeaderboard } from './components/EnrollerLeaderboard';
import { PdfReportDrawer } from './components/PdfReportDrawer';
import { PdfReportMode } from './utils/pdfReportExporter';
import { Staff3DAvatar } from './components/Staff3DAvatar';
import { RankingReportModal } from './components/RankingReportModal';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  FileDown,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Trophy
} from 'lucide-react';

export default function App() {
  const [staffDocs, setStaffDocs] = useState<FirestoreStaffDoc[]>(
    INITIAL_STAFF_RECORDS.map((s) => ({
      id: s.id,
      staffLoginId: s.staffLoginId,
      staffName: s.staffName,
      role: s.role,
      avatarColor: s.avatarColor,
      avatarId: normalizeAvatarId(s.avatarId),
      monthlyGoal: s.monthlyGoal,
      dailyGoal: s.dailyGoal,
      workspaceId: WORKSPACE_ID
    }))
  );
  const [rewardEntries, setRewardEntries] = useState<FirestoreRewardEntryDoc[]>([]);
  const [rawActiveSessions, setRawActiveSessions] = useState<FirestoreActiveSessionDoc[]>([]);
  const [heartbeatTicker, setHeartbeatTicker] = useState<number>(0);

  // Periodically refresh presence so shut-down or closed PCs immediately drop off
  useEffect(() => {
    const timer = setInterval(() => {
      setHeartbeatTicker((prev) => prev + 1);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  // Filter only sessions that have pulsed within ACTIVE_SESSION_TTL_MS (35 seconds)
  const activeSessions = useMemo(() => {
    const now = Date.now();
    return rawActiveSessions.filter(
      (s) => s.lastHeartbeat && now - s.lastHeartbeat < ACTIVE_SESSION_TTL_MS
    );
  }, [rawActiveSessions, heartbeatTicker]);

  const [managerPasswordHash, setManagerPasswordHash] = useState<string>(
    INITIAL_MANAGER_PASSWORD_HASH
  );
  const [session, setSession] = useState<AuthenticatedSession | null>(() => {
    try {
      const saved = sessionStorage.getItem('kimono_auth_session');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });
  const [workstationSessionId, setWorkstationSessionId] = useState<string>(() => {
    try {
      return sessionStorage.getItem('kimono_active_session_id') || '';
    } catch {}
    return '';
  });
  const [isSessionRegistered, setIsSessionRegistered] = useState<boolean>(() => {
    try {
      return Boolean(sessionStorage.getItem('kimono_auth_session') && sessionStorage.getItem('kimono_active_session_id'));
    } catch {}
    return false;
  });
  const sessionConfirmedInDbRef = useRef<boolean>(false);

  // Synchronize initial month and date with current system time
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => getSystemMonthKey());
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => getSystemDateIso());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isPdfDrawerOpen, setIsPdfDrawerOpen] = useState<boolean>(false);
  const [pdfInitialMode, setPdfInitialMode] = useState<PdfReportMode>('leaderboard_and_ledger');
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [isExecutiveReportOpen, setIsExecutiveReportOpen] = useState<boolean>(false);
  const [executiveReportTab, setExecutiveReportTab] = useState<'daily' | 'weekly' | 'mtd' | 'ytd'>('mtd');

  const handleOpenPdfDrawer = (mode?: PdfReportMode) => {
    setPdfInitialMode(mode || (session?.role === 'manager' ? 'leaderboard_and_ledger' : 'leaderboard_only'));
    setIsPdfDrawerOpen(true);
  };

  const handleOpenExecutiveReport = (tab: 'daily' | 'weekly' | 'mtd' | 'ytd') => {
    setExecutiveReportTab(tab);
    setIsExecutiveReportOpen(true);
  };

  // Dynamically generated available months covering current year, system month, and any months with recorded entries
  const availableMonths = useMemo(() => {
    const entryMonthKeys = rewardEntries.map((e) => e.dateIso.slice(0, 7));
    return generateAvailableMonths(entryMonthKeys);
  }, [rewardEntries]);

  const currentMonthMeta = useMemo(() => {
    return availableMonths.find((m) => m.key === selectedMonthKey) || getMonthMeta(selectedMonthKey);
  }, [availableMonths, selectedMonthKey]);

  // Automatically keep date in sync with system date as time continues (e.g. midnight rollover)
  useEffect(() => {
    const interval = setInterval(() => {
      const todayIso = getSystemDateIso();
      const todayMonth = getSystemMonthKey();
      // If the day changed and the user is on the previous day, smoothly roll to today
      setSelectedDateIso((prevDate) => {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayIso = getSystemDateIso(yesterday);
        if (prevDate === yesterdayIso) {
          setSelectedMonthKey(todayMonth);
          return todayIso;
        }
        return prevDate;
      });
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // Connect to shared Cloud Firestore backend for real-time multi-workstation sync
  useEffect(() => {
    let unsubConfig: (() => void) | undefined;
    let unsubStaff: (() => void) | undefined;
    let unsubEntries: (() => void) | undefined;
    let unsubSessions: (() => void) | undefined;

    ensureOfficeSeeded()
      .then(() => {
        // 1. Listen to Office Config (Salted SHA-256 Manager Password Hash)
        const configRef = doc(db, 'office_config', 'main');
        unsubConfig = onSnapshot(
          configRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as FirestoreOfficeConfigDoc;
              if (data.managerPasswordHash && data.managerPasswordHash.length === 64) {
                setManagerPasswordHash(data.managerPasswordHash);
              }
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, 'office_config/main');
          }
        );

        // 2. Listen to Staff Roster across workstations
        const staffQuery = query(
          collection(db, 'staff_members'),
          where('workspaceId', '==', WORKSPACE_ID)
        );
        unsubStaff = onSnapshot(
          staffQuery,
          (snap) => {
            const loadedStaff: FirestoreStaffDoc[] = [];
            snap.forEach((d) => loadedStaff.push(d.data() as FirestoreStaffDoc));
            loadedStaff.sort((a, b) => a.id.localeCompare(b.id));
            if (loadedStaff.length > 0) {
              setStaffDocs(loadedStaff);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'staff_members');
          }
        );

        // 3. Listen to Reward Entries across workstations
        const entriesQuery = query(
          collection(db, 'reward_entries'),
          where('workspaceId', '==', WORKSPACE_ID)
        );
        unsubEntries = onSnapshot(
          entriesQuery,
          (snap) => {
            const loadedEntries: FirestoreRewardEntryDoc[] = [];
            snap.forEach((d) => loadedEntries.push(d.data() as FirestoreRewardEntryDoc));
            loadedEntries.sort((a, b) => {
              if (b.dateIso !== a.dateIso) return b.dateIso.localeCompare(a.dateIso);
              return b.timestamp.localeCompare(a.timestamp);
            });
            setRewardEntries(loadedEntries);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'reward_entries');
          }
        );

        // 4. Listen to Currently Signed-In Users across workstations
        const sessionsQuery = query(
          collection(db, 'active_sessions'),
          where('workspaceId', '==', WORKSPACE_ID)
        );
        unsubSessions = onSnapshot(
          sessionsQuery,
          (snap) => {
            const loadedSessions: FirestoreActiveSessionDoc[] = [];
            snap.forEach((d) => loadedSessions.push(d.data() as FirestoreActiveSessionDoc));
            setRawActiveSessions(loadedSessions);
            // Proactively purge any dead sessions left behind by closed/shut down PCs
            purgeStaleSessionsInDb(loadedSessions).catch(() => {});
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'active_sessions');
          }
        );
      })
      .catch((err) => {
        console.error('Initialization error:', err);
      });

    return () => {
      if (unsubConfig) unsubConfig();
      if (unsubStaff) unsubStaff();
      if (unsubEntries) unsubEntries();
      if (unsubSessions) unsubSessions();
    };
  }, []);

  // Combine staff documents + reward entry documents into StaffMemberRecord[]
  const staffRecords: StaffMemberRecord[] = staffDocs.map((s) => {
    const entriesForStaff: RewardNumberEntry[] = rewardEntries
      .filter((e) => e.staffId === s.id)
      .map((e) => ({
        entryId: e.entryId,
        reservationNumber: e.reservationNumber,
        rewardsNumber: e.rewardsNumber,
        dateIso: e.dateIso,
        timestamp: e.timestamp,
        status: e.status,
        reviewedBy: e.reviewedBy
      }));

    return {
      id: s.id,
      staffLoginId: s.staffLoginId,
      staffName: s.staffName,
      role: s.role,
      avatarColor: s.avatarColor,
      avatarId: normalizeAvatarId(s.avatarId),
      monthlyGoal: s.monthlyGoal,
      dailyGoal: s.dailyGoal,
      entries: entriesForStaff
    };
  });

  const handleSignOut = async () => {
    const idToRemove = workstationSessionId;
    const wasRegistered = isSessionRegistered;
    sessionConfirmedInDbRef.current = false;
    setIsSessionRegistered(false);
    setSession(null);
    setWorkstationSessionId('');
    try {
      sessionStorage.removeItem('kimono_auth_session');
      sessionStorage.removeItem('kimono_active_session_id');
    } catch {
      // Ignore storage errors
    }
    if (wasRegistered && idToRemove) {
      await removeActiveSessionInDb(idToRemove);
    }
  };

  // Immediate keep-alive heartbeat while a user has their session open on this workstation
  useEffect(() => {
    if (!session || !isSessionRegistered || !workstationSessionId) return;

    // Send immediate initial keep-alive pulse
    sendActiveSessionHeartbeatInDb(workstationSessionId).catch(() => {});

    // Repeat pulse every 15 seconds
    const interval = setInterval(() => {
      sendActiveSessionHeartbeatInDb(workstationSessionId).catch(() => {});
    }, 15000);

    // Also pulse whenever user interacts or returns to the tab
    let lastActivityPulse = Date.now();
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastActivityPulse > 15000) {
        lastActivityPulse = now;
        sendActiveSessionHeartbeatInDb(workstationSessionId).catch(() => {});
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendActiveSessionHeartbeatInDb(workstationSessionId).catch(() => {});
      }
    };

    window.addEventListener('focus', handleActivity);
    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('click', handleActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleActivity);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('click', handleActivity);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [session, isSessionRegistered, workstationSessionId]);

  // Immediate cleanup when a user closes their tab, browser, or shuts down their workstation
  useEffect(() => {
    const cleanUpSession = () => {
      let storedId: string | null = null;
      try {
        storedId = sessionStorage.getItem('kimono_active_session_id');
      } catch {}
      const sid = workstationSessionId || storedId;
      if (sid && (isSessionRegistered || storedId)) {
        removeActiveSessionInDb(sid).catch(() => {});
      }
      try {
        sessionStorage.removeItem('kimono_active_session_id');
        sessionStorage.removeItem('kimono_auth_session');
      } catch {}
    };

    window.addEventListener('beforeunload', cleanUpSession);
    window.addEventListener('pagehide', cleanUpSession);

    return () => {
      window.removeEventListener('beforeunload', cleanUpSession);
      window.removeEventListener('pagehide', cleanUpSession);
    };
  }, [workstationSessionId, isSessionRegistered]);

  // Detect if an admin on another workstation explicitly deleted this session
  useEffect(() => {
    if (!session || !isSessionRegistered || !workstationSessionId) {
      sessionConfirmedInDbRef.current = false;
      return;
    }

    const existsInDb = rawActiveSessions.some((s) => s.sessionId === workstationSessionId);

    if (existsInDb) {
      sessionConfirmedInDbRef.current = true;
    } else if (sessionConfirmedInDbRef.current && rawActiveSessions.length > 0) {
      // Session was previously verified in the database, but was explicitly deleted remotely by an admin
      sessionConfirmedInDbRef.current = false;
      setIsSessionRegistered(false);
      setSession(null);
      setWorkstationSessionId('');
      try {
        sessionStorage.removeItem('kimono_auth_session');
        sessionStorage.removeItem('kimono_active_session_id');
      } catch {}
      setNoticeBanner('Your workstation was remotely signed out by the Manager.');
      setTimeout(() => setNoticeBanner(null), 6000);
    }
  }, [rawActiveSessions, session, isSessionRegistered, workstationSessionId]);

  // Shift inactivity timeout: Managers NEVER auto-logout on idle. Staff get a generous 8-hour shift duration.
  useEffect(() => {
    if (!session) return;
    if (session.role === 'manager') return; // Managers stay continuously logged in during their shift

    const SHIFT_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 hours
    let idleTimer: ReturnType<typeof setTimeout>;

    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        handleSignOut();
      }, SHIFT_TIMEOUT_MS);
    };

    const activityEvents = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click'
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, resetIdleTimer, { passive: true })
    );
    resetIdleTimer();

    return () => {
      clearTimeout(idleTimer);
      activityEvents.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [session]);

  // Full-Screen Auth Gate: No user can access the app until authenticated
  if (!session) {
    return (
      <AuthGatePage
        staffRecords={staffRecords}
        activeSessions={activeSessions}
        managerPasswordHash={managerPasswordHash}
        onAuthenticatedStaff={async (staff) => {
          const newSessionId = `SESS-${staff.id}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
          const staffSession: AuthenticatedSession = {
            role: 'staff',
            staffId: staff.id,
            staffName: staff.staffName,
            staffLoginId: staff.staffLoginId
          };
          await registerActiveSessionInDb(
            newSessionId,
            'staff',
            staff.id,
            staff.staffName,
            staff.staffLoginId
          );
          try {
            sessionStorage.setItem('kimono_auth_session', JSON.stringify(staffSession));
            sessionStorage.setItem('kimono_active_session_id', newSessionId);
          } catch {}
          sessionConfirmedInDbRef.current = true;
          setWorkstationSessionId(newSessionId);
          setSession(staffSession);
          setIsSessionRegistered(true);
          return true;
        }}
        onAuthenticatedManager={async (email) => {
          const newSessionId = `SESS-MGR-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
          const managerSession: AuthenticatedSession = { role: 'manager', email };
          await registerActiveSessionInDb(
            newSessionId,
            'manager',
            'MANAGER',
            'Manager',
            'MANAGER'
          );
          try {
            sessionStorage.setItem('kimono_auth_session', JSON.stringify(managerSession));
            sessionStorage.setItem('kimono_active_session_id', newSessionId);
          } catch {}
          sessionConfirmedInDbRef.current = true;
          setWorkstationSessionId(newSessionId);
          setSession(managerSession);
          setIsSessionRegistered(true);
          return true;
        }}
      />
    );
  }

  const handleMonthChange = (newMonthKey: string) => {
    setSelectedMonthKey(newMonthKey);
    const systemMonth = getSystemMonthKey();
    if (newMonthKey === systemMonth) {
      // If switching to current month, select today's system date
      setSelectedDateIso(getSystemDateIso());
    } else {
      // If switching to past or future month, default to day 1 of that month
      setSelectedDateIso(`${newMonthKey}-01`);
    }
  };

  const handleSelectDateIso = (newDateIso: string) => {
    setSelectedDateIso(newDateIso);
    const newMonthKey = newDateIso.slice(0, 7);
    if (newMonthKey && newMonthKey !== selectedMonthKey) {
      setSelectedMonthKey(newMonthKey);
    }
  };

  // User triggers manual app refresh & system date resync
  const handleRefreshApp = async () => {
    setIsRefreshing(true);
    const todayIso = getSystemDateIso();
    const todayMonth = getSystemMonthKey();

    // 1. Re-sync with current system date and month
    setSelectedMonthKey(todayMonth);
    setSelectedDateIso(todayIso);

    // 2. Renew keep-alive workstation heartbeat in Firestore
    if (workstationSessionId) {
      await sendActiveSessionHeartbeatInDb(workstationSessionId).catch(() => {});
    }

    // 3. Proactively clean up offline sessions
    await purgeStaleSessionsInDb(rawActiveSessions).catch(() => {});

    // 4. Trigger re-render of presence and charts
    setHeartbeatTicker((prev) => prev + 1);

    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    setTimeout(() => {
      setIsRefreshing(false);
      setNoticeBanner(
        `Application refreshed & synchronized to system date (${todayIso} at ${nowTime}).`
      );
      setTimeout(() => setNoticeBanner(null), 4500);
    }, 500);
  };

  // Staff submits a new 16-digit Rewards Number with Reservation Number -> saved as 'pending' in Firestore
  const handleSubmitStaffRewardNumber = async (
    staffId: string,
    reservationNumber: string,
    rewardsNumber: string,
    dateIso: string
  ) => {
    const cleanNumber = rewardsNumber.replace(/\s+/g, '');
    if (!/^\d{16}$/.test(cleanNumber)) return;

    // Global uniqueness safeguard across all non-rejected entries
    const alreadyExists = staffRecords.some((s) =>
      s.entries.some(
        (e) =>
          e.status !== 'rejected' &&
          e.rewardsNumber.replace(/\s+/g, '') === cleanNumber
      )
    );
    if (alreadyExists) return;

    const targetStaff = staffRecords.find((s) => s.id === staffId) || staffRecords[0];

    await createRewardEntryInDb(targetStaff.id, reservationNumber, cleanNumber, dateIso);

    if (dateIso.slice(0, 7) !== selectedMonthKey) {
      setSelectedMonthKey(dateIso.slice(0, 7));
    }

    setNoticeBanner(
      `Submitted Rewards # ${cleanNumber} (Reservation # ${reservationNumber}) under ${targetStaff.staffName}. Synced to all workstations — Pending Manager Approval.`
    );
    setTimeout(() => setNoticeBanner(null), 5000);
  };

  // Staff or Manager Edits an Unapproved Rewards Number / Reservation Number entry in Firestore
  const handleEditStaffRewardNumber = async (
    entryId: string,
    newReservationNumber: string,
    newRewardsNumber: string,
    newDateIso?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const cleanNumber = newRewardsNumber.replace(/\s+/g, '');
    if (!/^\d{16}$/.test(cleanNumber)) {
      return { success: false, error: 'Rewards number must be exactly 16 digits.' };
    }

    // Check duplicate against other entries
    const duplicate = staffRecords.some((s) =>
      s.entries.some(
        (e) =>
          e.entryId !== entryId &&
          e.status !== 'rejected' &&
          e.rewardsNumber.replace(/\s+/g, '') === cleanNumber
      )
    );
    if (duplicate) {
      return {
        success: false,
        error: `Duplicate Blocked: Rewards Number ${cleanNumber} is already recorded in the system.`
      };
    }

    const res = await editRewardEntryInDb(
      entryId,
      newReservationNumber,
      cleanNumber,
      newDateIso
    );

    if (res.success) {
      setNoticeBanner(
        `Updated entry: Reservation # ${newReservationNumber.toUpperCase()} · Rewards # ${cleanNumber}. Synced across all workstations.`
      );
      setTimeout(() => setNoticeBanner(null), 5000);
    } else if (res.error) {
      setNoticeBanner(res.error);
      setTimeout(() => setNoticeBanner(null), 5000);
    }
    return res;
  };

  // Staff or Manager Deletes an Unapproved Rewards Number entry from Firestore
  const handleDeleteStaffRewardNumber = async (
    entryId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const res = await deleteRewardEntryInDb(entryId);
    if (res.success) {
      setNoticeBanner('Entry deleted successfully from all workstations.');
      setTimeout(() => setNoticeBanner(null), 4000);
    } else if (res.error) {
      setNoticeBanner(res.error);
      setTimeout(() => setNoticeBanner(null), 4000);
    }
    return res;
  };

  // Reassign / Transfer a Reward Entry to another staff member (Admin / Manager only)
  const handleReassignRewardStaff = async (
    entryId: string,
    newStaffId: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (session?.role !== 'manager') {
      return {
        success: false,
        error: 'Unauthorized: Only the admin / manager is allowed to reassign reward entries.'
      };
    }
    const targetStaff = staffRecords.find((s) => s.id === newStaffId);
    if (!targetStaff) {
      return { success: false, error: 'Target staff member was not found.' };
    }

    const res = await reassignRewardEntryStaffInDb(entryId, newStaffId);
    if (res.success) {
      setNoticeBanner(
        `Reward entry successfully reassigned and credited to ${targetStaff.staffName} (${targetStaff.staffLoginId}). Synced to all workstations.`
      );
      setTimeout(() => setNoticeBanner(null), 5000);
    } else if (res.error) {
      setNoticeBanner(res.error);
      setTimeout(() => setNoticeBanner(null), 5000);
    }
    return res;
  };

  // Manager Approves or Rejects a single entry in Firestore
  const handleManagerDecision = async (
    _staffId: string,
    entryId: string,
    decision: 'approved' | 'rejected'
  ) => {
    await updateRewardEntryStatusInDb(entryId, decision);

    setNoticeBanner(
      decision === 'approved'
        ? 'Entry approved! Official leaderboard total updated across all workstations.'
        : 'Entry rejected by Manager and excluded from the leaderboard.'
    );
    setTimeout(() => setNoticeBanner(null), 4000);
  };

  // Manager Approves All Pending Entries in Firestore
  const handleManagerApproveAll = async () => {
    await approveAllPendingEntriesInDb(staffRecords);
    setNoticeBanner(
      'All pending staff rewards numbers have been approved by Manager across all workstations.'
    );
    setTimeout(() => setNoticeBanner(null), 4000);
  };

  // Manager Creates a New Staff Member & Assigns a Unique Login ID in Firestore
  const handleCreateStaffMember = async (
    staffName: string,
    staffLoginId: string,
    role: string,
    monthlyGoal: number
  ) => {
    await createStaffMemberInDb(
      staffName,
      staffLoginId,
      role,
      monthlyGoal,
      staffRecords.length
    );
    setNoticeBanner(
      `Created new staff member "${staffName}" with Login ID "${staffLoginId.toUpperCase()}". Synced to all workstations.`
    );
    setTimeout(() => setNoticeBanner(null), 5000);
  };

  // Manager or Staff Resets/Updates an Existing Staff Member's Login ID (with AUR- prefix) in Firestore
  const handleUpdateStaffLoginId = async (staffId: string, newLoginId: string) => {
    const cleanId = formatAurStaffId(newLoginId);
    const target = staffRecords.find((s) => s.id === staffId);
    await updateStaffLoginIdInDb(staffId, cleanId);

    if (session.role === 'staff' && session.staffId === staffId) {
      setSession({
        ...session,
        staffLoginId: cleanId
      });
      await updateActiveSessionIdentifierInDb(workstationSessionId, cleanId);
    }

    setNoticeBanner(
      `Staff Login ID for ${target?.staffName || 'staff member'} has been updated to "${cleanId}" across all workstations.`
    );
    setTimeout(() => setNoticeBanner(null), 5000);
  };

  // Staff or Manager Updates Staff Member's 3D Avatar & Color in Firestore
  const handleUpdateStaffAvatar = async (
    staffId: string,
    avatarId: string,
    avatarColor?: string
  ) => {
    const res = await updateStaffAvatarInDb(staffId, avatarId, avatarColor);
    if (res.success) {
      const target = staffRecords.find((s) => s.id === staffId);
      setNoticeBanner(
        `Avatar for ${target?.staffName || 'staff member'} updated and synced to all workstations!`
      );
      setTimeout(() => setNoticeBanner(null), 4000);
    }
    return res;
  };

  // Manager Updates Role / Title for a Staff Member in Firestore
  const handleUpdateStaffRole = async (staffId: string, newRole: string) => {
    const target = staffRecords.find((s) => s.id === staffId);
    await updateStaffRoleInDb(staffId, newRole);
    setNoticeBanner(
      `Updated role for ${target?.staffName || 'staff member'} to "${newRole}" across all workstations.`
    );
    setTimeout(() => setNoticeBanner(null), 4000);
  };

  // Manager Updates Monthly Goal for a Single Staff Member in Firestore
  const handleUpdateStaffMonthlyGoal = async (staffId: string, newMonthlyGoal: number) => {
    const target = staffRecords.find((s) => s.id === staffId);
    await updateStaffMonthlyGoalInDb(staffId, newMonthlyGoal);
    setNoticeBanner(
      `Updated Monthly Goal for ${target?.staffName || 'staff member'} to ${newMonthlyGoal} across all workstations.`
    );
    setTimeout(() => setNoticeBanner(null), 4000);
  };

  // Manager Updates Monthly Goal for ALL Staff Members at Once in Firestore
  const handleUpdateAllStaffMonthlyGoals = async (newMonthlyGoal: number) => {
    await updateAllStaffMonthlyGoalsInDb(staffRecords, newMonthlyGoal);
    setNoticeBanner(
      `Updated Monthly Goal for all ${staffRecords.length} staff members to ${newMonthlyGoal} across all workstations.`
    );
    setTimeout(() => setNoticeBanner(null), 4000);
  };

  // Manager Updates Their Unique Password in Firestore
  const handleChangeManagerPassword = async (newPassword: string) => {
    await updateManagerPasswordInDb(newPassword);
    setNoticeBanner(
      'Manager password updated across all workstations! Use your new password next time you sign in.'
    );
    setTimeout(() => setNoticeBanner(null), 5000);
  };

  // Manager Clears All Reward Entries in Firestore
  const handleClearAllEntries = async () => {
    await clearAllRewardEntriesInDb();
    setNoticeBanner(
      'All recorded reward entries have been cleared across all workstations. Every staff member is now at 0.'
    );
    setTimeout(() => setNoticeBanner(null), 5000);
  };

  // Manager Remotely Signs Out Another User Session Across Workstations
  const handleManagerForceSignOutUser = async (targetSession: FirestoreActiveSessionDoc) => {
    if (targetSession.sessionId === workstationSessionId) {
      await handleSignOut();
      return;
    }
    await removeActiveSessionInDb(targetSession.sessionId);
    setNoticeBanner(
      `Signed out ${targetSession.displayName} remotely. Their workstation has been returned to the Sign-In screen.`
    );
    setTimeout(() => setNoticeBanner(null), 5000);
  };

  // Summary Metrics (Strictly Approved vs Pending)
  const currentYearStr = selectedDateIso.slice(0, 4);

  // Month-to-Date (MTD) Metrics
  const totalMonthApproved = staffRecords.reduce(
    (sum, s) =>
      sum +
      s.entries.filter(
        (e) => e.dateIso.startsWith(selectedMonthKey) && e.status === 'approved'
      ).length,
    0
  );
  const totalMonthGoal = staffRecords.reduce((sum, s) => sum + s.monthlyGoal, 0);
  const mtdAttainmentPct = Math.round((totalMonthApproved / (totalMonthGoal || 1)) * 100);

  // Year-to-Date (YTD) Metrics
  const totalYearApproved = staffRecords.reduce(
    (sum, s) =>
      sum +
      s.entries.filter(
        (e) => e.dateIso.startsWith(currentYearStr) && e.status === 'approved'
      ).length,
    0
  );
  const totalYearGoal = totalMonthGoal * 12;
  const ytdAttainmentPct = Math.round((totalYearApproved / (totalYearGoal || 1)) * 100);

  // Daily & Pending Metrics
  const totalDayApproved = staffRecords.reduce(
    (sum, s) =>
      sum +
      s.entries.filter(
        (e) => e.dateIso === selectedDateIso && e.status === 'approved'
      ).length,
    0
  );

  const totalPendingCount = staffRecords.reduce(
    (sum, s) => sum + s.entries.filter((e) => e.status === 'pending').length,
    0
  );

  // Ranked by MTD (Month-To-Date)
  const rankedByMtd = [...staffRecords]
    .map((s) => {
      const monthCount = s.entries.filter(
        (e) => e.dateIso.startsWith(selectedMonthKey) && e.status === 'approved'
      ).length;
      const dayCount = s.entries.filter(
        (e) => e.dateIso === selectedDateIso && e.status === 'approved'
      ).length;
      const attainmentPct = Math.round((monthCount / (s.monthlyGoal || 1)) * 100);
      return {
        ...s,
        monthCount,
        dayCount,
        attainmentPct
      };
    })
    .sort((a, b) =>
      b.monthCount !== a.monthCount ? b.monthCount - a.monthCount : b.dayCount - a.dayCount
    );

  const topMtdLeader = rankedByMtd[0] || null;
  const secondMtd = rankedByMtd[1] || null;
  const thirdMtd = rankedByMtd[2] || null;

  // Ranked by YTD (Year-To-Date)
  const rankedByYtd = [...staffRecords]
    .map((s) => {
      const yearCount = s.entries.filter(
        (e) => e.dateIso.startsWith(currentYearStr) && e.status === 'approved'
      ).length;
      const annualGoal = s.monthlyGoal * 12;
      const attainmentPct = Math.round((yearCount / (annualGoal || 1)) * 100);
      return {
        ...s,
        yearCount,
        annualGoal,
        attainmentPct
      };
    })
    .sort((a, b) => b.yearCount - a.yearCount);

  const topYtdLeader = rankedByYtd[0] || null;
  const secondYtd = rankedByYtd[1] || null;
  const thirdYtd = rankedByYtd[2] || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900">
      {/* Clean Top Bar Contract */}
      <header className="bg-slate-950 text-white border-b border-slate-800 px-6 py-4 flex items-center justify-between sticky top-0 z-30 no-print">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="text-xl font-semibold tracking-tight text-amber-400 font-display whitespace-nowrap"
        >
          Kimono
        </a>

        <div className="hidden md:flex items-center gap-6 text-xs text-slate-300">
          <span>
            Signed In:{' '}
            <strong className="text-white">
              {session.role === 'staff' ? session.staffName : 'Manager'}
            </strong>
          </span>
          <span>·</span>
          <span>
            Pending Manager Approval:{' '}
            <strong className="text-amber-400 font-mono-tabular">
              {totalPendingCount}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Refresh App Button */}
          <button
            type="button"
            onClick={handleRefreshApp}
            disabled={isRefreshing}
            title="Refresh app data and sync with system date"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 hover:text-white border border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <select
            value={selectedMonthKey}
            onChange={(e) => handleMonthChange(e.target.value)}
            aria-label="Select Month"
            className="px-3 py-2 text-xs font-semibold bg-slate-800 text-amber-300 border border-slate-700 rounded-lg focus:outline-none cursor-pointer"
          >
            {availableMonths.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleOpenPdfDrawer()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{session.role === 'manager' ? 'Export Audit PDF' : 'Export PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock / Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-6 py-8 space-y-8">
        <AnimatePresence>
          {noticeBanner && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-emerald-950 text-white px-5 py-3.5 rounded-xl flex items-center justify-between text-xs border border-emerald-700 shadow-xs no-print"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-medium">{noticeBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setNoticeBanner(null)}
                className="text-emerald-200 hover:text-white underline ml-4 cursor-pointer"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3D EXECUTIVE MTD & YTD OVERALL WINNERS & PERFORMANCE SHOWCASE */}
        <section className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 3D CARD 1: MTD (MONTH-TO-DATE) OVERALL WINNER & PERFORMANCE */}
            <div
              className="relative overflow-hidden rounded-3xl p-6 bg-gradient-to-br from-amber-50/90 via-white to-amber-100/40 border-2 border-amber-300 transition-all duration-300 hover:shadow-xl"
              style={{
                boxShadow: '0 12px 0 0 #b45309, 0 20px 30px rgba(180,83,9,0.18)'
              }}
            >
              {/* Background ambient glow */}
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-amber-400/20 rounded-full blur-2xl pointer-events-none" />

              <div className="relative flex flex-col justify-between h-full space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-amber-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider shadow-xs flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 fill-slate-950 text-slate-950" />
                      <span>MTD Overall Winner</span>
                    </span>
                    <span className="text-xs font-semibold text-amber-900">
                      {currentMonthMeta.label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenExecutiveReport('mtd')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-950 bg-amber-200/70 hover:bg-amber-300 px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-amber-300 no-print"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    <span>MTD Report</span>
                  </button>
                </div>

                {topMtdLeader ? (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="shrink-0">
                      <Staff3DAvatar
                        avatarId={topMtdLeader.avatarId}
                        avatarColor={topMtdLeader.avatarColor}
                        staffName={topMtdLeader.staffName}
                        size="xl"
                        withRing={true}
                        ringTier="gold"
                      />
                    </div>

                    <div className="flex-1 text-center sm:text-left min-w-0">
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <h3 className="text-xl font-black text-slate-950 truncate">
                          {topMtdLeader.staffName}
                        </h3>
                        {session.role === 'manager' && (
                          <span className="text-[11px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-amber-200/80 text-amber-950">
                            {topMtdLeader.staffLoginId}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-600 mt-0.5">
                        {topMtdLeader.role}
                      </p>

                      <div className="mt-3 flex items-baseline gap-2">
                        <span className="text-4xl font-black font-mono-tabular text-amber-950 drop-shadow-xs">
                          {topMtdLeader.monthCount}
                        </span>
                        <span className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                          Verified Rewards This Month
                        </span>
                      </div>

                      <div className="mt-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-amber-950 mb-1">
                          <span>Month Goal Progress</span>
                          <span>
                            {topMtdLeader.attainmentPct}% ({topMtdLeader.monthCount} / {topMtdLeader.monthlyGoal})
                          </span>
                        </div>
                        <div className="w-full bg-amber-200/60 h-2.5 rounded-full overflow-hidden border border-amber-300">
                          <div
                            className="bg-gradient-to-r from-amber-500 to-amber-600 h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(100, Math.max(5, topMtdLeader.attainmentPct))}%`
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-6 text-center text-sm font-semibold text-slate-500">
                    No approved entries recorded yet for {currentMonthMeta.label}
                  </div>
                )}

                {/* MTD Runner Ups Strip */}
                <div className="pt-3 border-t border-amber-200/60 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Podium:
                    </span>
                    {secondMtd && (
                      <span className="font-semibold text-slate-800 flex items-center gap-1">
                        <span className="text-slate-400">🥈</span>
                        <span>{secondMtd.staffName}:</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {secondMtd.monthCount}
                        </strong>
                      </span>
                    )}
                    {thirdMtd && (
                      <span className="font-semibold text-slate-800 flex items-center gap-1">
                        <span className="text-orange-500">🥉</span>
                        <span>{thirdMtd.staffName}:</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {thirdMtd.monthCount}
                        </strong>
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-amber-900 font-mono-tabular font-bold">
                    Team: {totalMonthApproved} verified
                  </span>
                </div>
              </div>
            </div>

            {/* 3D CARD 2: YTD (YEAR-TO-DATE) OVERALL GRAND CHAMPION & ANNUAL PERFORMANCE */}
            <div
              className="relative overflow-hidden rounded-3xl p-6 bg-gradient-to-br from-indigo-50/90 via-white to-purple-100/40 border-2 border-indigo-300 transition-all duration-300 hover:shadow-xl"
              style={{
                boxShadow: '0 12px 0 0 #3730a3, 0 20px 30px rgba(55,48,163,0.18)'
              }}
            >
              {/* Background ambient glow */}
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-indigo-400/20 rounded-full blur-2xl pointer-events-none" />

              <div className="relative flex flex-col justify-between h-full space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-indigo-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-black uppercase tracking-wider shadow-xs flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 fill-white text-white" />
                      <span>YTD Grand Champion</span>
                    </span>
                    <span className="text-xs font-semibold text-indigo-900">
                      Year {currentYearStr} to Date
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenExecutiveReport('ytd')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-950 bg-indigo-200/70 hover:bg-indigo-300 px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-indigo-300 no-print"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    <span>YTD Report</span>
                  </button>
                </div>

                {topYtdLeader ? (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="shrink-0">
                      <Staff3DAvatar
                        avatarId={topYtdLeader.avatarId}
                        avatarColor={topYtdLeader.avatarColor}
                        staffName={topYtdLeader.staffName}
                        size="xl"
                        withRing={true}
                        ringTier="gold"
                      />
                    </div>

                    <div className="flex-1 text-center sm:text-left min-w-0">
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <h3 className="text-xl font-black text-slate-950 truncate">
                          {topYtdLeader.staffName}
                        </h3>
                        {session.role === 'manager' && (
                          <span className="text-[11px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-indigo-200/80 text-indigo-950">
                            {topYtdLeader.staffLoginId}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-600 mt-0.5">
                        {topYtdLeader.role}
                      </p>

                      <div className="mt-3 flex items-baseline gap-2">
                        <span className="text-4xl font-black font-mono-tabular text-indigo-950 drop-shadow-xs">
                          {topYtdLeader.yearCount}
                        </span>
                        <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider">
                          Verified Rewards in {currentYearStr} (YTD)
                        </span>
                      </div>

                      <div className="mt-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-indigo-950 mb-1">
                          <span>Annual Goal Pace</span>
                          <span>
                            {topYtdLeader.attainmentPct}% ({topYtdLeader.yearCount} / {topYtdLeader.annualGoal})
                          </span>
                        </div>
                        <div className="w-full bg-indigo-200/60 h-2.5 rounded-full overflow-hidden border border-indigo-300">
                          <div
                            className="bg-gradient-to-r from-indigo-600 to-purple-600 h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(100, Math.max(5, topYtdLeader.attainmentPct))}%`
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-6 text-center text-sm font-semibold text-slate-500">
                    No approved entries recorded yet for {currentYearStr}
                  </div>
                )}

                {/* YTD Runner Ups Strip */}
                <div className="pt-3 border-t border-indigo-200/60 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Podium:
                    </span>
                    {secondYtd && (
                      <span className="font-semibold text-slate-800 flex items-center gap-1">
                        <span className="text-slate-400">🥈</span>
                        <span>{secondYtd.staffName}:</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {secondYtd.yearCount}
                        </strong>
                      </span>
                    )}
                    {thirdYtd && (
                      <span className="font-semibold text-slate-800 flex items-center gap-1">
                        <span className="text-orange-500">🥉</span>
                        <span>{thirdYtd.staffName}:</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {thirdYtd.yearCount}
                        </strong>
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-indigo-900 font-mono-tabular font-bold">
                    Team: {totalYearApproved} verified
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Telemetry Ribbon: Today, Team MTD, Team YTD, and Pending Queue */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Approved on {selectedDateIso}
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black font-mono-tabular text-slate-900">
                    {totalDayApproved}
                  </span>
                  <span className="text-xs text-emerald-700 font-semibold">daily verified</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Calendar className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Team MTD ({currentMonthMeta.label})
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black font-mono-tabular text-amber-950">
                    {totalMonthApproved}
                  </span>
                  <span className="text-xs text-slate-500">
                    / {totalMonthGoal} ({mtdAttainmentPct}%)
                  </span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Team YTD (Annual {currentYearStr})
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black font-mono-tabular text-indigo-950">
                    {totalYearApproved}
                  </span>
                  <span className="text-xs text-slate-500">
                    / {totalYearGoal} ({ytdAttainmentPct}%)
                  </span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200">
                <Award className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-300 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                  Awaiting Manager Approval
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black font-mono-tabular text-amber-800">
                    {totalPendingCount}
                  </span>
                  <span className="text-xs text-amber-700 font-medium">Pending Review</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-800 border border-amber-300">
                <Clock className="w-5 h-5" />
              </div>
            </div>
          </div>
        </section>

        {/* Workspace + Leaderboard */}
        <EnrollerLeaderboard
          staffRecords={staffRecords}
          session={session}
          onLogout={handleSignOut}
          selectedMonthKey={selectedMonthKey}
          selectedMonthLabel={currentMonthMeta.label}
          daysInMonth={currentMonthMeta.daysInMonth}
          selectedDateIso={selectedDateIso}
          onSelectDateIso={handleSelectDateIso}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onSubmitStaffRewardNumber={handleSubmitStaffRewardNumber}
          onEditStaffRewardNumber={handleEditStaffRewardNumber}
          onDeleteStaffRewardNumber={handleDeleteStaffRewardNumber}
          onReassignRewardStaff={handleReassignRewardStaff}
          onManagerDecision={handleManagerDecision}
          onManagerApproveAll={handleManagerApproveAll}
          onCreateStaffMember={handleCreateStaffMember}
          onUpdateStaffLoginId={handleUpdateStaffLoginId}
          onUpdateStaffRole={handleUpdateStaffRole}
          onUpdateStaffMonthlyGoal={handleUpdateStaffMonthlyGoal}
          onUpdateAllStaffMonthlyGoals={handleUpdateAllStaffMonthlyGoals}
          managerPasswordHash={managerPasswordHash}
          onChangeManagerPassword={handleChangeManagerPassword}
          onClearAllEntries={handleClearAllEntries}
          activeSessions={activeSessions}
          currentWorkstationSessionId={workstationSessionId}
          onForceSignOutSession={handleManagerForceSignOutUser}
          onUpdateStaffAvatar={handleUpdateStaffAvatar}
          onOpenAdminPdfAudit={
            session.role === 'manager' ? () => handleOpenPdfDrawer('ledger_only') : undefined
          }
        />

        {/* Visual Bar & Daily Trend Chart */}
        <CustomizableTelemetryChart
          staffRecords={staffRecords}
          monthKey={selectedMonthKey}
          monthLabel={currentMonthMeta.label}
          daysInMonth={currentMonthMeta.daysInMonth}
          selectedDateIso={selectedDateIso}
        />
      </main>

      <footer className="bg-white border-t border-slate-200 px-6 py-4 mt-12 text-xs text-slate-500">
        <div className="max-w-[1380px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            Kimono · Manager Approval Required for All Entries
          </span>
          <button
            type="button"
            onClick={() => handleOpenPdfDrawer()}
            className="hover:text-slate-900 underline no-print cursor-pointer"
          >
            {session.role === 'manager'
              ? 'Download Master Audit PDF Report (All Entries)'
              : 'Download Approved PDF Report'}
          </button>
        </div>
      </footer>

      <PdfReportDrawer
        isOpen={isPdfDrawerOpen}
        onClose={() => setIsPdfDrawerOpen(false)}
        monthKey={selectedMonthKey}
        monthLabel={currentMonthMeta.label}
        selectedDateIso={selectedDateIso}
        staffRecords={staffRecords}
        includeStaffIds={session.role === 'manager'}
        viewerRole={session.role}
        currentStaffId={session.role === 'staff' ? session.staffId : undefined}
        initialReportMode={pdfInitialMode}
        onExportComplete={(filename) => {
          setNoticeBanner(`Downloaded PDF Report (${filename}).`);
          setTimeout(() => setNoticeBanner(null), 5000);
        }}
      />

      {/* Executive Ranking Report Modal (Daily, Weekly, MTD, YTD) */}
      <RankingReportModal
        isOpen={isExecutiveReportOpen}
        onClose={() => setIsExecutiveReportOpen(false)}
        staffRecords={staffRecords}
        selectedDateIso={selectedDateIso}
        selectedMonthKey={selectedMonthKey}
        selectedMonthLabel={currentMonthMeta.label}
        initialTab={executiveReportTab}
      />
    </div>
  );
}
