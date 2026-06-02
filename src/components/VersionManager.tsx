/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  History, GitCommit, CornerDownLeft, Info, Calendar, 
  User, CheckCircle2, AlertTriangle, ArrowLeftRight 
} from 'lucide-react';
import { Tender, TenderVersion } from '../types';

interface VersionManagerProps {
  tender: Tender;
  onRestoreVersion: (versionId: number) => void;
  isReadOnly: boolean;
}

export default function VersionManager({ tender, onRestoreVersion, isReadOnly }: VersionManagerProps) {
  const [selectedVer, setSelectedVer] = useState<number | null>(null);

  const prevSnapshots = tender.versions || [];

  return (
    <div className="bg-white p-5 rounded border border-slate-200 shadow-xs text-left space-y-4 font-sans select-none" id="version_manager_panel">
      {/* Description header */}
      <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
        <History className="h-4 w-4 text-blue-600" />
        <h2 className="text-xs font-bold uppercase tracking-widest text-slate-800">Tender Version snapshots history</h2>
      </div>

      <div className="space-y-4">
        {/* Active state snippet */}
        <div className="p-3 bg-blue-50/50 border border-blue-150 rounded space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-xs font-bold text-gray-900">Active Working State: V{tender.currentVersion || 1}</span>
          </div>
          <p className="text-[10px] text-gray-400 font-medium">Last modified timestamp {new Date(tender.updatedAt || tender.createdAt).toLocaleString()}</p>
        </div>

        {/* Change list */}
        <div className="space-y-3 max-h-76 overflow-y-auto pr-1">
          {prevSnapshots.length > 0 ? (
            prevSnapshots.map((item, idx) => {
              const activeFocus = selectedVer === item.versionId;
              return (
                <button
                  key={item.versionId}
                  onClick={() => setSelectedVer(item.versionId)}
                  className={`w-full p-3 rounded border text-left transition-all cursor-pointer relative overflow-hidden ${
                    activeFocus 
                      ? 'border-blue-600 bg-blue-50/30 shadow-xxs' 
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  {/* Commits logs header details */}
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1">
                      <GitCommit className="h-4 w-4 text-blue-500 shrink-0" />
                      Version snapshot V{item.versionId}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono font-bold uppercase p-1 bg-slate-100 rounded">
                      COMMIT
                    </span>
                  </div>

                  <p className="text-[11px] text-gray-500 font-medium break-words mt-1">{item.description}</p>
                  
                  <div className="mt-3 pt-2 border-t border-gray-50 flex items-center justify-between text-[10px] text-gray-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {item.updatedBy}
                    </span>
                  </div>

                  {activeFocus && (
                    <div className="mt-3.5 pt-2.5 border-t border-blue-100 flex items-center justify-end animate-fade-in">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRestoreVersion(item.versionId);
                          setSelectedVer(null);
                        }}
                        disabled={isReadOnly}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] rounded flex items-center gap-1 transition-transform active:scale-95 disabled:opacity-40 select-none cursor-pointer"
                      >
                        <CornerDownLeft className="h-3 w-3" />
                        Revert to snapshot configuration V{item.versionId}
                      </button>
                    </div>
                  )}
                </button>
              );
            })
          ) : (
            <div className="py-8 text-center text-slate-400 italic text-xs border border-dashed border-slate-200 rounded font-sans">
              Snapshot Ledger Empty. No version changes mapped. Edits to headers or quantities increments versions automatically.
            </div>
          )}
        </div>
      </div>

      <div className="text-[10px] text-gray-400 font-medium leading-relaxed pt-3 border-t border-gray-50 flex gap-1">
        <Info className="h-3.5 w-3.5 shrink-0" />
        <span>Restoring historical configurations appends pre-restoration structures to the version snapshots log seamlessly.</span>
      </div>
    </div>
  );
}
