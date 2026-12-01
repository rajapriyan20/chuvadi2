/**
 * Google Drive Automatic Daily JSON Backup Service for Chuvadi
 *
 * Uses Google Identity Services (GIS) with Firebase Auth fallback and the
 * Google Drive v3 REST API (`https://www.googleapis.com/auth/drive.file` scope).
 *
 * Security & Privacy:
 * - Access tokens are cached strictly in memory (never localStorage/sessionStorage).
 * - Only non-sensitive Drive backup preferences & metadata (folderId, fileId,
 *   connected flag, lastBackupDate) are persisted in localStorage and Firestore.
 * - Searches and accesses only app-created files/folders (`drive.file` scope).
 */

import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import appletConfig from '../../firebase-applet-config.json';
import { GMAIL_SCOPES, getEffectiveOAuthClientId } from './gmail';
import { getTodayLocalDateString, formatDateToLocalYMD } from '../utils/formatters';
import type {
  Account,
  BodyProfileLog,
  CalendarEvent,
  DriveBackupSettings,
  Entity,
  ExerciseLog,
  MenstrualCycleSettings,
  MenstrualLog,
  MenstrualPeriodRecord,
  RecurringTransaction,
  TodoNote,
  Transaction,
  Vehicle,
  VehicleLog
} from '../types';

export const DRIVE_BACKUP_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_BACKUP_SCOPES = [DRIVE_BACKUP_SCOPE];
export const CHUVADI_WORKSPACE_SCOPES = [...GMAIL_SCOPES, ...DRIVE_BACKUP_SCOPES];

export const DRIVE_BACKUP_FOLDER_NAME = 'Chuvadi Backups';
export const DRIVE_BACKUP_FILE_NAME = 'chuvadi_latest_backup.json';

const DRIVE_SETTINGS_LS_PREFIX = 'chuvadi_drive_backup_settings_v1_';

export const DEFAULT_DRIVE_BACKUP_SETTINGS: DriveBackupSettings = {
  connected: false,
  folderId: null,
  fileId: null,
  lastBackupDate: null,
  lastBackupAt: null,
  lastBackupIso: null,
  connectedEmail: null,
  updatedAt: 0
};

// Strictly in-memory token cache (never stored in localStorage/sessionStorage)
let inMemoryDriveToken: {
  token: string;
  userScope: string;
  expiresAt: number;
} | null = null;

function getScopeKey(userIdentifier?: string | null): string {
  if (!userIdentifier) return 'anonymous';
  return userIdentifier.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
}

export function setInMemoryDriveToken(
  token: string | null,
  userIdentifier?: string | null,
  expiresInSeconds: number = 3500
): void {
  if (!token) {
    inMemoryDriveToken = null;
    return;
  }
  const safeExpiresIn = Math.max(120, Number(expiresInSeconds) || 3500);
  inMemoryDriveToken = {
    token,
    userScope: getScopeKey(userIdentifier),
    expiresAt: Date.now() + safeExpiresIn * 1000
  };
}

export function getInMemoryDriveToken(userIdentifier?: string | null): string | null {
  if (!inMemoryDriveToken) return null;
  if (Date.now() > inMemoryDriveToken.expiresAt - 60_000) {
    inMemoryDriveToken = null;
    return null;
  }
  if (userIdentifier && inMemoryDriveToken.userScope !== getScopeKey(userIdentifier)) {
    return null;
  }
  return inMemoryDriveToken.token;
}

export function clearInMemoryDriveToken(): void {
  inMemoryDriveToken = null;
}

// ==========================================
// SETTINGS STORAGE (localStorage preferences)
// ==========================================

export function getDriveSettingsCacheKey(uid?: string | null): string {
  return `${DRIVE_SETTINGS_LS_PREFIX}${uid || 'guest'}`;
}

export function getStoredDriveBackupSettings(uid?: string | null): DriveBackupSettings {
  if (!uid) return { ...DEFAULT_DRIVE_BACKUP_SETTINGS };
  try {
    const raw = localStorage.getItem(getDriveSettingsCacheKey(uid));
    if (!raw) return { ...DEFAULT_DRIVE_BACKUP_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_DRIVE_BACKUP_SETTINGS,
      ...parsed,
      connected: Boolean(parsed?.connected)
    };
  } catch {
    return { ...DEFAULT_DRIVE_BACKUP_SETTINGS };
  }
}

