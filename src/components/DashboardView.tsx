/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, DollarSign, Award, Clock, FileSpreadsheet, AlertTriangle, 
  CheckCircle2, ArrowRightLeft, ShieldAlert, LibraryBig, Milestone
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area 
} from 'recharts';
import { Tender, DashboardStats } from '../types';

interface DashboardViewProps {
  tenders: Tender[];
  manufacturers: any[];
  onSelectTender: (tenderNumber: string) => void;
  onCreateNewTender: () => void;
}

export default function DashboardView({ tenders, manufacturers, onSelectTender, onCreateNewTender }: DashboardViewProps) {
  const [stats, setStats] = useState<DashboardStats>({
    activeTenders: 0,
    expiringTenders: 0,
    submittedQuotations: 0,
    totalQuotedValue: 0,
    winRatio: 0,
    topManufacturers: [],
    mostUsedParts: [],
  });

  useEffect(() => {
    // Proportional stats calculation
    const active = tenders.filter(t => t.status === 'Draft' || t.status === 'Submitted').length;
    
    // Expiring within 14 days
    const now = new Date();
    const expiring = tenders.filter(t => {
      if (!t.header.expiryDate) return false;
      const expiry = new Date(t.header.expiryDate);
      const diffTime = expiry.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays >= 0 && diffDays <= 14 && (t.status === 'Draft' || t.status === 'Submitted');
    }).length;

    const submitted = tenders.filter(t => t.status === 'Submitted').length;
    const wonCount = tenders.filter(t => t.status === 'Won').length;
    const lostCount = tenders.filter(t => t.status === 'Lost').length;
    
    // Win Ratio = Won / (Won + Lost)
    const winRatio = (wonCount + lostCount) > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 100) : 0;

    // Total Quoted Value across Submitted and Won
    let totalValue = 0;
    tenders.forEach(t => {
      if (t.status === 'Submitted' || t.status === 'Won') {
        const subtotal = t.items.reduce((sum, item) => sum + (Number(item.totalValue) || 0), 0);
        // Normalize to base by treating rates (simple direct conversion)
        totalValue += subtotal * (t.header.exchangeRate || 1);
      }
    });

    // Top Manufacturers by pricing values
    const mfgMap: Record<string, number> = {};
    tenders.forEach(t => {
      t.items.forEach(item => {
        const mfg = (item.manufacturer || 'Others').trim().toUpperCase();
        const value = (Number(item.totalValue) || 0) * (t.header.exchangeRate || 1);
        mfgMap[mfg] = (mfgMap[mfg] || 0) + value;
      });
    });

    const topManufacturers = Object.entries(mfgMap)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    // Most used custom parts
    const partMap: Record<string, { count: number; desc: string }> = {};
    tenders.forEach(t => {
      t.items.forEach(item => {
        const pNum = (item.partNumber || '').trim();
        if (pNum) {
          if (!partMap[pNum]) {
            partMap[pNum] = { count: 0, desc: item.description };
          }
          partMap[pNum].count += 1;
        }
      });
    });

    const mostUsedParts = Object.entries(partMap)
      .map(([partNumber, data]) => ({
        partNumber,
        count: data.count,
        description: data.desc,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    setStats({
      activeTenders: active,
      expiringTenders: expiring,
      submittedQuotations: submitted,
      totalQuotedValue: Math.round(totalValue),
      winRatio,
      topManufacturers,
      mostUsedParts,
    });
  }, [tenders]);

  // Color constants for charts
  const THEME_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#a855f7'];

  // Status breakdown for visual stats
  const statusCounts = tenders.reduce(
    (acc, t) => {
      acc[t.status] = (acc[t.status] || 0) + 1;
      return acc;
    },
    { Draft: 0, Submitted: 0, Won: 0, Lost: 0 } as Record<string, number>
  );

  const pieChartData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-6 font-sans select-none" id="dashboard_view">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-sans">Costing Control Room</h1>
          <p className="text-sm text-slate-500 mt-1">Real-time commercial bidding analytics and folder metrics.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onCreateNewTender}
            id="createNewTenderDash"
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-md cursor-pointer transition-all active:scale-[0.98]"
          >
            Create Costing Sheet
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* KPI 1 */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="space-y-1.5 font-sans">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Active Tenders</span>
            <span className="text-3xl font-extrabold text-slate-900 font-mono leading-none block">
              {stats.activeTenders}
            </span>
          </div>
          <div className="h-11 w-11 rounded bg-blue-50 flex items-center justify-center text-blue-600 shrink-0 border border-blue-100">
            <FileSpreadsheet className="h-5.5 w-5.5" />
          </div>
        </div>

        {/* KPI 2 */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="space-y-1.5 font-sans">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Closing Tenders</span>
            <span className="text-3xl font-extrabold text-slate-900 font-mono leading-none block">
              {stats.expiringTenders}
            </span>
          </div>
          <div className={`h-11 w-11 rounded flex items-center justify-center shrink-0 border ${stats.expiringTenders > 0 ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-slate-50 text-slate-400 border-slate-100'}`}>
            <Clock className="h-5.5 w-5.5" />
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="space-y-1.5 font-sans">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block font-sans">Completed Submissions</span>
            <span className="text-3xl font-extrabold text-slate-900 font-mono leading-none block">
              {stats.submittedQuotations}
            </span>
          </div>
          <div className="h-11 w-11 rounded bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0 border border-emerald-100">
            <CheckCircle2 className="h-5.5 w-5.5" />
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="space-y-1.5 font-sans">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block font-sans">Quote Win Ratio</span>
            <span className="text-3xl font-extrabold text-slate-900 font-mono leading-none block">
              {stats.winRatio}%
            </span>
          </div>
          <div className="h-11 w-11 rounded bg-purple-50 flex items-center justify-center text-purple-600 shrink-0 border border-purple-100">
            <Award className="h-5.5 w-5.5" />
          </div>
        </div>
      </div>

      {/* Primary Analytics Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Manufacturer Cost distribution Bar Chart */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs col-span-2 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Manufacturer Cost Sourcing volume</h2>
            <p className="text-xs text-slate-400 mt-0.5">Aggregated material bid values per manufacturer normalized to base exchange values.</p>
          </div>
          <div className="h-68">
            {stats.topManufacturers.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.topManufacturers} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="name" fontSize={11} stroke="#9ca3af" tickLine={false} />
                  <YAxis fontSize={11} stroke="#9ca3af" tickLine={false} />
                  <Tooltip 
                    formatter={(val) => [`$${Number(val).toLocaleString()}`, 'Sourced Cost']} 
                    contentStyle={{ borderRadius: '4px', borderColor: '#e2e8f0' }}
                  />
                  <Bar dataKey="value" fill="#2563eb" radius={[2, 2, 0, 0]} maxBarSize={45}>
                    {stats.topManufacturers.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={THEME_COLORS[index % THEME_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-gray-400 border border-dashed border-gray-200 rounded p-6">
                <ShieldAlert className="h-8 w-8 text-gray-300 mb-2" />
                <p className="text-xs font-semibold">Sourcing Slices Empty</p>
                <p className="text-[11px] text-gray-400 max-w-xs mt-1">Sourced values will load visually as soon as you record items to tenders.</p>
              </div>
            )}
          </div>
        </div>

        {/* Status Slices Pie */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Status Distribution</h2>
            <p className="text-xs text-gray-400 mt-0.5">Tender pipeline segments volume count.</p>
          </div>
          <div className="h-56 relative flex items-center justify-center">
            {tenders.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {pieChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={THEME_COLORS[index % THEME_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '4px', borderColor: '#e2e8f0' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full flex items-center justify-center text-xs text-gray-400">
                No active pipeline segments
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs text-left">
            {pieChartData.map((d, index) => (
              <div key={d.name} className="flex items-center gap-1.5 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: THEME_COLORS[index % THEME_COLORS.length] }}></span>
                <span className="font-medium text-slate-700 capitalize">{d.name}</span>
                <span className="text-slate-400 font-mono ml-auto">({d.value})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lower Metrics rows */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Expiring / Active Tenders List table */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs space-y-4 text-left">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Closing & Active Quotations</h2>
              <p className="text-xs text-slate-400 mt-0.5">Expiring or drafted tenders requiring active follow up.</p>
            </div>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100 rounded uppercase tracking-wider font-sans">
              Follow-Up
            </span>
          </div>

          <div className="overflow-x-auto">
            {tenders.length > 0 ? (
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-150 text-slate-400 font-semibold text-left">
                    <th className="pb-2.5 font-semibold">Tender No</th>
                    <th className="pb-2.5 font-semibold">Customer</th>
                    <th className="pb-2.5 font-semibold">Expiry Date</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 whitespace-nowrap">
                  {tenders.slice(0, 5).map((t) => (
                    <tr key={t.tenderNumber} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 font-bold font-mono text-blue-600">{t.tenderNumber}</td>
                      <td className="py-3 text-slate-600 max-w-[120px] truncate">{t.header.customerName || '—'}</td>
                      <td className="py-3 text-slate-500 font-mono">{t.header.expiryDate || 'N/A'}</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded border ${
                          t.status === 'Won' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                          t.status === 'Lost' ? 'bg-rose-50 text-rose-700 border-rose-100' :
                          t.status === 'Submitted' ? 'bg-blue-50 text-blue-700 border-blue-100' :
                          'bg-amber-50 text-amber-700 border-amber-100'
                        }`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => onSelectTender(t.tenderNumber)}
                          className="font-semibold text-blue-600 hover:text-blue-800 cursor-pointer text-xs"
                        >
                          Open &gt;
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-gray-400 text-center py-6 text-xs italic">No quotations registered. Set up your first costing sheet.</p>
            )}
          </div>
        </div>

        {/* Top Used Parts statistics list */}
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs space-y-4 text-left">
          <div>
            <h2 className="text-base font-bold text-slate-900">Highest Frequency Components</h2>
            <p className="text-xs text-slate-400 mt-0.5">Most recurrent components across costing iterations.</p>
          </div>

          <div className="space-y-3">
            {stats.mostUsedParts.length > 0 ? (
              stats.mostUsedParts.map((item, idx) => (
                <div key={item.partNumber} className="flex items-center gap-3.5 p-3 rounded bg-slate-50 border border-slate-150">
                  <span className="flex-shrink-0 h-7 w-7 rounded bg-blue-50 text-blue-700 text-xs font-bold font-mono flex items-center justify-center border border-blue-100">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate font-mono">{item.partNumber}</p>
                    <p className="text-[11px] text-slate-500 truncate">{item.description || 'No description recorded'}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="block text-xs font-bold text-slate-900">{item.count} times</span>
                    <span className="text-[10px] text-slate-400 font-medium">Used</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-slate-200 rounded text-slate-400 font-mono text-xs">
                <LibraryBig className="h-8 w-8 text-slate-300 mb-2" />
                <span>Components ledger empty.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
