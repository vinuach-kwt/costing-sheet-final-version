/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Plus, Trash2, Undo2, Redo2, Copy, Filter, SortAsc, Search, 
  Paintbrush, MessageSquare, AlertCircle, HelpCircle, Check, 
  Sparkles, Layers, ListFilter, SlidersHorizontal, ArrowDown, ChevronRight
} from 'lucide-react';
import { TenderItem, TenderHeader, PartPrice, User } from '../types';
import { calculateUomMetrics, parsePackSize } from '../utils/mathUtils';

interface ExcelSpreadsheetProps {
  header: TenderHeader;
  items: TenderItem[];
  onChangeItems: (items: TenderItem[]) => void;
  onSelectRowPart: (partNumber: string, rowId: string) => void;
  currentUser: User;
  exchangeRates: Record<string, number>;
  manufacturers: string[];
}

export default function ExcelSpreadsheet({ 
  header, 
  items, 
  onChangeItems, 
  onSelectRowPart, 
  currentUser,
  exchangeRates,
  manufacturers
}: ExcelSpreadsheetProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [mfgFilter, setMfgFilter] = useState('ALL');
  const [sortField, setSortField] = useState<keyof TenderItem>('slNo');
  const [sortAsc, setSortAsc] = useState(true);

  // Undo/Redo History stacks
  const [undoStack, setUndoStack] = useState<TenderItem[][]>([]);
  const [redoStack, setRedoStack] = useState<TenderItem[][]>([]);

  // Suggestions state
  const [activeSearchIndex, setActiveSearchIndex] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<PartPrice[]>([]);
  const suggestionRef = useRef<HTMLDivElement>(null);

  // Color tools / formatting state
  const [activeColorTarget, setActiveColorTarget] = useState<{ rowId: string; col: string } | null>(null);
  const [activeCommentTarget, setActiveCommentTarget] = useState<{ rowId: string; col: string } | null>(null);
  const [commentText, setCommentText] = useState('');

  // Bulk adjustments overrides
  const [bulkMarginOverride, setBulkMarginOverride] = useState('');
  const [bulkShippingOverride, setBulkShippingOverride] = useState('');
  const [bulkClearanceOverride, setBulkClearanceOverride] = useState('');

  // Freezing left columns flag
  const [freezeColumns, setFreezeColumns] = useState(true);

  const isReadOnly = currentUser?.role === 'Viewer';

  // Save current snapshots to undo history before making edits
  const pushStateToHistory = (newItems: TenderItem[]) => {
    setUndoStack((prev) => [...prev, items]);
    setRedoStack([]); // clear redo stack on new action
    onChangeItems(newItems);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
    setRedoStack((prev) => [...prev, items]);
    onChangeItems(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
    setUndoStack((prev) => [...prev, items]);
    onChangeItems(next);
  };

  // Close comments overlays
  useEffect(() => {
    const clickOutside = (e: MouseEvent) => {
      if (suggestionRef.current && !suggestionRef.current.contains(e.target as Node)) {
        setSuggestions([]);
        setActiveSearchIndex(null);
      }
    };
    document.addEventListener('mousedown', clickOutside);
    return () => document.removeEventListener('mousedown', clickOutside);
  }, []);

  // Sync index IDs on recalculations
  const runFormulasAndRecalculate = (updatedList: TenderItem[]): TenderItem[] => {
    // Collect exchange rates (use locked snap or active master)
    const activeRates = header.isRatesLocked && header.lockedRates 
      ? header.lockedRates 
      : (exchangeRates || { KWD: 1.0, USD: 0.305, EUR: 0.345, GBP: 0.405, INR: 0.0036, AED: 0.083, SAR: 0.081 });

    const getRate = (cur: string) => {
      const c = String(cur || 'KWD').toUpperCase().trim();
      return activeRates[c] ?? activeRates['USD'] ?? 1.0;
    };

    return updatedList.map((item, idx) => {
      const slNo = idx + 1;
      const { size: capacity } = parsePackSize(item.packSize || '1');
      const packCapacity = capacity > 0 ? capacity : 1;

      const requiredQtyVal = parseFloat(String(item.requiredQty)) || 0;
      const exWorksVal = parseFloat(String(item.unitCost)) || 0; // Ex-Works Price (FC) / unitCost

      // 1. Calculate Exchange Rate
      const defaultRate = getRate(item.currency);
      const rowRate = item.exchangeRate !== undefined && item.exchangeRate !== null && !isNaN(parseFloat(String(item.exchangeRate)))
        ? parseFloat(String(item.exchangeRate))
        : defaultRate;

      // 2. Manufacturer Quantity Auto Calculation: Round up ceiling
      const packsRequired = Math.ceil(requiredQtyVal / packCapacity);

      // 3. Unit Cost (FC) = Ex-Works Price ÷ Pack Size
      const unitCostVal = exWorksVal / packCapacity;

      // Unit Cost in KWD (ex-works unit price converted to KWD)
      const unitCostKwd = unitCostVal * rowRate;

      // Shipping & Clearance percentages
      const shippingPct = item.shippingPercent !== undefined && item.shippingPercent !== null
        ? parseFloat(String(item.shippingPercent))
        : (header.shipping?.percentage || 0);

      const clearancePct = item.clearancePercent !== undefined && item.clearancePercent !== null
        ? parseFloat(String(item.clearancePercent))
        : (header.clearance?.percentage || 0);

      const marginPct = item.marginPercent !== undefined && item.marginPercent !== null
        ? parseFloat(String(item.marginPercent))
        : (header.profitMarginPercent ?? 15);

      // Shipping in KWD = Unit Cost KWD * Shipping %
      const shippingKwd = unitCostKwd * (shippingPct / 100);
      // Clearance in KWD = Unit Cost KWD * Clearance %
      const clearanceKwd = unitCostKwd * (clearancePct / 100);

      // 4. Unit Landed Cost (KWD) = (Unit Cost × Exchange Rate) + Shipping + Clearance
      const unitLandedCostKwd = unitCostKwd + shippingKwd + clearanceKwd;

      // Total Landed Cost (KWD) = Tender Quantity × Unit Landed Cost
      const totalLandedCostKwd = requiredQtyVal * unitLandedCostKwd;

      // 5. Unit Selling Price (KWD) = Unit Landed Cost + Margin %
      const unitSellingPriceKwd = unitLandedCostKwd * (1 + marginPct / 100);

      // Total Selling Price = Tender Quantity × Unit Selling Price
      const totalSellingPriceKwd = requiredQtyVal * unitSellingPriceKwd;

      return {
        ...item,
        slNo,
        exchangeRate: rowRate,
        manufacturerQty: packsRequired,
        unitPrice: unitCostVal, // Unit Cost (FC)
        shippingPercent: shippingPct,
        clearancePercent: clearancePct,
        shipping: shippingKwd,
        clearance: clearanceKwd,
        unitLandedCost: unitLandedCostKwd,
        totalLandedCost: totalLandedCostKwd,
        landedCost: unitLandedCostKwd, // backward compatible
        marginPercent: marginPct,
        unitSellingPrice: unitSellingPriceKwd,
        totalSellingPrice: totalSellingPriceKwd,
        sellingPrice: unitSellingPriceKwd, // backward compatible
        totalValue: totalSellingPriceKwd, // backward compatible
      };
    });
  };

  // Triggers recalculations whenever the headers variables skew
  useEffect(() => {
    if (items.length > 0) {
      const recalculated = runFormulasAndRecalculate(items);
      // checks to avoid infinite re-renders
      if (JSON.stringify(recalculated) !== JSON.stringify(items)) {
        onChangeItems(recalculated);
      }
    }
  }, [header]);

  const handleCellChange = (id: string, field: keyof TenderItem, value: any) => {
    if (isReadOnly) return;
    const originalList = [...items];
    const updated = originalList.map((item) => {
      if (item.id === id) {
        let updatedItem = { ...item, [field]: value };

        // Ensure numbers are numeric representing types
        if (['unitCost', 'exchangeRate', 'requiredQty', 'shippingPercent', 'clearancePercent', 'marginPercent'].includes(field as string)) {
          (updatedItem as any)[field] = value === '' ? 0 : parseFloat(String(value));
        }
        
        // Handle reciprocating pack price <-> unit price and details
        const { size: capacity } = parsePackSize(updatedItem.packSize || '1');
        const packCapacity = capacity > 0 ? capacity : 1;

        if (field === 'unitCost') {
          // Changed Ex-Works Price -> compute Unit Cost
          const numericCost = parseFloat(String(value)) || 0;
          updatedItem.unitPrice = numericCost / packCapacity;
        } else if (field === 'packSize') {
          // Changed Pack Size -> compute Unit Cost based on Ex-Works Price
          const numericCost = parseFloat(String(updatedItem.unitCost)) || 0;
          updatedItem.unitPrice = numericCost / packCapacity;
        } else if (field === 'currency') {
          // Changed Currency -> auto set Exchange Rate
          const uCur = String(value).toUpperCase().trim();
          if (uCur === 'KWD') {
            updatedItem.exchangeRate = 1.0;
          } else {
            const activeRates = header.isRatesLocked && header.lockedRates 
              ? header.lockedRates 
              : (exchangeRates || {});
            updatedItem.exchangeRate = activeRates[uCur] ?? activeRates['USD'] ?? 1.0;
          }
        }

        return updatedItem;
      }
      return item;
    });

    const recalculated = runFormulasAndRecalculate(updated);
    pushStateToHistory(recalculated);
  };

  // Add empty row
  const handleAddRow = () => {
    if (isReadOnly) return;
    const newRow: TenderItem = {
      id: String(Date.now() + Math.random()),
      slNo: items.length + 1,
      partNumber: '',
      description: '',
      manufacturer: header.manufacturerName || 'Siemens',
      uom: 'PCS',
      packSize: '1',
      manufacturerQty: 1,
      requiredQty: 1,
      unitCost: 0,
      unitPrice: 0,
      currency: header.currency || 'USD',
      shipping: 0,
      clearance: 0,
      landedCost: 0,
      marginPercent: header.profitMarginPercent ?? 15,
      discountPercent: 0,
      sellingPrice: 0,
      totalValue: 0,
      remarks: '',
      exchangeRate: 1.0,
      shippingPercent: header.shipping?.percentage || 0,
      clearancePercent: header.clearance?.percentage || 0,
    };
    const recalculated = runFormulasAndRecalculate([...items, newRow]);
    pushStateToHistory(recalculated);
  };

  // Insert row below selected row index
  const handleInsertRow = (idx: number) => {
    if (isReadOnly) return;
    const newRow: TenderItem = {
      id: String(Date.now() + Math.random()),
      slNo: idx + 2,
      partNumber: '',
      description: '',
      manufacturer: header.manufacturerName || 'Siemens',
      uom: 'PCS',
      packSize: '1',
      manufacturerQty: 1,
      requiredQty: 1,
      unitCost: 0,
      unitPrice: 0,
      currency: header.currency || 'USD',
      shipping: 0,
      clearance: 0,
      landedCost: 0,
      marginPercent: header.profitMarginPercent ?? 15,
      discountPercent: 0,
      sellingPrice: 0,
      totalValue: 0,
      remarks: '',
      exchangeRate: 1.0,
      shippingPercent: header.shipping?.percentage || 0,
      clearancePercent: header.clearance?.percentage || 0,
    };
    const copy = [...items];
    copy.splice(idx + 1, 0, newRow);
    const recalculated = runFormulasAndRecalculate(copy);
    pushStateToHistory(recalculated);
  };

  // Duplicate entire row line
  const handleDuplicateRow = (idx: number) => {
    if (isReadOnly) return;
    const rowToCopy = items[idx];
    const duplicated: TenderItem = {
      ...rowToCopy,
      id: String(Date.now() + Math.random()),
      slNo: items.length + 1,
      cellColors: rowToCopy.cellColors ? { ...rowToCopy.cellColors } : undefined,
      comments: rowToCopy.comments ? { ...rowToCopy.comments } : undefined,
    };
    const copy = [...items];
    copy.splice(idx + 1, 0, duplicated);
    const recalculated = runFormulasAndRecalculate(copy);
    pushStateToHistory(recalculated);
  };

  // Delete row
  const handleDeleteRow = (id: string) => {
    if (isReadOnly) return;
    const remaining = items.filter(t => t.id !== id);
    const recalculated = runFormulasAndRecalculate(remaining);
    pushStateToHistory(recalculated);
    setSelectedIds(prev => prev.filter(x => x !== id));
  };

  // Delete all selected
  const handleDeleteSelected = () => {
    if (isReadOnly || selectedIds.length === 0) return;
    const remaining = items.filter(t => !selectedIds.includes(t.id));
    const recalculated = runFormulasAndRecalculate(remaining);
    pushStateToHistory(recalculated);
    setSelectedIds([]);
  };

  // Copy/Paste mechanism
  const handlePaste = (e: React.ClipboardEvent, rowIndex: number) => {
    if (isReadOnly) return;
    e.preventDefault();
    const clipData = e.clipboardData.getData('text/plain');
    if (!clipData) return;

    // Splits into row cells
    const rows = clipData.split('\n').map(r => r.split('\t'));
    const updated = [...items];

    rows.forEach((row, rIdx) => {
      const targetRowIdx = rowIndex + rIdx;
      if (!updated[targetRowIdx]) {
        // dynamically append new rows
        const emptyRow: TenderItem = {
          id: String(Date.now() + Math.random() + targetRowIdx),
          slNo: updated.length + 1,
          partNumber: '',
          description: '',
          manufacturer: header.manufacturerName || 'Others',
          uom: 'PCS',
          packSize: '1',
          manufacturerQty: 1,
          requiredQty: 1,
          unitCost: 0,
          unitPrice: 0,
          currency: header.currency || 'USD',
          shipping: 0,
          clearance: 0,
          landedCost: 0,
          marginPercent: header.profitMarginPercent ?? 15,
          sellingPrice: 0,
          totalValue: 0,
          remarks: '',
          exchangeRate: 1.0,
          shippingPercent: header.shipping?.percentage || 0,
          clearancePercent: header.clearance?.percentage || 0,
        };
        updated.push(emptyRow);
      }

      // Map cells to columns sequentially starting from focused partNumber column
      const cellsCount = row.length;
      if (cellsCount >= 19) {
        // Detailed complete column structure mapping pasted from Excel Costing format
        if (row[1] !== undefined) updated[targetRowIdx].partNumber = row[1].trim();
        if (row[2] !== undefined) updated[targetRowIdx].description = row[2].trim();
        if (row[3] !== undefined) updated[targetRowIdx].manufacturer = row[3].trim();
        if (row[4] !== undefined) updated[targetRowIdx].currency = row[4].trim().toUpperCase();
        if (row[5] !== undefined) updated[targetRowIdx].exchangeRate = parseFloat(row[5]) || 1.0;
        if (row[6] !== undefined) updated[targetRowIdx].unitCost = parseFloat(row[6]) || 0;
        if (row[7] !== undefined) updated[targetRowIdx].uom = row[7].trim();
        if (row[8] !== undefined) updated[targetRowIdx].packSize = row[8].trim();
        if (row[9] !== undefined) updated[targetRowIdx].requiredQty = parseFloat(row[9]) || 0;
        if (row[11] !== undefined) updated[targetRowIdx].shippingPercent = parseFloat(row[11]) || 0;
        if (row[12] !== undefined) updated[targetRowIdx].clearancePercent = parseFloat(row[12]) || 0;
        if (row[15] !== undefined) updated[targetRowIdx].marginPercent = parseFloat(row[15]) || 0;
        if (row[18] !== undefined) updated[targetRowIdx].remarks = row[18].trim();
      } else {
        // Fallback robust mapping for shorter inputs
        if (cellsCount > 0) updated[targetRowIdx].partNumber = row[0].trim();
        if (cellsCount > 1) updated[targetRowIdx].description = row[1].trim();
        if (cellsCount > 2) updated[targetRowIdx].manufacturer = row[2].trim();
        if (cellsCount > 3) updated[targetRowIdx].currency = row[3].trim().toUpperCase();
        if (cellsCount > 4) updated[targetRowIdx].unitCost = parseFloat(row[4]) || 0;
        if (cellsCount > 5) updated[targetRowIdx].uom = row[5].trim();
        if (cellsCount > 6) updated[targetRowIdx].packSize = row[6].trim();
        if (cellsCount > 7) updated[targetRowIdx].requiredQty = parseFloat(row[7]) || 0;
        if (cellsCount > 8) updated[targetRowIdx].remarks = row[8].trim();
      }
    });

    const recalculated = runFormulasAndRecalculate(updated);
    pushStateToHistory(recalculated);
  };

  // Queries part number lookup
  const handlePartNumberSearch = async (val: string, index: number) => {
    handleCellChange(items[index].id, 'partNumber', val);
    if (!val) {
      setSuggestions([]);
      setActiveSearchIndex(null);
      return;
    }
    
    setActiveSearchIndex(index);
    try {
      const res = await fetch(`/api/search/parts?query=${encodeURIComponent(val)}`);
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Populate suggestion match rows
  const handleSelectSuggestion = (suggestion: PartPrice, index: number) => {
    const rowId = items[index].id;
    const originalList = [...items];
    const updated = originalList.map((item) => {
      if (item.id === rowId) {
        return {
          ...item,
          partNumber: suggestion.partNumber,
          description: suggestion.description,
          manufacturer: suggestion.manufacturer,
          uom: suggestion.uom,
          packSize: suggestion.packSize,
          unitCost: suggestion.unitPrice, // set Ex-Works Pack Price
          currency: suggestion.currency,
        };
      }
      return item;
    });

    const recalculated = runFormulasAndRecalculate(updated);
    pushStateToHistory(recalculated);
    onSelectRowPart(suggestion.partNumber, rowId); // informs parent for price recommendation logs!
    setSuggestions([]);
    setActiveSearchIndex(null);
  };

  const handleApplyBulkMargin = () => {
    if (isReadOnly || !bulkMarginOverride) return;
    const margin = parseFloat(bulkMarginOverride);
    if (isNaN(margin)) return;

    const updated = items.map((item) => {
      if (selectedIds.length === 0 || selectedIds.includes(item.id)) {
        return { ...item, marginPercent: margin };
      }
      return item;
    });

    const recalculated = runFormulasAndRecalculate(updated);
    pushStateToHistory(recalculated);
    setBulkMarginOverride('');
  };

  const handleApplyBulkShipping = () => {
    if (isReadOnly || !bulkShippingOverride) return;
    const shipping = parseFloat(bulkShippingOverride);
    if (isNaN(shipping)) return;

    const updated = items.map((item) => {
      if (selectedIds.length === 0 || selectedIds.includes(item.id)) {
        return { ...item, shippingPercent: shipping };
      }
      return item;
    });

    const recalculated = runFormulasAndRecalculate(updated);
    pushStateToHistory(recalculated);
    setBulkShippingOverride('');
  };

  const handleApplyBulkClearance = () => {
    if (isReadOnly || !bulkClearanceOverride) return;
    const clearance = parseFloat(bulkClearanceOverride);
    if (isNaN(clearance)) return;

    const updated = items.map((item) => {
      if (selectedIds.length === 0 || selectedIds.includes(item.id)) {
        return { ...item, clearancePercent: clearance };
      }
      return item;
    });

    const recalculated = runFormulasAndRecalculate(updated);
    pushStateToHistory(recalculated);
    setBulkClearanceOverride('');
  };

  // Direct paint cells colors
  const handleCellColorSelect = (color: string) => {
    if (!activeColorTarget || isReadOnly) return;
    const { rowId, col } = activeColorTarget;

    const updated = items.map((item) => {
      if (item.id === rowId) {
        const colors = item.cellColors || {};
        return {
          ...item,
          cellColors: { ...colors, [col]: color }
        };
      }
      return item;
    });
    pushStateToHistory(updated);
    setActiveColorTarget(null);
  };

  // Manage Rich Comments popup
  const handleSaveCellComment = () => {
    if (!activeCommentTarget || isReadOnly) return;
    const { rowId, col } = activeCommentTarget;

    const updated = items.map((item) => {
      if (item.id === rowId) {
        const comments = item.comments || {};
        const cleanVal = commentText.trim();
        const nextComments = { ...comments };
        if (cleanVal) {
          nextComments[col] = cleanVal;
        } else {
          delete nextComments[col];
        }
        return { ...item, comments: nextComments };
      }
      return item;
    });
    pushStateToHistory(updated);
    setActiveCommentTarget(null);
    setCommentText('');
  };

  // Toggle selection row bulk state
  const handleToggleSelectRow = (id: string) => {
    setSelectedIds((prev) => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map(t => t.id));
    }
  };

  // Toggle request headers sorting key
  const handleRequestSort = (field: keyof TenderItem) => {
    const isAsc = sortField === field && sortAsc;
    setSortAsc(!isAsc);
    setSortField(field);
  };

  // Filters + Sort operations
  const filteredItems = items.filter((item) => {
    const term = searchTerm.toLowerCase();
    const matchSearch = 
      item.partNumber.toLowerCase().includes(term) ||
      item.description.toLowerCase().includes(term) ||
      item.manufacturer.toLowerCase().includes(term) ||
      item.remarks.toLowerCase().includes(term);
    
    const matchMfg = mfgFilter === 'ALL' || item.manufacturer.toUpperCase() === mfgFilter.toUpperCase();

    return matchSearch && matchMfg;
  });

  const sortedItems = [...filteredItems].sort((a, b) => {
    let valA = a[sortField];
    let valB = b[sortField];

    if (valA === undefined) return 1;
    if (valB === undefined) return -1;

    if (typeof valA === 'string') {
      return sortAsc ? String(valA).localeCompare(String(valB)) : String(valB).localeCompare(String(valA));
    }
    const numA = parseFloat(String(valA)) || 0;
    const numB = parseFloat(String(valB)) || 0;
    return sortAsc ? numA - numB : numB - numA;
  });

  // Bottom Summary calculations
  const totalLandedCostKwd = items.reduce((sum, item) => sum + (item.totalLandedCost || 0), 0);
  const totalSellingPriceKwd = items.reduce((sum, item) => sum + (item.totalValue || 0), 0);
  
  const overallMarginPercent = totalSellingPriceKwd > 0
    ? ((totalSellingPriceKwd - totalLandedCostKwd) / totalSellingPriceKwd) * 100
    : 0;

  const totalTenderValueKwd = totalSellingPriceKwd * (1 - (header.discountPercent || 0) / 100);
  const totalLineItemsCount = items.length;
  const headerDiscountPercent = header.discountPercent || 0;

  const totalFCExposureKwd = items
    .filter(item => String(item.currency || 'KWD').toUpperCase() !== 'KWD')
    .reduce((sum, item) => {
      const { size: capacity } = parsePackSize(item.packSize || '1');
      const packCapacity = capacity > 0 ? capacity : 1;
      const exWorksVal = parseFloat(String(item.unitCost)) || 0;
      const rawCostKwd = (parseFloat(String(item.unitCost)) || 0) / packCapacity * (parseFloat(String(item.requiredQty)) || 0) * (item.exchangeRate || 1.0);
      return sum + rawCostKwd;
    }, 0);

  // Collect distinctManufacturers registered dynamically in list
  const mfgOptions = Array.from(new Set(items.map(t => t.manufacturer).filter(Boolean)));

  return (
    <div className="bg-white rounded border border-slate-250 shadow-xs flex flex-col font-sans select-none overflow-hidden text-left" id="spreadsheet_container font-sans">
      
      {/* Top action grid bar */}
      <div className="bg-slate-50 p-4 border-b border-gray-100 flex flex-col space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Left section filter blocks */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Query bars */}
            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search table components..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 focus:border-blue-500 rounded outline-none w-52 font-semibold"
              />
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
            </div>

            {/* Mfg filters */}
            <select
              value={mfgFilter}
              onChange={(e) => setMfgFilter(e.target.value)}
              className="text-xs bg-white border border-gray-200 rounded-lg p-1.5 font-medium outline-none"
            >
              <option value="ALL">All Manufacturers</option>
              {mfgOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>

            {/* Freeze columns checker */}
            <label className="flex items-center gap-1.5 text-xs text-slate-600 bg-white border border-gray-200 rounded-lg p-1.5 cursor-pointer font-medium hover:bg-slate-50 select-none">
              <input
                type="checkbox"
                checked={freezeColumns}
                onChange={(e) => setFreezeColumns(e.target.checked)}
                className="rounded border-slate-350 text-blue-600 focus:ring-0"
              />
              <span>Freeze Left Columns</span>
            </label>
          </div>

          {/* Right section spreadsheet action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            
            {/* Undo, Redo */}
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0 || isReadOnly}
              id="undoSpreadsheet"
              className="p-1.5 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg disabled:opacity-50 cursor-pointer text-gray-500"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0 || isReadOnly}
              id="redoSpreadsheet"
              className="p-1.5 bg-white hover:bg-gray-100 border border-gray-200 rounded-lg disabled:opacity-50 cursor-pointer text-gray-500"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            {/* Divider */}
            <span className="h-6 w-[1px] bg-gray-200 inline-block mx-1"></span>

            {/* Insert Empty row */}
            <button
              onClick={handleAddRow}
              disabled={isReadOnly}
              id="addRowSpreadsheet"
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Row
            </button>

            {/* Bulk selected delete */}
            {selectedIds.length > 0 && (
              <button
                onClick={handleDeleteSelected}
                disabled={isReadOnly}
                id="bulkDeleteRows"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg shadow-xs flex items-center gap-1 cursor-pointer animate-fade-in"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Excel style bulk update toolbar */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <span className="font-bold text-slate-500 uppercase text-[10px]">Bulk Update:</span>
          
          {/* Bulk margin */}
          <div className="flex items-center gap-1.5 border border-gray-200 bg-white p-1 rounded-lg">
            <input
              type="number"
              placeholder="Bulk % Margin"
              value={bulkMarginOverride}
              onChange={(e) => setBulkMarginOverride(e.target.value)}
              disabled={isReadOnly}
              className="w-24 text-[11px] p-1 border-0 focus:ring-0 outline-none font-mono"
            />
            <button
              onClick={handleApplyBulkMargin}
              disabled={isReadOnly || !bulkMarginOverride}
              className="px-2 py-1 text-[10px] bg-slate-900 text-white rounded font-bold uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              Set
            </button>
          </div>

          {/* Bulk shipping */}
          <div className="flex items-center gap-1.5 border border-gray-200 bg-white p-1 rounded-lg">
            <input
              type="number"
              placeholder="Bulk % Shipping"
              value={bulkShippingOverride}
              onChange={(e) => setBulkShippingOverride(e.target.value)}
              disabled={isReadOnly}
              className="w-24 text-[11px] p-1 border-0 focus:ring-0 outline-none font-mono"
            />
            <button
              onClick={handleApplyBulkShipping}
              disabled={isReadOnly || !bulkShippingOverride}
              className="px-2 py-1 text-[10px] bg-emerald-700 text-white rounded font-bold uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              Set
            </button>
          </div>

          {/* Bulk clearance */}
          <div className="flex items-center gap-1.5 border border-gray-200 bg-white p-1 rounded-lg">
            <input
              type="number"
              placeholder="Bulk % Clearance"
              value={bulkClearanceOverride}
              onChange={(e) => setBulkClearanceOverride(e.target.value)}
              disabled={isReadOnly}
              className="w-24 text-[11px] p-1 border-0 focus:ring-0 outline-none font-mono"
            />
            <button
              onClick={handleApplyBulkClearance}
              disabled={isReadOnly || !bulkClearanceOverride}
              className="px-2 py-1 text-[10px] bg-indigo-700 text-white rounded font-bold uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              Set
            </button>
          </div>
        </div>
      </div>

      {/* Spreadsheet interactive Table Workspace */}
      <div className="overflow-x-auto min-h-96 relative">
        <table className="min-w-full text-xs text-left border-collapse select-text">
          {/* Table headers */}
          <thead>
            <tr className="bg-slate-100 text-[10px] font-bold text-slate-700 select-none uppercase tracking-widest border-b border-slate-250">
              <th className={`p-3 w-10 text-center z-20 bg-slate-100 ${freezeColumns ? 'sticky left-0 shadow-sm' : ''}`}>
                <input
                  type="checkbox"
                  checked={items.length > 0 && selectedIds.length === items.length}
                  onChange={handleToggleSelectAll}
                  className="rounded border-slate-350"
                />
              </th>
              
              {/* Columns headers precisely configured */}
              <th 
                onClick={() => handleRequestSort('slNo')} 
                className={`p-3 w-12 text-center font-bold cursor-pointer hover:bg-slate-200 select-none ${freezeColumns ? 'sticky left-10 bg-slate-100 z-20 shadow-sm' : ''}`}
              >
                Sl No {sortField === 'slNo' && (sortAsc ? '▲' : '▼')}
              </th>
              <th 
                onClick={() => handleRequestSort('partNumber')} 
                className={`p-3 min-w-[140px] font-bold cursor-pointer hover:bg-slate-200 select-none ${freezeColumns ? 'sticky left-[58px] bg-slate-100 z-20 border-r border-slate-200 shadow-sm' : ''}`}
              >
                Part Number {sortField === 'partNumber' && (sortAsc ? '▲' : '▼')}
              </th>
              <th 
                onClick={() => handleRequestSort('description')} 
                className={`p-3 min-w-[200px] font-bold cursor-pointer hover:bg-slate-200 select-none ${freezeColumns ? 'sticky left-[198px] bg-slate-100 z-20 border-r border-slate-200 shadow-sm' : ''}`}
              >
                Description {sortField === 'description' && (sortAsc ? '▲' : '▼')}
              </th>
              <th onClick={() => handleRequestSort('manufacturer')} className="p-3 min-w-[124px] font-bold cursor-pointer hover:bg-slate-200 selection-none">Manufacturer {sortField === 'manufacturer' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('currency')} className="p-3 min-w-[80px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Currency {sortField === 'currency' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('exchangeRate')} className="p-3 min-w-[100px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Exchange Rate {sortField === 'exchangeRate' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('unitCost')} className="p-3 min-w-[105px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Ex-Works Price {sortField === 'unitCost' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('uom')} className="p-3 min-w-[70px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">UOM {sortField === 'uom' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('packSize')} className="p-3 min-w-[100px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Pack Size {sortField === 'packSize' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('requiredQty')} className="p-3 min-w-[100px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Tender Qty {sortField === 'requiredQty' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('manufacturerQty')} className="p-3 min-w-[110px] font-bold text-center bg-indigo-50/40 text-indigo-900 cursor-pointer hover:bg-slate-200 select-none">Mfg Qty {sortField === 'manufacturerQty' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('shippingPercent')} className="p-3 min-w-[85px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Shipping % {sortField === 'shippingPercent' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('clearancePercent')} className="p-3 min-w-[85px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Clearance % {sortField === 'clearancePercent' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('unitLandedCost')} className="p-3 min-w-[115px] bg-emerald-50 text-emerald-950 font-bold border-x border-emerald-100 text-center cursor-pointer hover:bg-emerald-100 select-none">Unit Landed Cost {sortField === 'unitLandedCost' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('totalLandedCost')} className="p-3 min-w-[115px] bg-emerald-50 text-emerald-950 font-bold border-x border-emerald-105 text-center cursor-pointer hover:bg-emerald-100 select-none">Total Landed Cost {sortField === 'totalLandedCost' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('marginPercent')} className="p-3 min-w-[80px] font-bold text-center cursor-pointer hover:bg-slate-200 select-none">Margin % {sortField === 'marginPercent' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('unitSellingPrice')} className="p-3 min-w-[125px] bg-blue-50 text-blue-950 font-bold border-x border-blue-100 text-right pr-4 cursor-pointer hover:bg-blue-100 select-none">Unit Selling Price {sortField === 'unitSellingPrice' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('totalValue')} className="p-3 min-w-[130px] bg-blue-105 text-blue-950 font-bold border-x border-blue-105 text-right pr-4 cursor-pointer hover:bg-blue-100 select-none">Total Selling Price {sortField === 'totalValue' && (sortAsc ? '▲' : '▼')}</th>
              <th onClick={() => handleRequestSort('remarks')} className="p-3 min-w-[140px] font-bold cursor-pointer hover:bg-slate-200 select-none">Remarks {sortField === 'remarks' && (sortAsc ? '▲' : '▼')}</th>
              <th className="p-3 w-20 text-center font-bold bg-slate-100 z-10 sticky right-0 shadow-xs border-l border-slate-250 uppercase">Tools</th>
            </tr>
          </thead>
          
          <tbody className="divide-y divide-gray-100 select-text">
            {sortedItems.map((item, index) => {
              const isSelected = selectedIds.includes(item.id);
              const colorFill = item.cellColors || {};
              const commentFill = item.comments || {};

              const itemCurrency = String(item.currency || 'KWD').toUpperCase().trim();
              let rowHighlightColor = 'hover:bg-slate-50/80';
              if (itemCurrency !== 'KWD') {
                if (itemCurrency === 'USD') rowHighlightColor = 'bg-yellow-50/30 border-l-4 border-yellow-400 hover:bg-yellow-50/50';
                else if (itemCurrency === 'EUR') rowHighlightColor = 'bg-sky-50/30 border-l-4 border-sky-400 hover:bg-sky-50/50';
                else if (itemCurrency === 'GBP') rowHighlightColor = 'bg-emerald-50/30 border-l-4 border-emerald-400 hover:bg-emerald-50/50';
                else if (itemCurrency === 'INR') rowHighlightColor = 'bg-orange-50/30 border-l-4 border-orange-400 hover:bg-orange-50/50';
                else if (itemCurrency === 'AED') rowHighlightColor = 'bg-purple-50/30 border-l-4 border-purple-400 hover:bg-purple-50/50';
                else if (itemCurrency === 'SAR') rowHighlightColor = 'bg-slate-100/30 border-l-4 border-slate-400 hover:bg-slate-100/50';
                else rowHighlightColor = 'bg-rose-50/30 border-l-4 border-rose-400 hover:bg-rose-50/50'; // standard red backup custom
              }

              return (
                <tr 
                  key={item.id} 
                  className={`group select-text transition-colors duration-150 ${isSelected ? 'bg-blue-50/40' : ''} ${rowHighlightColor}`}
                  id={`tender_row_${item.id}`}
                >
                  {/* Select Checkbox */}
                  <td className={`p-3 text-center bg-white group-hover:bg-slate-50/80 border-r border-slate-150 ${freezeColumns ? 'sticky left-0 z-10' : ''}`}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelectRow(item.id)}
                      className="rounded border-slate-350 text-blue-600"
                    />
                  </td>

                  {/* S No */}
                  <td className={`p-3 text-center font-bold text-slate-500 bg-white group-hover:bg-slate-50/80 border-r border-slate-150 font-mono ${freezeColumns ? 'sticky left-10 z-10' : ''}`}>
                    {item.slNo}
                  </td>

                  {/* Part Number (Search Suggestion enabled) */}
                  <td className={`p-2 bg-white group-hover:bg-slate-50/80 border-r border-slate-205 relative ${freezeColumns ? 'sticky left-[58px] z-10 font-bold' : 'font-mono'}`} style={{ backgroundColor: colorFill['partNumber'] }}>
                    <div className="flex items-center gap-1 font-mono">
                      <input
                        type="text"
                        value={item.partNumber || ''}
                        onPaste={(e) => handlePaste(e, index)}
                        onChange={(e) => handlePartNumberSearch(e.target.value, index)}
                        onClick={() => onSelectRowPart(item.partNumber, item.id)}
                        placeholder="ENTER P/N"
                        disabled={isReadOnly}
                        className="w-full bg-transparent border-0 outline-none p-1 font-bold text-blue-700 font-mono"
                      />
                    </div>

                    {/* RED triangle icon if comment exists */}
                    {commentFill['partNumber'] && (
                      <span 
                        className="absolute right-1 top-1 w-2 h-2 text-rose-500 cursor-help"
                        title={commentFill['partNumber']}
                      >
                        ▲
                      </span>
                    )}

                    {/* suggestions overlay dropdown menu */}
                    {activeSearchIndex === index && suggestions.length > 0 && (
                      <div 
                        ref={suggestionRef} 
                        className="absolute left-0 top-full mt-1.5 w-80 bg-white rounded shadow-2xl border border-slate-200 z-50 p-2 max-h-56 overflow-y-auto text-left"
                      >
                        <div className="text-[10px] font-bold text-slate-400 px-2 py-1 select-none uppercase tracking-wider border-b border-slate-100">Smart DB Matches</div>
                        {suggestions.map((s) => (
                          <button
                            key={s.partNumber}
                            onClick={() => handleSelectSuggestion(s, index)}
                            className="w-full text-left p-2 hover:bg-blue-50 rounded space-y-0.5 cursor-pointer text-left font-sans"
                          >
                            <div className="font-mono font-bold text-blue-700 text-left">{s.partNumber}</div>
                            <div className="text-[10px] text-slate-500 truncate text-left">{s.description}</div>
                            <div className="flex items-center justify-between text-[9px] text-slate-400 select-none">
                              <span>Mfg: {s.manufacturer}</span>
                              <span className="font-mono bg-blue-50 border border-blue-150 px-1 rounded text-blue-600">Pack Price: {s.currency} {s.unitPrice} / {s.packSize}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* Description */}
                  <td className={`p-2 bg-white group-hover:bg-slate-50/80 border-r border-slate-205 ${freezeColumns ? 'sticky left-[198px] z-10' : ''}`} style={{ backgroundColor: colorFill['description'] }}>
                    <input
                      type="text"
                      value={item.description || ''}
                      onChange={(e) => handleCellChange(item.id, 'description', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 shrink-0"
                    />
                  </td>

                  {/* Manufacturer Dropdown */}
                  <td className="p-2 border-r border-slate-200">
                    <select
                      value={item.manufacturer || (manufacturers && manufacturers[0]) || 'ABB'}
                      onChange={(e) => handleCellChange(item.id, 'manufacturer', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 font-bold text-slate-700 cursor-pointer"
                    >
                      {manufacturers && manufacturers.length > 0 ? (
                        manufacturers.map(name => (
                          <option key={name} value={name}>{name}</option>
                        ))
                      ) : (
                        <>
                          <option value="ABB">ABB</option>
                          <option value="Siemens">Siemens</option>
                          <option value="Schneider">Schneider</option>
                          <option value="Honeywell">Honeywell</option>
                          <option value="Yokogawa">Yokogawa</option>
                          <option value="Others">Others</option>
                        </>
                      )}
                    </select>
                  </td>

                  {/* Currency */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="text"
                      value={item.currency || 'KWD'}
                      onChange={(e) => handleCellChange(item.id, 'currency', e.target.value.toUpperCase())}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono font-black uppercase text-slate-800"
                    />
                  </td>

                  {/* Exchange Rate (FC to KWD) */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="number"
                      step="0.000001"
                      value={item.exchangeRate ?? 1.0}
                      onChange={(e) => handleCellChange(item.id, 'exchangeRate', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono font-bold text-indigo-900"
                    />
                  </td>

                  {/* Ex-Works Price (Pack cost in foreign currency) */}
                  <td className="p-2 border-r border-slate-200" style={{ backgroundColor: colorFill['unitCost'] }}>
                    <input
                      type="number"
                      step="0.001"
                      value={item.unitCost ?? 0.0}
                      onChange={(e) => handleCellChange(item.id, 'unitCost', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono font-black text-rose-950"
                    />
                  </td>

                  {/* UOM */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="text"
                      value={item.uom || 'PCS'}
                      onChange={(e) => handleCellChange(item.id, 'uom', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 font-mono text-center font-bold"
                    />
                  </td>

                  {/* Pack Size */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="text"
                      value={item.packSize || '1'}
                      onChange={(e) => handleCellChange(item.id, 'packSize', e.target.value)}
                      disabled={isReadOnly}
                      placeholder="e.g. 10 PCS"
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono font-bold"
                    />
                  </td>

                  {/* Tender Quantity (Tender Qty) */}
                  <td className="p-2 border-r border-slate-200" style={{ backgroundColor: colorFill['requiredQty'] }}>
                    <input
                      type="number"
                      value={item.requiredQty ?? 1}
                      onChange={(e) => handleCellChange(item.id, 'requiredQty', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono font-black text-slate-900"
                    />
                  </td>

                  {/* Manufacturer Quantity (Rounded up ceiling of Tender Qty / Pack Size) */}
                  <td className="p-3 text-center border-r border-slate-200 bg-indigo-50/50 font-mono font-extrabold text-indigo-900">
                    {item.manufacturerQty || 1}
                  </td>

                  {/* Shipping % */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="number"
                      step="0.1"
                      value={item.shippingPercent ?? 0}
                      onChange={(e) => handleCellChange(item.id, 'shippingPercent', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono text-slate-700"
                    />
                  </td>

                  {/* Clearance % */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="number"
                      step="0.1"
                      value={item.clearancePercent ?? 0}
                      onChange={(e) => handleCellChange(item.id, 'clearancePercent', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono text-slate-700"
                    />
                  </td>

                  {/* Unit Landed Cost (KWD) (with exactly 3 decimal places) */}
                  <td className="p-3 text-center border-r border-slate-250 bg-emerald-50 text-emerald-800 font-mono font-extrabold">
                    {(item.unitLandedCost ?? 0.0).toFixed(3)}
                  </td>

                  {/* Total Landed Cost (KWD) (with exactly 3 decimal places) */}
                  <td className="p-3 text-center border-r border-slate-250 bg-emerald-55 text-emerald-900 font-mono font-extrabold">
                    {(item.totalLandedCost ?? 0.0).toFixed(3)}
                  </td>

                  {/* Margin % */}
                  <td className="p-2 border-r border-slate-200">
                    <input
                      type="number"
                      step="0.1"
                      value={item.marginPercent ?? 15}
                      onChange={(e) => handleCellChange(item.id, 'marginPercent', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1 text-center font-mono font-bold text-indigo-950"
                    />
                  </td>

                  {/* Unit Selling Price (KWD) (with exactly 3 decimal places) */}
                  <td className="p-3 text-right pr-4 border-r border-slate-250 bg-blue-50 text-blue-900 font-mono font-extrabold">
                    {(item.unitSellingPrice ?? 0.0).toFixed(3)}
                  </td>

                  {/* Total Selling Price (KWD) (with exactly 3 decimal places) */}
                  <td className="p-3 text-right pr-4 border-r border-slate-250 bg-blue-55 text-blue-950 font-mono font-black">
                    {(item.totalSellingPrice ?? 0.0).toFixed(3)}
                  </td>

                  {/* Remarks */}
                  <td className="p-2 border-r border-gray-100">
                    <input
                      type="text"
                      value={item.remarks || ''}
                      onChange={(e) => handleCellChange(item.id, 'remarks', e.target.value)}
                      disabled={isReadOnly}
                      className="w-full bg-transparent border-0 outline-none p-1"
                    />
                  </td>

                  {/* Tools columns aligned with sticky layout */}
                  <td className="p-2 text-center bg-white group-hover:bg-slate-50/80 z-10 sticky right-0 shadow-xs space-x-1 flex justify-center border-l border-slate-200 bg-slate-50">
                    
                    {/* Fill paint menu */}
                    <button
                      onClick={() => setActiveColorTarget({ rowId: item.id, col: 'partNumber' })}
                      disabled={isReadOnly}
                      className="p-1 text-gray-400 hover:text-indigo-600 rounded cursor-pointer transition-colors"
                      title="Set cell background color"
                    >
                      <Paintbrush className="h-3 w-3" />
                    </button>

                    {/* Comment remarks */}
                    <button
                      onClick={() => {
                        setActiveCommentTarget({ rowId: item.id, col: 'partNumber' });
                        setCommentText(item.comments?.['partNumber'] || '');
                      }}
                      disabled={isReadOnly}
                      className="p-1 text-gray-400 hover:text-indigo-600 rounded cursor-pointer transition-colors"
                      title="Attach comment remark details"
                    >
                      <MessageSquare className="h-3 w-3" />
                    </button>

                    {/* Duplicate Row control */}
                    <button
                      onClick={() => handleDuplicateRow(index)}
                      disabled={isReadOnly}
                      className="p-1 text-gray-400 hover:text-blue-500 rounded cursor-pointer transition-colors"
                      title="Duplicate entire row line"
                    >
                      <Copy className="h-3 w-3" />
                    </button>

                    {/* Single row insert tool */}
                    <button
                      onClick={() => handleInsertRow(index)}
                      disabled={isReadOnly}
                      className="p-1 text-gray-400 hover:text-emerald-600 rounded cursor-pointer transition-colors"
                      title="Insert empty row below"
                    >
                      <Plus className="h-3 w-3" />
                    </button>

                    {/* Single row delete */}
                    <button
                      onClick={() => handleDeleteRow(item.id)}
                      disabled={isReadOnly}
                      className="p-1 text-gray-400 hover:text-rose-600 rounded cursor-pointer transition-colors"
                      title="Delete this row"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bento style Bottom Summary Panel showing exact totals */}
      <div className="bg-slate-50/80 p-5 rounded-b border-t border-slate-200 select-text text-left font-sans grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4" id="bottom_summary_assessment">
        
        {/* Sl 1: Total Line Items */}
        <div className="p-3 bg-white border border-slate-200/60 rounded-xl shadow-xxs">
          <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Line Items</span>
          <span className="block text-lg font-black text-slate-800 font-mono mt-1">{totalLineItemsCount} Items</span>
        </div>

        {/* Sl 2: Total Landed Cost KWD */}
        <div className="p-3 bg-white border border-slate-200/60 rounded-xl shadow-xxs">
          <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Landed Cost</span>
          <span className="block text-lg font-black text-emerald-800 font-mono mt-1">KD {totalLandedCostKwd.toFixed(3)}</span>
        </div>

        {/* Sl 3: Total Selling Price KWD */}
        <div className="p-3 bg-white border border-slate-200/60 rounded-xl shadow-xxs">
          <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Selling Price</span>
          <span className="block text-lg font-black text-blue-850 font-mono mt-1 font-sans">KD {totalSellingPriceKwd.toFixed(3)}</span>
        </div>

        {/* Sl 4: Overall Margin % */}
        <div className="p-3 bg-white border border-slate-200/60 rounded-xl shadow-xxs">
          <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Overall Margin %</span>
          <span className="block text-lg font-black text-indigo-900 font-mono mt-1">{overallMarginPercent.toFixed(2)} %</span>
        </div>

        {/* Sl 5: Total Tender Value KWD */}
        <div className="p-3 bg-white border border-slate-208 bg-blue-50/15 rounded-xl shadow-xxs">
          <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Tender Value</span>
          <span className="block text-xl font-extrabold text-blue-700 font-mono mt-0.5">KD {totalTenderValueKwd.toFixed(3)}</span>
          {headerDiscountPercent > 0 && (
            <span className="block text-[9px] text-gray-400 font-medium font-mono">Includes global {headerDiscountPercent}% disc.</span>
          )}
        </div>

        {/* Sl 6: Total Foreign Currency Exposure */}
        <div className="p-3 bg-white border border-slate-200/60 rounded-xl shadow-xxs">
          <span className="block text-[10px] font-bold text-rose-500 uppercase tracking-wider">Foreign Exposure</span>
          <span className="block text-lg font-black text-rose-900 font-mono mt-1">KD {totalFCExposureKwd.toFixed(3)}</span>
        </div>

      {/* Popovers elements (Color paint and Comments notes blocks modals overlays) */}
      {activeColorTarget && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xxs flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xl p-5 w-68 space-y-4 font-sans text-left animate-fade-in" id="color_palette_picker">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Fill background highlight</h3>
            <div className="grid grid-cols-4 gap-2">
              {['#ffffff', '#fef08a', '#bbf7d0', '#fed7aa', '#bfdbfe', '#fbcfe8', '#e9d5ff', '#cbd5e1'].map(color => (
                <button
                  key={color}
                  onClick={() => handleCellColorSelect(color)}
                  className="h-10 w-full rounded-lg border border-gray-200/50 relative shadow-xxs transition-transform hover:scale-105"
                  style={{ backgroundColor: color }}
                >
                  {color === '#ffffff' && <span className="text-[9px] text-gray-400 font-bold block">NONE</span>}
                </button>
              ))}
            </div>
            <button
              onClick={() => setActiveColorTarget(null)}
              className="w-full py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {activeCommentTarget && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xxs flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xl p-5 w-80 space-y-4 font-sans text-left animate-fade-in" id="comment_notes_editor">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1">
              <MessageSquare className="h-4 w-4 text-indigo-600" />
              Spreadsheet Cell Comment
            </h3>
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Type your notes or feedback on this pricing components item..."
              rows={3}
              className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 focus:border-indigo-500 rounded-xl outline-none"
            />
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => {
                  setActiveCommentTarget(null);
                  setCommentText('');
                }}
                className="px-3 py-1.5 bg-gray-100 text-gray-500 hover:text-gray-700 font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={handleSaveCellComment}
                className="px-4 py-1.5 bg-indigo-600 text-white hover:bg-indigo-500 font-semibold rounded-lg cursor-pointer"
              >
                Save Remark
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </div>
  );
}