export function saveStoredDriveBackupSettings(
  settings: DriveBackupSettings,
  uid?: string | null
): void {
  if (!uid) return;
  try {
    localStorage.setItem(
      getDriveSettingsCacheKey(uid),
      JSON.stringify({
        ...DEFAULT_DRIVE_BACKUP_SETTINGS,
        ...settings,
        connected: Boolean(settings.connected),
        updatedAt: settings.updatedAt || Date.now()
      })
    );
  } catch (e) {
    console.warn('Unable to save Drive backup settings to localStorage:', e);
  }
}

export function hasAnyStoredDriveConnection(uid?: string | null): boolean {
  if (uid) {
    return getStoredDriveBackupSettings(uid).connected;
  }
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DRIVE_SETTINGS_LS_PREFIX)) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.connected) return true;
        }
      }
    }
  } catch {}
  return false;
}

// ==========================================
// GOOGLE IDENTITY SERVICES (GIS) + AUTH
// ==========================================

async function waitForGoogleIdentity(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const win = window as any;
  if (win.google?.accounts?.oauth2) return true;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (win.google?.accounts?.oauth2) return true;
  }
  return false;
}

function requestDriveTokenViaGIS(
  clientId: string,
  userEmail?: string | null,
  silent: boolean = false
): Promise<{ accessToken: string; expiresIn: number }> {
  return new Promise((resolve, reject) => {
    const win = window as any;
    if (!win.google?.accounts?.oauth2) {
      return reject(new Error('Google Identity Services library is not loaded.'));
    }

    let settled = false;
    const timeoutMs = silent ? 8000 : 120000;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(silent ? 'Silent Drive authorization timed out.' : 'Google authorization timed out.'));
      }
    }, timeoutMs);

    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      fn();
    };

    try {
      const emailHint = userEmail && userEmail.includes('@') ? userEmail.toLowerCase().trim() : undefined;
      const clientConfig: any = {
        client_id: clientId,
        scope: DRIVE_BACKUP_SCOPE,
        include_granted_scopes: true,
        callback: (resp: any) => {
          if (resp?.error) {
            done(() => reject(new Error(resp.error_description || resp.error)));
          } else if (resp?.access_token) {
            done(() =>
              resolve({
                accessToken: resp.access_token,
                expiresIn: Number(resp.expires_in) || 3500
              })
            );
          } else {
            done(() => reject(new Error('No access token returned by Google Identity Services.')));
          }
        },
        error_callback: (err: any) => {
          done(() => reject(new Error(err?.message || err?.type || 'Google Drive authorization cancelled or blocked.')));
        }
      };

      if (emailHint) {
        clientConfig.hint = emailHint;
      }

      const tokenClient = win.google.accounts.oauth2.initTokenClient(clientConfig);
      tokenClient.requestAccessToken({
        prompt: silent ? '' : 'consent',
        hint: emailHint
      });
    } catch (err: any) {
      done(() => reject(err));
    }
  });
}

async function requestDriveTokenViaFirebasePopup(
  userEmail?: string | null
): Promise<{ accessToken: string; email?: string | null }> {
  const existingApp = getApps().find((a) => a.name === 'oauthApp');
  const oauthApp = existingApp || initializeApp(appletConfig, 'oauthApp');
  const oauthAuth = getAuth(oauthApp);

  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_BACKUP_SCOPE);

  const customParams: Record<string, string> = {
    prompt: 'consent',
    include_granted_scopes: 'true'
  };
  if (userEmail && userEmail.includes('@')) {
    customParams.login_hint = userEmail.toLowerCase().trim();
  }
  provider.setCustomParameters(customParams);

  const result = await signInWithPopup(oauthAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Drive access token.');
  }
  return {
    accessToken: credential.accessToken,
    email: result.user?.email || userEmail || null
  };
}

/**
 * Interactive authorization for connecting or manually re-authorizing Google Drive backup.
 */
