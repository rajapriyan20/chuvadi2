import React, { useState, useEffect, useMemo } from 'react';
import { 
  subscribeToAccounts, 
  subscribeToTransactions, 
  subscribeToVehicles, 
  subscribeToVehicleLogs, 
  subscribeToTodos, 
  subscribeToEntities,
  subscribeToExerciseLogs,
  subscribeToCalendarEvents,
  subscribeToMenstrualLogs,
  subscribeToMenstrualPeriods,
  subscribeToMenstrualSettings,
  subscribeToRecurringTransactions,
  saveRecurringTransaction,
  deleteRecurringTransaction,
  saveTransactionAtomic,
  deleteTransactionAtomic,
  saveAccount,
  deleteAccount,
  saveVehicle,
  deleteVehicle,
  saveVehicleLog,
  deleteVehicleLog,
  saveTodo,
  deleteTodo,
  saveEntity,
  deleteEntity,
  saveExerciseLog,
  deleteExerciseLog,
  saveCalendarEvent,
  deleteCalendarEvent,
  saveMenstrualLog,
  deleteMenstrualLog,
  saveMenstrualPeriod,
  deleteMenstrualPeriod,
  saveMenstrualSettings,
  seedUserStarterData,
  clearUserData,
  syncOrMigratePrimaryUserData,
  isPrimaryUser,
  seedStarterData,
  clearLocalCache,
  loginWithGoogle,
  logoutUser,
  subscribeAuth,
  createDocId,
  subscribeSyncStatus,
  getCloudSyncStatus,
  setSyncGuestMode,
  autoSyncUserWorkspace,
  parseFiniteNumber,
  subscribeToDriveBackupSettings,
  saveDriveBackupSettings
} from './services/firebase';
import {
  DEFAULT_DRIVE_BACKUP_SETTINGS,
  DriveAuthError,
  authorizeGoogleDrive,
  downloadChuvadiBackupJson,
  formatDriveBackupStatusTimestamp,
  getInMemoryDriveToken,
  isDailyDriveBackupDue,
  revokeGoogleDriveAccess,
  runGoogleDriveBackup,
  tryGetSilentDriveToken,
  type ChuvadiBackupInput
} from './services/googleDriveBackup';
import type { User } from 'firebase/auth';

import { Header } from './components/Header';
import { SideMenu } from './components/SideMenu';
import { AuthScreen } from './components/common/AuthScreen';
import { PWAInstallBanner } from './components/common/PWAInstallBanner';
import { GuestModeOverlay } from './components/common/GuestModeOverlay';
import { DailyInstallToast } from './components/common/DailyInstallToast';
import { 
  markEmailAsAdded, 
  setCachedGmailToken, 
  clearGmailSession,
  sanitizeAndPurgeContaminatedCaches 
} from './services/gmail';
import {
  DEMO_ACCOUNTS,
  DEMO_TRANSACTIONS,
  DEMO_VEHICLES,
  DEMO_VEHICLE_LOGS,
  DEMO_TODOS,
  DEMO_ENTITIES,
  DEMO_EXERCISE_LOGS,
  DEMO_CALENDAR_EVENTS,
  DEMO_MENSTRUAL_SETTINGS,
  DEMO_MENSTRUAL_PERIODS,
  DEMO_MENSTRUAL_LOGS,
  DEMO_BODY_PROFILES,
  DEMO_RECURRING_TRANSACTIONS
} from './data/demoData';

// Modals
import { TransactionModal } from './components/modals/TransactionModal';
import { RecurringModal } from './components/modals/RecurringModal';
import { AccountModal } from './components/modals/AccountModal';
import { PassbookModal } from './components/modals/PassbookModal';
import { VehicleModal } from './components/modals/VehicleModal';
import { ServiceLogModal } from './components/modals/ServiceLogModal';
import { TodoModal } from './components/modals/TodoModal';
import { EntityModal } from './components/modals/EntityModal';
import { ExportModal } from './components/modals/ExportModal';
import { SettingsPage, type SettingsCategoryId } from './components/settings/SettingsPage';
import { NotificationsModal } from './components/modals/NotificationsModal';
import { ExitConfirmModal } from './components/modals/ExitConfirmModal';
import { 
  checkAndTriggerDueNotifications,
  getStoredNotificationSettings,
  getStoredNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearAllNotifications,
  syncAndGenerateAppNotifications,
  type NotificationSettings,
  type AppNotification
} from './services/notificationService';
import {
  processDueRecurringTransactions,
  computeNextDueDate,
  buildRecurringOccurrenceTxnId
} from './services/recurring';
import { ChuvadiLogo } from './components/ChuvadiLogo';

// Components & Tabs
import { Navigation } from './components/Navigation';
import { DashboardTab } from './components/tabs/DashboardTab';
import { FinanceTab } from './components/tabs/FinanceTab';
import { GarageTab } from './components/tabs/GarageTab';
import { TodosTab } from './components/tabs/TodosTab';
import { AiAssistantTab } from './components/tabs/AiAssistantTab';
import { ExerciseLogView } from './components/exercise/ExerciseLogView';
import { CalendarTab } from './components/tabs/CalendarTab';
import { MenstrualTrackerTab } from './components/tabs/MenstrualTrackerTab';

import { getDaysRemaining, getTodayLocalDateString } from './utils/formatters';
import type { 
  ActiveTab, 
  Account, 
  Transaction, 
  Vehicle, 
  VehicleLog, 
  TodoNote, 
  Entity, 
  ExerciseLog,
  CalendarEvent,
  MenstrualLog,
  MenstrualPeriodRecord,
  MenstrualCycleSettings,
  BodyProfileLog,
  TabVisibilityMap,
  RecurringTransaction,
  CloudSyncStatus,
  DriveBackupSettings
} from './types';
import { useBodyScrollLock } from './hooks/useBodyScrollLock';
import { triggerBackNavigation } from './utils/backNavigation';

export const APP_TAB_ORDER: ActiveTab[] = [
  'dashboard',
  'finance',
  'garage',
  'todos',
  'calendar',
  'exercise',
  'menstrual',
  'ai'
];

/**
 * Resolves the default opening tab.
 * If dashboard is hidden, opens on the next available visible tab (e.g. finance).
 */
export function getResolvedDefaultTab(visibility?: TabVisibilityMap | null): ActiveTab {
  if (!visibility || visibility.dashboard !== false) {
    return 'dashboard';
  }
  for (const tab of APP_TAB_ORDER) {
    if (tab !== 'dashboard' && visibility[tab as keyof TabVisibilityMap] !== false) {
      return tab;
    }
  }
  return 'finance';
}

