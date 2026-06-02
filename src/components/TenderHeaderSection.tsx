/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  Building2, Calendar, FileText, Globe2, Percent, DollarSign, 
  HelpCircle, Settings2, Sparkles, Tag, ChevronDown, ChevronUp 
} from 'lucide-react';
import { TenderHeader, ChargeConfig } from '../types';

interface TenderHeaderSectionProps {
  header: TenderHeader;
  onChangeHeader: (header: TenderHeader) => void;
  isReadOnly: boolean;
  activeExchangeRates: Record<string, number>;
}

export default function TenderHeaderSection({ header, onChangeHeader, isReadOnly, activeExchangeRates }: TenderHeaderSectionProps) {
  
  const handleTextChange = (field: keyof TenderHeader, value: string | number) => {
    let finalVal = value;
    if (typeof header[field] === 'number') {
      finalVal = value === '' ? 0 : parseFloat(String(value));
    }
    onChangeHeader({
      ...header,
      [field]: finalVal
    });
  };

  const handleChargeChange = (
    chargeField: 'shipping' | 'clearance',
    configKey: keyof ChargeConfig,
    value: any
  ) => {
    const prevCharge = header[chargeField] || { type: 'fixed', fixedAmount: 0, percentage: 0 };
    onChangeHeader({
      ...header,
      [chargeField]: {
        ...prevCharge,
        [configKey]: configKey === 'type' ? value : (value === '' ? 0 : parseFloat(value))
      }
    });
  };

  const handleToggleLockRates = () => {
    if (header.isRatesLocked) {
      // Unlock: clear locked snapshots
      onChangeHeader({
        ...header,
        isRatesLocked: false,
        lockedRates: undefined
      });
    } else {
      // Lock: copy master rates snapshot
      onChangeHeader({
        ...header,
        isRatesLocked: true,
        lockedRates: { ...activeExchangeRates }
      });
    }
  };

  const currencies = [
    { code: 'KWD', symbol: 'KD' },
    { code: 'USD', symbol: '$' },
    { code: 'EUR', symbol: '€' },
    { code: 'GBP', symbol: '£' },
    { code: 'INR', symbol: '₹' },
    { code: 'AED', symbol: 'د.إ' },
    { code: 'SAR', symbol: 'SR' }
  ];

  return (
    <div className="bg-white p-5 rounded border border-slate-200 shadow-xs space-y-5 text-left font-sans select-none" id="tender_header_editor">
      {/* Visual Section identifier */}
      <div className="flex items-center justify-between pb-3.5 border-b border-slate-150">
        <div className="flex items-center gap-2">
          <Settings2 className="h-4.5 w-4.5 text-blue-600" />
          <h2 className="text-[13px] font-extrabold uppercase tracking-widest text-slate-800 font-sans">1. Tender Specifications Header</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-slate-500 uppercase">Rate Locks:</span>
          <button
            onClick={handleToggleLockRates}
            className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase transition-all tracking-wider cursor-pointer ${
              header.isRatesLocked 
                ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
            }`}
          >
            {header.isRatesLocked ? '🔒 Rates Locked (Custom Archive)' : '🔓 Active Master Rates (Live)'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tender Number */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tender Number</label>
          <input
            type="text"
            value={header.tenderNumber || ''}
            onChange={(e) => handleTextChange('tenderNumber', e.target.value)}
            disabled={isReadOnly}
            placeholder="e.g. TG/2026/ABB/01"
            className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 outline-none transition-all font-mono"
          />
        </div>

        {/* Customer Name */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Customer / Client Name</label>
          <div className="relative">
            <input
              type="text"
              value={header.customerName || ''}
              onChange={(e) => handleTextChange('customerName', e.target.value)}
              disabled={isReadOnly}
              placeholder="e.g. Kuwait Oil Company"
              className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 outline-none pl-8"
            />
            <Building2 className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          </div>
        </div>

        {/* Tender Expire */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tender Expiry Date</label>
          <div className="relative">
            <input
              type="date"
              value={header.expiryDate || ''}
              onChange={(e) => handleTextChange('expiryDate', e.target.value)}
              disabled={isReadOnly}
              className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 outline-none pl-8 font-mono"
            />
            <Calendar className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          </div>
        </div>

        {/* RFQ Date */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">RFQ Date Issued</label>
          <div className="relative">
            <input
              type="date"
              value={header.rfqDate || ''}
              onChange={(e) => handleTextChange('rfqDate', e.target.value)}
              disabled={isReadOnly}
              className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 outline-none pl-8 font-mono"
            />
            <Calendar className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tender Description */}
        <div className="space-y-1.5 lg:col-span-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tender Scope Description</label>
          <input
            type="text"
            value={header.tenderDescription || ''}
            onChange={(e) => handleTextChange('tenderDescription', e.target.value)}
            disabled={isReadOnly}
            placeholder="Provide brief details on components scopes..."
            className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 outline-none"
          />
        </div>

        {/* Currency select */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tender Base Currency</label>
          <div className="relative">
            <select
              value={header.currency || 'KWD'}
              onChange={(e) => handleTextChange('currency', e.target.value)}
              disabled={isReadOnly}
              className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 pl-8 cursor-pointer font-mono"
            >
              {currencies.map(c => <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>)}
            </select>
            <Globe2 className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          </div>
        </div>

        {/* Exchange Rate */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Exchange rate to base KWD</label>
          <div className="relative">
            <input
              type="number"
              step="0.0001"
              value={header.exchangeRate ?? 1}
              onChange={(e) => handleTextChange('exchangeRate', e.target.value)}
              disabled={isReadOnly}
              className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 pl-8 font-mono"
            />
            <DollarSign className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          </div>
        </div>
      </div>

      {/* CHARGES AREA: shipping, clearance */}
      <div className="bg-slate-50 border border-slate-250 rounded p-4 space-y-4">
        <h3 className="text-[11px] font-extrabold text-slate-700 uppercase tracking-widest">Dynamic Costing Adjustments (Header level)</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
          
          {/* Shipping charge */}
          <div className="space-y-1.5 p-3.5 bg-white border border-slate-200 rounded space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700">Shipping Charges</span>
              <select
                value={header.shipping?.type || 'fixed'}
                onChange={(e) => handleChargeChange('shipping', 'type', e.target.value)}
                disabled={isReadOnly}
                className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded cursor-pointer"
              >
                <option value="fixed">Fixed</option>
                <option value="percent">Percent %</option>
                <option value="both">Both</option>
              </select>
            </div>
            
            {(header.shipping?.type === 'fixed' || header.shipping?.type === 'both') && (
              <input
                type="number"
                value={header.shipping?.fixedAmount ?? ''}
                onChange={(e) => handleChargeChange('shipping', 'fixedAmount', e.target.value)}
                disabled={isReadOnly}
                placeholder="Fixed Cost (KWD)"
                className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-1.5 focus:bg-white font-mono"
              />
            )}
            
            {(header.shipping?.type === 'percent' || header.shipping?.type === 'both') && (
              <input
                type="number"
                value={header.shipping?.percentage ?? ''}
                onChange={(e) => handleChargeChange('shipping', 'percentage', e.target.value)}
                disabled={isReadOnly}
                placeholder="Percentage %"
                className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-1.5 focus:bg-white font-mono"
              />
            )}
          </div>

          {/* Clearance Charge */}
          <div className="space-y-1.5 p-3.5 bg-white border border-slate-200 rounded space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700">Clearance Charges</span>
              <select
                value={header.clearance?.type || 'fixed'}
                onChange={(e) => handleChargeChange('clearance', 'type', e.target.value)}
                disabled={isReadOnly}
                className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded cursor-pointer"
              >
                <option value="fixed">Fixed</option>
                <option value="percent">Percent %</option>
                <option value="both">Both</option>
              </select>
            </div>
            
            {(header.clearance?.type === 'fixed' || header.clearance?.type === 'both') && (
              <input
                type="number"
                value={header.clearance?.fixedAmount ?? ''}
                onChange={(e) => handleChargeChange('clearance', 'fixedAmount', e.target.value)}
                disabled={isReadOnly}
                placeholder="Fixed Cost (KWD)"
                className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-1.5 focus:bg-white font-mono"
              />
            )}
            
            {(header.clearance?.type === 'percent' || header.clearance?.type === 'both') && (
              <input
                type="number"
                value={header.clearance?.percentage ?? ''}
                onChange={(e) => handleChargeChange('clearance', 'percentage', e.target.value)}
                disabled={isReadOnly}
                placeholder="Percentage %"
                className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-1.5 focus:bg-white font-mono"
              />
            )}
          </div>
        </div>
      </div>

      {/* Global percentages parameters */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-3 gap-4">
        {/* Profit Margin % */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            Global Profit Margin %
            <Percent className="h-3 w-3 text-blue-500" />
          </label>
          <input
            type="number"
            value={header.profitMarginPercent ?? ''}
            onChange={(e) => handleTextChange('profitMarginPercent', e.target.value)}
            disabled={isReadOnly}
            placeholder="e.g. 15"
            className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 font-mono"
          />
        </div>

        {/* Global Discount % */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
            Global Discount %
            <Tag className="h-3 w-3 text-blue-500" />
          </label>
          <input
            type="number"
            value={header.discountPercent ?? ''}
            onChange={(e) => handleTextChange('discountPercent', e.target.value)}
            disabled={isReadOnly}
            placeholder="e.g. 5"
            className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5 font-mono"
          />
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Remarks / Notes</label>
          <input
            type="text"
            value={header.notes || ''}
            onChange={(e) => handleTextChange('notes', e.target.value)}
            disabled={isReadOnly}
            placeholder="Commercial exceptions, validation remarks..."
            className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded p-2.5"
          />
        </div>
      </div>
    </div>
  );
}