export async function authorizeGoogleDrive(
  userEmail?: string | null
): Promise<{ accessToken: string; connectedEmail: string | null }> {
  const clientId = getEffectiveOAuthClientId();
  const hasGIS = await waitForGoogleIdentity();

  if (hasGIS && clientId) {
    try {
      const { accessToken, expiresIn } = await requestDriveTokenViaGIS(clientId, userEmail, false);
      setInMemoryDriveToken(accessToken, userEmail, expiresIn);
      const email = (await fetchDriveUserEmail(accessToken)) || userEmail || null;
      return { accessToken, connectedEmail: email };
    } catch (gisErr: any) {
      const msg = String(gisErr?.message || gisErr || '');
      if (msg.includes('user_cancel') || msg.includes('popup_closed_by_user') || msg.includes('access_denied')) {
        throw new Error('Google Drive authorization was cancelled.');
      }
      if (msg.includes('origin_mismatch') || msg.includes('idpiframe_initialization_failed')) {
        throw new Error(
          `Origin "${window.location.origin}" is not authorized for Google OAuth Client ID.`
        );
      }
      console.warn('GIS Drive auth failed, trying Firebase Auth popup fallback:', gisErr);
    }
  }

  try {
    const { accessToken, email } = await requestDriveTokenViaFirebasePopup(userEmail);
    setInMemoryDriveToken(accessToken, userEmail, 3500);
    const resolvedEmail = (await fetchDriveUserEmail(accessToken)) || email || userEmail || null;
    return { accessToken, connectedEmail: resolvedEmail };
  } catch (fbErr: any) {
    const code = fbErr?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google Drive sign-in popup was closed before completing.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Popup blocked by browser. Please allow popups for this site.');
    }
    throw new Error(fbErr?.message || 'Failed to authorize Google Drive access.');
  }
}

/**
 * Attempts to obtain a valid Drive access token without prompting the user.
 */
export async function tryGetSilentDriveToken(userEmail?: string | null): Promise<string | null> {
  const cached = getInMemoryDriveToken(userEmail);
  if (cached) return cached;

  const clientId = getEffectiveOAuthClientId();
  const hasGIS = await waitForGoogleIdentity();
  if (!hasGIS || !clientId) return null;

  try {
    const { accessToken, expiresIn } = await requestDriveTokenViaGIS(clientId, userEmail, true);
    if (accessToken) {
      setInMemoryDriveToken(accessToken, userEmail, expiresIn);
      return accessToken;
    }
  } catch {
    // Silent refresh is best-effort
  }
  return null;
}

export async function revokeGoogleDriveAccess(): Promise<void> {
  const token = inMemoryDriveToken?.token;
  clearInMemoryDriveToken();
  try {
    const win = window as any;
    if (token && win.google?.accounts?.oauth2?.revoke) {
      await new Promise<void>((resolve) => {
        win.google.accounts.oauth2.revoke(token, () => resolve());
      });
    }
  } catch {
    // Ignore revoke failure
  }
}

async function fetchDriveUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.user?.emailAddress || null;
  } catch {
    return null;
  }
}

// ==========================================
// SCHEDULE & DISPLAY HELPERS
// ==========================================

export function isDailyDriveBackupDue(
  settings: DriveBackupSettings,
  todayStr: string = getTodayLocalDateString()
): boolean {
  if (!settings.connected) return false;
  if (!settings.lastBackupDate && !settings.lastBackupAt) return true;
  if (settings.lastBackupDate && settings.lastBackupDate < todayStr) return true;
  if (settings.lastBackupAt && Date.now() - settings.lastBackupAt >= 24 * 60 * 60 * 1000) return true;
  return false;
}

export function formatDriveBackupStatusTimestamp(settings: DriveBackupSettings): string {
  if (!settings.lastBackupAt) {
    if (settings.lastBackupDate) return settings.lastBackupDate;
    return 'Not backed up yet';
  }
  try {
    const d = new Date(settings.lastBackupAt);
    if (isNaN(d.getTime())) return 'Not backed up yet';

    const localDay = formatDateToLocalYMD(d);
    const today = getTodayLocalDateString();
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yesterday = formatDateToLocalYMD(yest);

    const timePart = d.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });

    if (localDay === today) return `Today, ${timePart}`;
    if (localDay === yesterday) return `Yesterday, ${timePart}`;

    const datePart = d.toLocaleDateString([], {
      month: 'short',
      day: 'numeric'
    });
    return `${datePart}, ${timePart}`;
  } catch {
    return 'Not backed up yet';
  }
}

// ==========================================
// AI-READABLE COMPACT JSON BACKUP PAYLOAD
// ==========================================

export interface ChuvadiBackupInput {
  userEmail?: string | null;
  accounts: Account[];
  transactions: Transaction[];
  recurringTransactions: RecurringTransaction[];
  vehicles: Vehicle[];
  vehicleLogs: VehicleLog[];
  todos: TodoNote[];
  entities: Entity[];
  exerciseLogs: ExerciseLog[];
  bodyProfileLogs: BodyProfileLog[];
  calendarEvents: CalendarEvent[];
  menstrualLogs: MenstrualLog[];
  menstrualPeriods: MenstrualPeriodRecord[];
  menstrualSettings: MenstrualCycleSettings;
}

