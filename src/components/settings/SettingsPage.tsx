import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  Database,
  Download,
  Eye,
  EyeOff,
  LayoutGrid,
  LogIn,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Activity,
  AlertTriangle,
  User as UserIcon
} from 'lucide-react';
import { ChuvadiLogo } from '../ChuvadiLogo';
import { WhatsAppLogo } from '../common/WhatsAppLogo';
import { InstallAppModal } from '../modals/InstallAppModal';
import { LogoutConfirmModal } from '../modals/LogoutConfirmModal';
import { DriveBackupCard } from '../common/DriveBackupCard';
import { NotificationPreferencesSection } from './NotificationPreferencesSection';
import { OAuthIntegrationsSection } from './OAuthIntegrationsSection';
import { useTheme } from '../../context/ThemeContext';
import appletConfig from '../../../firebase-applet-config.json';
import {
  getStoredSettlementTolerance,
  saveStoredSettlementTolerance
} from '../../utils/settlement';
import { getCustomOAuthClientId } from '../../services/gmail';
import { formatDriveBackupStatusTimestamp } from '../../services/googleDriveBackup';
import { registerBackHandler } from '../../utils/backNavigation';
import type { NotificationSettings } from '../../services/notificationService';
import type {
  ActiveTab,
  CloudSyncStatus,
  CollectionSyncStat,
  DriveBackupSettings,
  TabVisibilityMap
} from '../../types';

export type SettingsCategoryId =
  | 'appearance'
  | 'notifications'
  | 'preferences'
  | 'cloud-sync'
  | 'data'
  | 'account';

interface SettingsPageProps {
  isOpen: boolean;
  initialCategory?: SettingsCategoryId | null;
  onClose: () => void;
  syncStatus?: CloudSyncStatus;
  notificationSettings?: NotificationSettings;
  onNotificationSettingsUpdated?: () => void;
  onSeedData: () => Promise<void>;
  onClearCache: () => void;
  onClearUserData?: () => Promise<void>;
  user?: any;
  isGuestMode?: boolean;
  onLogin?: () => Promise<any>;
  onLogout?: () => Promise<void>;
  onExitGuestMode?: () => void;
  tabVisibility?: TabVisibilityMap;
  onToggleTabVisibility?: (tabId: ActiveTab) => void;
  onResetAllTabsVisible?: () => void;
  isOnline?: boolean;
  driveBackupSettings?: DriveBackupSettings;
  isDriveBackingUp?: boolean;
  isDriveConnecting?: boolean;
  driveNeedsReauth?: boolean;
  driveBackupError?: string | null;
  driveBackupSuccess?: string | null;
  onConnectDrive?: () => Promise<void>;
  onDisconnectDrive?: () => Promise<void>;
  onBackupDriveNow?: () => Promise<void>;
  onDownloadBackupJson?: () => void;
}

const ALL_TABS_CONFIG: Array<{ id: ActiveTab; label: string; desc: string }> = [
  { id: 'dashboard', label: 'Dashboard', desc: 'Net balance & account overview' },
  { id: 'finance', label: 'Finance & Passbook', desc: 'Ledger, bank accounts & transactions' },
  { id: 'garage', label: 'Garage & Vehicles', desc: 'Fuel logs, maintenance, insurance & PUC' },
  { id: 'todos', label: 'Checklists & Reminders', desc: 'Notes, task lists & to-dos' },
  { id: 'calendar', label: 'Calendar & Birthdays', desc: 'Life events, birthdays & anniversaries' },
  { id: 'exercise', label: 'Exercise & Body Profile', desc: 'Workouts & monthly body metrics' },
  { id: 'menstrual', label: 'Wellness Tracker', desc: 'Cycle, symptoms & health logging' },
  { id: 'ai', label: 'Chuvadi AI Advisor', desc: 'Intelligence hub, receipt OCR & voice' }
];

const CATEGORY_METADATA: Record<
  SettingsCategoryId,
  { title: string; description: string; icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
  appearance: {
    title: 'Appearance & Navigation',
    description: 'Colour theme, visible navigation tabs, and home screen installation.',
    icon: Palette
  },
  notifications: {
    title: 'Notifications',
    description: 'Device alert permissions, reminder modules, and lead-time schedules.',
    icon: Bell
  },
  preferences: {
    title: 'Finance & Integrations',
    description: 'Settlement rounding tolerance and Google OAuth / domain settings.',
    icon: Sliders
  },
  'cloud-sync': {
    title: 'Cloud Sync & Backups',
    description: 'Firestore live sync status, Google Drive daily backup, and JSON export.',
    icon: Cloud
  },
  data: {
    title: 'Data Management',
    description: 'Starter sample records, local cache refresh, and workspace reset.',
    icon: Database
  },
  account: {
    title: 'Account & About',
    description: 'Signed-in profile, session controls, and application information.',
    icon: ShieldCheck
  }
};

