/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  History, ShieldCheck, Download, Upload, RefreshCw, Archive, 
  Trash2, ShieldAlert, MonitorCheck, AlertCircle, Coins, TrendingUp
} from 'lucide-react';
import { User } from '../types';

interface BackupManagerProps {
  currentUser: User;
  onRefreshAllData: () => void;
}

interface BackupFile {
  fileName: string;
  createdAt: string;
  sizeBytes: number;
}

interface RateHistoryRecord {
  timestamp: string;
  rates: Record<string, number>;
  username: string;
  notes: string;
}

export default function BackupManager({ currentUser, onRefreshAllData }: BackupManagerProps) {
  const [backupsList, setBackupsList] = useState<BackupFile[]>([]);
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
  const [ratesHistory, setRatesHistory] = useState<RateHistoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRatesLoading, setIsRatesLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [ratesFeedback, setRatesFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Editable parameters
  const [editRates, setEditRates] = useState<Record<string, string>>({});
  const [rateNotes, setRateNotes] = useState('');

  const fetchBackups = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/backup/list');
      if (res.ok) {
        const data = await res.json();
        setBackupsList(data);
      }
    } catch (err) {
      console.error('Failed to grab database backups directories', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchExchangeRates = async () => {
    setIsRatesLoading(true);
    try {
      const res = await fetch('/api/exchange-rates');
      if (res.ok) {
        const data = await res.json();
        setExchangeRates(data.rates || {});
        setRatesHistory(data.history || []);
        
        // Populate edit inputs
        const initialEdits: Record<string, string> = {};
        Object.entries(data.rates || {}).forEach(([currency, val]) => {
          if (currency !== 'KWD') {
            initialEdits[currency] = String(val);
          }
        });
        setEditRates(initialEdits);
      }
    } catch (err) {
      console.error('Failed to source master exchange rates', err);
    } finally {
      setIsRatesLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
    fetchExchangeRates();
  }, []);

  const handleCreateBackup = async () => {
    setIsLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/backup/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUser?.username || 'system' }),
      });
      if (res.ok) {
        setFeedback({ type: 'success', text: 'Database snapshot checkpoint created successfully!' });
        fetchBackups();
      } else {
        setFeedback({ type: 'error', text: 'Failed to write backup snapshot file.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestoreBackup = async (fileName: string) => {
    const confirmRestore = window.confirm(
      `CRITICAL WARNING: Restoring this backup "${fileName}" will completely overwrite your current active database (Tenders, Parts database, and User audit logs). This action is non-reversible.\n\nAre you sure you want to proceed?`
    );
    if (!confirmRestore) return;

    setIsLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName,
          username: currentUser?.username || 'system',
        }),
      });
      if (res.ok) {
        setFeedback({ type: 'success', text: `Database completely restored to snapshot configuration: "${fileName}"!` });
        onRefreshAllData();
        fetchBackups();
        fetchExchangeRates();
      } else {
        setFeedback({ type: 'error', text: 'Failed to recover backup details. Please verify target file.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsRatesLoading(true);
    setRatesFeedback(null);

    // Convert string fields to numbers
    const finalRates: Record<string, number> = {};
    let hasValidationError = false;

    Object.entries(editRates).forEach(([currency, val]) => {
      const numVal = parseFloat(String(val));
      if (isNaN(numVal) || numVal <= 0) {
        hasValidationError = true;
      } else {
        finalRates[currency] = numVal;
      }
    });

    if (hasValidationError) {
      setRatesFeedback({ type: 'error', text: 'Please input valid positive numerical rate values.' });
      setIsRatesLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/exchange-rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rates: finalRates,
          notes: rateNotes.trim() || 'Manual rates calibration',
          username: currentUser?.username,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setExchangeRates(data.rates || {});
        setRatesHistory(data.history || []);
        setRatesFeedback({ type: 'success', text: 'Master exchange rates live parameters re-calibrated successfully!' });
        setRateNotes('');
        onRefreshAllData(); // bubble changes up
      } else {
        const errData = await res.json();
        setRatesFeedback({ type: 'error', text: errData.error || 'Failed to rewrite master exchange rates.' });
      }
    } catch (err) {
      setRatesFeedback({ type: 'error', text: 'Network timeout writing rates parameters.' });
    } finally {
      setIsRatesLoading(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = 2;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const currencySymbols: Record<string, string> = {
    USD: '$', EUR: '€', GBP: '£', INR: '₹', AED: 'د.إ', SAR: 'SR'
  };

  return (
    <div className="space-y-6 font-sans select-none text-left" id="backup_manager_panel">
      {/* Description header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">System Parameters & Recovery</h1>
        <p className="text-sm text-gray-500 mt-1">
          Perform high frequency backups of commercial costing databases, users index files, and manage global active exchange conversion rates.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Side: Backup trigger list */}
        <div className="bg-white p-5 rounded border border-slate-200 shadow-xs lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-150">
            <div className="flex items-center gap-2">
              <Archive className="h-5 w-5 text-blue-600" />
              <h2 className="text-sm font-bold text-gray-900">Database Checkpoints Archive</h2>
            </div>
            
            <button
              onClick={handleCreateBackup}
              disabled={isLoading || currentUser?.role === 'Viewer'}
              id="mfgDbBackupNow"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded shadow-xs cursor-pointer flex items-center gap-1.5 transition-all disabled:opacity-50 active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" />
              Create Snapshot Point
            </button>
          </div>

          {feedback && (
            <div className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${
              feedback.type === 'success' ? 'bg-emerald-50 border border-emerald-500/10 text-emerald-800' : 'bg-red-50 border border-red-500/10 text-red-800'
            }`} id="backup_status_feedback">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            {backupsList.length > 0 ? (
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-400 font-semibold text-left font-sans">
                    <th className="pb-2.5 font-semibold">Checkpoint File Name</th>
                    <th className="pb-2.5 font-semibold">Size</th>
                    <th className="pb-2.5 font-semibold">Created Timestamp</th>
                    <th className="pb-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 font-mono text-gray-600">
                  {backupsList.map((file) => (
                    <tr key={file.fileName} className="hover:bg-gray-50/50 transition-colors">
                      <td className="py-3.5 text-gray-900 font-medium font-sans max-w-[240px] truncate">{file.fileName}</td>
                      <td className="py-3.5 text-gray-500">{formatBytes(file.sizeBytes)}</td>
                      <td className="py-3.5 text-gray-500">{new Date(file.createdAt).toLocaleString()}</td>
                      <td className="py-3.5 text-right font-sans">
                        <button
                          onClick={() => handleRestoreBackup(file.fileName)}
                          disabled={currentUser?.role !== 'Admin'}
                          id={`restoreBackup_${file.fileName.replace(/\.json/g,'')}`}
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded disabled:opacity-50 disabled:bg-slate-50 disabled:text-slate-400 cursor-pointer transition-colors"
                        >
                          Restore Point
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-12 text-center text-gray-400 italic text-xs">No historical checkpoints archived. Generate your first snapshot manually.</div>
            )}
          </div>
        </div>

        {/* Right Side: Configuration schedule parameters */}
        <div className="bg-slate-900 border border-slate-950 p-5 rounded text-slate-300 space-y-4 font-sans">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <MonitorCheck className="h-5 w-5 text-blue-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-white">Automated Checkpoints</h2>
          </div>

          <p className="text-xs text-slate-400 font-medium leading-relaxed">
            The isolated local system executes automated backgrounds checks mapping storage states:
          </p>

          <div className="space-y-3.5 text-xs">
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/40 border border-slate-800/50">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0 mt-1.5 animate-pulse"></span>
              <div>
                <div className="font-semibold text-white">Daily Snapshots</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Fires automatically in background every evening at 11:45 PM. Holds last 7 days.</div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/40 border border-slate-800/50">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0 mt-1.5 animate-pulse"></span>
              <div>
                <div className="font-semibold text-white">Weekly Zipped Checkpoints</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Executes every Sunday morning. Keeps archives for up to 12 months.</div>
              </div>
            </div>
          </div>

          {currentUser?.role !== 'Admin' && (
            <div className="p-3 bg-amber-950/30 border border-amber-500/20 text-amber-200 rounded-xl text-[11px] flex gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Only system users authenticated as <strong className="text-white">Admin</strong> roles are permitted to restore previous checkpoints.</span>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Master Exchange rates live calibrator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-5 rounded border border-slate-200 shadow-xs lg:col-span-2 space-y-4">
          <div className="pb-3 border-b border-slate-150 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-amber-600" />
              <div>
                <h2 className="text-sm font-bold text-gray-900">Master Exchange Rates Calibrator</h2>
                <p className="text-[11px] text-gray-400">Calibrate active conversion rates applied to calculations relative to Kuwaiti Dinar (KWD).</p>
              </div>
            </div>
            <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 font-bold uppercase rounded border border-slate-200">
              Base Currency: KWD (KD) ≡ 1.0000
            </span>
          </div>

          <form onSubmit={handleUpdateRates} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Object.keys(editRates).map((currency) => (
                <div key={currency} className="p-3 bg-slate-50/75 border border-slate-150 rounded-xl space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">{currency} ({currencySymbols[currency] || '¤'})</span>
                    <span className="text-[10px] text-slate-400 italic">to KWD</span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editRates[currency] || ''}
                    disabled={currentUser?.role === 'Viewer' || isRatesLoading}
                    onChange={(e) => setEditRates({ ...editRates, [currency]: e.target.value })}
                    className="block w-full text-xs font-bold bg-white text-slate-900 border border-slate-250 rounded p-2 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/10 font-mono"
                    placeholder="e.g. 0.305"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">Adjustment logs explanation remarks</label>
              <textarea
                rows={1}
                value={rateNotes}
                disabled={currentUser?.role === 'Viewer' || isRatesLoading}
                onChange={(e) => setRateNotes(e.target.value)}
                placeholder="Declare reason for rate manual revision, e.g. Central Bank calibration post RFQ updates..."
                className="block w-full text-xs font-semibold bg-slate-50 border border-slate-250 focus:bg-white focus:border-blue-500 rounded p-2.5 outline-none font-sans"
              />
            </div>

            {ratesFeedback && (
              <div className={`p-3 rounded text-[11px] font-medium flex items-center gap-1.5 ${
                ratesFeedback.type === 'success' ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'
              }`}>
                <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>{ratesFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={currentUser?.role === 'Viewer' || isRatesLoading}
              className="px-5 py-2.5 bg-slate-900 border border-slate-800 text-white hover:bg-blue-600 hover:border-blue-600 font-bold text-xs rounded transition-all cursor-pointer flex items-center gap-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRatesLoading ? 'animate-spin' : ''}`} />
              Re-calibrate Master Live Rates snapshot
            </button>
          </form>
        </div>

        {/* Dynamic Exchange Rate Change History Ledger */}
        <div className="bg-white p-5 rounded border border-slate-200 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-150 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-indigo-500" />
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">Rates Calibrations log</h2>
              <p className="text-[10px] text-slate-400">Audits history of exchange multipliers revisions on this local node.</p>
            </div>
          </div>

          <div className="overflow-y-auto max-h-[290px] pr-1 space-y-3">
            {ratesHistory.length > 0 ? (
              ratesHistory.map((item, idx) => (
                <div key={idx} className="p-3 bg-slate-50 border border-slate-150 rounded-xl space-y-2 text-[11px] font-sans">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-bold uppercase text-indigo-600 capitalize">by {item.username}</span>
                    <span className="font-mono text-[10px]">{new Date(item.timestamp).toLocaleDateString()} {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p className="text-slate-800 font-medium leading-relaxed italic">"{item.notes}"</p>
                  
                  <div className="grid grid-cols-3 gap-1 font-mono text-[10px] bg-white border border-slate-100 p-1.5 rounded-lg">
                    {Object.entries(item.rates).filter(([c]) => c !== 'KWD').map(([currency, val]) => (
                      <div key={currency} className="text-center">
                        <span className="text-slate-400 block">{currency}</span>
                        <span className="text-slate-900 font-bold">{Number(val).toFixed(4)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-gray-400 italic text-[11px]">No rate adjustments history indexed.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