function cleanRecord<T extends Record<string, any>>(obj: T): Partial<T> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  }
  return out as Partial<T>;
}

export function buildChuvadiBackupPayload(input: ChuvadiBackupInput) {
  const accountNameById = new Map<string, string>(
    input.accounts.map((a) => [a.id, a.name])
  );
  const vehicleNameById = new Map<string, string>(
    input.vehicles.map((v) => [v.id, `${v.name}${v.vehicleNumber ? ` (${v.vehicleNumber})` : ''}`])
  );
  const txnDescById = new Map<string, string>(
    input.transactions.map((t) => [t.id, `${t.date}: ${t.description} (${t.amount})`])
  );

  const totalNetWorth = input.accounts.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const nowIso = new Date().toISOString();

  return {
    app: 'Chuvadi - A Way of Life',
    schemaVersion: '2.0',
    backedUpAt: nowIso,
    localBackupDate: getTodayLocalDateString(),
    userEmail: input.userEmail || null,
    summary: {
      totalNetWorth,
      accountsCount: input.accounts.length,
      transactionsCount: input.transactions.length,
      recurringRulesCount: input.recurringTransactions.length,
      vehiclesCount: input.vehicles.length,
      vehicleLogsCount: input.vehicleLogs.length,
      todoListsCount: input.todos.length,
      receivablesPayablesCount: input.entities.length,
      exerciseLogsCount: input.exerciseLogs.length,
      bodyProfileLogsCount: input.bodyProfileLogs.length,
      calendarEventsCount: input.calendarEvents.length,
      menstrualPeriodsCount: input.menstrualPeriods.length,
      menstrualLogsCount: input.menstrualLogs.length
    },
    accounts: input.accounts.map((a) =>
      cleanRecord({
        id: a.id,
        name: a.name,
        accountType: a.type,
        institution: a.institution,
        accountNumber: a.accountNumber,
        currentBalance: Number(a.balance) || 0,
        openingBalance: a.openingBalance,
        reconciledDateTime: a.reconciledDate,
        reconciledAmount: a.reconciledAmount,
        enableMapping: a.enableMapping
      })
    ),
    transactions: input.transactions.map((t) => {
      const mappedIds = Array.isArray(t.mappedTransactionIds) && t.mappedTransactionIds.length > 0
        ? t.mappedTransactionIds
        : t.mappedTransactionId
        ? [t.mappedTransactionId]
        : undefined;
      return cleanRecord({
        id: t.id,
        date: t.date,
        time: t.time,
        type: t.type,
        amount: Number(t.amount) || 0,
        description: t.description,
        category: t.category,
        fromAccountId: t.fromAccountId,
        fromAccountName: t.fromAccountId ? accountNameById.get(t.fromAccountId) || t.fromAccountId : undefined,
        toAccountId: t.toAccountId,
        toAccountName: t.toAccountId ? accountNameById.get(t.toAccountId) || t.toAccountId : undefined,
        vehicleId: t.vehicleId,
        vehicleName: t.vehicleId ? vehicleNameById.get(t.vehicleId) || t.vehicleId : undefined,
        mappedTransactionIds: mappedIds,
        mappedTransactionSummaries: mappedIds?.map((mid) => txnDescById.get(mid) || mid),
        isFuel: t.isFuel || undefined,
        fuelLiters: t.fuelLiters,
        odometer: t.odometer,
        notes: t.notes,
        tags: t.tags?.length ? t.tags : undefined,
        disabled: t.disabled || undefined,
        recurringRuleId: t.recurringTransactionId,
        isRecurringGenerated: t.isRecurringGenerated || undefined
      });
    }),
    recurringRules: input.recurringTransactions.map((r) =>
      cleanRecord({
        id: r.id,
        description: r.description,
        type: r.type,
        amount: Number(r.amount) || 0,
        category: r.category,
        frequency: r.frequency,
        interval: r.interval || 1,
        fromAccountId: r.fromAccountId,
        fromAccountName: r.fromAccountId ? accountNameById.get(r.fromAccountId) || r.fromAccountId : undefined,
        toAccountId: r.toAccountId,
        toAccountName: r.toAccountId ? accountNameById.get(r.toAccountId) || r.toAccountId : undefined,
        vehicleId: r.vehicleId,
        vehicleName: r.vehicleId ? vehicleNameById.get(r.vehicleId) || r.vehicleId : undefined,
        startDate: r.startDate,
        nextDueDate: r.nextDueDate,
        lastPostedDate: r.lastPostedDate,
        endDate: r.endDate,
        isActive: r.isActive,
        autoPost: r.autoPost !== false,
        notes: r.notes
      })
    ),
    vehicles: input.vehicles.map((v) =>
      cleanRecord({
        id: v.id,
        name: v.name,
        vehicleNumber: v.vehicleNumber,
        vehicleType: v.type,
        fuelType: v.fuelType,
        currentOdometer: v.currentOdometer,
        insuranceExpiry: v.insuranceExpiry,
        pucExpiry: v.pucExpiry,
        lastServiceDate: v.lastServiceDate,
        insurancePolicyNumber: v.insurancePolicyNumber
      })
    ),
    vehicleLogs: input.vehicleLogs.map((l) =>
      cleanRecord({
        id: l.id,
        date: l.date,
        logType: l.type,
        title: l.title,
        vehicleId: l.vehicleId,
        vehicleName: vehicleNameById.get(l.vehicleId) || l.vehicleId,
        cost: Number(l.cost) || 0,
        odometer: l.odometer,
        fuelLiters: l.fuelLiters,
        workshop: l.workshop,
        notes: l.notes,
        transactionId: l.transactionId
      })
    ),
    todos: input.todos.map((note) =>
      cleanRecord({
        id: note.id,
        title: note.title,
        pinned: note.pinned,
        color: note.color,
        items: (note.items || []).map((item) =>
          cleanRecord({
            id: item.id,
            text: item.text,
            completed: item.completed,
            dueDate: item.date
          })
        )
      })
    ),
    receivablesPayables: input.entities.map((e) =>
      cleanRecord({
        id: e.id,
        name: e.name,
        entityType: e.type,
        amount: Number(e.amount) || 0,
        dueDate: e.dueDate,
        phone: e.phone,
        notes: e.notes
      })
    ),
    exerciseLogs: input.exerciseLogs.map((ex) =>
      cleanRecord({
        id: ex.id,
        date: ex.date,
        description: ex.description
      })
    ),
    bodyProfileLogs: input.bodyProfileLogs.map((bp) => cleanRecord({ ...bp })),
    calendarEvents: input.calendarEvents.map((ev) =>
      cleanRecord({
        id: ev.id,
        title: ev.title,
        date: ev.date,
        endDate: ev.endDate,
        time: ev.time,
        eventType: ev.type,
        category: ev.category,
        personName: ev.personName,
        birthMonth: ev.birthMonth,
        birthDay: ev.birthDay,
        birthYear: ev.birthYear,
        relationship: ev.relationship,
        notes: ev.notes,
        isAllDay: ev.isAllDay,
        completed: ev.completed
      })
    ),
    menstrualTracker: {
      settings: cleanRecord({ ...input.menstrualSettings }),
      periods: input.menstrualPeriods.map((p) => cleanRecord({ ...p })),
      logs: input.menstrualLogs.map((m) => cleanRecord({ ...m }))
    }
  };
}