export function App() {
  // Menu Tab Visibility Customization
  const [tabVisibility, setTabVisibility] = useState<TabVisibilityMap>(() => {
    const saved = localStorage.getItem('chuvadi_tab_visibility');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {}
    }
    return {
      dashboard: true,
      finance: true,
      garage: true,
      todos: true,
      calendar: true,
      exercise: true,
      menstrual: true,
      reports: true,
      ai: true
    };
  });

  // Navigation State (defaults to dashboard if visible, else next available tab)
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const saved = localStorage.getItem('chuvadi_tab_visibility');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return getResolvedDefaultTab(parsed);
      } catch {}
    }
    return 'dashboard';
  });
  const [financeSubTab, setFinanceSubTab] = useState<'coa' | 'transactions' | 'recurring' | 'reports' | 'inbox'>('coa');
  const [isSideMenuOpen, setIsSideMenuOpen] = useState<boolean>(false);

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'reports') {
      setActiveTab('finance');
      setFinanceSubTab('reports');
    } else {
      setActiveTab(tab);
    }
    try {
      window.history.pushState({ tab, modal: null }, '', window.location.href);
    } catch {}
  };

  // Auth & Network State
  const [user, setUser] = useState<User | null>(null);
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    return sessionStorage.getItem('chuvadi_guest_mode') === 'true';
  });
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  // Domain State (Isolated: Demo data in Guest Mode, User-scoped Firestore in Auth Mode)
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleLogs, setVehicleLogs] = useState<VehicleLog[]>([]);
  const [todos, setTodos] = useState<TodoNote[]>([]);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseLog[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [menstrualLogs, setMenstrualLogs] = useState<MenstrualLog[]>([]);
  const [menstrualPeriods, setMenstrualPeriods] = useState<MenstrualPeriodRecord[]>([]);
  const [menstrualSettings, setMenstrualSettings] = useState<MenstrualCycleSettings>({
    averageCycleLength: 28,
    averagePeriodDuration: 5,
    lutealPhaseLength: 14,
    privacyMode: false
  });
  const [bodyProfileLogs, setBodyProfileLogs] = useState<BodyProfileLog[]>(() => {
    const saved = sessionStorage.getItem('chuvadi_body_profiles');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return DEMO_BODY_PROFILES;
  });
  const [nonPrimaryBannerDismissed, setNonPrimaryBannerDismissed] = useState<boolean>(false);

  // Modals Visibility & Editing State
  const [isTxnModalOpen, setIsTxnModalOpen] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);
  const [pendingEmailImportId, setPendingEmailImportId] = useState<string | null>(null);

  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [editingRecurringRule, setEditingRecurringRule] = useState<RecurringTransaction | null>(null);
  const [recurringPrefillDefaults, setRecurringPrefillDefaults] = useState<Partial<RecurringTransaction> | null>(null);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [isPassbookOpen, setIsPassbookOpen] = useState(false);
  const [passbookAccount, setPassbookAccount] = useState<Account | null>(null);

  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  const [isServiceLogModalOpen, setIsServiceLogModalOpen] = useState(false);
  const [editingServiceLog, setEditingServiceLog] = useState<VehicleLog | null>(null);
  const [logInitialVehicleId, setLogInitialVehicleId] = useState<string | undefined>(undefined);

  const [isTodoModalOpen, setIsTodoModalOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoNote | null>(null);

  const [isEntityModalOpen, setIsEntityModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsInitialCategory, setSettingsInitialCategory] = useState<SettingsCategoryId | null>(null);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(() => getCloudSyncStatus());
  const [driveBackupSettings, setDriveBackupSettings] = useState<DriveBackupSettings>(() => ({
    ...DEFAULT_DRIVE_BACKUP_SETTINGS
  }));
  const [isDriveBackingUp, setIsDriveBackingUp] = useState(false);
  const [isDriveConnecting, setIsDriveConnecting] = useState(false);
  const [driveNeedsReauth, setDriveNeedsReauth] = useState(false);
  const [driveBackupError, setDriveBackupError] = useState<string | null>(null);
  const [driveBackupSuccess, setDriveBackupSuccess] = useState<string | null>(null);
  const [isNotificationsListOpen, setIsNotificationsListOpen] = useState(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);

  // Notifications State & Settings
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() => getStoredNotificationSettings());
  const [appNotifications, setAppNotifications] = useState<AppNotification[]>(() => getStoredNotifications());

  // Back Button Navigation & Exit State
  const [showExitToast, setShowExitToast] = useState(false);
  const [isAppClosed, setIsAppClosed] = useState(false);

  const activeTabRef = React.useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;

  const financeSubTabRef = React.useRef(financeSubTab);
  financeSubTabRef.current = financeSubTab;

  const tabVisibilityRef = React.useRef<TabVisibilityMap>(tabVisibility);
  tabVisibilityRef.current = tabVisibility;

  const transactionsRef = React.useRef<Transaction[]>(transactions);
  transactionsRef.current = transactions;

  const recurringTransactionsRef = React.useRef<RecurringTransaction[]>(recurringTransactions);
  recurringTransactionsRef.current = recurringTransactions;

  const inFlightRecurringIdsRef = React.useRef<Set<string>>(new Set());

  const lastBackPressTimeRef = React.useRef<number>(0);
  const exitToastTimerRef = React.useRef<any>(null);

  // Global modal lock to completely prevent background page scroll bleed
  const isAnyGlobalModalOpen = Boolean(
    isTxnModalOpen ||
    isRecurringModalOpen ||
    isAccountModalOpen ||
    isPassbookOpen ||
    isVehicleModalOpen ||
    isServiceLogModalOpen ||
    isTodoModalOpen ||
    isEntityModalOpen ||
    isExportModalOpen ||
    isNotificationsListOpen ||
    isExitModalOpen
  );
  useBodyScrollLock(isAnyGlobalModalOpen);

  // Helper to close whichever modal/drawer is open
  const closeOpenModalOrDrawer = () => {
    if (isExitModalOpen) {
      setIsExitModalOpen(false);
      return true;
    }
    if (isSideMenuOpen) {
      setIsSideMenuOpen(false);
      return true;
    }
    if (isNotificationsListOpen) {
      setIsNotificationsListOpen(false);
      return true;
    }
    if (isSettingsModalOpen) {
      setIsSettingsModalOpen(false);
      setSettingsInitialCategory(null);
      return true;
    }
    if (isExportModalOpen) {
      setIsExportModalOpen(false);
      return true;
    }
    if (isEntityModalOpen) {
      setIsEntityModalOpen(false);
      return true;
    }
    if (isTodoModalOpen) {
      setIsTodoModalOpen(false);
      setEditingTodo(null);
      return true;
    }
    if (isServiceLogModalOpen) {
      setIsServiceLogModalOpen(false);
      setEditingServiceLog(null);
      return true;
    }
    if (isVehicleModalOpen) {
      setIsVehicleModalOpen(false);
      setEditingVehicle(null);
      return true;
    }
    if (isPassbookOpen) {
      setIsPassbookOpen(false);
      setPassbookAccount(null);
      return true;
    }
    if (isAccountModalOpen) {
      setIsAccountModalOpen(false);
      setEditingAccount(null);
      return true;
    }
    if (isRecurringModalOpen) {
      setIsRecurringModalOpen(false);
      setEditingRecurringRule(null);
      setRecurringPrefillDefaults(null);
      return true;
    }
    if (isTxnModalOpen) {
      setIsTxnModalOpen(false);
      setEditingTxn(null);
      return true;
    }
    return false;
  };
  const closeOpenModalOrDrawerRef = React.useRef(closeOpenModalOrDrawer);
  closeOpenModalOrDrawerRef.current = closeOpenModalOrDrawer;

  const handleCloseApp = () => {
    try {
      window.close();
    } catch {}
    setIsAppClosed(true);
  };
  const handleCloseAppRef = React.useRef(handleCloseApp);
  handleCloseAppRef.current = handleCloseApp;

  const handleCloseAppClick = () => {
    setIsExitModalOpen(true);
  };

  // Intercept Device / Browser Back Button (popstate)
  useEffect(() => {
    try {
      window.history.replaceState({ app: 'chuvadi', level: 0 }, '', window.location.href);
      window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
    } catch {}

    const handlePopState = () => {
      // 1. Check child overlays first (e.g. Passbook view in CoA, PDF modal, email preview)
      if (triggerBackNavigation()) {
        try {
          window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
        } catch {}
        return;
      }

      // 2. If any global modal or drawer is open in App.tsx, close it!
      if (closeOpenModalOrDrawerRef.current()) {
        try {
          window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
        } catch {}
        return;
      }

      const isDashboardVisible = tabVisibilityRef.current.dashboard !== false;

      // 3. If inside Finance module and on another sub-tab (transactions, reports, or inbox), take user back to Chart of Accounts!
      if (activeTabRef.current === 'finance' && financeSubTabRef.current !== 'coa') {
        setFinanceSubTab('coa');
        try {
          window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
        } catch {}
        return;
      }

      // 4. If dashboard is visible:
      if (isDashboardVisible) {
        if (activeTabRef.current !== 'dashboard') {
          // Navigating back to dashboard screen
          setActiveTab('dashboard');
          try {
            window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
          } catch {}
          return;
        } else {
          // User is on Dashboard screen only -> ask whether to close the app!
          setIsExitModalOpen(true);
          try {
            window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
          } catch {}
          return;
        }
      }

      // 5. If dashboard is hidden:
      // "From the chart of accounts screen (if there is no dashboard module) only the back button should close the app. Check this across the app."
      if (activeTabRef.current !== 'finance') {
        setActiveTab('finance');
        setFinanceSubTab('coa');
        try {
          window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
        } catch {}
        return;
      }

      // User is already on Chart of Accounts screen (and dashboard is hidden) -> ask whether to close the app!
      setIsExitModalOpen(true);
      try {
        window.history.pushState({ app: 'chuvadi', level: 1 }, '', window.location.href);
      } catch {}
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitToastTimerRef.current) clearTimeout(exitToastTimerRef.current);
    };
  }, []);

  // Synchronize In-App Notifications with user data
  useEffect(() => {
    if (notificationSettings.enabled) {
      const generated = syncAndGenerateAppNotifications({
        vehicles,
        todos,
        calendarEvents,
        bodyProfileLogs,
        menstrualLogs,
        transactions
      });
      setAppNotifications(generated);
    }
  }, [vehicles, todos, calendarEvents, bodyProfileLogs, menstrualLogs, transactions, notificationSettings.enabled]);

  const unreadNotificationsCount = useMemo(() => {
    if (!notificationSettings.enabled) return 0;
    return appNotifications.filter(n => !n.read).length;
  }, [notificationSettings.enabled, appNotifications]);

  const handleMarkNotificationAsRead = (id: string) => {
    const updated = markNotificationAsRead(id);
    setAppNotifications(updated);
  };

  const handleMarkAllNotificationsAsRead = () => {
    const updated = markAllNotificationsAsRead();
    setAppNotifications(updated);
  };

  const handleDeleteNotification = (id: string) => {
    const updated = deleteNotification(id);
    setAppNotifications(updated);
  };

  const handleClearAllNotifications = () => {
    const updated = clearAllNotifications();
    setAppNotifications(updated);
  };

  const handleNotificationSettingsUpdated = () => {
    const fresh = getStoredNotificationSettings();
    setNotificationSettings(fresh);
    if (fresh.enabled) {
      const generated = syncAndGenerateAppNotifications({
        vehicles,
        todos,
        calendarEvents,
        bodyProfileLogs,
        menstrualLogs,
        transactions
      });
      setAppNotifications(generated);
    }
    checkAndTriggerDueNotifications({
      vehicles,
      vehicleLogs,
      todos,
      calendarEvents,
      bodyProfileLogs,
      menstrualLogs,
      menstrualSettings
    });
  };

  // Check and trigger due local notifications based on user's configured frequency & alert rules
  useEffect(() => {
    checkAndTriggerDueNotifications({
      vehicles,
      vehicleLogs,
      todos,
      calendarEvents,
      bodyProfileLogs,
      menstrualLogs,
      menstrualSettings
    });
  }, [vehicles, todos, calendarEvents, bodyProfileLogs]);

  // Listen to Auth State
  useEffect(() => {
    const unsubAuth = subscribeAuth((currentUser) => {
      setUser(currentUser);
      setAuthInitialized(true);
      if (currentUser) {
        // Authenticated! Disable guest mode
        setGuestMode(false);
        sessionStorage.removeItem('chuvadi_guest_mode');
      }
    });

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubSyncStatus = subscribeSyncStatus(setSyncStatus);

    return () => {
      unsubAuth();
      unsubSyncStatus();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    setSyncGuestMode(Boolean(guestMode && !user));
  }, [guestMode, user]);

  // Sync with Firestore ONLY WHEN Authenticated (Scoped per user!)
  useEffect(() => {
    if (!user) {
      return;
    }

    const unsubAccounts = subscribeToAccounts(user, setAccounts);
    const unsubTxns = subscribeToTransactions(user, setTransactions);
    const unsubRecurring = subscribeToRecurringTransactions(user, setRecurringTransactions);
    const unsubVehicles = subscribeToVehicles(user, setVehicles);
    const unsubLogs = subscribeToVehicleLogs(user, setVehicleLogs);
    const unsubTodos = subscribeToTodos(user, setTodos);
    const unsubEntities = subscribeToEntities(user, setEntities);
    const unsubExercise = subscribeToExerciseLogs(user, setExerciseLogs);
    const unsubCalendar = subscribeToCalendarEvents(user, setCalendarEvents);
    const unsubMenstrualLogs = subscribeToMenstrualLogs(user, setMenstrualLogs);
    const unsubMenstrualPeriods = subscribeToMenstrualPeriods(user, setMenstrualPeriods);
    const unsubMenstrualSettings = subscribeToMenstrualSettings(user, setMenstrualSettings);
    const unsubDriveBackup = subscribeToDriveBackupSettings(user, setDriveBackupSettings);

    // Automatically reconcile local device cache & pending writes with Cloud Firestore
    (async () => {
      await autoSyncUserWorkspace(user);
      if (isPrimaryUser(user)) {
        await syncOrMigratePrimaryUserData(user);
      }
    })();

    // Automatic retry on window focus / visibility return if any items are pending or previously errored
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      const current = getCloudSyncStatus();
      if (navigator.onLine && (current.pendingCount > 0 || current.phase === 'error' || current.phase === 'offline')) {
        autoSyncUserWorkspace(user);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const retryInterval = window.setInterval(() => {
      const current = getCloudSyncStatus();
      if (navigator.onLine && (current.pendingCount > 0 || current.phase === 'offline')) {
        autoSyncUserWorkspace(user);
      }
    }, 20000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(retryInterval);
      unsubAccounts();
      unsubTxns();
      unsubRecurring();
      unsubVehicles();
      unsubLogs();
      unsubTodos();
      unsubEntities();
      unsubExercise();
      unsubCalendar();
      unsubMenstrualLogs();
      unsubMenstrualPeriods();
      unsubMenstrualSettings();
      unsubDriveBackup();
    };
  }, [user]);

  // Populate Demo data ONLY WHEN in Guest Mode
  useEffect(() => {
    if (guestMode && !user) {
      setAccounts(JSON.parse(JSON.stringify(DEMO_ACCOUNTS)));
      setTransactions(JSON.parse(JSON.stringify(DEMO_TRANSACTIONS)));
      setRecurringTransactions(JSON.parse(JSON.stringify(DEMO_RECURRING_TRANSACTIONS)));
      setVehicles(JSON.parse(JSON.stringify(DEMO_VEHICLES)));
      setVehicleLogs(JSON.parse(JSON.stringify(DEMO_VEHICLE_LOGS)));
      setTodos(JSON.parse(JSON.stringify(DEMO_TODOS)));
      setEntities(JSON.parse(JSON.stringify(DEMO_ENTITIES)));
      setExerciseLogs(JSON.parse(JSON.stringify(DEMO_EXERCISE_LOGS)));
      setCalendarEvents(JSON.parse(JSON.stringify(DEMO_CALENDAR_EVENTS)));
      setMenstrualLogs(JSON.parse(JSON.stringify(DEMO_MENSTRUAL_LOGS)));
      setMenstrualPeriods(JSON.parse(JSON.stringify(DEMO_MENSTRUAL_PERIODS)));
      setMenstrualSettings(JSON.parse(JSON.stringify(DEMO_MENSTRUAL_SETTINGS)));
      setBodyProfileLogs(JSON.parse(JSON.stringify(DEMO_BODY_PROFILES)));
    }
  }, [guestMode, user]);

  // Computed Accounts: Current balance is dynamically calculated as Opening Balance + all active transactions in the account
  const computedAccounts = useMemo(() => {
    return accounts.map(acc => {
      const parsedOpening = parseFiniteNumber(acc.openingBalance);
      const parsedBalance = parseFiniteNumber(acc.balance) ?? 0;
      const opening = parsedOpening !== null ? parsedOpening : parsedBalance;
      let credits = 0;
      let debits = 0;
      for (const t of transactions) {
        if (t.disabled) continue; // Exclude disabled transactions from balance calculations
        if ((t.type === 'INCOME' && t.toAccountId === acc.id) || (t.type === 'TRANSFER' && t.toAccountId === acc.id)) {
          credits += Number(t.amount) || 0;
        } else if ((t.type === 'EXPENSE' && t.fromAccountId === acc.id) || (t.type === 'TRANSFER' && t.fromAccountId === acc.id)) {
          debits += Number(t.amount) || 0;
        }
      }
      return {
        ...acc,
        openingBalance: opening,
        balance: opening + credits - debits
      };
    });
  }, [accounts, transactions]);

  // Compute Net Worth
  const totalNetWorth = useMemo(() => {
    return computedAccounts.reduce((sum, acc) => sum + (acc.balance || 0), 0);
  }, [computedAccounts]);

  // Latest Drive backup snapshot builder (uses computedAccounts balances and all active collections)
  const buildBackupInputSnapshotRef = React.useRef<() => ChuvadiBackupInput>(() => ({
    userEmail: null,
    accounts: [],
    transactions: [],
    recurringTransactions: [],
    vehicles: [],
    vehicleLogs: [],
    todos: [],
    entities: [],
    exerciseLogs: [],
    bodyProfileLogs: [],
    calendarEvents: [],
    menstrualLogs: [],
    menstrualPeriods: [],
    menstrualSettings
  }));
  buildBackupInputSnapshotRef.current = () => ({
    userEmail: user?.email || null,
    accounts: computedAccounts,
    transactions,
    recurringTransactions,
    vehicles,
    vehicleLogs,
    todos,
    entities,
    exerciseLogs,
    bodyProfileLogs,
    calendarEvents,
    menstrualLogs,
    menstrualPeriods,
    menstrualSettings
  });

  const driveBackupSettingsRef = React.useRef(driveBackupSettings);
  driveBackupSettingsRef.current = driveBackupSettings;
  const isDriveBackupInFlightRef = React.useRef(false);
  const autoDriveAttemptedKeyRef = React.useRef<string>('');

  const handleConnectDrive = async () => {
    if (!user || isDriveConnecting) return;
    setIsDriveConnecting(true);
    setDriveBackupError(null);
    setDriveBackupSuccess(null);

    try {
      const { accessToken, connectedEmail } = await authorizeGoogleDrive(user.email);
      setDriveNeedsReauth(false);

      const baseSettings: DriveBackupSettings = {
        ...driveBackupSettingsRef.current,
        connectedEmail: connectedEmail || user.email || null,
        updatedAt: Date.now()
      };

      // Immediately save an initial backup snapshot upon connecting
      setIsDriveBackingUp(true);
      isDriveBackupInFlightRef.current = true;
      try {
        const updatedSettings = await runGoogleDriveBackup({
          accessToken,
          input: buildBackupInputSnapshotRef.current(),
          currentSettings: baseSettings
        });
        setDriveBackupSettings(updatedSettings);
        await saveDriveBackupSettings(updatedSettings, user);
        setDriveBackupSuccess('Google Drive connected & backup saved.');
      } finally {
        setIsDriveBackingUp(false);
        isDriveBackupInFlightRef.current = false;
      }
    } catch (err: any) {
      setDriveBackupError(err?.message || 'Failed to connect Google Drive.');
    } finally {
      setIsDriveConnecting(false);
    }
  };

  const handleDisconnectDrive = async () => {
    if (!user) return;
    setDriveBackupError(null);
    setDriveBackupSuccess(null);
    setDriveNeedsReauth(false);
    await revokeGoogleDriveAccess();
    const updated: DriveBackupSettings = {
      ...driveBackupSettingsRef.current,
      connected: false,
      updatedAt: Date.now()
    };
    setDriveBackupSettings(updated);
    await saveDriveBackupSettings(updated, user);
  };

  const handleManualDriveBackup = async () => {
    if (!user || isDriveBackupInFlightRef.current) return;
    setDriveBackupError(null);
    setDriveBackupSuccess(null);
    setIsDriveBackingUp(true);
    isDriveBackupInFlightRef.current = true;

    try {
      let token = getInMemoryDriveToken(user.email);
      let resolvedEmail = driveBackupSettingsRef.current.connectedEmail || user.email || null;
      if (!token) {
        const authRes = await authorizeGoogleDrive(user.email);
        token = authRes.accessToken;
        resolvedEmail = authRes.connectedEmail || resolvedEmail;
      }

      const executeBackup = async (bearerToken: string) => {
        const current = {
          ...driveBackupSettingsRef.current,
          connected: true,
          connectedEmail: resolvedEmail
        };
        return runGoogleDriveBackup({
          accessToken: bearerToken,
          input: buildBackupInputSnapshotRef.current(),
          currentSettings: current
        });
      };

      let updatedSettings: DriveBackupSettings;
      try {
        updatedSettings = await executeBackup(token);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          const authRes = await authorizeGoogleDrive(user.email);
          resolvedEmail = authRes.connectedEmail || resolvedEmail;
          updatedSettings = await executeBackup(authRes.accessToken);
        } else {
          throw err;
        }
      }

      setDriveNeedsReauth(false);
      setDriveBackupSettings(updatedSettings);
      await saveDriveBackupSettings(updatedSettings, user);
      setDriveBackupSuccess(`Saved to Google Drive (${formatDriveBackupStatusTimestamp(updatedSettings)}).`);
    } catch (err: any) {
      setDriveBackupError(err?.message || 'Google Drive backup failed.');
    } finally {
      setIsDriveBackingUp(false);
      isDriveBackupInFlightRef.current = false;
    }
  };

  const handleDownloadBackupJson = () => {
    try {
      downloadChuvadiBackupJson(buildBackupInputSnapshotRef.current());
    } catch (err) {
      console.error('Error generating local JSON backup:', err);
    }
  };

  // Automatic Daily Google Drive Backup on App Load (runs silently after initial Firestore sync completes)
  const isInitialSyncCompleteForDrive = useMemo(() => {
    if (!user || !isOnline) return false;
    if (syncStatus.phase !== 'synced') return false;
    if (!syncStatus.lastReconciledAt) return false;
    const accStat = syncStatus.collections.accounts;
    const txnStat = syncStatus.collections.transactions;
    return Boolean(accStat?.lastSyncedAt && txnStat?.lastSyncedAt);
  }, [user, isOnline, syncStatus]);

  useEffect(() => {
    if (!user || !isInitialSyncCompleteForDrive) return;
    if (!driveBackupSettings.connected) return;
    if (isDriveBackupInFlightRef.current) return;

    const todayStr = getTodayLocalDateString();
    if (!isDailyDriveBackupDue(driveBackupSettings, todayStr)) return;

    const attemptKey = `${user.uid}_${todayStr}`;
    if (autoDriveAttemptedKeyRef.current === attemptKey) return;
    autoDriveAttemptedKeyRef.current = attemptKey;

    let cancelled = false;
    (async () => {
      const token = await tryGetSilentDriveToken(user.email);
      if (cancelled) return;
      if (!token) {
        setDriveNeedsReauth(true);
        return;
      }

      isDriveBackupInFlightRef.current = true;
      setIsDriveBackingUp(true);
      try {
        const updatedSettings = await runGoogleDriveBackup({
          accessToken: token,
          input: buildBackupInputSnapshotRef.current(),
          currentSettings: driveBackupSettingsRef.current
        });
        if (!cancelled) {
          setDriveNeedsReauth(false);
          setDriveBackupError(null);
          setDriveBackupSettings(updatedSettings);
          await saveDriveBackupSettings(updatedSettings, user);
        }
      } catch (err: any) {
        if (!cancelled) {
          if (err instanceof DriveAuthError) {
            setDriveNeedsReauth(true);
          } else {
            console.warn('Silent daily Google Drive backup failed:', err);
          }
        }
      } finally {
        isDriveBackupInFlightRef.current = false;
        if (!cancelled) {
          setIsDriveBackingUp(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, isInitialSyncCompleteForDrive, driveBackupSettings]);

  // Compute Current Month Inflow & Outflow (active transactions only)
  const { monthlyIncome, monthlyExpense } = useMemo(() => {
    const now = new Date();
    const currentMonth = now.toISOString().slice(0, 7); // YYYY-MM
    let income = 0;
    let expense = 0;

    for (const t of transactions) {
      if (t.disabled) continue; // Excluded from monthly income/expense totals
      if (t.date && t.date.startsWith(currentMonth)) {
        if (t.type === 'INCOME') income += t.amount;
        if (t.type === 'EXPENSE') expense += t.amount;
      }
    }
    return { monthlyIncome: income, monthlyExpense: expense };
  }, [transactions]);

  // Count expiring vehicle renewals (< 30 days)
  const renewalsCount = useMemo(() => {
    let count = 0;
    for (const v of vehicles) {
      if (v.insuranceExpiry) {
        const s = getDaysRemaining(v.insuranceExpiry);
        if (s && (s.days <= 30 || s.isOverdue)) count++;
      }
      if (v.pucExpiry) {
        const s = getDaysRemaining(v.pucExpiry);
        if (s && (s.days <= 30 || s.isOverdue)) count++;
      }
    }
    return count;
  }, [vehicles]);

  // Count pending todos
  const pendingTodosCount = useMemo(() => {
    return todos.reduce((acc, note) => {
      return acc + note.items.filter(i => !i.completed).length;
    }, 0);
  }, [todos]);

  // Transaction Handlers (ATOMIC FIRESTORE TRANSACTIONS when logged in, local-state when Guest)
  const saveTransactionWithOutcome = async (
    txn: Omit<Transaction, 'id'> & { id?: string },
    options?: { skipIfExists?: boolean }
  ): Promise<boolean> => {
    const id = txn.id || createDocId('transactions', user);
    const existing = transactionsRef.current.find(t => t.id === id);

    if (options?.skipIfExists && (existing || inFlightRecurringIdsRef.current.has(id))) {
      return false;
    }

    if (options?.skipIfExists) {
      inFlightRecurringIdsRef.current.add(id);
    }

    const newAmt = Number(txn.amount) || 0;
    const oldAmt = existing ? Number(existing.amount) || 0 : 0;

    const payload: Transaction = {
      ...txn,
      id,
      timestamp: txn.timestamp || Date.now(),
      amount: newAmt
    };

    const applyOptimisticList = (prev: Transaction[]) => {
      const idx = prev.findIndex(t => t.id === id);
      return idx >= 0 ? prev.map(t => t.id === id ? payload : t) : [payload, ...prev];
    };

    // Immediate optimistic update of transactions (and synchronous ref update for back-to-back checks)
    transactionsRef.current = applyOptimisticList(transactionsRef.current);
    setTransactions(applyOptimisticList);

    // Immediate optimistic update of account balances (only if active)
    setAccounts(prev => prev.map(acc => {
      let bal = acc.balance;
      // Revert previous transaction effect if it was active
      if (existing && !existing.disabled) {
        if (existing.type === 'EXPENSE' && existing.fromAccountId === acc.id) bal += oldAmt;
        if (existing.type === 'INCOME' && existing.toAccountId === acc.id) bal -= oldAmt;
        if (existing.type === 'TRANSFER') {
          if (existing.fromAccountId === acc.id) bal += oldAmt;
          if (existing.toAccountId === acc.id) bal -= oldAmt;
        }
      }
      // Apply new transaction effect only if not disabled
      if (!txn.disabled) {
        if (txn.type === 'EXPENSE' && txn.fromAccountId === acc.id) bal -= newAmt;
        if (txn.type === 'INCOME' && txn.toAccountId === acc.id) bal += newAmt;
        if (txn.type === 'TRANSFER') {
          if (txn.fromAccountId === acc.id) bal -= newAmt;
          if (txn.toAccountId === acc.id) bal += newAmt;
        }
      }
      return { ...acc, balance: bal, updatedAt: Date.now() };
    }));

    // Update vehicle odometer if higher
    if (txn.vehicleId && txn.odometer) {
      setVehicles(prev => prev.map(v => 
        v.id === txn.vehicleId && txn.odometer! > v.currentOdometer
          ? { ...v, currentOdometer: txn.odometer! }
          : v
      ));
    }

    if (pendingEmailImportId) {
      markEmailAsAdded(pendingEmailImportId, id, user?.email || user?.uid || (guestMode ? 'guest' : null));
      setPendingEmailImportId(null);
    }

    if (guestMode && !user) {
      if (options?.skipIfExists) {
        inFlightRecurringIdsRef.current.delete(id);
      }
      return true;
    }

    let wasSkipped = false;
    try {
      await saveTransactionAtomic(payload, existing, user, {
        skipIfExists: options?.skipIfExists,
        onSkippedExisting: (serverExisting) => {
          wasSkipped = true;
          const replaceWithServer = (prev: Transaction[]) => {
            const idx = prev.findIndex(t => t.id === id);
            return idx >= 0
              ? prev.map(t => t.id === id ? serverExisting : t)
              : [serverExisting, ...prev];
          };
          transactionsRef.current = replaceWithServer(transactionsRef.current);
          setTransactions(replaceWithServer);
        }
      });
      if (!wasSkipped && txn.vehicleId && txn.odometer) {
        const veh = vehicles.find(v => v.id === txn.vehicleId);
        if (veh && txn.odometer > veh.currentOdometer) {
          await saveVehicle({ ...veh, currentOdometer: txn.odometer }, user);
        }
      }
    } catch (err) {
      console.error('Error committing atomic transaction:', err);
    } finally {
      if (options?.skipIfExists) {
        inFlightRecurringIdsRef.current.delete(id);
      }
    }
    return !wasSkipped;
  };

  const handleSaveTransaction = async (txn: Omit<Transaction, 'id'> & { id?: string }): Promise<void> => {
    await saveTransactionWithOutcome(txn);
  };

  const handleDeleteTransaction = async (txn: Transaction) => {
    // Immediate optimistic update
    transactionsRef.current = transactionsRef.current.filter(t => t.id !== txn.id);
    setTransactions(prev => prev.filter(t => t.id !== txn.id));
    const amt = Number(txn.amount) || 0;
    setAccounts(prev => prev.map(acc => {
      let bal = acc.balance;
      // Revert account balance only if deleted transaction was active
      if (!txn.disabled) {
        if (txn.type === 'EXPENSE' && txn.fromAccountId === acc.id) bal += amt;
        if (txn.type === 'INCOME' && txn.toAccountId === acc.id) bal -= amt;
        if (txn.type === 'TRANSFER') {
          if (txn.fromAccountId === acc.id) bal += amt;
          if (txn.toAccountId === acc.id) bal -= amt;
        }
      }
      return { ...acc, balance: bal, updatedAt: Date.now() };
    }));

    if (guestMode && !user) {
      return;
    }

    try {
      await deleteTransactionAtomic(txn, user);
    } catch (err) {
      console.error('Error deleting transaction atomically:', err);
    }
  };

  // Account Operations
  const handleSaveAccount = async (acc: Omit<Account, 'id'> & { id?: string }) => {
    const id = acc.id || createDocId('accounts', user);
    let credits = 0;
    let debits = 0;
    for (const t of transactions) {
      if (t.disabled) continue;
      if ((t.type === 'INCOME' && t.toAccountId === id) || (t.type === 'TRANSFER' && t.toAccountId === id)) {
        credits += Number(t.amount) || 0;
      } else if ((t.type === 'EXPENSE' && t.fromAccountId === id) || (t.type === 'TRANSFER' && t.fromAccountId === id)) {
        debits += Number(t.amount) || 0;
      }
    }
    const existingAcc = accounts.find(a => a.id === id);
    const parsedOp = parseFiniteNumber(acc.openingBalance);
    const parsedBal = parseFiniteNumber(acc.balance) ?? 0;
    const op = parsedOp !== null ? parsedOp : parsedBal;
    const calculatedBalance = op + credits - debits;
    const prevOp = existingAcc ? parseFiniteNumber(existingAcc.openingBalance) : null;
    const now = Date.now();
    const openingChanged = !existingAcc || prevOp === null || prevOp !== op;

    const payload: Account = { 
      ...acc, 
      id, 
      openingBalance: op,
      balance: calculatedBalance, 
      openingBalanceUpdatedAt: openingChanged ? now : (acc.openingBalanceUpdatedAt || existingAcc?.openingBalanceUpdatedAt || now),
      updatedAt: now 
    };
    setAccounts(prev => {
      const idx = prev.findIndex(a => a.id === id);
      return idx >= 0 ? prev.map(a => a.id === id ? payload : a) : [...prev, payload];
    });

    if (guestMode && !user) return;
    try {
      await saveAccount(payload, user);
    } catch (err) {
      console.error('Error saving account:', err);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    setAccounts(prev => prev.filter(a => a.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteAccount(id, user);
    } catch (err) {
      console.error('Error deleting account:', err);
    }
  };

  // Recurring Transactions Operations
  const handleSaveRecurringRule = async (ruleData: Omit<RecurringTransaction, 'id'> & { id?: string }) => {
    const id = ruleData.id || createDocId('recurring_transactions', user);
    const payload: RecurringTransaction = {
      ...ruleData,
      id,
      amount: Number(ruleData.amount) || 0,
      updatedAt: Date.now()
    };

    const applyRuleUpdate = (prev: RecurringTransaction[]) => {
      const idx = prev.findIndex(r => r.id === id);
      return idx >= 0 ? prev.map(r => r.id === id ? payload : r) : [payload, ...prev];
    };
    recurringTransactionsRef.current = applyRuleUpdate(recurringTransactionsRef.current);
    setRecurringTransactions(applyRuleUpdate);

    if (guestMode && !user) return;
    try {
      await saveRecurringTransaction(payload, user);
    } catch (err) {
      console.error('Error saving recurring transaction rule:', err);
    }
  };

  const handleDeleteRecurringRule = async (id: string) => {
    recurringTransactionsRef.current = recurringTransactionsRef.current.filter(r => r.id !== id);
    setRecurringTransactions(prev => prev.filter(r => r.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteRecurringTransaction(id, user);
    } catch (err) {
      console.error('Error deleting recurring transaction rule:', err);
    }
  };

  const handleToggleRecurringActive = async (rule: RecurringTransaction) => {
    await handleSaveRecurringRule({ ...rule, isActive: !rule.isActive });
  };

  const handlePostRecurringNow = async (rule: RecurringTransaction) => {
    const today = getTodayLocalDateString();
    const isPostingScheduledDue = Boolean(rule.nextDueDate && rule.nextDueDate <= today);
    const occurrenceDate = isPostingScheduledDue ? rule.nextDueDate : today;
    const deterministicId = isPostingScheduledDue
      ? buildRecurringOccurrenceTxnId(rule.id, occurrenceDate)
      : undefined;

    if (isPostingScheduledDue) {
      const alreadyPostedForDue = transactionsRef.current.some(
        (t) => t.id === deterministicId || (t.recurringTransactionId === rule.id && t.date === occurrenceDate)
      );
      if (!alreadyPostedForDue) {
        await saveTransactionWithOutcome(
          {
            id: deterministicId,
            type: rule.type,
            amount: rule.amount,
            description: rule.description,
            category: rule.category || (rule.type === 'TRANSFER' ? 'Transfer' : 'General'),
            fromAccountId: rule.fromAccountId,
            toAccountId: rule.toAccountId,
            date: occurrenceDate,
            time: '09:00',
            timestamp: Date.now(),
            notes: rule.notes ? `${rule.notes} (Recurring: ${rule.frequency})` : `Recurring ${rule.frequency} entry`,
            recurringTransactionId: rule.id,
            isRecurringGenerated: true
          },
          { skipIfExists: true }
        );
      }
    } else {
      await handleSaveTransaction({
        type: rule.type,
        amount: rule.amount,
        description: rule.description,
        category: rule.category || (rule.type === 'TRANSFER' ? 'Transfer' : 'General'),
        fromAccountId: rule.fromAccountId,
        toAccountId: rule.toAccountId,
        date: occurrenceDate,
        time: '09:00',
        timestamp: Date.now(),
        notes: rule.notes ? `${rule.notes} (Recurring: ${rule.frequency})` : `Recurring ${rule.frequency} entry`,
        recurringTransactionId: rule.id,
        isRecurringGenerated: true
      });
    }

    const nextDate = computeNextDueDate(occurrenceDate, rule.frequency, rule.interval || 1);
    await handleSaveRecurringRule({
      ...rule,
      nextDueDate: nextDate,
      lastPostedDate: occurrenceDate
    });
  };

  // Ensure both transactions and recurring_transactions have hydrated (from Firestore server when online, or local cache when offline)
  // before running automatic recurring posting, so stale/empty initial state never triggers duplicate entries.
  const isRecurringSyncReady = useMemo(() => {
    if (guestMode && !user) {
      return recurringTransactions.length > 0;
    }
    if (!user) return false;

    const txnStat = syncStatus.collections.transactions;
    const recStat = syncStatus.collections.recurring_transactions;
    if (!txnStat || !recStat) return false;

    if (!isOnline || syncStatus.phase === 'offline') {
      return (
        txnStat.status !== 'idle' &&
        txnStat.status !== 'syncing' &&
        recStat.status !== 'idle' &&
        recStat.status !== 'syncing'
      );
    }

    return (
      syncStatus.phase !== 'connecting' &&
      syncStatus.phase !== 'syncing' &&
      txnStat.status !== 'idle' &&
      txnStat.status !== 'syncing' &&
      recStat.status !== 'idle' &&
      recStat.status !== 'syncing' &&
      txnStat.lastSyncedAt !== null &&
      recStat.lastSyncedAt !== null
    );
  }, [guestMode, user, isOnline, syncStatus, recurringTransactions.length]);

  const isRecurringSyncReadyRef = React.useRef(isRecurringSyncReady);
  isRecurringSyncReadyRef.current = isRecurringSyncReady;

  const isProcessingDueRef = React.useRef(false);
  const tabInstanceIdRef = React.useRef(
    `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const handleCheckAndProcessDueRecurring = async (force: boolean = false) => {
    if (isProcessingDueRef.current) return;
    if (!force && !isRecurringSyncReadyRef.current) return;

    const currentRules = recurringTransactionsRef.current;
    const currentTxns = transactionsRef.current;
    if (!currentRules || currentRules.length === 0) return;

    const todayStr = getTodayLocalDateString();
    const hasDueAutoRules = currentRules.some((rule) => {
      if (!rule.isActive || rule.autoPost === false) return false;
      const dueDate = rule.nextDueDate || rule.startDate;
      if (!dueDate || dueDate > todayStr) return false;
      if (rule.endDate && dueDate > rule.endDate) return false;
      return true;
    });
    if (!hasDueAutoRules) return;

    // Cross-tab lock on the same device so simultaneous tabs/PWA windows don't race at 9AM
    const lockKey = `chuvadi_recurring_autopost_lock_${user?.uid || (guestMode ? 'guest' : 'anon')}`;
    const lockTtlMs = 15000;
    let acquiredCrossTabLock = false;
    try {
      const now = Date.now();
      const rawLock = localStorage.getItem(lockKey);
      if (rawLock) {
        const parsedLock = JSON.parse(rawLock) as { owner?: string; expiresAt?: number };
        if (
          parsedLock &&
          parsedLock.owner !== tabInstanceIdRef.current &&
          typeof parsedLock.expiresAt === 'number' &&
          parsedLock.expiresAt > now
        ) {
          if (!force) return;
        }
      }
      localStorage.setItem(
        lockKey,
        JSON.stringify({ owner: tabInstanceIdRef.current, expiresAt: now + lockTtlMs })
      );
      acquiredCrossTabLock = true;
    } catch {}

    isProcessingDueRef.current = true;
    try {
      await processDueRecurringTransactions({
        recurringRules: currentRules,
        existingTransactions: currentTxns,
        onPostTransaction: (txn) => saveTransactionWithOutcome(txn, { skipIfExists: true }),
        onUpdateRecurring: handleSaveRecurringRule,
        todayStr
      });
    } catch (err) {
      console.error('Error auto-processing due recurring transactions:', err);
    } finally {
      isProcessingDueRef.current = false;
      if (acquiredCrossTabLock) {
        try {
          const rawLock = localStorage.getItem(lockKey);
          if (rawLock) {
            const parsedLock = JSON.parse(rawLock) as { owner?: string };
            if (parsedLock?.owner === tabInstanceIdRef.current) {
              localStorage.removeItem(lockKey);
            }
          }
        } catch {}
      }
    }
  };

  const handleCheckAndProcessDueRecurringRef = React.useRef(handleCheckAndProcessDueRecurring);
  handleCheckAndProcessDueRecurringRef.current = handleCheckAndProcessDueRecurring;

  // Automated recurring posting engine: runs once synced data is ready, when rules change,
  // when returning to the app, and periodically for midnight date rollovers.
  useEffect(() => {
    if (!isRecurringSyncReady) return;
    handleCheckAndProcessDueRecurringRef.current(false);
  }, [isRecurringSyncReady, recurringTransactions]);

  useEffect(() => {
    const handleWindowFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return;
      handleCheckAndProcessDueRecurringRef.current(false);
    };
    window.addEventListener('focus', handleWindowFocusOrVisible);
    document.addEventListener('visibilitychange', handleWindowFocusOrVisible);

    const periodicDueCheck = window.setInterval(() => {
      handleCheckAndProcessDueRecurringRef.current(false);
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('focus', handleWindowFocusOrVisible);
      document.removeEventListener('visibilitychange', handleWindowFocusOrVisible);
      window.clearInterval(periodicDueCheck);
    };
  }, []);

  // Convert an existing transaction into a recurring schedule prefill
  const handleConvertToRecurring = (txn: Transaction) => {
    const defaults: Partial<RecurringTransaction> = {
      type: txn.type,
      amount: txn.amount,
      description: txn.description,
      category: txn.category,
      fromAccountId: txn.fromAccountId,
      toAccountId: txn.toAccountId,
      frequency: 'MONTHLY',
      startDate: txn.date || getTodayLocalDateString(),
      nextDueDate: txn.date || getTodayLocalDateString(),
      autoPost: true,
      isActive: true,
      notes: txn.notes || ''
    };
    setEditingRecurringRule(null);
    setRecurringPrefillDefaults(defaults);
    setIsRecurringModalOpen(true);
  };

  // Vehicle Operations
  const handleSaveVehicle = async (veh: Omit<Vehicle, 'id'> & { id?: string }) => {
    const id = veh.id || createDocId('vehicles', user);
    const payload: Vehicle = { ...veh, id, currentOdometer: Number(veh.currentOdometer) || 0 };
    setVehicles(prev => {
      const idx = prev.findIndex(v => v.id === id);
      return idx >= 0 ? prev.map(v => v.id === id ? payload : v) : [...prev, payload];
    });

    if (guestMode && !user) return;
    try {
      await saveVehicle(payload, user);
    } catch (err) {
      console.error('Error saving vehicle:', err);
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    setVehicles(prev => prev.filter(v => v.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteVehicle(id, user);
    } catch (err) {
      console.error('Error deleting vehicle:', err);
    }
  };

  // Vehicle Logs
  const handleSaveVehicleLog = async (log: Omit<VehicleLog, 'id'> & { id?: string }) => {
    const id = log.id || createDocId('vehicle_logs', user);
    const payload: VehicleLog = {
      ...log,
      id,
      timestamp: log.timestamp || Date.now(),
      cost: Number(log.cost) || 0,
      odometer: Number(log.odometer) || 0
    };
    setVehicleLogs(prev => {
      const idx = prev.findIndex(l => l.id === id);
      return idx >= 0 ? prev.map(l => l.id === id ? payload : l) : [payload, ...prev];
    });
    if (payload.vehicleId && payload.odometer) {
      setVehicles(prev => prev.map(v => 
        v.id === payload.vehicleId && payload.odometer > v.currentOdometer 
          ? { ...v, currentOdometer: payload.odometer } 
          : v
      ));
    }

    if (guestMode && !user) return;
    try {
      await saveVehicleLog(payload, user);
      const vehicle = vehicles.find(v => v.id === log.vehicleId);
      if (vehicle && log.odometer && log.odometer > vehicle.currentOdometer) {
        await saveVehicle({ ...vehicle, currentOdometer: log.odometer }, user);
      }
    } catch (err) {
      console.error('Error saving vehicle log:', err);
    }
  };

  // Todo Note Handlers
  const handleSaveTodo = async (todo: Omit<TodoNote, 'id'> & { id?: string }) => {
    const id = todo.id || createDocId('todos', user);
    const payload: TodoNote = {
      ...todo,
      id,
      createdAt: todo.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    setTodos(prev => {
      const idx = prev.findIndex(t => t.id === id);
      return idx >= 0 ? prev.map(t => t.id === id ? payload : t) : [payload, ...prev];
    });

    if (guestMode && !user) return;
    try {
      await saveTodo(payload, user);
    } catch (err) {
      console.error('Error saving todo note:', err);
    }
  };

  const handleDeleteTodo = async (id: string) => {
    setTodos(prev => prev.filter(t => t.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteTodo(id, user);
    } catch (err) {
      console.error('Error deleting todo note:', err);
    }
  };

  const handleToggleTodoItem = async (noteId: string, itemId: string) => {
    const note = todos.find(t => t.id === noteId);
    if (!note) return;

    const updatedItems = note.items.map(it => 
      it.id === itemId ? { ...it, completed: !it.completed } : it
    );
    const updatedNote: TodoNote = {
      ...note,
      items: updatedItems,
      updatedAt: Date.now()
    };

    setTodos(prev => prev.map(t => t.id === noteId ? updatedNote : t));

    if (guestMode && !user) return;
    try {
      await saveTodo(updatedNote, user);
    } catch (err) {
      console.error('Error updating todo checklist item:', err);
    }
  };

  const handleUpdateTodoItemDate = async (noteId: string, itemId: string, date: string) => {
    const note = todos.find(t => t.id === noteId);
    if (!note) return;

    const updatedItems = note.items.map(it => 
      it.id === itemId ? { ...it, date: date ? date : undefined } : it
    );
    const updatedNote: TodoNote = {
      ...note,
      items: updatedItems,
      updatedAt: Date.now()
    };

    setTodos(prev => prev.map(t => t.id === noteId ? updatedNote : t));

    if (guestMode && !user) return;
    try {
      await saveTodo(updatedNote, user);
    } catch (err) {
      console.error('Error updating todo item date:', err);
    }
  };

  const handleTogglePin = async (todo: TodoNote) => {
    const updatedNote: TodoNote = {
      ...todo,
      pinned: !todo.pinned,
      updatedAt: Date.now()
    };

    setTodos(prev => prev.map(t => t.id === todo.id ? updatedNote : t));

    if (guestMode && !user) return;
    try {
      await saveTodo(updatedNote, user);
    } catch (err) {
      console.error('Error toggling pin:', err);
    }
  };

  // Entity Handlers
  const handleSaveEntity = async (entity: Omit<Entity, 'id'> & { id?: string }) => {
    const id = entity.id || createDocId('receivables_payables', user);
    const payload: Entity = { ...entity, id, amount: Number(entity.amount) || 0 };
    setEntities(prev => {
      const idx = prev.findIndex(e => e.id === id);
      return idx >= 0 ? prev.map(e => e.id === id ? payload : e) : [payload, ...prev];
    });

    if (guestMode && !user) return;
    try {
      await saveEntity(payload, user);
    } catch (err) {
      console.error('Error saving entity:', err);
    }
  };

  const handleDeleteEntity = async (id: string) => {
    setEntities(prev => prev.filter(e => e.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteEntity(id, user);
    } catch (err) {
      console.error('Error deleting entity:', err);
    }
  };

  // Exercise Log Handlers
  const handleSaveExerciseLog = async (log: Omit<ExerciseLog, 'id'> & { id?: string }) => {
    const id = log.id || createDocId('exercise_logs', user);
    const payload: ExerciseLog = { ...log, id, updatedAt: Date.now() };
    setExerciseLogs(prev => {
      const idx = prev.findIndex(e => e.id === id);
      return idx >= 0 ? prev.map(e => e.id === id ? payload : e) : [payload, ...prev];
    });

    if (guestMode && !user) return;
    try {
      await saveExerciseLog(payload, user);
    } catch (err) {
      console.error('Error saving exercise log:', err);
    }
  };

  const handleDeleteExerciseLog = async (id: string) => {
    setExerciseLogs(prev => prev.filter(e => e.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteExerciseLog(id, user);
    } catch (err) {
      console.error('Error deleting exercise log:', err);
    }
  };

  // Monthly Body Profile Handlers (Requirement 6)
  const handleSaveBodyProfile = async (log: Omit<BodyProfileLog, 'id'> & { id?: string }) => {
    const id = log.id || 'body-profile-' + Date.now();
    const payload: BodyProfileLog = {
      ...log,
      id,
      createdAt: log.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    setBodyProfileLogs(prev => {
      const exists = prev.some(p => p.id === id);
      const updated = exists ? prev.map(p => (p.id === id ? payload : p)) : [payload, ...prev];
      sessionStorage.setItem('chuvadi_body_profiles', JSON.stringify(updated));
      return updated;
    });
  };

  const handleDeleteBodyProfile = async (id: string) => {
    setBodyProfileLogs(prev => {
      const updated = prev.filter(p => p.id !== id);
      sessionStorage.setItem('chuvadi_body_profiles', JSON.stringify(updated));
      return updated;
    });
  };

  // Menu Tab Visibility Customization Handler (Requirement 8)
  const handleToggleTabVisibility = (tabId: ActiveTab) => {
    setTabVisibility(prev => {
      const currentlyVisibleCount = Object.values(prev).filter(Boolean).length;
      if (prev[tabId] && currentlyVisibleCount <= 1) {
        return prev; // Never allow hiding all tabs
      }
      const next = { ...prev, [tabId]: !prev[tabId] };
      localStorage.setItem('chuvadi_tab_visibility', JSON.stringify(next));
      if (next[activeTab] === false) {
        const nextTab = getResolvedDefaultTab(next);
        setActiveTab(nextTab);
      }
      return next;
    });
  };

  const handleResetAllTabsVisible = () => {
    const allVisible: TabVisibilityMap = {
      dashboard: true,
      finance: true,
      garage: true,
      todos: true,
      calendar: true,
      exercise: true,
      menstrual: true,
      reports: true,
      ai: true
    };
    setTabVisibility(allVisible);
    localStorage.setItem('chuvadi_tab_visibility', JSON.stringify(allVisible));
  };

  // Calendar Event Handlers
  const handleSaveCalendarEvent = async (event: Omit<CalendarEvent, 'id'> & { id?: string }) => {
    const id = event.id || createDocId('calendar_events', user);
    const payload: CalendarEvent = { ...event, id, updatedAt: Date.now() };
    setCalendarEvents(prev => {
      const idx = prev.findIndex(c => c.id === id);
      return idx >= 0 ? prev.map(c => c.id === id ? payload : c) : [...prev, payload];
    });

    if (guestMode && !user) return;
    try {
      await saveCalendarEvent(payload, user);
    } catch (err) {
      console.error('Error saving calendar event:', err);
    }
  };

  const handleDeleteCalendarEvent = async (id: string) => {
    setCalendarEvents(prev => prev.filter(c => c.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteCalendarEvent(id, user);
    } catch (err) {
      console.error('Error deleting calendar event:', err);
    }
  };

  // Menstrual Tracker Handlers
  const handleSaveMenstrualLog = async (log: Omit<MenstrualLog, 'id'> & { id?: string }) => {
    const id = log.id || createDocId('menstrual_logs', user);
    const payload: MenstrualLog = { ...log, id, updatedAt: Date.now() };
    setMenstrualLogs(prev => {
      const idx = prev.findIndex(m => m.id === id);
      return idx >= 0 ? prev.map(m => m.id === id ? payload : m) : [payload, ...prev];
    });

    if (guestMode && !user) return;
    try {
      await saveMenstrualLog(payload, user);
    } catch (err) {
      console.error('Error saving menstrual log:', err);
    }
  };

  const handleDeleteMenstrualLog = async (id: string) => {
    setMenstrualLogs(prev => prev.filter(m => m.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteMenstrualLog(id, user);
    } catch (err) {
      console.error('Error deleting menstrual log:', err);
    }
  };

  const handleSaveMenstrualPeriod = async (period: Omit<MenstrualPeriodRecord, 'id'> & { id?: string }) => {
    const id = period.id || createDocId('menstrual_periods', user);
    const payload: MenstrualPeriodRecord = { ...period, id };
    setMenstrualPeriods(prev => {
      const idx = prev.findIndex(p => p.id === id);
      return idx >= 0 ? prev.map(p => p.id === id ? payload : p) : [payload, ...prev];
    });

    if (guestMode && !user) return;
    try {
      await saveMenstrualPeriod(payload, user);
    } catch (err) {
      console.error('Error saving menstrual period:', err);
    }
  };

  const handleDeleteMenstrualPeriod = async (id: string) => {
    setMenstrualPeriods(prev => prev.filter(p => p.id !== id));
    if (guestMode && !user) return;
    try {
      await deleteMenstrualPeriod(id, user);
    } catch (err) {
      console.error('Error deleting menstrual period:', err);
    }
  };

  const handleSaveMenstrualSettings = async (newSettings: MenstrualCycleSettings) => {
    setMenstrualSettings(newSettings);
    if (guestMode && !user) return;
    await saveMenstrualSettings(newSettings, user);
  };

  // Seed or Clear for Active User
  const handleSeedForActiveUser = async () => {
    if (guestMode && !user) {
      setAccounts(JSON.parse(JSON.stringify(DEMO_ACCOUNTS)));
      setTransactions(JSON.parse(JSON.stringify(DEMO_TRANSACTIONS)));
      setVehicles(JSON.parse(JSON.stringify(DEMO_VEHICLES)));
      setVehicleLogs(JSON.parse(JSON.stringify(DEMO_VEHICLE_LOGS)));
      setTodos(JSON.parse(JSON.stringify(DEMO_TODOS)));
      setEntities(JSON.parse(JSON.stringify(DEMO_ENTITIES)));
      setExerciseLogs(JSON.parse(JSON.stringify(DEMO_EXERCISE_LOGS)));
      setCalendarEvents(JSON.parse(JSON.stringify(DEMO_CALENDAR_EVENTS)));
      setMenstrualLogs(JSON.parse(JSON.stringify(DEMO_MENSTRUAL_LOGS)));
      setMenstrualPeriods(JSON.parse(JSON.stringify(DEMO_MENSTRUAL_PERIODS)));
      setMenstrualSettings(JSON.parse(JSON.stringify(DEMO_MENSTRUAL_SETTINGS)));
    } else if (user) {
      await seedUserStarterData(user);
    }
  };

  const handleClearActiveUser = async () => {
    if (user) {
      await clearUserData(user);
      setAccounts([]);
      setTransactions([]);
      setVehicles([]);
      setVehicleLogs([]);
      setTodos([]);
      setEntities([]);
      setExerciseLogs([]);
      setCalendarEvents([]);
      setMenstrualLogs([]);
      setMenstrualPeriods([]);
    }
  };

  // Open Passbook for specific account
  const handleOpenPassbook = (acc: Account) => {
    setPassbookAccount(acc);
    setIsPassbookOpen(true);
  };

  // Edit existing transaction
  const handleSelectTxn = (txn: Transaction) => {
    setEditingTxn(txn);
    setIsTxnModalOpen(true);
  };

  // Quick action from Garage to log fuel/service
  const handleOpenNewLog = (vehicleId?: string, defaultType: 'FUEL' | 'SERVICE' = 'FUEL') => {
    setEditingServiceLog(null);
    setLogInitialVehicleId(vehicleId);
    setIsServiceLogModalOpen(true);
  };

  // Logout from Authenticated Account
  const handleLogout = async () => {
    try {
      setCachedGmailToken(null);
      await logoutUser();
      clearLocalCache();
      sanitizeAndPurgeContaminatedCaches();
      setUser(null);
      setGuestMode(false);
      sessionStorage.removeItem('chuvadi_guest_mode');
      setAccounts([]);
      setTransactions([]);
      setVehicles([]);
      setVehicleLogs([]);
      setTodos([]);
      setEntities([]);
      setExerciseLogs([]);
      setCalendarEvents([]);
      setMenstrualLogs([]);
      setMenstrualPeriods([]);
      setDriveBackupSettings({ ...DEFAULT_DRIVE_BACKUP_SETTINGS });
      setDriveNeedsReauth(false);
      setDriveBackupError(null);
      setDriveBackupSuccess(null);
      setIsSettingsModalOpen(false);
      setSettingsInitialCategory(null);
      autoDriveAttemptedKeyRef.current = '';
      clearGmailSession();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // Exit from Guest Preview Mode
  const handleExitGuestMode = () => {
    setGuestMode(false);
    sessionStorage.removeItem('chuvadi_guest_mode');
    clearGmailSession();
    sanitizeAndPurgeContaminatedCaches();
    setUser(null);
    setAccounts([]);
    setTransactions([]);
    setVehicles([]);
    setVehicleLogs([]);
    setTodos([]);
    setEntities([]);
    setExerciseLogs([]);
    setCalendarEvents([]);
    setMenstrualLogs([]);
    setMenstrualPeriods([]);
    setDriveBackupSettings({ ...DEFAULT_DRIVE_BACKUP_SETTINGS });
    setDriveNeedsReauth(false);
    setDriveBackupError(null);
    setDriveBackupSuccess(null);
    setIsSettingsModalOpen(false);
    setSettingsInitialCategory(null);
    autoDriveAttemptedKeyRef.current = '';
  };

  // Continue to Guest Mode from Login Screen
  const handleContinueAsGuest = async () => {
    if (user) {
      try {
        await logoutUser();
      } catch (e) {}
      setUser(null);
    }
    setGuestMode(true);
    sessionStorage.setItem('chuvadi_guest_mode', 'true');
  };

  // If app was closed by user
  if (isAppClosed) {
    return (
      <div className="min-h-screen bg-[#0a0d12] flex flex-col items-center justify-center p-6 text-center animate-fadeIn selection:bg-amber-500 selection:text-slate-950">
        <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-4 shadow-xl">
          <ChuvadiLogo size={42} />
        </div>
        <h1 className="text-xl font-bold text-white mb-2 tracking-tight">Chuvadi Closed</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6 leading-relaxed">
          You have exited the application. You can safely close this browser tab, or tap below to reopen your Life OS.
        </p>
        <button
          onClick={() => {
            setIsAppClosed(false);
            setActiveTab(getResolvedDefaultTab(tabVisibility));
          }}
          className="px-6 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 text-xs font-bold transition active:scale-95 shadow-lg shadow-amber-500/20 cursor-pointer"
        >
          Reopen Chuvadi
        </button>
      </div>
    );
  }

  // 1. Loading screen while Firebase Auth initializes
  if (!authInitialized) {
    return (
      <div className="min-h-screen bg-[#0a0d12] flex flex-col items-center justify-center p-4">
        <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin mb-3" />
        <span className="text-xs text-slate-400 font-medium tracking-wide">Loading Chuvadi Life OS...</span>
      </div>
    );
  }

  // 2. If user is NOT logged in and has not entered Guest Mode, show the dedicated Welcome & Sign-In Screen!
  if (!user && !guestMode) {
    return (
      <>
        <AuthScreen 
          onLogin={async () => {
            await loginWithGoogle();
          }} 
          onContinueAsGuest={handleContinueAsGuest} 
        />
        <PWAInstallBanner />
      </>
    );
  }

  const isCurrentGuest = Boolean(guestMode && !user);

  // 2b. Dedicated Full-Screen Settings Page
  if (isSettingsModalOpen) {
    return (
      <SettingsPage
        isOpen={isSettingsModalOpen}
        initialCategory={settingsInitialCategory}
        onClose={() => {
          setIsSettingsModalOpen(false);
          setSettingsInitialCategory(null);
        }}
        syncStatus={syncStatus}
        notificationSettings={notificationSettings}
        onNotificationSettingsUpdated={handleNotificationSettingsUpdated}
        user={user}
        isGuestMode={isCurrentGuest}
        onLogin={loginWithGoogle}
        onLogout={handleLogout}
        onExitGuestMode={handleExitGuestMode}
        onSeedData={handleSeedForActiveUser}
        onClearUserData={handleClearActiveUser}
        onClearCache={clearLocalCache}
        tabVisibility={tabVisibility}
        onToggleTabVisibility={handleToggleTabVisibility}
        onResetAllTabsVisible={handleResetAllTabsVisible}
        isOnline={isOnline}
        driveBackupSettings={driveBackupSettings}
        isDriveBackingUp={isDriveBackingUp}
        isDriveConnecting={isDriveConnecting}
        driveNeedsReauth={driveNeedsReauth}
        driveBackupError={driveBackupError}
        driveBackupSuccess={driveBackupSuccess}
        onConnectDrive={handleConnectDrive}
        onDisconnectDrive={handleDisconnectDrive}
        onBackupDriveNow={handleManualDriveBackup}
        onDownloadBackupJson={handleDownloadBackupJson}
      />
    );
  }

  // 3. Main Authenticated / Guest App Screen
  return (
    <div className="min-h-screen bg-[var(--theme-bg,#0a0d12)] text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950 transition-colors duration-200">
      {/* Top Application Header */}
      <Header
        totalNetWorth={totalNetWorth}
        monthlyExpense={monthlyExpense}
        user={user}
        isOnline={isOnline}
        isGuestMode={isCurrentGuest}
        activeTab={activeTab}
        isRootTab={tabVisibility.dashboard !== false ? activeTab === 'dashboard' : activeTab === getResolvedDefaultTab(tabVisibility)}
        onBackToDashboard={() => handleSelectTab('dashboard')}
        onCloseApp={handleCloseAppClick}
        onOpenQuickAdd={() => {
          setEditingTxn(null);
          setIsTxnModalOpen(true);
        }}
        onOpenAi={() => handleSelectTab('ai')}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenSettings={() => {
          setSettingsInitialCategory(null);
          setIsSettingsModalOpen(true);
        }}
        onOpenSyncSettings={() => {
          setSettingsInitialCategory('cloud-sync');
          setIsSettingsModalOpen(true);
        }}
        syncStatus={syncStatus}
        driveBackupTooltip={
          driveBackupSettings.connected
            ? `Drive Backup: ${formatDriveBackupStatusTimestamp(driveBackupSettings)}`
            : undefined
        }
        onOpenNotificationSettings={() => {
          setSettingsInitialCategory('notifications');
          setIsSettingsModalOpen(true);
        }}
        onOpenNotifications={() => setIsNotificationsListOpen(true)}
        notificationsEnabled={notificationSettings.enabled}
        onLogin={loginWithGoogle}
        onLogout={handleLogout}
        onExitGuestMode={handleExitGuestMode}
        onToggleSideMenu={() => setIsSideMenuOpen(prev => !prev)}
        unreadNotificationsCount={unreadNotificationsCount}
      />

      {/* Open-Closable Side Navigation Menu */}
      <SideMenu
        isOpen={isSideMenuOpen}
        onClose={() => setIsSideMenuOpen(false)}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        renewalsCount={renewalsCount}
        pendingTodosCount={pendingTodosCount}
        isGuestMode={isCurrentGuest}
        onExitGuestMode={handleExitGuestMode}
        onLogin={loginWithGoogle}
        onOpenQuickAdd={() => {
          setEditingTxn(null);
          setIsTxnModalOpen(true);
        }}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenSettings={() => {
          setSettingsInitialCategory(null);
          setIsSettingsModalOpen(true);
        }}
        onOpenNotificationSettings={() => {
          setSettingsInitialCategory('notifications');
          setIsSettingsModalOpen(true);
        }}
        onOpenNotifications={() => setIsNotificationsListOpen(true)}
        notificationsEnabled={notificationSettings.enabled}
        unreadNotificationsCount={unreadNotificationsCount}
        tabVisibility={tabVisibility}
      />

      {/* Primary Desktop and Mobile Bottom Navigation Bar */}
      <Navigation
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        renewalsCount={renewalsCount}
        pendingTodosCount={pendingTodosCount}
        tabVisibility={tabVisibility}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5">
        {/* Isolated User Workspace Notice for Non-Primary Users with Empty Data */}
        {user && !isPrimaryUser(user) && !nonPrimaryBannerDismissed && accounts.length === 0 && transactions.length === 0 && (
          <div className="mb-5 p-4 rounded-2xl bg-gradient-to-r from-sky-950/40 via-[#131b26] to-slate-900 border border-sky-500/30 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <span>Private Workspace • {user.email}</span>
              </div>
              <p className="text-[11px] text-slate-300">
                You are in your own private, isolated workspace. All data is blank by default. You can start recording fresh or load demo data to explore the features.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  handleSeedForActiveUser();
                  setNonPrimaryBannerDismissed(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-sm"
              >
                Load Demo Data
              </button>
              <button
                onClick={() => setNonPrimaryBannerDismissed(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition"
              >
                Start Blank
              </button>
            </div>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardTab
            totalNetWorth={totalNetWorth}
            monthlyExpense={monthlyExpense}
            monthlyIncome={monthlyIncome}
            accounts={computedAccounts}
            transactions={transactions}
            vehicles={vehicles}
            todos={todos}
            calendarEvents={calendarEvents}
            exerciseLogs={exerciseLogs}
            bodyProfileLogs={bodyProfileLogs}
            menstrualLogs={menstrualLogs}
            menstrualSettings={menstrualSettings}
            onOpenPassbook={handleOpenPassbook}
            onSelectTxn={handleSelectTxn}
            onSelectTab={handleSelectTab}
            onSelectFinanceSubTab={(st) => setFinanceSubTab(st)}
            onToggleTodoItem={handleToggleTodoItem}
            onUpdateTodoItemDate={handleUpdateTodoItemDate}
            isGuestMode={isCurrentGuest}
            onLogin={loginWithGoogle}
            onExitGuestMode={handleExitGuestMode}
          />
        )}

        {activeTab === 'finance' && (
          <FinanceTab
            accounts={computedAccounts}
            transactions={transactions}
            vehicles={vehicles}
            entities={entities}
            recurringTransactions={recurringTransactions}
            onOpenNewAccount={(defaultType) => {
              setEditingAccount(defaultType ? ({ id: '', name: '', type: defaultType, balance: 0 } as any) : null);
              setIsAccountModalOpen(true);
            }}
            onEditAccount={(acc) => {
              setEditingAccount(acc);
              setIsAccountModalOpen(true);
            }}
            onSaveAccount={handleSaveAccount}
            onDeleteAccount={handleDeleteAccount}
            onOpenPassbook={handleOpenPassbook}
            onSelectTxn={handleSelectTxn}
            onOpenNewTxn={() => {
              setEditingTxn(null);
              setIsTxnModalOpen(true);
            }}
            onOpenNewEntity={() => setIsEntityModalOpen(true)}
            onDeleteEntity={handleDeleteEntity}
            onOpenNewTxnWithDefaults={(defaults, emailId) => {
              if (emailId) setPendingEmailImportId(emailId);
              setEditingTxn(defaults as any);
              setIsTxnModalOpen(true);
            }}
            onOpenCreateRecurringModal={() => {
              setEditingRecurringRule(null);
              setRecurringPrefillDefaults(null);
              setIsRecurringModalOpen(true);
            }}
            onOpenEditRecurringModal={(rule) => {
              setEditingRecurringRule(rule);
              setRecurringPrefillDefaults(null);
              setIsRecurringModalOpen(true);
            }}
            onToggleRecurringActive={handleToggleRecurringActive}
            onDeleteRecurringRule={handleDeleteRecurringRule}
            onPostRecurringNow={handlePostRecurringNow}
            onRunRecurringCheck={() => handleCheckAndProcessDueRecurring(true)}
            isGuestMode={isCurrentGuest}
            user={user}
            activeSubTab={financeSubTab}
            onSubTabChange={setFinanceSubTab}
          />
        )}

        {activeTab === 'garage' && (
          <GarageTab
            vehicles={vehicles}
            vehicleLogs={vehicleLogs}
            onOpenNewVehicle={() => {
              setEditingVehicle(null);
              setIsVehicleModalOpen(true);
            }}
            onEditVehicle={(veh) => {
              setEditingVehicle(veh);
              setIsVehicleModalOpen(true);
            }}
            onOpenNewLog={handleOpenNewLog}
            onEditLog={(log) => {
              setEditingServiceLog(log);
              setIsServiceLogModalOpen(true);
            }}
          />
        )}

        {activeTab === 'todos' && (
          <TodosTab
            todos={todos}
            onOpenNewTodo={() => {
              setEditingTodo(null);
              setIsTodoModalOpen(true);
            }}
            onEditTodo={(todo) => {
              setEditingTodo(todo);
              setIsTodoModalOpen(true);
            }}
            onDeleteTodo={handleDeleteTodo}
            onToggleTodoItem={handleToggleTodoItem}
            onTogglePin={handleTogglePin}
            onUpdateTodoItemDate={handleUpdateTodoItemDate}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarTab
            transactions={transactions}
            vehicles={vehicles}
            vehicleLogs={vehicleLogs}
            exerciseLogs={exerciseLogs}
            calendarEvents={calendarEvents}
            menstrualLogs={menstrualLogs}
            menstrualPeriods={menstrualPeriods}
            entities={entities}
            onSaveCalendarEvent={handleSaveCalendarEvent}
            onDeleteCalendarEvent={handleDeleteCalendarEvent}
            onOpenQuickAddTxn={(defaultDate) => {
              setEditingTxn(defaultDate ? ({ date: defaultDate } as any) : null);
              setIsTxnModalOpen(true);
            }}
          />
        )}

        {activeTab === 'menstrual' && (
          <MenstrualTrackerTab
            logs={menstrualLogs}
            periods={menstrualPeriods}
            settings={menstrualSettings}
            onSaveLog={handleSaveMenstrualLog}
            onDeleteLog={handleDeleteMenstrualLog}
            onSavePeriod={handleSaveMenstrualPeriod}
            onDeletePeriod={handleDeleteMenstrualPeriod}
            onSaveSettings={handleSaveMenstrualSettings}
          />
        )}

        {activeTab === 'exercise' && (
          <ExerciseLogView
            logs={exerciseLogs}
            onSaveLog={handleSaveExerciseLog}
            onDeleteLog={handleDeleteExerciseLog}
            bodyProfileLogs={bodyProfileLogs}
            onSaveBodyProfile={handleSaveBodyProfile}
            onDeleteBodyProfile={handleDeleteBodyProfile}
          />
        )}

        {activeTab === 'reports' && (
          <FinanceTab
            accounts={computedAccounts}
            transactions={transactions}
            vehicles={vehicles}
            entities={entities}
            recurringTransactions={recurringTransactions}
            onOpenNewAccount={(defaultType) => {
              setEditingAccount(defaultType ? ({ id: '', name: '', type: defaultType, balance: 0 } as any) : null);
              setIsAccountModalOpen(true);
            }}
            onEditAccount={(acc) => {
              setEditingAccount(acc);
              setIsAccountModalOpen(true);
            }}
            onSaveAccount={handleSaveAccount}
            onDeleteAccount={handleDeleteAccount}
            onOpenPassbook={handleOpenPassbook}
            onSelectTxn={handleSelectTxn}
            onOpenNewTxn={() => {
              setEditingTxn(null);
              setIsTxnModalOpen(true);
            }}
            onOpenNewEntity={() => setIsEntityModalOpen(true)}
            onDeleteEntity={handleDeleteEntity}
            onOpenNewTxnWithDefaults={(defaults, emailId) => {
              if (emailId) setPendingEmailImportId(emailId);
              setEditingTxn(defaults as any);
              setIsTxnModalOpen(true);
            }}
            onOpenCreateRecurringModal={() => {
              setEditingRecurringRule(null);
              setRecurringPrefillDefaults(null);
              setIsRecurringModalOpen(true);
            }}
            onOpenEditRecurringModal={(rule) => {
              setEditingRecurringRule(rule);
              setRecurringPrefillDefaults(null);
              setIsRecurringModalOpen(true);
            }}
            onToggleRecurringActive={handleToggleRecurringActive}
            onDeleteRecurringRule={handleDeleteRecurringRule}
            onPostRecurringNow={handlePostRecurringNow}
            onRunRecurringCheck={() => handleCheckAndProcessDueRecurring(true)}
            isGuestMode={isCurrentGuest}
            user={user}
            activeSubTab="reports"
            onSubTabChange={setFinanceSubTab}
          />
        )}

        {activeTab === 'ai' && (
          <AiAssistantTab
            accounts={computedAccounts}
            vehicles={vehicles}
            transactions={transactions}
            todos={todos}
            calendarEvents={calendarEvents}
            exerciseLogs={exerciseLogs}
            bodyProfileLogs={bodyProfileLogs}
            menstrualLogs={menstrualLogs}
            menstrualSettings={menstrualSettings}
            entities={entities}
            onSaveParsedTransaction={async (t) => { await handleSaveTransaction(t); }}
          />
        )}
      </main>

      {/* ========================================================= */}
      {/* GLOBAL MODALS                                             */}
      {/* ========================================================= */}

      {/* 1. Transaction Create / Edit Modal */}
      <TransactionModal
        isOpen={isTxnModalOpen}
        onClose={() => {
          setIsTxnModalOpen(false);
          setEditingTxn(null);
          setPendingEmailImportId(null);
        }}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
        accounts={computedAccounts}
        vehicles={vehicles}
        initialData={editingTxn}
        allTransactions={transactions}
        onConvertToRecurring={handleConvertToRecurring}
      />

      {/* 2. Recurring Transaction Rule Create / Edit Modal */}
      <RecurringModal
        isOpen={isRecurringModalOpen}
        onClose={() => {
          setIsRecurringModalOpen(false);
          setEditingRecurringRule(null);
          setRecurringPrefillDefaults(null);
        }}
        onSave={handleSaveRecurringRule}
        onDelete={handleDeleteRecurringRule}
        accounts={computedAccounts}
        initialData={editingRecurringRule}
        prefillDefaults={recurringPrefillDefaults}
      />

      {/* 2. Account Create / Edit Modal */}
      <AccountModal
        isOpen={isAccountModalOpen}
        onClose={() => {
          setIsAccountModalOpen(false);
          setEditingAccount(null);
        }}
        onSave={handleSaveAccount}
        initialData={editingAccount ? (computedAccounts.find(a => a.id === editingAccount.id) || editingAccount) : null}
        transactions={transactions}
      />

      {/* 3. Account Passbook Modal */}
      <PassbookModal
        isOpen={isPassbookOpen}
        onClose={() => {
          setIsPassbookOpen(false);
          setPassbookAccount(null);
        }}
        account={passbookAccount ? (computedAccounts.find(a => a.id === passbookAccount.id) || passbookAccount) : null}
        transactions={transactions}
        accounts={computedAccounts}
        onSelectTxn={handleSelectTxn}
        onAddTransaction={(acc) => {
          setEditingTxn({ type: 'EXPENSE', fromAccountId: acc.id } as any);
          setIsTxnModalOpen(true);
        }}
        onSaveAccount={handleSaveAccount}
      />

      {/* 4. Vehicle Create / Edit Modal */}
      <VehicleModal
        isOpen={isVehicleModalOpen}
        onClose={() => {
          setIsVehicleModalOpen(false);
          setEditingVehicle(null);
        }}
        onSave={handleSaveVehicle}
        initialData={editingVehicle}
      />

      {/* 5. Service / Fuel Log Modal */}
      <ServiceLogModal
        isOpen={isServiceLogModalOpen}
        onClose={() => {
          setIsServiceLogModalOpen(false);
          setEditingServiceLog(null);
          setLogInitialVehicleId(undefined);
        }}
        onSave={handleSaveVehicleLog}
        vehicles={vehicles}
        initialData={editingServiceLog}
        initialVehicleId={logInitialVehicleId}
      />

      {/* 6. Todo Note Modal */}
      <TodoModal
        isOpen={isTodoModalOpen}
        onClose={() => {
          setIsTodoModalOpen(false);
          setEditingTodo(null);
        }}
        onSave={handleSaveTodo}
        onDelete={handleDeleteTodo}
        initialData={editingTodo}
      />

      {/* 7. Entity (Receivables/Payables) Modal */}
      <EntityModal
        isOpen={isEntityModalOpen}
        onClose={() => setIsEntityModalOpen(false)}
        onSave={handleSaveEntity}
      />

      {/* 8. Export & Backup Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        accounts={accounts}
        transactions={transactions}
        vehicles={vehicles}
        vehicleLogs={vehicleLogs}
        todos={todos}
        entities={entities}
        onImportData={async (data) => {
          if (data.accounts) for (const a of data.accounts) await handleSaveAccount(a);
          if (data.transactions) for (const t of data.transactions) await handleSaveTransaction(t);
          if (data.vehicles) for (const v of data.vehicles) await handleSaveVehicle(v);
          if (data.vehicleLogs) for (const l of data.vehicleLogs) await handleSaveVehicleLog(l);
          if (data.todos) for (const td of data.todos) await handleSaveTodo(td);
          if (data.entities) for (const e of data.entities) await handleSaveEntity(e);
        }}
      />

      {/* 9. In-App Notifications Tray Modal with Mark as Read */}
      <NotificationsModal
        isOpen={isNotificationsListOpen}
        onClose={() => setIsNotificationsListOpen(false)}
        notifications={appNotifications}
        onMarkAsRead={handleMarkNotificationAsRead}
        onMarkAllAsRead={handleMarkAllNotificationsAsRead}
        onDeleteNotification={handleDeleteNotification}
        onClearAll={handleClearAllNotifications}
        onOpenSettings={() => {
          setIsNotificationsListOpen(false);
          setSettingsInitialCategory('notifications');
          setIsSettingsModalOpen(true);
        }}
        onSelectTab={handleSelectTab}
      />

      {/* Exit App Confirmation Modal */}
      <ExitConfirmModal
        isOpen={isExitModalOpen}
        onClose={() => setIsExitModalOpen(false)}
        onConfirmExit={() => {
          setIsExitModalOpen(false);
          handleCloseApp();
        }}
      />

      {/* 12. Floating Double-Back / Close App Toast */}
      {showExitToast && (
        <div className="fixed bottom-16 sm:bottom-6 left-1/2 transform -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-4 duration-200 pointer-events-none">
          <div className="px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-amber-500/40 text-amber-200 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span>Press back or close again to exit Chuvadi</span>
          </div>
        </div>
      )}

      {/* 13. Native PWA Install Banner (Triggered only when beforeinstallprompt is detected) */}
      <PWAInstallBanner />

      {/* 14. Daily Floating 5-Second Install Toast (Only in browser mode, once a day) */}
      <DailyInstallToast />

      {/* 15. Guest Mode Floating Overlay Action Pill */}
      {isCurrentGuest && !isAnyGlobalModalOpen && (
        <GuestModeOverlay 
          onExitGuestMode={handleExitGuestMode}
          onLogin={loginWithGoogle}
        />
      )}
    </div>
  );
}

export default App;
