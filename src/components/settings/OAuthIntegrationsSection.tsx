import React, { useState } from 'react';
import { Globe, Check, Copy, Key, ShieldCheck } from 'lucide-react';
import {
  getCustomOAuthClientId,
  setCustomOAuthClientId,
  getEffectiveOAuthClientId,
  setCachedGmailToken
} from '../../services/gmail';

interface OAuthIntegrationsSectionProps {
  userKey?: string | null;
}

export const OAuthIntegrationsSection: React.FC<OAuthIntegrationsSectionProps> = ({ userKey }) => {
  const [customClientIdInput, setCustomClientIdInput] = useState(getCustomOAuthClientId);
  const [manualTokenInput, setManualTokenInput] = useState('');
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [clientSavedNotice, setClientSavedNotice] = useState(false);
  const [tokenAppliedNotice, setTokenAppliedNotice] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const activeClientId = getEffectiveOAuthClientId();

  const handleCopyOrigin = () => {
    if (!navigator?.clipboard) return;
    navigator.clipboard.writeText(currentOrigin);
    setCopiedOrigin(true);
    window.setTimeout(() => setCopiedOrigin(false), 2000);
  };

  const handleSaveCustomClientId = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomOAuthClientId(customClientIdInput.trim());
    setClientSavedNotice(true);
    window.setTimeout(() => setClientSavedNotice(false), 2500);
  };

  const handleResetClientId = () => {
    setCustomClientIdInput('');
    setCustomOAuthClientId('');
    setClientSavedNotice(true);
    window.setTimeout(() => setClientSavedNotice(false), 2500);
  };

  const handleApplyManualToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTokenInput.trim()) return;
    setCachedGmailToken(manualTokenInput.trim(), userKey);
    setManualTokenInput('');
    setTokenAppliedNotice(true);
    window.setTimeout(() => setTokenAppliedNotice(false), 2500);
  };

  return (
    <section className="bg-[#121820] border border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Globe size={15} className="text-amber-400" />
            <span>Google OAuth &amp; Domain Whitelist</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Client-side Google Identity settings for Gmail expense inbox and Google Drive backups
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-800/80 text-xs">
        {/* Current Hosting Origin */}
        <div className="p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">Current Hosting Origin</span>
            <button
              type="button"
              onClick={handleCopyOrigin}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedOrigin ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              <span>{copiedOrigin ? 'Copied' : 'Copy Origin'}</span>
            </button>
          </div>
          <code className="text-amber-300 font-mono text-xs block px-3 py-2.5 bg-[#0a0e14] rounded-xl border border-slate-800 select-all break-all">
            {currentOrigin}
          </code>
          <p className="text-xs text-slate-400 leading-relaxed">
            When deploying on GitHub Pages (<code className="text-slate-300">{currentHostname}</code>), ensure this origin is added under Authorized JavaScript Origins in Google Cloud Console.
          </p>
        </div>

        {/* Custom Google Cloud OAuth Client ID */}
        <form onSubmit={handleSaveCustomClientId} className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-white flex items-center gap-1.5">
              <Key size={14} className="text-amber-400" />
              <span>Google Cloud OAuth Client ID</span>
            </div>
            <span className="text-xs text-slate-400">
              {customClientIdInput.trim() ? 'Using custom ID' : 'Using project default'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Active client: <code className="text-slate-300 font-mono break-all">{activeClientId}</code>
          </p>
          <input
            type="text"
            placeholder="e.g. 123456789-abcdef.apps.googleusercontent.com (leave blank for default)"
            value={customClientIdInput}
            onChange={(e) => setCustomClientIdInput(e.target.value)}
            className="w-full bg-[#0a0e14] border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleResetClientId}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Reset to Project Default
            </button>
            <div className="flex items-center gap-3">
              {clientSavedNotice && (
                <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                  <Check size={13} />
                  <span>Saved</span>
                </span>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer transition active:scale-95 whitespace-nowrap"
              >
                Save Client ID
              </button>
            </div>
          </div>
        </form>

        {/* Direct Gmail Bearer Token Override */}
        <form onSubmit={handleApplyManualToken} className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-white flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>Direct Gmail Access Token (Testing Override)</span>
            </div>
            {tokenAppliedNotice && (
              <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                <Check size={13} />
                <span>Token Applied</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Paste a temporary Google OAuth access token to test Gmail expense scanning without a popup flow.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              placeholder="Paste access token (ya29....)"
              value={manualTokenInput}
              onChange={(e) => setManualTokenInput(e.target.value)}
              className="flex-1 bg-[#0a0e14] border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={!manualTokenInput.trim()}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-bold text-xs cursor-pointer transition active:scale-95 whitespace-nowrap"
            >
              Apply Token
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};
