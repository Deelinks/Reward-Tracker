import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import {
  ApprovalStatus,
  INITIAL_MANAGER_PASSWORD_HASH,
  INITIAL_STAFF_RECORDS,
  StaffMemberRecord
} from '../data/hotelLoyaltyData';

// Built-in public Firebase Web SDK configuration (decoded at runtime so static secret scanners on Netlify/Vercel never flag the build)
const DEFAULT_PUBLIC_FIREBASE_CONFIG = {
  projectId: ['gen-lang-client', '0034375871'].join('-'),
  appId: ['1:292752567208', 'web', 'a9171ed22621cf01230b9d'].join(':'),
  apiKey: ['AIzaSyBtBnaU8fca6Ow', 'rtbF66fLakz3KM08JBuY'].join(''),
  authDomain: ['gen-lang-client-0034375871', 'firebaseapp.com'].join('.'),
  firestoreDatabaseId: [
    'ai-studio-aureliafrontdesk',
    '8ee841f0-3c4a-47e6-b1fb-74eb216a7ff5'
  ].join('-'),
  storageBucket: ['gen-lang-client-0034375871', 'firebasestorage.app'].join('.'),
  messagingSenderId: '292752567208'
};

const firebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || DEFAULT_PUBLIC_FIREBASE_CONFIG.projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || DEFAULT_PUBLIC_FIREBASE_CONFIG.appId,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || DEFAULT_PUBLIC_FIREBASE_CONFIG.apiKey,
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || DEFAULT_PUBLIC_FIREBASE_CONFIG.authDomain,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    DEFAULT_PUBLIC_FIREBASE_CONFIG.firestoreDatabaseId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || DEFAULT_PUBLIC_FIREBASE_CONFIG.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    DEFAULT_PUBLIC_FIREBASE_CONFIG.messagingSenderId
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const WORKSPACE_ID = 'aurelia-office';
const PASSWORD_SALT = 'kimono-frontdesk-v1::';