export function serializeCompactBackupJson(input: ChuvadiBackupInput): {
  json: string;
  backedUpAt: string;
} {
  const payload = buildChuvadiBackupPayload(input);
  return {
    json: JSON.stringify(payload),
    backedUpAt: payload.backedUpAt
  };
}

export function downloadChuvadiBackupJson(input: ChuvadiBackupInput): void {
  const { json } = serializeCompactBackupJson(input);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = DRIVE_BACKUP_FILE_NAME;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==========================================
// GOOGLE DRIVE v3 REST API UPLOAD / OVERWRITE
// ==========================================

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${accessToken}`
    }
  });
  if (res.status === 401 || res.status === 403) {
    const bodyText = await res.text().catch(() => '');
    if (res.status === 401 || bodyText.toLowerCase().includes('insufficient')) {
      clearInMemoryDriveToken();
      throw new DriveAuthError('Google Drive authorization expired or missing permission.');
    }
    throw new Error(`Google Drive API error (${res.status}): ${bodyText || res.statusText}`);
  }
  return res;
}

async function ensureChuvadiBackupFolder(
  accessToken: string,
  cachedFolderId?: string | null
): Promise<string> {
  // 1. Validate cached folder ID if present
  if (cachedFolderId) {
    const checkRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cachedFolderId)}?fields=id,name,trashed,mimeType`,
      accessToken
    );
    if (checkRes.ok) {
      const meta = await checkRes.json();
      if (
        meta?.id &&
        !meta.trashed &&
        meta.mimeType === 'application/vnd.google-apps.folder'
      ) {
        return meta.id as string;
      }
    }
  }

  // 2. Search for existing folder created by this app (drive.file scope)
  const q = `name = '${DRIVE_BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&spaces=drive&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  if (searchRes.ok) {
    const searchData = await searchRes.json();
    const existing = Array.isArray(searchData?.files) ? searchData.files[0] : null;
    if (existing?.id) {
      return existing.id as string;
    }
  }

  // 3. Create the folder automatically
  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: DRIVE_BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    }
  );
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Failed to create "${DRIVE_BACKUP_FOLDER_NAME}" folder: ${errText || createRes.statusText}`);
  }
  const created = await createRes.json();
  if (!created?.id) {
    throw new Error('Google Drive did not return a folder ID.');
  }
  return created.id as string;
}