export const SettingsPage: React.FC<SettingsPageProps> = ({
  isOpen,
  initialCategory = null,
  onClose,
  syncStatus,
  notificationSettings,
  onNotificationSettingsUpdated,
  onSeedData,
  onClearCache,
  onClearUserData,
  user,
  isGuestMode = false,
  onLogin,
  onLogout,
  onExitGuestMode,
  tabVisibility = {
    dashboard: true,
    finance: true,
    garage: true,
    todos: true,
    calendar: true,
    exercise: true,
    menstrual: true,
    reports: true,
    ai: true
  },
  onToggleTabVisibility = () => {},
  onResetAllTabsVisible,
  isOnline = true,
  driveBackupSettings,
  isDriveBackingUp = false,
  isDriveConnecting = false,
  driveNeedsReauth = false,
  driveBackupError = null,
  driveBackupSuccess = null,
  onConnectDrive,
  onDisconnectDrive,
  onBackupDriveNow,
  onDownloadBackupJson
}) => {
  const { theme, setTheme, themes, currentThemeConfig } = useTheme();
  const [selectedCategory, setSelectedCategory] = useState<SettingsCategoryId | null>(initialCategory);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [seedSuccess, setSeedSuccess] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [cacheReset, setCacheReset] = useState(false);

  const [confirmClearWorkspace, setConfirmClearWorkspace] = useState(false);
  const [clearingUser, setClearingUser] = useState(false);
  const [clearedSuccess, setClearedSuccess] = useState(false);

  const [toleranceInput, setToleranceInput] = useState<string>(() =>
    String(getStoredSettlementTolerance())
  );
  const [toleranceSaved, setToleranceSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedCategory(initialCategory ?? null);
      setConfirmClearWorkspace(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [isOpen, initialCategory]);

  // Register hardware/browser Back button support inside Settings
  useEffect(() => {
    if (!isOpen) return;
    return registerBackHandler('settings-page-nav', 85, () => {
      if (isInstallModalOpen) {
        setIsInstallModalOpen(false);
        return true;
      }
      if (isLogoutConfirmOpen) {
        setIsLogoutConfirmOpen(false);
        return true;
      }
      if (selectedCategory !== null) {
        setSelectedCategory(null);
        setConfirmClearWorkspace(false);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
      return false;
    });
  }, [isOpen, selectedCategory, isInstallModalOpen, isLogoutConfirmOpen]);

  if (!isOpen) return null;

  const openCategory = (catId: SettingsCategoryId) => {
    setSelectedCategory(catId);
    setConfirmClearWorkspace(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBackToMenu = () => {
    setSelectedCategory(null);
    setConfirmClearWorkspace(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSeed = async () => {
    setIsSeeding(true);
    try {
      await onSeedData();
      setSeedSuccess(true);
      window.setTimeout(() => setSeedSuccess(false), 3000);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleConfirmClearUser = async () => {
    if (!onClearUserData) return;
    setClearingUser(true);
    try {
      await onClearUserData();
      setConfirmClearWorkspace(false);
      setClearedSuccess(true);
      window.setTimeout(() => setClearedSuccess(false), 3000);
    } finally {
      setClearingUser(false);
    }
  };

  const handleResetCache = () => {
    onClearCache();
    setCacheReset(true);
    window.setTimeout(() => setCacheReset(false), 3000);
  };

  const handleLogoutConfirm = async () => {
    if (!onLogout) return;
    setIsLoggingOut(true);
    try {
      await onLogout();
      setIsLogoutConfirmOpen(false);
      onClose();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const collectionStatsList: CollectionSyncStat[] = syncStatus
    ? (Object.values(syncStatus.collections) as CollectionSyncStat[])
    : [];
  const totalCloudDocs = collectionStatsList.reduce((sum, c) => sum + (c.cloudCount ?? 0), 0);
  const totalLocalDocs = collectionStatsList.reduce((sum, c) => sum + (c.localCount ?? 0), 0);
  const anyCloudFetched = collectionStatsList.some((c) => c.cloudCount !== null);

  const visibleTabsCount = ALL_TABS_CONFIG.filter((t) => tabVisibility[t.id] !== false).length;
  const hiddenTabsCount = ALL_TABS_CONFIG.length - visibleTabsCount;
  const customOAuthId = getCustomOAuthClientId();

  const activeAlertCount = notificationSettings
    ? [
        notificationSettings.vehicleRenewals,
        notificationSettings.dailyExpenseReminder,
        notificationSettings.bodyProfileMonthlyReminder,
        notificationSettings.pendingTodosReminder,
        notificationSettings.calendarBirthdays,
        notificationSettings.cycleReminders
      ].filter(Boolean).length
    : 0;

  const formatSyncTime = (ts: number | null | undefined) => {
    if (!ts) return 'Not yet synced';
    try {
      return new Date(ts).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return 'Unknown';
    }
  };

  const getPhaseMeta = () => {
    const phase = syncStatus?.phase || (isGuestMode ? 'guest' : 'connecting');
    switch (phase) {
      case 'synced':
        return {
          label: 'Cloud Synced',
          desc: 'All collections are verified and synchronized with Cloud Firestore.',
          textClass: 'text-emerald-300',
          borderClass: 'border-emerald-500/30',
          icon: <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
        };
      case 'syncing':
      case 'connecting':
        return {
          label: 'Syncing Automatically',
          desc: 'Reconciling local changes and listening to Cloud Firestore updates.',
          textClass: 'text-sky-300',
          borderClass: 'border-sky-500/30',
          icon: <RefreshCw size={15} className="text-sky-400 animate-spin shrink-0" />
        };
      case 'pending':
        return {
          label: `Pending (${syncStatus?.pendingCount || 0})`,
          desc: 'Local records are queued and will automatically push to Cloud Firestore.',
          textClass: 'text-amber-300',
          borderClass: 'border-amber-500/30',
          icon: <RefreshCw size={15} className="text-amber-400 shrink-0" />
        };
      case 'offline':
        return {
          label: 'Offline (Local Cache)',
          desc: 'Firestore server is unreachable. Changes stay queued locally and auto-sync when online.',
          textClass: 'text-rose-300',
          borderClass: 'border-rose-500/30',
          icon: <CloudOff size={15} className="text-rose-400 shrink-0" />
        };
      case 'error':
        return {
          label: 'Sync Error',
          desc: 'Cloud Firestore rejected one or more operations. See diagnostic details below.',
          textClass: 'text-rose-300',
          borderClass: 'border-rose-500/40',
          icon: <AlertTriangle size={15} className="text-rose-400 shrink-0" />
        };
      case 'guest':
        return {
          label: 'Guest Demo',
          desc: 'Exploring in memory only. Sign in with Google to sync across devices.',
          textClass: 'text-amber-300',
          borderClass: 'border-amber-500/30',
          icon: <Eye size={15} className="text-amber-400 shrink-0" />
        };
      default:
        return {
          label: 'Not Signed In',
          desc: 'Sign in with Google to synchronize data with Cloud Firestore.',
          textClass: 'text-slate-300',
          borderClass: 'border-slate-800',
          icon: <Cloud size={15} className="text-slate-400 shrink-0" />
        };
    }
  };

  const phaseMeta = getPhaseMeta();

  const categoryCards: Array<{
    id: SettingsCategoryId;
    title: string;
    description: string;
    summary: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    iconToneClass: string;
  }> = [
    {
      id: 'appearance',
      title: 'Appearance & Navigation',
      description: 'Workspace colour theme, visible navigation tabs, and phone app install.',
      summary: `${currentThemeConfig.name} · ${visibleTabsCount} of ${ALL_TABS_CONFIG.length} tabs shown`,
      icon: Palette,
      iconToneClass: 'bg-amber-500/15 text-amber-400'
    },
    {
      id: 'notifications',
      title: 'Notifications',
      description: 'Device permissions, vehicle renewals, daily expense, tasks, birthdays, and cycle alerts.',
      summary: notificationSettings?.enabled
        ? `Enabled · ${activeAlertCount} active reminder types`
        : 'Paused · Tap to configure alerts',
      icon: Bell,
      iconToneClass: 'bg-sky-500/15 text-sky-400'
    },
    {
      id: 'preferences',
      title: 'Finance & Integrations',
      description: 'Settlement rounding tolerance and Google OAuth / Client ID settings.',
      summary: `Tolerance ₹${toleranceInput || '0'} · ${customOAuthId ? 'Custom OAuth ID' : 'Project OAuth client'}`,
      icon: Sliders,
      iconToneClass: 'bg-emerald-500/15 text-emerald-400'
    },
    {
      id: 'cloud-sync',
      title: 'Cloud Sync & Backups',
      description: 'Firestore live sync telemetry, Google Drive daily backup, and JSON export.',
      summary: `${phaseMeta.label} · ${
        driveBackupSettings?.connected
          ? `Drive: ${formatDriveBackupStatusTimestamp(driveBackupSettings)}`
          : 'Drive not connected'
      }`,
      icon: Cloud,
      iconToneClass: 'bg-indigo-500/15 text-indigo-400'
    },
    {
      id: 'data',
      title: 'Data Management',
      description: 'Populate starter sample records, refresh local cache, or reset workspace.',
      summary: `${totalLocalDocs} cached records · ${isGuestMode ? 'Demo sandbox' : 'Persistent storage'}`,
      icon: Database,
      iconToneClass: 'bg-purple-500/15 text-purple-400'
    },
    {
      id: 'account',
      title: 'Account & About',
      description: 'Signed-in profile, workspace mode, sign out, and Chuvadi app details.',
      summary: `${isGuestMode ? 'Guest Demo' : user?.email || 'Not signed in'} · Chuvadi Life OS`,
      icon: ShieldCheck,
      iconToneClass: 'bg-rose-500/15 text-rose-400'
    }
  ];

  const activeCategoryMeta = selectedCategory ? CATEGORY_METADATA[selectedCategory] : null;

  return (
    <div className="min-h-screen bg-[var(--theme-bg,#0a0d12)] text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950 transition-colors duration-200">
      {/* Dedicated Sticky Settings Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0d1218]/95 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={selectedCategory ? handleBackToMenu : onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/80 text-xs font-semibold transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={15} />
              <span>{selectedCategory ? 'All Categories' : 'Back to App'}</span>
            </button>

            <div className="min-w-0 flex items-center gap-2 text-sm">
              {selectedCategory && activeCategoryMeta ? (
                <>
                  <button
                    type="button"
                    onClick={handleBackToMenu}
                    className="hidden sm:inline text-slate-400 hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Settings
                  </button>
                  <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
                  <h1 className="font-bold text-white truncate">{activeCategoryMeta.title}</h1>
                </>
              ) : (
                <h1 className="font-bold text-white truncate">Settings</h1>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {selectedCategory ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                Done
              </button>
            ) : (
              <span className="hidden sm:inline text-xs text-slate-400 truncate max-w-[220px]">
                {isGuestMode ? 'Guest Demo Session' : user?.email || ''}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Settings Canvas */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-16">
        {selectedCategory === null ? (
          /* =================================================
             CATEGORY MENU (Drill-Down Hub)
             ================================================= */
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Workspace Settings
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Choose a category below to customize appearance, alerts, integrations, cloud backups, or data.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categoryCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => openCategory(card.id)}
                    className="group bg-[#121820] hover:bg-[#161e28] border border-slate-800 hover:border-slate-700 rounded-2xl p-5 text-left transition flex items-start justify-between gap-4 cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconToneClass}`}
                      >
                        <Icon size={18} />
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <div className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors">
                          {card.title}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {card.description}
                        </p>
                        <div className="text-xs text-slate-300/90 pt-0.5 truncate tabular-nums">
                          {card.summary}
                        </div>
                      </div>
                    </div>

                    <ChevronRight
                      size={17}
                      className="text-slate-500 group-hover:text-amber-400 group-hover:translate-x-0.5 transition shrink-0 mt-1"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* =================================================
             DRILLED-IN CATEGORY DETAIL VIEW
             ================================================= */
          <div className="max-w-3xl mx-auto space-y-6 animate-fadeIn">
            {activeCategoryMeta && (
              <div className="border-b border-slate-800/80 pb-4">
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {activeCategoryMeta.title}
                </h2>
                <p className="text-sm text-slate-400 mt-1">{activeCategoryMeta.description}</p>
              </div>
            )}

            {/* 1. APPEARANCE & NAVIGATION */}
            {selectedCategory === 'appearance' && (
              <div className="space-y-6">
                {/* Colour Theme Selector */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">Workspace Colour Theme</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Active theme: {currentThemeConfig.name}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {themes.map((t) => {
                      const isSelected = theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTheme(t.id)}
                          className={`flex flex-col p-3.5 rounded-xl border text-left transition cursor-pointer active:scale-95 ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/40'
                              : 'border-slate-800 bg-[#0d1218] hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                                style={{ backgroundColor: t.accentColor }}
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full opacity-60 shrink-0"
                                style={{ backgroundColor: t.accentColor }}
                              />
                            </div>
                            {isSelected && (
                              <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center">
                                <Check size={11} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-white">
                            {t.name}
                            {t.badgeLabel ? ` · ${t.badgeLabel}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {t.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Customize Menu Tabs */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <LayoutGrid size={15} className="text-emerald-400" />
                        <span>Navigation Tabs Visibility</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Show or hide tabs in the bottom navigation bar and side menu · {visibleTabsCount} of {ALL_TABS_CONFIG.length} visible
                      </p>
                    </div>
                    {hiddenTabsCount > 0 && onResetAllTabsVisible && (
                      <button
                        type="button"
                        onClick={onResetAllTabsVisible}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                      >
                        Show All Tabs
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-800/80">
                    {ALL_TABS_CONFIG.map((tab) => {
                      const isVisible = tabVisibility[tab.id] !== false;
                      return (
                        <div
                          key={tab.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-200">
                              {tab.label}
                              {!isVisible && (
                                <span className="text-rose-300 font-normal"> · Hidden</span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 truncate mt-0.5">
                              {tab.desc}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onToggleTabVisibility(tab.id)}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 shrink-0 cursor-pointer whitespace-nowrap ${
                              isVisible
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            {isVisible ? (
                              <>
                                <Eye size={13} className="text-emerald-400" />
                                <span>Shown</span>
                              </>
                            ) : (
                              <>
                                <EyeOff size={13} className="text-slate-400" />
                                <span>Hidden</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Install App (PWA) */}
                <section className="bg-[#121820] border border-amber-500/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                      <Smartphone size={16} />
                      <span>Install Chuvadi on Phone or PC</span>
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Add Chuvadi to your Home Screen for a full-screen experience without browser address bars.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsInstallModalOpen(true)}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <Download size={14} strokeWidth={2.5} />
                    <span>Install Guide</span>
                  </button>
                </section>
              </div>
            )}

            {/* 2. NOTIFICATIONS (Dedicated Category) */}
            {selectedCategory === 'notifications' && (
              <NotificationPreferencesSection onSettingsUpdated={onNotificationSettingsUpdated} />
            )}

            {/* 3. FINANCE & INTEGRATIONS */}
            {selectedCategory === 'preferences' && (
              <div className="space-y-6">
                {/* Settlement Disregard Threshold */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Settlement Disregard Threshold
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Ignore differences up to this amount (in ₹) when reconciling and settling mapped transactions.
                      </p>
                    </div>
                    {toleranceSaved && (
                      <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                        <Check size={13} />
                        <span>Saved</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <div className="relative w-44">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                        ₹
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={toleranceInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setToleranceInput(val);
                          const num = parseFloat(val);
                          if (!isNaN(num) && num >= 0) {
                            saveStoredSettlementTolerance(num);
                            setToleranceSaved(true);
                            window.setTimeout(() => setToleranceSaved(false), 2000);
                          }
                        }}
                        placeholder="10"
                        className="w-full bg-[#0a0e14] border border-slate-700/80 rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-white font-mono tabular-nums font-bold focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <span className="text-xs text-slate-400">
                      Tolerance amount (INR) · Auto-saved on this device
                    </span>
                  </div>
                </section>

                {/* Google OAuth & Domain Settings */}
                <OAuthIntegrationsSection
                  userKey={user?.email || (isGuestMode ? 'guest' : null)}
                />
              </div>
            )}

            {/* 4. CLOUD SYNC & BACKUPS */}
            {selectedCategory === 'cloud-sync' && (
              <div className="space-y-6">
                {/* Live Cloud Sync Health Banner */}
                <section className={`bg-[#121820] rounded-2xl border ${phaseMeta.borderClass} p-5 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <Cloud size={16} className="text-amber-400" />
                      <span>Real-Time Cloud Status</span>
                    </div>
                    <div className={`text-xs font-bold flex items-center gap-1.5 ${phaseMeta.textClass}`}>
                      {phaseMeta.icon}
                      <span>{phaseMeta.label}</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{phaseMeta.desc}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2.5 border-t border-slate-800/80">
                    <span>Sync Mode: Automatic (Live &amp; Auto-Retry)</span>
                    <span className="font-mono tabular-nums">
                      Last Sync: {formatSyncTime(syncStatus?.lastSyncedAt)}
                    </span>
                  </div>
                </section>

                {/* Google Drive Daily Backup Controls */}
                {driveBackupSettings &&
                  onConnectDrive &&
                  onDisconnectDrive &&
                  onBackupDriveNow &&
                  onDownloadBackupJson && (
                    <DriveBackupCard
                      settings={driveBackupSettings}
                      isSignedIn={Boolean(user)}
                      isGuestMode={isGuestMode}
                      isOnline={isOnline}
                      isBackingUp={isDriveBackingUp}
                      isConnecting={isDriveConnecting}
                      needsReauth={driveNeedsReauth}
                      error={driveBackupError}
                      successMessage={driveBackupSuccess}
                      onConnect={onConnectDrive}
                      onDisconnect={onDisconnectDrive}
                      onBackupNow={onBackupDriveNow}
                      onDownloadJson={onDownloadBackupJson}
                    />
                  )}

                {/* Firestore Error Diagnostics */}
                {syncStatus?.lastError && (
                  <section className="p-4 bg-rose-950/35 border border-rose-500/40 rounded-2xl space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>Firestore Error Detected ({syncStatus.lastErrorCode || 'error'})</span>
                    </div>
                    <p className="text-xs text-rose-200/90 font-mono break-all bg-black/30 p-2.5 rounded-xl border border-rose-500/20">
                      {syncStatus.lastError}
                    </p>
                    {syncStatus.lastErrorCode === 'permission-denied' && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Firestore Security Rules denied access for project <code className="text-amber-300">{appletConfig.projectId}</code>.
                      </p>
                    )}
                  </section>
                )}

                {(syncStatus?.recoveredLocalCount || 0) > 0 && (
                  <section className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-300 font-medium">
                    <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />
                    <span>
                      Automatically recovered &amp; uploaded {syncStatus?.recoveredLocalCount} local-only record(s) to Cloud Firestore this session.
                    </span>
                  </section>
                )}

                {/* Summary Metrics */}
                <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-4 bg-[#121820] rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Cloud Records</div>
                    <div className="text-xl font-bold text-emerald-400 mt-1 font-mono tabular-nums">
                      {anyCloudFetched ? totalCloudDocs : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Confirmed on server</div>
                  </div>
                  <div className="p-4 bg-[#121820] rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Local Cache</div>
                    <div className="text-xl font-bold text-amber-300 mt-1 font-mono tabular-nums">
                      {totalLocalDocs}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Stored on device</div>
                  </div>
                  <div className="p-4 bg-[#121820] rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Pending Queue</div>
                    <div
                      className={`text-xl font-bold mt-1 font-mono tabular-nums ${
                        (syncStatus?.pendingCount || 0) > 0 ? 'text-amber-400' : 'text-slate-200'
                      }`}
                    >
                      {syncStatus?.pendingCount || 0}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Auto-pushes online</div>
                  </div>
                  <div className="p-4 bg-[#121820] rounded-2xl border border-slate-800">
                    <div className="text-xs text-slate-400">Live Streams</div>
                    <div className="text-xl font-bold text-sky-400 mt-1 font-mono tabular-nums">
                      {syncStatus ? `${syncStatus.connectedListeners}/${syncStatus.totalListeners}` : '0/12'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Active listeners</div>
                  </div>
                </section>

                {/* Cloud Target Metadata */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-800/80">
                    <h3 className="text-sm font-bold text-white">Cloud Target &amp; Diagnostics</h3>
                  </div>
                  <div className="divide-y divide-slate-800/80 text-xs font-mono">
                    <div className="px-5 py-3 flex justify-between gap-4">
                      <span className="text-slate-400">Signed In As</span>
                      <span className="text-amber-300 font-semibold truncate">
                        {user?.email || syncStatus?.userEmail || 'Guest'}
                      </span>
                    </div>
                    <div className="px-5 py-3 flex justify-between gap-4">
                      <span className="text-slate-400">User UID</span>
                      <span className="text-slate-300 truncate">
                        {user?.uid || syncStatus?.userId || '—'}
                      </span>
                    </div>
                    <div className="px-5 py-3 flex justify-between gap-4">
                      <span className="text-slate-400">Project ID</span>
                      <span className="text-slate-200 font-semibold truncate">
                        {syncStatus?.projectId || appletConfig.projectId}
                      </span>
                    </div>
                    <div className="px-5 py-3 flex justify-between gap-4">
                      <span className="text-slate-400">Server Reachable</span>
                      <span
                        className={
                          syncStatus?.serverReachable === true
                            ? 'text-emerald-400 font-semibold'
                            : syncStatus?.serverReachable === false
                            ? 'text-rose-400 font-semibold'
                            : 'text-slate-400'
                        }
                      >
                        {syncStatus?.serverReachable === true
                          ? 'Yes (Verified)'
                          : syncStatus?.serverReachable === false
                          ? 'No (Offline)'
                          : 'Checking...'}
                      </span>
                    </div>
                    <div className="px-5 py-3 flex justify-between gap-4">
                      <span className="text-slate-400">Last Auto-Check</span>
                      <span className="text-slate-300 tabular-nums">
                        {formatSyncTime(syncStatus?.lastReconciledAt)}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Collection Breakdown */}
                {collectionStatsList.length > 0 && (
                  <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">Collection Sync Breakdown</h3>
                      <span className="text-xs text-slate-400 font-mono">Cloud / Local</span>
                    </div>
                    <div className="divide-y divide-slate-800/80">
                      {collectionStatsList.map((col) => {
                        const statusLabel =
                          col.status === 'synced'
                            ? 'Synced'
                            : col.status === 'error'
                            ? 'Error'
                            : col.status === 'pending'
                            ? `Pending (${col.pendingCount})`
                            : col.status === 'cached'
                            ? 'Cached'
                            : col.status === 'syncing'
                            ? 'Syncing'
                            : 'Idle';
                        const statusTone =
                          col.status === 'synced'
                            ? 'text-emerald-300'
                            : col.status === 'error'
                            ? 'text-rose-300'
                            : col.status === 'pending'
                            ? 'text-amber-300'
                            : col.status === 'syncing'
                            ? 'text-sky-300'
                            : 'text-slate-400';

                        return (
                          <div key={col.key} className="px-5 py-3 space-y-1">
                            <div className="flex items-center justify-between gap-3 text-xs">
                              <span className="font-semibold text-slate-200 truncate">
                                {col.label}
                              </span>
                              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                <span className="font-mono text-slate-300">
                                  <span className="text-emerald-400 font-bold">
                                    {col.cloudCount ?? '—'}
                                  </span>
                                  <span className="text-slate-600 mx-1">/</span>
                                  <span className="text-amber-300">{col.localCount}</span>
                                </span>
                                <span className={`font-semibold w-20 text-right ${statusTone}`}>
                                  {statusLabel}
                                </span>
                              </div>
                            </div>
                            {col.error && (
                              <div className="text-[11px] text-rose-300 font-mono break-all">
                                {col.error}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Recent Auto-Sync Activity Log */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-800/80 flex items-center gap-2">
                    <Activity size={15} className="text-sky-400" />
                    <h3 className="text-sm font-bold text-white">Recent Auto-Sync Activity</h3>
                  </div>
                  {!syncStatus?.logs || syncStatus.logs.length === 0 ? (
                    <div className="p-5 text-xs text-slate-500">
                      No sync events logged yet in this session.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80 max-h-64 overflow-y-auto">
                      {syncStatus.logs.map((entry) => (
                        <div key={entry.id} className="px-5 py-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`font-semibold ${
                                entry.level === 'error'
                                  ? 'text-rose-400'
                                  : entry.level === 'warn'
                                  ? 'text-amber-400'
                                  : entry.level === 'success'
                                  ? 'text-emerald-400'
                                  : 'text-sky-400'
                              }`}
                            >
                              {entry.level.charAt(0).toUpperCase() + entry.level.slice(1)}
                            </span>
                            <span className="text-slate-500 font-mono tabular-nums">
                              {new Date(entry.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <div className="text-slate-300 leading-snug break-words">
                            {entry.message}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 5. DATA MANAGEMENT */}
            {selectedCategory === 'data' && (
              <div className="space-y-6">
                {/* Sample Data & Local Cache */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
                  <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-white">Populate Starter / Demo Data</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Add sample accounts, vehicles, transactions, and checklists to explore features.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSeed}
                      disabled={isSeeding}
                      className="flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw size={14} className={isSeeding ? 'animate-spin' : ''} />
                      <span>
                        {isSeeding
                          ? 'Populating...'
                          : seedSuccess
                          ? 'Starter Data Added'
                          : 'Populate Starter Data'}
                      </span>
                      {seedSuccess && <Check size={14} className="text-emerald-400" />}
                    </button>
                  </div>

                  <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-white">Reset Local Offline Cache</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Clears cached browser storage on this device and re-fetches synced records from Cloud Firestore.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetCache}
                      className="flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw size={14} />
                      <span>{cacheReset ? 'Local Cache Cleared' : 'Clear Local Cache'}</span>
                      {cacheReset && <Check size={14} className="text-emerald-400" />}
                    </button>
                  </div>
                </section>

                {/* Danger Zone: Workspace Reset */}
                {onClearUserData && !isGuestMode && (
                  <section className="bg-[#121820] border border-rose-500/30 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-rose-300">Reset Workspace to Blank</h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Delete all your synced records across Finance, Garage, Checklists, Calendar, and Health logs to start completely fresh.
                        </p>
                      </div>
                      {!confirmClearWorkspace && (
                        <button
                          type="button"
                          onClick={() => setConfirmClearWorkspace(true)}
                          disabled={clearingUser}
                          className="flex items-center justify-center gap-2 py-2.5 px-4 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 rounded-xl text-xs font-bold transition active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 size={14} />
                          <span>{clearedSuccess ? 'Workspace Cleared' : 'Reset Workspace'}</span>
                        </button>
                      )}
                    </div>

                    {confirmClearWorkspace && (
                      <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/40 space-y-3 animate-fadeIn">
                        <p className="text-xs text-rose-200 leading-relaxed">
                          Are you sure? This permanently removes all records in your Cloud Firestore workspace and local device cache. Consider downloading a JSON backup first.
                        </p>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmClearWorkspace(false)}
                            disabled={clearingUser}
                            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleConfirmClearUser}
                            disabled={clearingUser}
                            className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                          >
                            <Trash2 size={13} />
                            <span>{clearingUser ? 'Clearing...' : 'Confirm Reset to Blank'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            {/* 6. ACCOUNT & ABOUT */}
            {selectedCategory === 'account' && (
              <div className="space-y-6">
                {/* Account / Guest Session */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl p-5 space-y-4">
                  {isGuestMode ? (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                            <Eye size={18} />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-white">Guest Demo Session</h3>
                            <p className="text-xs text-slate-400">
                              In-memory preview · Changes are not synced to Cloud Firestore
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-800/80">
                        {onLogin && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onLogin();
                              onClose();
                            }}
                            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition active:scale-95 cursor-pointer"
                          >
                            <LogIn size={14} strokeWidth={2.5} />
                            <span>Sign In with Google</span>
                          </button>
                        )}
                        {onExitGuestMode && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onExitGuestMode();
                            }}
                            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition active:scale-95 cursor-pointer"
                          >
                            <ArrowLeft size={14} />
                            <span>Exit Demo Mode</span>
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {user?.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt="Account avatar"
                              className="w-12 h-12 rounded-full object-cover border border-amber-500/40 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                              <UserIcon size={20} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">
                              {user?.displayName || 'Google Account'}
                            </h3>
                            <p className="text-xs text-slate-400 truncate">
                              {user?.email || 'Not signed in'}
                            </p>
                            <p className="text-xs text-amber-300/90 mt-0.5">
                              {user?.email?.toLowerCase() === 'rajapriyan20@gmail.com'
                                ? 'Primary Workspace'
                                : 'Private Isolated Workspace'}
                            </p>
                          </div>
                        </div>

                        {user && onLogout && (
                          <button
                            type="button"
                            onClick={() => setIsLogoutConfirmOpen(true)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition active:scale-95 shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            <LogOut size={14} />
                            <span>Log Out</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </section>

                {/* About Chuvadi */}
                <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
                  <div className="p-5 flex items-center gap-3.5">
                    <ChuvadiLogo size={46} />
                    <div>
                      <div className="text-sm font-bold text-white">
                        Chuvadi Life OS · v2.0.0
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Personal Finance Ledger, Garage, Checklists, Calendar, and Health Tracker
                      </p>
                    </div>
                  </div>

                  <div className="p-5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Sparkles size={15} className="text-emerald-400" />
                      <span>AI Receipt &amp; Voice Logging</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Server-side receipt scanning, voice expense entry, and financial summaries powered by Gemini.
                    </p>
                  </div>

                  <div className="p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">Developed by Rajapriyan</div>
                      <div className="text-slate-400 mt-0.5">Support &amp; feedback via WhatsApp</div>
                    </div>
                    <a
                      href="https://wa.me/919600001118"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition active:scale-95 whitespace-nowrap"
                    >
                      <WhatsAppLogo size={14} />
                      <span>Chat on WhatsApp</span>
                    </a>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Install Guide Modal */}
      <InstallAppModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />

      {/* Logout Confirmation Modal */}
      <LogoutConfirmModal
        isOpen={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirmLogout={handleLogoutConfirm}
        user={user}
        isLoggingOut={isLoggingOut}
      />
    </div>
  );
};