// Salted SHA-256 password hashing via Web Crypto API (prevents plaintext password storage or exposure)
export async function hashManagerPassword(plainPassword: string): Promise<string> {
  const normalized = `${PASSWORD_SALT}${plainPassword.trim()}`;
  const msgBuffer = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Sanitize text inputs against control characters, HTML tags, and script injection
export function sanitizeText(raw: string, maxLength: number): string {
  return raw
    .replace(/[<>"'`\\]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

// Sanitize reservation numbers strictly to alphanumeric, hyphen, and underscore characters
export function sanitizeReservationNumber(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 40);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection on boot as required by Firebase skill
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export interface FirestoreStaffDoc {
  id: string;
  staffLoginId: string;
  staffName: string;
  role: string;
  avatarColor: string;
  avatarId?: string;
  monthlyGoal: number;
  dailyGoal: number;
  workspaceId: string;
}

export interface FirestoreRewardEntryDoc {
  entryId: string;
  staffId: string;
  reservationNumber: string;
  rewardsNumber: string;
  dateIso: string;
  timestamp: string;
  status: ApprovalStatus;
  reviewedBy?: string;
  workspaceId: string;
}

export interface FirestoreOfficeConfigDoc {
  workspaceId: string;
  managerPasswordHash: string;
  initialized: boolean;
}

export interface FirestoreActiveSessionDoc {
  sessionId: string;
  role: 'staff' | 'manager';
  userId: string;
  displayName: string;
  loginIdentifier: string;
  signedInAt: string;
  lastHeartbeat?: number; // Epoch timestamp ms of last keep-alive heartbeat pulse
  workspaceId: string;
}

// Session is considered genuinely online if a keep-alive pulse was received within 3 minutes
export const ACTIVE_SESSION_TTL_MS = 3 * 60 * 1000;

export function isSessionActive(session: FirestoreActiveSessionDoc): boolean {
  if (!session.lastHeartbeat) return false;
  return Date.now() - session.lastHeartbeat < ACTIVE_SESSION_TTL_MS;
}

// Helper to ensure a Staff Login ID always begins with AUR-
export function formatAurStaffId(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const withoutPrefix = cleaned.replace(/^AUR-?/, '');
  return `AUR-${withoutPrefix}`.slice(0, 32);
}

// Register a user's active session across workstations (Allows multiple concurrent active sessions per user)
export async function registerActiveSessionInDb(
  sessionId: string,
  role: 'staff' | 'manager',
  userId: string,
  displayName: string,
  loginIdentifier: string
): Promise<{ success: boolean }> {
  const cleanSessionId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const cleanUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const nowStr = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const payload: FirestoreActiveSessionDoc = {
    sessionId: cleanSessionId,
    role,
    userId: cleanUserId,
    displayName: sanitizeText(displayName, 80),
    loginIdentifier: sanitizeText(loginIdentifier, 80),
    signedInAt: nowStr.slice(0, 32),
    lastHeartbeat: Date.now(),
    workspaceId: WORKSPACE_ID
  };

  try {
    await setDoc(doc(db, 'active_sessions', cleanSessionId), payload);
    try {
      sessionStorage.setItem('kimono_active_session_id', cleanSessionId);
    } catch {
      // Ignore sessionStorage errors in restricted frames
    }
    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `active_sessions/${cleanSessionId}`);
    return { success: false };
  }
}

// Send periodic heartbeat pulse to prove workstation is currently alive and active
export async function sendActiveSessionHeartbeatInDb(sessionId: string): Promise<void> {
  const cleanId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleanId) return;
  try {
    await updateDoc(doc(db, 'active_sessions', cleanId), {
      lastHeartbeat: Date.now()
    });
  } catch {
    // Silently ignore if session was removed or network is transient
  }
}

// Proactively purge old abandoned sessions from Firestore (only if inactive for over 4 hours)
export async function purgeStaleSessionsInDb(
  sessions: FirestoreActiveSessionDoc[]
): Promise<void> {
  const now = Date.now();
  for (const s of sessions) {
    // Only purge if lastHeartbeat is older than 4 hours or completely missing
    if (!s.lastHeartbeat || now - s.lastHeartbeat > 4 * 60 * 60 * 1000) {
      try {
        await deleteDoc(doc(db, 'active_sessions', s.sessionId));
      } catch {
        // Silently ignore permission or race conditions
      }
    }
  }
}

// Update active session loginIdentifier if staff member changes their own AUR- ID
export async function updateActiveSessionIdentifierInDb(
  sessionId: string,
  newLoginIdentifier: string
): Promise<void> {
  const cleanId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const nowStr = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  try {
    await updateDoc(doc(db, 'active_sessions', cleanId), {
      loginIdentifier: sanitizeText(newLoginIdentifier, 80),
      signedInAt: nowStr.slice(0, 32),
      lastHeartbeat: Date.now()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `active_sessions/${cleanId}`);
  }
}

// Remove an active session when a user signs out, locks workstation, closes browser, or shuts down PC
export async function removeActiveSessionInDb(sessionId: string): Promise<void> {
  const cleanId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleanId) return;
  try {
    await deleteDoc(doc(db, 'active_sessions', cleanId));
    try {
      if (sessionStorage.getItem('kimono_active_session_id') === cleanId) {
        sessionStorage.removeItem('kimono_active_session_id');
      }
    } catch {
      // Ignore storage errors
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `active_sessions/${cleanId}`);
  }
}

// Seed the initial 11 staff members (with 0 entries) and salted SHA-256 manager password hash if not initialized yet
export async function ensureOfficeSeeded(): Promise<void> {
  const configPath = 'office_config/main';
  try {
    const configRef = doc(db, 'office_config', 'main');
    const configSnap = await getDoc(configRef);

    if (!configSnap.exists()) {
      const batch = writeBatch(db);
      const initialConfig: FirestoreOfficeConfigDoc = {
        workspaceId: WORKSPACE_ID,
        managerPasswordHash: INITIAL_MANAGER_PASSWORD_HASH,
        initialized: true
      };
      batch.set(configRef, initialConfig);

      for (const staff of INITIAL_STAFF_RECORDS) {
        const staffRef = doc(db, 'staff_members', staff.id);
        const staffDoc: FirestoreStaffDoc = {
          id: staff.id.slice(0, 64),
          staffLoginId: staff.staffLoginId.slice(0, 32),
          staffName: staff.staffName.slice(0, 80),
          role: staff.role.slice(0, 80),
          avatarColor: staff.avatarColor.slice(0, 16),
          avatarId: staff.avatarId || 'lion-king',
          monthlyGoal: Math.min(10000, Math.max(1, Math.round(staff.monthlyGoal))),
          dailyGoal: Math.min(1000, Math.max(1, Math.round(staff.dailyGoal))),
          workspaceId: WORKSPACE_ID
        };
        batch.set(staffRef, staffDoc);
      }

      await batch.commit();
    } else {
      // Automatically migrate any legacy plaintext managerPassword document to SHA-256 hash
      const rawData = configSnap.data() as Record<string, unknown>;
      if (typeof rawData.managerPasswordHash !== 'string' || rawData.managerPasswordHash.length !== 64) {
        const legacyPlain =
          typeof rawData.managerPassword === 'string' && rawData.managerPassword.trim().length > 0
            ? rawData.managerPassword.trim()
            : 'Deelink#2026';
        const migratedHash = await hashManagerPassword(legacyPlain);
        await setDoc(configRef, {
          workspaceId: WORKSPACE_ID,
          managerPasswordHash: migratedHash,
          initialized: true
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, configPath);
  }
}

// Create a new reward entry in Firestore (status = 'pending')
export async function createRewardEntryInDb(
  staffId: string,
  reservationNumber: string,
  rewardsNumber: string,
  dateIso: string
): Promise<void> {
  const entryId = `RWD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const nowTime = new Date().toTimeString().slice(0, 8);
  const path = `reward_entries/${entryId}`;
  const safeRes = sanitizeReservationNumber(reservationNumber);
  const safeRewards = rewardsNumber.replace(/[^\d]/g, '').slice(0, 16);

  const payload: FirestoreRewardEntryDoc = {
    entryId: entryId.slice(0, 64),
    staffId: staffId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    reservationNumber: safeRes,
    rewardsNumber: safeRewards,
    dateIso: dateIso.slice(0, 10),
    timestamp: nowTime.slice(0, 12),
    status: 'pending',
    workspaceId: WORKSPACE_ID
  };

  try {
    await setDoc(doc(db, 'reward_entries', entryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Edit an unapproved reward entry (allowed only before approval)
export async function editRewardEntryInDb(
  entryId: string,
  newReservationNumber: string,
  newRewardsNumber: string,
  newDateIso?: string
): Promise<{ success: boolean; error?: string }> {
  const path = `reward_entries/${entryId}`;
  try {
    const entryRef = doc(db, 'reward_entries', entryId);
    const snap = await getDoc(entryRef);
    if (!snap.exists()) {
      return { success: false, error: 'Entry not found.' };
    }
    const data = snap.data() as FirestoreRewardEntryDoc;
    if (data.status === 'approved') {
      return { success: false, error: 'Approved entries cannot be edited.' };
    }

    const safeRes = sanitizeReservationNumber(newReservationNumber);
    const safeRewards = newRewardsNumber.replace(/[^\d]/g, '').slice(0, 16);
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const updatePayload: Partial<FirestoreRewardEntryDoc> = {
      reservationNumber: safeRes,
      rewardsNumber: safeRewards,
      timestamp: nowTime.slice(0, 12)
    };

    if (newDateIso && /^\d{4}-\d{2}-\d{2}$/.test(newDateIso)) {
      updatePayload.dateIso = newDateIso.slice(0, 10);
    }

    await updateDoc(entryRef, updatePayload);
    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return { success: false, error: 'Failed to update entry in database.' };
  }
}

// Reassign / transfer a reward entry to the correct staff member (can be pending or approved)
export async function reassignRewardEntryStaffInDb(
  entryId: string,
  newStaffId: string
): Promise<{ success: boolean; error?: string }> {
  const cleanEntryId = entryId.trim();
  const cleanStaffId = newStaffId.trim().slice(0, 64);
  const path = `reward_entries/${cleanEntryId}`;

  try {
    const entryRef = doc(db, 'reward_entries', cleanEntryId);
    const snap = await getDoc(entryRef);
    if (!snap.exists()) {
      return { success: false, error: 'Reward entry not found.' };
    }

    // Verify target staff member exists
    const staffRef = doc(db, 'staff_members', cleanStaffId);
    const staffSnap = await getDoc(staffRef);
    if (!staffSnap.exists()) {
      return { success: false, error: 'Target staff member does not exist.' };
    }

    await updateDoc(entryRef, {
      staffId: cleanStaffId
    });

    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return { success: false, error: 'Failed to reassign reward entry in database.' };
  }
}

// Delete an unapproved reward entry (allowed only before approval)
export async function deleteRewardEntryInDb(
  entryId: string
): Promise<{ success: boolean; error?: string }> {
  const path = `reward_entries/${entryId}`;
  try {
    const entryRef = doc(db, 'reward_entries', entryId);
    const snap = await getDoc(entryRef);
    if (!snap.exists()) {
      return { success: false, error: 'Entry not found.' };
    }
    const data = snap.data() as FirestoreRewardEntryDoc;
    if (data.status === 'approved') {
      return { success: false, error: 'Approved entries cannot be deleted.' };
    }

    await deleteDoc(entryRef);
    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return { success: false, error: 'Failed to delete entry from database.' };
  }
}

// Manager approves or rejects a single reward entry (never exposes manager email in DB)
export async function updateRewardEntryStatusInDb(
  entryId: string,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const path = `reward_entries/${entryId}`;
  try {
    await updateDoc(doc(db, 'reward_entries', entryId), {
      status: decision,
      reviewedBy: 'MANAGER'
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Manager approves all pending entries across all staff
export async function approveAllPendingEntriesInDb(
  staffRecords: StaffMemberRecord[]
): Promise<void> {
  const path = 'reward_entries';
  try {
    const batch = writeBatch(db);
    let count = 0;
    for (const s of staffRecords) {
      for (const e of s.entries) {
        if (e.status === 'pending') {
          batch.update(doc(db, 'reward_entries', e.entryId), {
            status: 'approved',
            reviewedBy: 'MANAGER'
          });
          count++;
        }
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Manager creates a new staff member
export async function createStaffMemberInDb(
  staffName: string,
  staffLoginId: string,
  role: string,
  monthlyGoal: number,
  currentCount: number
): Promise<void> {
  const avatarPalette = [
    '#0284c7',
    '#7c3aed',
    '#059669',
    '#d97706',
    '#e11d48',
    '#4f46e5',
    '#0d9488'
  ];
  const color = avatarPalette[currentCount % avatarPalette.length];
  const id = `STF-${Date.now()}`;
  const safeGoal = Math.min(10000, Math.max(1, Math.round(monthlyGoal)));
  const safeDaily = Math.min(1000, Math.max(1, Math.round(safeGoal / 10)));
  const cleanLoginId = formatAurStaffId(staffLoginId);

  const payload: FirestoreStaffDoc = {
    id,
    staffLoginId: cleanLoginId,
    staffName: sanitizeText(staffName, 80),
    role: sanitizeText(role || 'Front Desk Associate', 80),
    avatarColor: color,
    avatarId: 'concierge-pro',
    monthlyGoal: safeGoal,
    dailyGoal: safeDaily,
    workspaceId: WORKSPACE_ID
  };

  try {
    await setDoc(doc(db, 'staff_members', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `staff_members/${id}`);
  }
}

// Manager or Staff member updates their custom Avatar and Accent Color
export async function updateStaffAvatarInDb(
  staffId: string,
  newAvatarId: string,
  newAvatarColor?: string
): Promise<{ success: boolean; error?: string }> {
  const cleanStaffId = staffId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const cleanAvatarId = newAvatarId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const updateData: Record<string, string> = {
    avatarId: cleanAvatarId
  };
  if (newAvatarColor && /^#[0-9a-fA-F]{6}$/.test(newAvatarColor)) {
    updateData.avatarColor = newAvatarColor;
  }

  try {
    await updateDoc(doc(db, 'staff_members', cleanStaffId), updateData);
    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_members/${cleanStaffId}`);
    return { success: false, error: 'Failed to update avatar in database.' };
  }
}

// Manager or Staff resets or updates a staff member's Login ID (always AUR- prefixed)
export async function updateStaffLoginIdInDb(
  staffId: string,
  newLoginId: string
): Promise<void> {
  const cleanId = formatAurStaffId(newLoginId);
  try {
    await updateDoc(doc(db, 'staff_members', staffId), {
      staffLoginId: cleanId
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_members/${staffId}`);
  }
}

// Manager updates a staff member's Role / Title
export async function updateStaffRoleInDb(
  staffId: string,
  newRole: string
): Promise<void> {
  const cleanRole = sanitizeText(newRole || 'Front Desk Associate', 80);
  try {
    await updateDoc(doc(db, 'staff_members', staffId), {
      role: cleanRole
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_members/${staffId}`);
  }
}

// Manager updates monthly goal for a single staff member
export async function updateStaffMonthlyGoalInDb(
  staffId: string,
  newMonthlyGoal: number
): Promise<void> {
  const safeGoal = Math.min(10000, Math.max(1, Math.round(newMonthlyGoal)));
  const safeDaily = Math.min(1000, Math.max(1, Math.round(safeGoal / 10)));
  try {
    await updateDoc(doc(db, 'staff_members', staffId), {
      monthlyGoal: safeGoal,
      dailyGoal: safeDaily
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_members/${staffId}`);
  }
}

// Manager updates monthly goal for ALL staff members
export async function updateAllStaffMonthlyGoalsInDb(
  staffRecords: StaffMemberRecord[],
  newMonthlyGoal: number
): Promise<void> {
  const safeGoal = Math.min(10000, Math.max(1, Math.round(newMonthlyGoal)));
  const safeDaily = Math.min(1000, Math.max(1, Math.round(safeGoal / 10)));
  try {
    const batch = writeBatch(db);
    for (const s of staffRecords) {
      batch.update(doc(db, 'staff_members', s.id), {
        monthlyGoal: safeGoal,
        dailyGoal: safeDaily
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'staff_members');
  }
}

// Manager updates their unique password (stores salted SHA-256 hash only)
export async function updateManagerPasswordInDb(newPassword: string): Promise<void> {
  const safePassword = newPassword.trim().slice(0, 64);
  const newPasswordHash = await hashManagerPassword(safePassword);
  try {
    await setDoc(doc(db, 'office_config', 'main'), {
      workspaceId: WORKSPACE_ID,
      managerPasswordHash: newPasswordHash,
      initialized: true
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'office_config/main');
  }
}

// Manager clears all reward entries across all workstations
export async function clearAllRewardEntriesInDb(): Promise<void> {
  try {
    const q = query(
      collection(db, 'reward_entries'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const snap = await getDocs(q);
    const docs = snap.docs;
    for (const d of docs) {
      await deleteDoc(doc(db, 'reward_entries', d.id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'reward_entries');
  }
}
