/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  History, Shield, Layers, FileSpreadsheet, Database, Archive, 
  Menu, X, LogOut, Clock, Eye, SlidersHorizontal, CheckSquare, 
  UserCheck, RefreshCw, FileDown, MapPin, 
  Download, Printer, Plus, Trash2, Save, FileText, CheckCircle2 
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { User, Tender, TenderHeader, TenderItem } from './types';

// Subcomponents
import LoginScreen from './components/LoginScreen';
import DashboardView from './components/DashboardView';
import ExcelSpreadsheet from './components/ExcelSpreadsheet';
import ManufacturerDb from './components/ManufacturerDb';
import BackupManager from './components/BackupManager';
import VersionManager from './components/VersionManager';
import HistoryQuotes from './components/HistoryQuotes';
import TenderHeaderSection from './components/TenderHeaderSection';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'sheet' | 'manufacturers' | 'backups' | 'audit_logs'>('dashboard');
  
  // Data State
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [activeTender, setActiveTender] = useState<Tender | null>(null);
  const [activePartQuery, setActivePartQuery] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [manufacturersData, setManufacturersData] = useState<any[]>([]);
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({
    KWD: 1.0, USD: 0.305, EUR: 0.345, GBP: 0.405, INR: 0.0036, AED: 0.083, SAR: 0.081
  });

  // Feedback notifications
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);

  // Load all tenders and manufacturers from Node Express backend API
  const refreshAllData = async () => {
    setIsLoading(true);
    try {
      const resTenders = await fetch('/api/tenders');
      if (resTenders.ok) {
        const data = await resTenders.json();
        setTenders(data);
        
        // Relink active tender if currently editing
        if (activeTender) {
          const fresh = data.find((t: any) => t.tenderNumber === activeTender.tenderNumber);
          if (fresh) {
            setActiveTender(fresh);
          }
        }
      }

      const resMfg = await fetch('/api/manufacturers');
      if (resMfg.ok) {
        setManufacturersData(await resMfg.json());
      }

      const resRates = await fetch('/api/exchange-rates');
      if (resRates.ok) {
        const data = await resRates.json();
        if (data.rates) {
          setExchangeRates(data.rates);
        }
      }

      if (currentUser?.role === 'Admin' || currentUser?.role === 'Manager') {
        const resLogs = await fetch('/api/audit-logs');
        if (resLogs.ok) {
          setAuditLogs(await resLogs.json());
        }
      }
    } catch (err) {
      console.error('Server offline or network error', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      refreshAllData();
    }
  }, [currentUser]);

  // Security: Auto Logout after 15 minutes of inactivity
  useEffect(() => {
    if (!currentUser) return;
    let timeoutId: NodeJS.Timeout;

    const resetInactivityTimer = () => {
      clearTimeout(timeoutId);
      // 15 mins = 15 * 60 * 1000 = 900000ms
      timeoutId = setTimeout(() => {
        handleLogout('Session timed out automatically due to 15 minutes of user inactivity.');
      }, 15 * 60 * 1000);
    };

    // Tracking triggers
    window.addEventListener('mousemove', resetInactivityTimer);
    window.addEventListener('keydown', resetInactivityTimer);
    window.addEventListener('scroll', resetInactivityTimer);
    resetInactivityTimer();

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('mousemove', resetInactivityTimer);
      window.removeEventListener('keydown', resetInactivityTimer);
      window.removeEventListener('scroll', resetInactivityTimer);
    };
  }, [currentUser]);

  const handleLogout = async (reason = 'Logged out manually') => {
    if (!currentUser) return;
    try {
      await fetch('/api/audit-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUser.username, action: reason }),
      });
    } catch (err) {
      console.error(err);
    }
    setCurrentUser(null);
    setActiveTender(null);
    setActiveTab('dashboard');
  };

  // Create an empty new Tender template state
  const handleInitiateNewTender = () => {
    const defaultNum = `TG-${new Date().getFullYear()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const newTender: Tender = {
      tenderNumber: defaultNum,
      header: {
        tenderNumber: defaultNum,
        tenderDescription: 'New Costing Specification Scope',
        customerName: 'Global EPC Enterprise',
        expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        rfqDate: new Date().toISOString().split('T')[0],
        manufacturerName: 'Siemens',
        currency: 'KWD',
        exchangeRate: 1.0,
        shipping: { type: 'percent', fixedAmount: 0, percentage: 3.5 },
        clearance: { type: 'fixed', fixedAmount: 500, percentage: 0 },
        profitMarginPercent: 15,
        discountPercent: 2,
        notes: 'Commercial terms standard Kuwait validity.',
      },
      items: [
        {
          id: 'item-1',
          slNo: 1,
          partNumber: '3RT20151AB01',
          description: 'Power Contactor 7A AC-3 Phase',
          manufacturer: 'Siemens',
          uom: 'PCS',
          packSize: '1 Box = 10 PCS',
          manufacturerQty: 1,
          requiredQty: 5,
          unitCost: 125.00,
          unitPrice: 12.50,
          currency: 'USD',
          shipping: 4.38,
          clearance: 100,
          landedCost: 229.38,
          marginPercent: 15,
          sellingPrice: 263.79,
          totalValue: 1318.95,
          remarks: 'Sourced from Siemens DE pricelist.',
        }
      ],
      currentVersion: 1,
      versions: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'Draft',
    };

    setActiveTender(newTender);
    setActiveTab('sheet');
  };

  // Edit core tender header or row elements
  const handleUpdateActiveHeader = (newHeader: TenderHeader) => {
    if (!activeTender) return;
    setActiveTender({
      ...activeTender,
      header: newHeader
    });
  };

  const handleUpdateActiveItems = (newItems: TenderItem[]) => {
    if (!activeTender) return;
    setActiveTender({
      ...activeTender,
      items: newItems
    });
  };

  // Save changes to backend server
  const handleSaveTender = async (actionDesc = 'Saved costing modifications') => {
    if (!activeTender) return;
    setIsLoading(true);
    setNotification(null);

    try {
      const res = await fetch('/api/tenders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tender: activeTender,
          username: currentUser?.username,
          actionDescription: actionDesc,
        }),
      });

      if (res.ok) {
        const saved = await res.json();
        setActiveTender(saved);
        setNotification({ type: 'success', text: `Tender V${saved.currentVersion} saved successfully!` });
        refreshAllData();
      } else {
        setNotification({ type: 'error', text: 'Failed to write tender parameters to disk.' });
      }
    } catch (err) {
      setNotification({ type: 'error', text: 'Server connection offline.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Version Snapshot Restoring
  const handleRestoreTenderSnapshot = async (versionId: number) => {
    if (!activeTender) return;
    setIsLoading(true);
    setNotification(null);
    try {
      const res = await fetch(`/api/tenders/${activeTender.tenderNumber}/restore-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          versionId,
          username: currentUser?.username || 'system',
        }),
      });
      if (res.ok) {
        const restored = await res.json();
        setActiveTender(restored);
        setNotification({ type: 'success', text: `Reverted successfully to Version snapshot V${versionId}!` });
        refreshAllData();
      } else {
        setNotification({ type: 'error', text: 'Reversion snapshots logic failed. Check index logs.' });
      }
    } catch (err) {
      setNotification({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateStatus = async (status: 'Draft' | 'Submitted' | 'Won' | 'Lost') => {
    if (!activeTender) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/tenders/${activeTender.tenderNumber}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          username: currentUser?.username || 'system',
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setActiveTender(updated);
        setNotification({ type: 'success', text: `Status upgraded to ${status} successfully!` });
        refreshAllData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTender = async (tenderNum: string) => {
    const confirmDel = window.confirm(`Are you absolutely sure you want to delete Tender ${tenderNum}?`);
    if (!confirmDel) return;

    setIsLoading(true);
    try {
      const res = await fetch(`/api/tenders/${tenderNum}?username=${currentUser?.username}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setNotification({ type: 'success', text: `Tender ${tenderNum} deleted completely.` });
        setActiveTender(null);
        setActiveTab('dashboard');
        refreshAllData();
      } else {
        setNotification({ type: 'error', text: 'Failed to clear tender files.' });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  // High end interactive multi-sheet export to Excel
  const handleExcelExport = () => {
    if (!activeTender) return;
    
    const wb = XLSX.utils.book_new();

    // Sheet 1: Tender Summary Details
    const h = activeTender.header;
    const summaryData = [
      ["TENDER COSTING & PRICE QUOTATION SUMMARY", ""],
      ["", ""],
      ["TENDER METADATA", ""],
      ["Tender Record Number", h.tenderNumber],
      ["Scope Description", h.tenderDescription],
      ["Customer / Client Name", h.customerName],
      ["RFQ Issue Date", h.rfqDate],
      ["Validity Deadline", h.expiryDate],
      ["Sourced Manufacturer", h.manufacturerName],
      ["Active Base Currency", h.currency],
      ["Assisted Exchange Multiplier", h.exchangeRate],
      ["", ""],
      ["GLOBAL MARGINS & OVERHEADS", ""],
      ["Global Profit Margin %", `${h.profitMarginPercent}%`],
      ["Global Customer Discount %", `${h.discountPercent}%`],
      ["Notes & Qualifications", h.notes],
      ["", ""],
      ["COMMERCIAL ASSESSMENTS", ""],
      ["Total Active Components Items Count", activeTender.items.length],
      ["Aggregate Active Sells Value", activeTender.items.reduce((s, i) => s + i.totalValue, 0)],
      ["Status Tracking Marker", activeTender.status]
    ];
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, summaryWs, "Tender Summary");

    // Sheet 2: Costing Sheet with analytical data rows
    const costingRows = activeTender.items.map((item) => ({
      "S.No": item.slNo,
      "Part Number (P/N)": item.partNumber,
      "Description Scope": item.description,
      "Manufacturer": item.manufacturer,
      "UOM": item.uom,
      "Pack Quantity Index": item.packSize,
      "Target Required Pieces": item.requiredQty,
      "Packaging Packs (Mfg Qty)": item.manufacturerQty,
      "Raw mfg unit price": item.unitCost,
      "Currency Sourced": item.currency,
      "Shipping Cost Weight": item.shipping,
      "Clearance Overhead": item.clearance,
      "Calculated Landed unit cost": item.landedCost,
      "Allocated Profit margin %": item.marginPercent,
      "Quoted Unit Selling Cost": item.sellingPrice,
      "Aggregated selling Line Value": item.totalValue,
      "Specific Remarks Section": item.remarks
    }));
    const costingWs = XLSX.utils.json_to_sheet(costingRows);
    XLSX.utils.book_append_sheet(wb, costingWs, "Costing Sheet");

    // Sheet 3: Sourced Volume Per Manufacturer
    const mfgAllocations: Record<string, number> = {};
    activeTender.items.forEach(i => {
      const name = i.manufacturer || 'Others';
      mfgAllocations[name] = (mfgAllocations[name] || 0) + i.totalValue;
    });

    const mfgData = [
      ["MANUFACTURER VOLUME ASSIGNMENTS", ""],
      ["", ""],
      ["Manufacturer Code", "Aggregated Sells Allocation value"]
    ];
    Object.entries(mfgAllocations).forEach(([name, val]) => {
      mfgData.push([name, String(val)]);
    });

    const mfgWs = XLSX.utils.aoa_to_sheet(mfgData);
    XLSX.utils.book_append_sheet(wb, mfgWs, "Price Analysis");

    // Sheet 4: History Version snap markers
    const historyRows = activeTender.versions.map((v) => ({
      "Version Level": `V${v.versionId}`,
      "Timestamp Checkpoint": new Date(v.timestamp).toLocaleString(),
      "Author Account": v.updatedBy,
      "Change logs descriptions": v.description,
      "Items Count": v.items.length
    }));
    const historyWs = XLSX.utils.json_to_sheet(historyRows);
    XLSX.utils.book_append_sheet(wb, historyWs, "Version Snapshot Indices");

    // File writing execution
    XLSX.writeFile(wb, `Quotation_Costing_${activeTender.tenderNumber}.xlsx`);
    
    // Add audit log
    fetch('/api/audit-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: currentUser?.username, action: `Exported Excel sheet for Tender ${activeTender.tenderNumber}` }),
    });
  };

  const handlePrintPdfModal = () => {
    setShowPdfModal(true);
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col antialiased text-slate-800 font-sans" id="tender_system_root">
      
      {!currentUser ? (
        <LoginScreen onLoginSuccess={(u) => setCurrentUser(u)} />
      ) : (
        /* Authenticated workspace panels with Geometric Balance alignment */
        <div className="flex-1 flex flex-col h-screen overflow-hidden select-none">
          
          {/* Top Application Bar */}
          <header className="h-14 bg-slate-900 text-white flex items-center justify-between px-4 border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center font-bold text-lg text-white">T</div>
              <h1 className="font-semibold text-sm tracking-tight text-white">
                TENDERPRO V4.2 <span className="text-slate-400 font-normal ml-2">| Local Enterprise Node</span>
              </h1>
            </div>
            
            {/* Center Info label or indicators */}
            <div className="text-xs text-slate-400 hidden md:block">
              {activeTender ? (
                <span>Active Tender: <strong className="text-blue-400 font-bold font-mono">{activeTender.tenderNumber} (V{activeTender.currentVersion})</strong></span>
              ) : (
                <span>System Console Mode: <strong className="text-slate-200 capitalize font-bold">{activeTab.replace('_', ' ')}</strong></span>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-[10px] text-slate-400 uppercase leading-none capitalize font-bold">{currentUser.role} Session</p>
                <p className="text-xs font-semibold leading-tight text-slate-100 capitalize">{currentUser.username}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-slate-700 border border-slate-600 flex items-center justify-center text-xs font-bold text-slate-200 capitalize select-none">
                {currentUser.username[0]}
              </div>
            </div>
          </header>

          {/* Main workspace under the header */}
          <div className="flex-1 flex overflow-hidden">
            
            {/* Sidebar Navigation */}
            <aside className="w-56 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0">
              <nav className="flex-1 p-3 space-y-1">
                <div className="text-[10px] font-bold text-slate-400 px-3 py-2 uppercase tracking-widest">Main Menu</div>
                
                <button
                  onClick={() => { setActiveTab('dashboard'); setActiveTender(null); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors text-left font-sans cursor-pointer ${
                    activeTab === 'dashboard' && !activeTender
                      ? 'bg-blue-50 text-blue-700 font-medium border border-blue-100 italic'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0" /> Control Room
                </button>

                {activeTender && (
                  <button
                    onClick={() => setActiveTab('sheet')}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors text-left font-sans cursor-pointer ${
                      activeTab === 'sheet'
                        ? 'bg-blue-50 text-blue-700 font-medium border border-blue-100 italic'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-500 shrink-0" /> Active Sheet
                  </button>
                )}

                <button
                  onClick={() => { setActiveTab('manufacturers'); setActiveTender(null); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors text-left font-sans cursor-pointer ${
                    activeTab === 'manufacturers'
                      ? 'bg-blue-50 text-blue-700 font-medium border border-blue-100 italic'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Database className="h-4 w-4 shrink-0" /> Manufacturer DB
                </button>

                <button
                  onClick={() => { setActiveTab('backups'); setActiveTender(null); }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors text-left font-sans cursor-pointer ${
                    activeTab === 'backups'
                      ? 'bg-blue-50 text-blue-700 font-medium border border-blue-100 italic'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Archive className="h-4 w-4 shrink-0" /> Recovery & backups
                </button>

                {(currentUser.role === 'Admin' || currentUser.role === 'Manager') && (
                  <button
                    onClick={() => { setActiveTab('audit_logs'); setActiveTender(null); }}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors text-left font-sans cursor-pointer ${
                      activeTab === 'audit_logs'
                        ? 'bg-blue-50 text-blue-700 font-medium border border-blue-100 italic'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Eye className="h-4 w-4 shrink-0" /> User Audit Log
                  </button>
                )}
              </nav>

              {/* Sidebar bottom panel matching DB status design */}
              <div className="p-4 border-t border-slate-100 space-y-3 shrink-0">
                <div className="p-3 bg-slate-50 border border-slate-150 rounded-lg">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">DB Status</span>
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-mono">SQLite Local DB</p>
                  <p className="text-[11px] text-slate-400 font-mono">Offline Secured Node</p>
                </div>

                <button
                  onClick={() => handleLogout()}
                  id="logout_rail_button"
                  className="w-full py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded text-[11px] font-semibold text-slate-600 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out Session
                </button>
              </div>
            </aside>

            {/* Interactive main workspace display */}
            <main className="flex-1 flex flex-col overflow-hidden bg-[#f8fafc]">
              
              {/* Minimalist Top action header */}
              <header className="bg-white px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0 select-none shadow-xxs">
                <div className="flex items-center gap-2">
                  {activeTender ? (
                    <div className="flex items-center gap-3">
                      <h2 className="text-lg font-bold text-slate-900 font-mono tracking-tighter">{activeTender.tenderNumber}</h2>
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase rounded-sm border border-emerald-200">
                        {activeTender.status} V{activeTender.currentVersion}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold font-sans">
                      <span>Controls Console</span>
                      <span>/</span>
                      <span className="capitalize text-slate-800">{activeTab.replace('_', ' ')}</span>
                    </div>
                  )}
                </div>

                {/* Central Active cost save actions */}
                <div className="flex items-center gap-2.5">
                  {activeTender && activeTab === 'sheet' && (
                    <div className="flex items-center gap-2 animate-fade-in">
                      
                      {/* Status Upgrader */}
                      <select
                        value={activeTender.status}
                        onChange={(e) => handleUpdateStatus(e.target.value as any)}
                        disabled={currentUser.role === 'Viewer'}
                        className="text-xs font-bold uppercase tracking-wider bg-slate-100 border border-slate-200 p-1.5 focus:border-blue-500 rounded outline-none cursor-pointer"
                      >
                        <option value="Draft">Draft</option>
                        <option value="Submitted">Submitted</option>
                        <option value="Won">Won</option>
                        <option value="Lost">Lost</option>
                      </select>

                      {/* Exporters */}
                      <button
                        onClick={handleExcelExport}
                        className="px-3 py-1.5 border border-slate-300 text-xs font-semibold rounded hover:bg-slate-50 bg-white shadow-xs cursor-pointer flex items-center gap-1 text-slate-700 transition"
                        title="Export entire quotation sheets to Microsoft Excel"
                      >
                        <FileDown className="h-4 w-4 text-emerald-600" /> Export to Excel
                      </button>

                      <button
                        onClick={handlePrintPdfModal}
                        className="px-3 py-1.5 border border-slate-300 text-xs font-semibold rounded hover:bg-slate-50 bg-white shadow-xs cursor-pointer flex items-center gap-1 text-slate-700 transition"
                        title="Export Quotation layout to Print/PDF"
                      >
                        <Printer className="h-4 w-4 text-blue-600" /> PDF Preview
                      </button>

                      {/* Snapshot Commit Saver */}
                      <button
                        onClick={() => handleSaveTender('Tender configuration saved by user')}
                        disabled={currentUser.role === 'Viewer'}
                        className="px-3 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded shadow-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1 cursor-pointer transition"
                      >
                        <Save className="h-4 w-4" /> Save Changes
                      </button>

                      {/* Clear Cost sheet */}
                      <button
                        onClick={() => { setActiveTender(null); setActiveTab('dashboard'); }}
                        className="p-1.5 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer text-slate-500"
                        title="Close active costing session"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {/* Direct initiate sheets */}
                  {!activeTender && activeTab === 'dashboard' && (
                    <button
                      onClick={handleInitiateNewTender}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-white shadow-md cursor-pointer font-bold text-xs flex items-center gap-1.5 transition-all"
                    >
                      <Plus className="h-4 w-4" /> Create Tender Sheet
                    </button>
                  )}
                </div>
              </header>

              {/* Notification messages panels */}
            {notification && (
              <div className={`p-4 mx-6 mt-4 rounded-xl text-xs font-semibold flex items-center justify-between border ${
                notification.type === 'success' 
                  ? 'bg-emerald-50 border-emerald-500/20 text-emerald-800' 
                  : 'bg-red-50 border-red-500/20 text-red-800'
              }`} id="notification_banners">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className={`h-4.5 w-4.5 ${notification.type === 'success' ? 'text-emerald-500' : 'text-red-500'}`} />
                  <span>{notification.text}</span>
                </div>
                <button onClick={() => setNotification(null)} className="text-gray-400 hover:text-gray-600 font-bold shrink-0">DISMISS</button>
              </div>
            )}

            {/* Core scrollable canvas */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 select-text text-left">
              
              {!activeTender && activeTab === 'dashboard' && (
                <DashboardView 
                  tenders={tenders}
                  manufacturers={manufacturersData}
                  onSelectTender={async (num) => {
                    // Pull specific tender
                    const target = tenders.find(t => t.tenderNumber === num);
                    if (target) {
                      setActiveTender(target);
                      setActiveTab('sheet');
                    }
                  }}
                  onCreateNewTender={handleInitiateNewTender}
                />
              )}

              {activeTender && activeTab === 'sheet' && (
                /* Advanced Costing spreadsheets setup split into header and sheets grid */
                <div className="space-y-6 select-text animate-fade-in" id="active_costing_sheets_panel">
                  
                  {/* Part 1 Header metadata */}
                  <TenderHeaderSection 
                    header={activeTender.header}
                    onChangeHeader={handleUpdateActiveHeader}
                    isReadOnly={currentUser.role === 'Viewer'}
                    activeExchangeRates={exchangeRates}
                  />

                  {/* Part 2 Grid workspace and Recommendation system sidebar */}
                  <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
                    {/* Big central Excel spreadsheet */}
                    <div className="xl:col-span-3">
                      <ExcelSpreadsheet 
                        header={activeTender.header}
                        items={activeTender.items}
                        onChangeItems={handleUpdateActiveItems}
                        onSelectRowPart={(pNum, rId) => setActivePartQuery(pNum)}
                        currentUser={currentUser}
                        exchangeRates={exchangeRates}
                        manufacturers={manufacturersData.map(m => m.name)}
                      />
                    </div>

                    {/* Right widgets stacking: recommendations & versions snapshots */}
                    <div className="space-y-6">
                      <HistoryQuotes partNumber={activePartQuery} />
                      
                      <VersionManager 
                        tender={activeTender}
                        onRestoreVersion={handleRestoreTenderSnapshot}
                        isReadOnly={currentUser.role === 'Viewer'}
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'manufacturers' && (
                <ManufacturerDb 
                  currentUser={currentUser} 
                  onRefreshStats={refreshAllData}
                />
              )}

              {activeTab === 'backups' && (
                <BackupManager 
                  currentUser={currentUser}
                  onRefreshAllData={refreshAllData}
                />
              )}

              {/* USER AUDIT LOG TAB */}
              {activeTab === 'audit_logs' && (currentUser.role === 'Admin' || currentUser.role === 'Manager') && (
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4 animate-fade-in text-left">
                  <div className="pb-3 border-b border-gray-100">
                    <h2 className="text-base font-bold text-gray-900">User Audit Log Ledger</h2>
                    <p className="text-xs text-gray-400 mt-0.5">Static record history monitoring roles and critical database modifications.</p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-full text-xs">
                      <thead>
                        <tr className="border-b border-gray-100 text-gray-400 font-semibold text-left font-sans">
                          <th className="pb-2 font-semibold">Log Checkpoint ID</th>
                          <th className="pb-2 font-semibold">Timestamp</th>
                          <th className="pb-2 font-semibold">User Role</th>
                          <th className="pb-2 font-semibold text-left">Modified Action details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50 text-gray-600 font-mono">
                        {auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-gray-50/50 transition-colors">
                            <td className="py-3 text-slate-400 font-mono text-[10px]">{log.id}</td>
                            <td className="py-3 text-gray-500">{new Date(log.timestamp).toLocaleString()}</td>
                            <td className="py-3 font-semibold text-blue-600 font-sans capitalize">{log.username}</td>
                            <td className="py-3 text-gray-900 text-left font-sans font-medium">{log.action}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>
          </main>
        </div>
      </div>
      )}

      {/* PDF quotation print preview modal */}
      {showPdfModal && activeTender && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-50 overflow-y-auto p-4 select-text">
          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto text-left" id="print_canvas_pdf_modal">
            
            {/* Modal header bar */}
            <div className="p-4 bg-gray-50 border-b border-gray-150 flex items-center justify-between sticky top-0 z-50">
              <div className="flex items-center gap-1 text-xs font-bold text-gray-700">
                <FileText className="h-4.5 w-4.5 text-blue-600" />
                <span>FORMAL PRICE PROPOSAL PRINTOUT</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded flex items-center gap-1 cursor-pointer transition-transform"
                >
                  <Printer className="h-3.5 w-3.5" /> Send to Printer / Export PDF
                </button>
                <button
                  onClick={() => setShowPdfModal(false)}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold text-xs rounded cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            </div>

            {/* Dynamic Quotation printable template sheet */}
            <div className="p-8 space-y-8 select-text text-left font-sans text-gray-900 media-print-p-0" id="quotation_print_sheet">
              
              {/* Top firm headers */}
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-5">
                <div>
                  <span className="text-[26px] font-black tracking-wider text-slate-900 font-sans uppercase">GLOBAL TRADING COMMERCIAL CO.</span>
                  <div className="text-[11px] text-gray-500 space-y-0.5 mt-1 font-medium font-sans">
                    <div>Head Office Office Block 4B, Industrial Area, Ahmadi, Kuwait</div>
                    <div>Phone: +965 2398 1120 | Contact: operations@globaltrading.com</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-3xl font-black text-blue-600 block tracking-tight uppercase">QUOTATION</span>
                  <span className="text-xs font-bold font-mono text-gray-500 mt-1.5 block">RFQ REF: {activeTender.tenderNumber}</span>
                </div>
              </div>

              {/* metadata columns parameters customer info */}
              <div className="grid grid-cols-2 gap-8 text-xs leading-relaxed">
                <div className="space-y-1">
                  <span className="block text-gray-400 font-bold uppercase tracking-wider text-[10px]">PREPARED FOR CLIENT:</span>
                  <div className="text-sm font-bold text-gray-900 font-sans">{activeTender.header.customerName}</div>
                  <div className="text-gray-600 font-medium">Attention: Bidding & Materials Department</div>
                </div>
                <div className="space-y-1 text-right font-sans">
                  <span className="block text-gray-400 font-bold uppercase tracking-wider text-[10px]">PROPOSAL SPECIFICATIONS:</span>
                  <div className="text-gray-900 font-medium">RFQ Issue Date: <strong className="font-bold">{activeTender.header.rfqDate}</strong></div>
                  <div className="text-gray-900 font-medium">Valid Until: <strong className="font-bold text-rose-700">{activeTender.header.expiryDate}</strong></div>
                  <div className="text-gray-900 font-semibold select-none bg-blue-50/50 p-1 px-2 rounded inline-block">Tender Status: <span className="uppercase text-blue-700 font-extrabold">{activeTender.status}</span></div>
                </div>
              </div>

              {/* Items pricing table */}
              <div className="space-y-2">
                <span className="block text-gray-400 font-bold uppercase tracking-wider text-[10px]">COMPONENTS SCHEDULE & COSTINGS:</span>
                
                <table className="min-w-full text-[11px] text-left border border-gray-150">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold text-left border-b border-gray-200 uppercase tracking-tight">
                      <th className="p-2.5 w-10 text-center">S.No</th>
                      <th className="p-2.5 min-w-[120px]">Part Number</th>
                      <th className="p-2.5">Description Scope</th>
                      <th className="p-2.5 w-16 text-center">UOM</th>
                      <th className="p-2.5 w-20 text-center">Req Qty</th>
                      <th className="p-2.5 w-24 text-right">Unit Selling Price</th>
                      <th className="p-2.5 w-28 text-right pr-3.5">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-150">
                    {activeTender.items.map((item, idx) => {
                      const currencySymbol = activeTender.header.currency === 'KWD' ? 'KD' : (activeTender.header.currency === 'USD' ? '$' : activeTender.header.currency);
                      return (
                        <tr key={item.id} className="hover:bg-gray-50/30">
                          <td className="p-2.5 text-center font-bold text-gray-500 font-mono">{idx + 1}</td>
                          <td className="p-2.5 font-bold font-mono text-slate-900">{item.partNumber}</td>
                          <td className="p-2.5 text-gray-600 font-medium leading-relaxed">{item.description}</td>
                          <td className="p-2.5 text-center font-mono uppercase">{item.uom}</td>
                          <td className="p-2.5 text-center font-bold font-mono">{item.requiredQty}</td>
                          <td className="p-2.5 text-right font-mono font-semibold">{currencySymbol} {item.sellingPrice?.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</td>
                          <td className="p-2.5 text-right font-mono font-bold text-slate-800 pr-3.5">{currencySymbol} {item.totalValue?.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Aggregated sums bottom analysis calculations block */}
              <div className="pt-4 border-t border-gray-100 flex justify-end">
                <div className="w-80 text-xs font-medium text-gray-700 space-y-2 font-sans border border-gray-150 p-4 rounded-xl bg-gray-50/40">
                  <div className="flex items-center justify-between">
                    <span>Active Subtotal</span>
                    <span className="font-mono font-bold text-gray-900">
                      {activeTender.header.currency === 'KWD' ? 'KD' : activeTender.header.currency} {activeTender.items.reduce((s, i) => s + i.totalValue, 0)?.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Corporate Volume Discount ({activeTender.header.discountPercent}%)</span>
                    <span className="font-mono font-semibold text-gray-500">
                      -{activeTender.header.currency === 'KWD' ? 'KD' : activeTender.header.currency} {parseFloat(String(activeTender.items.reduce((s, i) => s + i.totalValue, 0) * (activeTender.header.discountPercent / 100)))?.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                    </span>
                  </div>
                  
                  <div className="pt-2 border-t-2 border-gray-200 flex items-center justify-between text-sm font-black text-slate-950">
                    <span>FINAL PROPOSAL TOTAL</span>
                    <span className="font-mono text-base text-blue-700">
                      {activeTender.header.currency === 'KWD' ? 'KD' : activeTender.header.currency} {parseFloat(String(
                        activeTender.items.reduce((s, i) => s + i.totalValue, 0) * 
                        (1 - activeTender.header.discountPercent / 100)
                      ))?.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Terms and Conditions details and signature blocks */}
              <div className="grid grid-cols-2 gap-8 text-[11px] leading-relaxed pt-6 border-t border-gray-150 text-gray-500">
                <div className="space-y-1 bg-gray-50/50 p-3 rounded-xl">
                  <span className="block font-bold text-gray-800 uppercase text-[9px] tracking-wider mb-1">TERMS & PROPOSAL DISCLOSURES</span>
                  <div>• Deliveries term: CIF / Ahmady depot customs cleared standard.</div>
                  <div>• Warranties: standard 12 months manufacturer warranty against materials.</div>
                  <div>• Validation period: 30 days post RFQ issuance timeline.</div>
                  <div>• Payment: Net 30 days from dispatch of raw items batch.</div>
                </div>
                
                <div className="flex flex-col justify-end text-center space-y-12">
                  <div className="w-56 ml-auto border-b border-gray-400"></div>
                  <div>
                    <span className="block font-bold text-gray-900">Commercial Operations Manager</span>
                    <span className="text-[10px] text-gray-400 block">Global Trading Corp Stamp & Verification Block</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
