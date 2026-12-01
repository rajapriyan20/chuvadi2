import React, { useState } from 'react';
import {
  HardDrive,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertTriangle,
  Unplug,
  Link2,
  FolderOpen,
  Clock
} from 'lucide-react';
import type { DriveBackupSettings } from '../../types';
import {
  DRIVE_BACKUP_FILE_NAME,
  DRIVE_BACKUP_FOLDER_NAME,
  formatDriveBackupStatusTimestamp
} from '../../services/googleDriveBackup';

interface DriveBackupCardProps {
  settings: DriveBackupSettings;
  isSignedIn: boolean;
  isGuestMode?: boolean;
  isOnline: boolean;
  isBackingUp: boolean;
  isConnecting: boolean;
  needsReauth?: boolean;
  error?: string | null;
  successMessage?: string | null;
  onConnect: () => Promise<void>;
  onDisconnect: () => Promise<void>;
  onBackupNow: () => Promise<void>;
  onDownloadJson: () => void;
}

export const DriveBackupCard: React.FC<DriveBackupCardProps> = ({
  settings,
  isSignedIn,
  isGuestMode = false,
  isOnline,
  isBackingUp,
  isConnecting,
  needsReauth = false,
  error = null,
  successMessage = null,
  onConnect,
  onDisconnect,
  onBackupNow,
  onDownloadJson
}) => {
  const [confirmMode, setConfirmMode] = useState<'none' | 'connect' | 'disconnect'>('none');

  const statusTimestampText = formatDriveBackupStatusTimestamp(settings);
  const canUseDrive = isSignedIn && !isGuestMode;

  const handleConfirmConnect = async () => {
    setConfirmMode('none');
    await onConnect();
  };

  const handleConfirmDisconnect = async () => {
    setConfirmMode('none');
    await onDisconnect();
  };

  return (
    <div className="p-4 bg-[#141b24] rounded-2xl border border-slate-800 space-y-3">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <HardDrive size={16} className="text-sky-400 shrink-0" />
          <span>Google Drive Daily Backup</span>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
            !canUseDrive
              ? 'bg-slate-800 text-slate-400 border-slate-700'
              : settings.connected
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-300 border-slate-700'
          }`}
        >
          {!canUseDrive ? 'Sign In Required' : settings.connected ? 'Connected' : 'Not Connected'}
        </span>
      </div>

      {/* Status Timestamp & Folder Info */}
      <div className="text-[11px] text-slate-300 space-y-1.5 bg-[#0a0e14] p-3 rounded-xl border border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
            <Clock size={12} className="text-amber-400" />
            <span>Drive Backup:</span>
          </span>
          <span
            className={`font-semibold text-right ${
              settings.lastBackupAt ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            {statusTimestampText}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
            <FolderOpen size={12} className="text-sky-400" />
            <span>Target File:</span>
          </span>
          <span className="font-mono text-[10px] text-slate-300 truncate">
            {DRIVE_BACKUP_FOLDER_NAME}/{DRIVE_BACKUP_FILE_NAME}
          </span>
        </div>

        {settings.connected && settings.connectedEmail && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 shrink-0">Drive Account:</span>
            <span className="font-mono text-[10px] text-amber-300 truncate">
              {settings.connectedEmail}
            </span>
          </div>
        )}
      </div>

      {/* Inline Confirmation Dialog for Connecting or Disconnecting */}
      {confirmMode === 'connect' && (
        <div className="p-3 bg-sky-950/30 border border-sky-500/35 rounded-xl space-y-2.5 animate-fadeIn">
          <p className="text-[11px] text-slate-200 leading-relaxed">
            Chuvadi will request permission to access only its own files in Google Drive, create a{' '}
            <strong className="text-white">{DRIVE_BACKUP_FOLDER_NAME}</strong> folder, and automatically
            save &amp; overwrite <strong className="text-white">{DRIVE_BACKUP_FILE_NAME}</strong> once per day.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmMode('none')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmConnect}
              disabled={isConnecting}
              className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
            >
              Confirm &amp; Connect
            </button>
          </div>
        </div>
      )}

      {confirmMode === 'disconnect' && (
        <div className="p-3 bg-rose-950/30 border border-rose-500/35 rounded-xl space-y-2.5 animate-fadeIn">
          <p className="text-[11px] text-slate-200 leading-relaxed">
            Disconnect Google Drive automatic daily backups? Existing backup files already saved in your Drive will remain untouched.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmMode('none')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDisconnect}
              className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-[11px] font-bold transition cursor-pointer"
            >
              Disconnect
            </button>
          </div>
        </div>
      )}

      {/* Notices & Feedback */}
      {canUseDrive && settings.connected && needsReauth && !error && (
        <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-2 text-[11px] text-amber-200">
          <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-400" />
          <span>
            Background Drive session expired. Tap <strong>Backup to Drive Now</strong> to refresh permission and save today&apos;s snapshot.
          </span>
        </div>
      )}

      {error && (
        <div className="p-2.5 bg-rose-950/30 border border-rose-500/35 rounded-xl flex items-start gap-2 text-[11px] text-rose-200">
          <AlertTriangle size={13} className="shrink-0 mt-0.5 text-rose-400" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {successMessage && !error && (
        <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-2 text-[11px] text-emerald-300 font-medium">
          <CheckCircle2 size={13} className="shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="space-y-2 pt-0.5">
        {canUseDrive && (
          <div className="flex flex-col sm:flex-row gap-2">
            {/* Connect / Disconnect Toggle */}
            {settings.connected ? (
              <button
                type="button"
                onClick={() => setConfirmMode('disconnect')}
                disabled={isConnecting || isBackingUp}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Unplug size={13} />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmMode('connect')}
                disabled={isConnecting || !isOnline}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition shadow-md shadow-sky-500/15 active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isConnecting ? (
                  <RefreshCw size={13} className="animate-spin" />
                ) : (
                  <Link2 size={13} strokeWidth={2.5} />
                )}
                <span>{isConnecting ? 'Connecting...' : 'Connect Google Drive'}</span>
              </button>
            )}

            {/* Manual Backup Now */}
            {settings.connected && (
              <button
                type="button"
                onClick={onBackupNow}
                disabled={isBackingUp || isConnecting || !isOnline}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition shadow-md shadow-amber-500/15 active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={isBackingUp ? 'animate-spin' : ''} strokeWidth={2.5} />
                <span>{isBackingUp ? 'Backing Up...' : 'Backup to Drive Now'}</span>
              </button>
            )}
          </div>
        )}

        {/* Local Download JSON Fallback */}
        <button
          type="button"
          onClick={onDownloadJson}
          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0e131a] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 text-xs font-semibold transition active:scale-95 cursor-pointer"
        >
          <Download size={13} />
          <span>Download JSON</span>
        </button>
      </div>
    </div>
  );
};
