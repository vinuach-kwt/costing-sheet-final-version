/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  History, Sparkles, Award, ArrowUpRight, ArrowDownRight, 
  HelpCircle, TrendingUp, Info, ListTodo, ShieldAlert
} from 'lucide-react';
import { HistoricalPriceResult } from '../types';

interface HistoryQuotesProps {
  partNumber: string;
}

export default function HistoryQuotes({ partNumber }: HistoryQuotesProps) {
  const [history, setHistory] = useState<HistoricalPriceResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [metrics, setMetrics] = useState({
    min: 0,
    max: 0,
    avg: 0,
    last: 0,
    win: 0,
    recSp: 0,
  });

  const fetchHistory = async () => {
    if (!partNumber) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/search/history?partNumber=${encodeURIComponent(partNumber)}`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data);

        if (data.length > 0) {
          const prices = data.map((d: any) => d.sellingPrice).filter(Boolean);
          const min = Math.min(...prices);
          const max = Math.max(...prices);
          const avg = Math.round(prices.reduce((s: number, p: number) => s + p, 0) / prices.length);
          const last = data[0].sellingPrice || 0;
          
          // Find winning quotations (status === 'Won')
          const winPoints = data.filter((d: any) => d.status === 'Won').map((d: any) => d.sellingPrice);
          const win = winPoints.length > 0 ? winPoints[0] : 0; // standard last winning rate

          // Smart Recommendation Logic:
          // Weighted average based on outcome success. If there is a win, suggest a rate near the winning/last rate.
          let recSp = avg;
          if (win > 0) {
            recSp = Math.round((win * 0.7) + (avg * 0.3));
          } else {
            recSp = Math.round(avg * 0.95); // default down-beating price suggestion to raise initial bid win values
          }

          setMetrics({ min, max, avg, last, win, recSp });
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [partNumber]);

  if (!partNumber) {
    return (
      <div className="bg-white p-5 rounded border border-slate-200 shadow-xs h-full flex flex-col justify-center text-center text-gray-400 select-none font-sans animate-fade-in" id="history_sidebar_empty">
        <History className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Historical Price Intelligence</h4>
        <p className="text-[11px] text-slate-500 mt-1 max-w-[210px] mx-auto leading-relaxed">
          Hover or select any Part Number row cell in the spreadsheet to instantly fetch predictive bidding logs.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white p-5 rounded border border-slate-250 shadow-xs text-left h-full flex flex-col justify-between font-sans select-none animate-fade-in" id="history_sidebar_active">
      <div className="space-y-4">
        {/* Title */}
        <div className="flex items-center gap-1.5 pb-2.5 border-b border-slate-100">
          <Sparkles className="h-4 w-4 text-blue-600 animate-pulse" />
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-800">Smart Bidding Guidance</h2>
        </div>

        {/* Selected Part */}
        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-0.5">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 font-sans">Active Query Component</div>
          <div className="text-xs font-bold text-slate-900 font-mono truncate">{partNumber}</div>
        </div>

        {/* Intelligence stats matrices */}
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400 font-medium">Analyzing historical quotations...</div>
        ) : history.length > 0 ? (
          <div className="space-y-4">
            
            {/* Suggestion Recommendation Banner */}
            <div className="p-3 bg-blue-50/50 border border-blue-150 rounded space-y-1.5 shadow-xs">
              <span className="text-[9px] uppercase font-bold tracking-wider text-blue-700 block">Recommended Bid Price</span>
              <div className="text-2xl font-black text-blue-950 font-sans tracking-tight block">
                {metrics.recSp ? `$${metrics.recSp?.toLocaleString()}` : '—'}
              </div>
              <div className="text-[10px] text-blue-800 font-medium leading-normal flex items-start gap-1">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>Weighted balance computed from both average cost and previous wins for the component.</span>
              </div>
            </div>

            {/* Range matrix */}
            <div className="grid grid-cols-2 gap-2 text-xs font-medium text-gray-600">
              <div className="p-2 bg-gray-50/70 border border-gray-100 rounded-lg">
                <span className="text-[9px] uppercase font-bold text-gray-400 block">Lowest Selling</span>
                <span className="text-xs font-bold text-gray-900 font-mono">${metrics.min}</span>
              </div>
              <div className="p-2 bg-gray-50/70 border border-gray-100 rounded-lg">
                <span className="text-[9px] uppercase font-bold text-gray-400 block">Highest Selling</span>
                <span className="text-xs font-bold text-gray-900 font-mono">${metrics.max}</span>
              </div>
              <div className="p-2 bg-gray-50/70 border border-gray-100 rounded-lg">
                <span className="text-[9px] uppercase font-bold text-gray-400 block">Average Selling</span>
                <span className="text-xs font-bold text-gray-900 font-mono">${metrics.avg}</span>
              </div>
              <div className="p-2 bg-gray-50/70 border border-gray-100 rounded-lg">
                <span className="text-[9px] uppercase font-bold text-gray-400 block">Last Winning price</span>
                <span className="text-xs font-bold text-emerald-700 font-mono">
                  {metrics.win ? `$${metrics.win}` : 'NONE'}
                </span>
              </div>
            </div>

            {/* Visual list rows */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Last 5 Quotations history</span>
              <div className="space-y-1.5 overflow-y-auto max-h-40">
                {history.map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-gray-50/50 hover:bg-gray-100/30 text-[11px] border border-gray-50">
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-900 truncate max-w-[120px]">{row.customerName}</div>
                      <div className="text-[9px] text-gray-400 font-mono">{new Date(row.date).toLocaleDateString()}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-blue-700 font-mono">${row.sellingPrice}</div>
                      <span className={`text-[8px] font-bold uppercase rounded-sm px-1 ${
                        row.status === 'Won' ? 'bg-emerald-50 text-emerald-700' :
                        row.status === 'Lost' ? 'bg-rose-50 text-rose-700' :
                        'bg-slate-100 text-slate-500'
                      }`}>
                        {row.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            
          </div>
        ) : (
          <div className="h-44 flex flex-col items-center justify-center p-6 text-center border border-dashed border-gray-200 rounded-xl text-gray-400 text-xs italic font-serif">
            <TrendingUp className="h-6 w-6 text-gray-300 mb-1.5" />
            <span>First time quoting this part. No historical bidding registers.</span>
          </div>
        )}
      </div>

      <div className="text-[10px] text-slate-400 font-medium pt-3.5 border-t border-gray-50 select-none leading-relaxed flex items-start gap-1">
        <Info className="h-3.5 w-3.5 shrink-0" />
        <span>Bidding metrics compile both raw and currency-locked values chronologically.</span>
      </div>
    </div>
  );
}
