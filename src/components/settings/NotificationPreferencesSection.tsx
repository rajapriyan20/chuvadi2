import React, { useState } from 'react';
import {
  Bell,
  Car,
  Wallet,
  Dumbbell,
  CheckSquare,
  CalendarDays,
  Heart,
  Check,
  Clock,
  Send,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import {
  getStoredNotificationSettings,
  saveNotificationSettings,
  requestNotificationPermission,
  getNotificationPermission,
  sendTestNotification,
  isNotificationSupported,
  type NotificationSettings
} from '../../services/notificationService';

interface NotificationPreferencesSectionProps {
  onSettingsUpdated?: () => void;
}

export const NotificationPreferencesSection: React.FC<NotificationPreferencesSectionProps> = ({
  onSettingsUpdated
}) => {
  const [settings, setSettings] = useState<NotificationSettings>(getStoredNotificationSettings);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [testStatus, setTestStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [savedNotice, setSavedNotice] = useState(false);

  const supported = isNotificationSupported();

  const applyUpdate = (updater: (prev: NotificationSettings) => NotificationSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      saveNotificationSettings(next);
      onSettingsUpdated?.();
      return next;
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleRequestPermission = async () => {
    const perm = await requestNotificationPermission();
    setPermission(perm);
    if (perm === 'granted') {
      applyUpdate((prev) => ({ ...prev, enabled: true }));
    }
  };

  const handleSendTest = async () => {
    setTestStatus('sending');
    try {
      const success = await sendTestNotification();
      setTestStatus(success ? 'sent' : 'failed');
      window.setTimeout(() => setTestStatus('idle'), 3500);
    } catch {
      setTestStatus('failed');
      window.setTimeout(() => setTestStatus('idle'), 3500);
    }
  };

  const activeModuleCount = [
    settings.vehicleRenewals,
    settings.dailyExpenseReminder,
    settings.bodyProfileMonthlyReminder,
    settings.pendingTodosReminder,
    settings.calendarBirthdays,
    settings.cycleReminders
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Permission Status */}
      <section className="bg-[#121820] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Device Delivery &amp; Permission</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Stored locally on this device · {settings.enabled ? `${activeModuleCount} active reminder types` : 'All reminders paused'}
            </p>
          </div>
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
              <Check size={13} />
              <span>Saved</span>
            </span>
          )}
        </div>

        {!supported ? (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2.5 text-xs">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Browser notifications unavailable</div>
              <p className="text-rose-200/80 mt-0.5 leading-relaxed">
                This browser environment does not support web notifications. Install Chuvadi to your Home Screen or use Chrome, Edge, or Firefox.
              </p>
            </div>
          </div>
        ) : permission === 'granted' ? (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-emerald-300">Browser permission granted</div>
                <div className="text-emerald-300/80 mt-0.5">Local alerts can be delivered on this device</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSendTest}
              disabled={testStatus === 'sending'}
              className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 text-xs font-semibold transition active:scale-95 flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Send size={13} />
              <span>
                {testStatus === 'sent'
                  ? 'Test Sent'
                  : testStatus === 'failed'
                  ? 'Test Failed'
                  : testStatus === 'sending'
                  ? 'Sending...'
                  : 'Send Test Alert'}
              </span>
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertCircle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-amber-300">Permission required</div>
                <div className="text-amber-200/80 mt-0.5">
                  Allow Chuvadi to display reminders on your phone or desktop.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestPermission}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
            >
              Enable Browser Alerts
            </button>
          </div>
        )}

        {/* Master Toggle Row */}
        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Bell size={15} className="text-amber-400 shrink-0" />
              <span>Enable Notifications System</span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Master switch for all scheduled reminders and in-app notification alerts
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            onClick={() => applyUpdate((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`w-12 h-7 rounded-full transition-colors relative p-1 shrink-0 cursor-pointer ${
              settings.enabled ? 'bg-amber-500' : 'bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                settings.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Alert Categories & Schedule List */}
      <section
        className={`bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden transition-opacity ${
          settings.enabled ? 'opacity-100' : 'opacity-45 pointer-events-none'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h2 className="text-sm font-bold text-white">Reminder Modules &amp; Schedules</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Choose which life modules trigger notifications and customize lead times
          </p>
        </div>

        <div className="divide-y divide-slate-800/80">
          {/* 1. Vehicle Renewals */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Car size={16} className="text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Garage &amp; Vehicle Renewals</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Insurance and Pollution (PUC) expiry warnings
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.vehicleRenewals}
                onChange={() => applyUpdate((prev) => ({ ...prev, vehicleRenewals: !prev.vehicleRenewals }))}
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
              />
            </div>

            {settings.vehicleRenewals && (
              <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Advance warning window</span>
                <select
                  value={settings.vehicleAdvanceDays}
                  onChange={(e) =>
                    applyUpdate((prev) => ({ ...prev, vehicleAdvanceDays: Number(e.target.value) }))
                  }
                  className="bg-[#0a0e14] border border-slate-700 text-white rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500 tabular-nums"
                >
                  <option value={7}>7 days before expiry</option>
                  <option value={15}>15 days before expiry</option>
                  <option value={30}>30 days before expiry</option>
                </select>
              </div>
            )}
          </div>

          {/* 2. Daily Expense Prompt */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Wallet size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Daily Expense Logging Prompt</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Gentle evening reminder to record daily spending
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.dailyExpenseReminder}
                onChange={() =>
                  applyUpdate((prev) => ({ ...prev, dailyExpenseReminder: !prev.dailyExpenseReminder }))
                }
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
              />
            </div>

            {settings.dailyExpenseReminder && (
              <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Daily reminder time</span>
                <div className="flex items-center gap-1.5">
                  <Clock size={13} className="text-slate-500" />
                  <input
                    type="time"
                    value={settings.dailyExpenseTime}
                    onChange={(e) =>
                      applyUpdate((prev) => ({ ...prev, dailyExpenseTime: e.target.value }))
                    }
                    className="bg-[#0a0e14] border border-slate-700 text-white rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500 font-mono tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 3. Monthly Body Profile Check-in */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Dumbbell size={16} className="text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Monthly Body Profile Check-in</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Prompt on the 1st of every month to record measurements
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.bodyProfileMonthlyReminder}
                onChange={() =>
                  applyUpdate((prev) => ({
                    ...prev,
                    bodyProfileMonthlyReminder: !prev.bodyProfileMonthlyReminder
                  }))
                }
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
              />
            </div>
          </div>

          {/* 4. Checklists & Pending Tasks */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <CheckSquare size={16} className="text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Pending Checklists &amp; Tasks</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Review unresolved tasks and pinned items
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.pendingTodosReminder}
                onChange={() =>
                  applyUpdate((prev) => ({ ...prev, pendingTodosReminder: !prev.pendingTodosReminder }))
                }
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
              />
            </div>

            {settings.pendingTodosReminder && (
              <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Morning review time</span>
                <div className="flex items-center gap-1.5">
                  <Clock size={13} className="text-slate-500" />
                  <input
                    type="time"
                    value={settings.todosReminderTime}
                    onChange={(e) =>
                      applyUpdate((prev) => ({ ...prev, todosReminderTime: e.target.value }))
                    }
                    className="bg-[#0a0e14] border border-slate-700 text-white rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500 font-mono tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 5. Birthdays & Calendar Events */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <CalendarDays size={16} className="text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Birthdays &amp; Calendar Events</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Upcoming anniversaries, birthdays, and life events
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.calendarBirthdays}
                onChange={() =>
                  applyUpdate((prev) => ({ ...prev, calendarBirthdays: !prev.calendarBirthdays }))
                }
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
              />
            </div>

            {settings.calendarBirthdays && (
              <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Advance warning</span>
                <select
                  value={settings.calendarAdvanceDays}
                  onChange={(e) =>
                    applyUpdate((prev) => ({ ...prev, calendarAdvanceDays: Number(e.target.value) }))
                  }
                  className="bg-[#0a0e14] border border-slate-700 text-white rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500 tabular-nums"
                >
                  <option value={0}>On the day of event</option>
                  <option value={1}>1 day before</option>
                  <option value={2}>2 days before</option>
                  <option value={3}>3 days before</option>
                </select>
              </div>
            )}
          </div>

          {/* 6. Wellness & Cycle Forecast */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Heart size={16} className="text-pink-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">Wellness &amp; Cycle Forecast</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Period prediction and cycle alerts
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.cycleReminders}
                onChange={() =>
                  applyUpdate((prev) => ({ ...prev, cycleReminders: !prev.cycleReminders }))
                }
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
              />
            </div>

            {settings.cycleReminders && (
              <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Advance warning</span>
                <select
                  value={settings.cycleAdvanceDays}
                  onChange={(e) =>
                    applyUpdate((prev) => ({ ...prev, cycleAdvanceDays: Number(e.target.value) }))
                  }
                  className="bg-[#0a0e14] border border-slate-700 text-white rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500 tabular-nums"
                >
                  <option value={1}>1 day before</option>
                  <option value={2}>2 days before</option>
                  <option value={3}>3 days before</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