async function findExistingBackupFile(
  accessToken: string,
  folderId: string,
  cachedFileId?: string | null
): Promise<string | null> {
  // 1. Validate cached file ID if present
  if (cachedFileId) {
    const checkRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cachedFileId)}?fields=id,name,trashed,parents`,
      accessToken
    );
    if (checkRes.ok) {
      const meta = await checkRes.json();
      const inFolder = Array.isArray(meta?.parents) ? meta.parents.includes(folderId) : true;
      if (meta?.id && !meta.trashed && inFolder) {
        return meta.id as string;
      }
    }
  }

  // 2. Search for existing chuvadi_latest_backup.json inside folderId
  const q = `name = '${DRIVE_BACKUP_FILE_NAME}' and '${folderId}' in parents and trashed = false`;
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&spaces=drive&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  if (searchRes.ok) {
    const searchData = await searchRes.json();
    const existing = Array.isArray(searchData?.files) ? searchData.files[0] : null;
    if (existing?.id) {
      return existing.id as string;
    }
  }

  return null;
}

async function createBackupFileMultipart(
  accessToken: string,
  folderId: string,
  jsonContent: string
): Promise<string> {
  const boundary = `chuvadi_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadata = JSON.stringify({
    name: DRIVE_BACKUP_FILE_NAME,
    parents: [folderId],
    mimeType: 'application/json'
  });

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBody
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to upload "${DRIVE_BACKUP_FILE_NAME}": ${errText || res.statusText}`);
  }
  const data = await res.json();
  if (!data?.id) {
    throw new Error('Google Drive upload succeeded without returning a file ID.');
  }
  return data.id as string;
}

async function overwriteBackupFilePatch(
  accessToken: string,
  fileId: string,
  jsonContent: string
): Promise<string | null> {
  const res = await driveFetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,modifiedTime,size`,
    accessToken,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8'
      },
      body: jsonContent
    }
  );

  if (res.status === 404) {
    return null; // File was deleted externally; caller should create a fresh one
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to update "${DRIVE_BACKUP_FILE_NAME}": ${errText || res.statusText}`);
  }
  const data = await res.json();
  return (data?.id as string) || fileId;
}

/**
 * Ensures the "Chuvadi Backups" folder exists and creates or overwrites
 * the single "chuvadi_latest_backup.json" file inside it.
 */
export async function runGoogleDriveBackup(params: {
  accessToken: string;
  input: ChuvadiBackupInput;
  currentSettings: DriveBackupSettings;
}): Promise<DriveBackupSettings> {
  const { accessToken, input, currentSettings } = params;
  const { json, backedUpAt } = serializeCompactBackupJson(input);

  const folderId = await ensureChuvadiBackupFolder(accessToken, currentSettings.folderId);
  const existingFileId = await findExistingBackupFile(accessToken, folderId, currentSettings.fileId);

  let finalFileId: string | null = null;
  if (existingFileId) {
    finalFileId = await overwriteBackupFilePatch(accessToken, existingFileId, json);
  }
  if (!finalFileId) {
    finalFileId = await createBackupFileMultipart(accessToken, folderId, json);
  }

  const now = Date.now();
  return {
    ...currentSettings,
    connected: true,
    folderId,
    fileId: finalFileId,
    lastBackupDate: getTodayLocalDateString(),
    lastBackupAt: now,
    lastBackupIso: backedUpAt,
    updatedAt: now
  };
}
