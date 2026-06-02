/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Database, UploadCloud, FileSpreadsheet, CheckCircle2, AlertCircle, 
  Trash2, FolderOpen, Table, RefreshCw, Layers, ArrowRight 
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Manufacturer, User } from '../types';

interface ManufacturerDbProps {
  currentUser: User;
  onRefreshStats: () => void;
}

export default function ManufacturerDb({ currentUser, onRefreshStats }: ManufacturerDbProps) {
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>([]);
  const [selectedManufacturer, setSelectedManufacturer] = useState<string>('ABB');
  const [isLoading, setIsLoading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  
  // Sheet mapping state variables
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [fileBase64, setFileBase64] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({
    partNumber: '',
    description: '',
    unitPrice: '',
    currency: '',
    uom: '',
    packSize: '',
  });

  // Manufacturer operations states
  const [newMfgName, setNewMfgName] = useState('');
  const [renameOldName, setRenameOldName] = useState('');
  const [renameNewName, setRenameNewName] = useState('');
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [opStatus, setOpStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeOpTab, setActiveOpTab] = useState<'add' | 'rename' | 'merge'>('add');

  // Handle Add Manufacturer
  const handleAddMfg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMfgName.trim()) return;
    setIsLoading(true);
    setOpStatus(null);
    try {
      const res = await fetch('/api/manufacturers/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newMfgName, username: currentUser?.username }),
      });
      const data = await res.json();
      if (res.ok) {
        setOpStatus({ type: 'success', text: `Registered "${newMfgName.trim()}" in the database.` });
        setNewMfgName('');
        await fetchManufacturerStats();
        onRefreshStats();
      } else {
        setOpStatus({ type: 'error', text: data.error || 'Failed to add.' });
      }
    } catch {
      setOpStatus({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Rename Manufacturer
  const handleRenameMfg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameOldName || !renameNewName.trim()) return;
    setIsLoading(true);
    setOpStatus(null);
    try {
      const res = await fetch('/api/manufacturers/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldName: renameOldName, newName: renameNewName, username: currentUser?.username }),
      });
      const data = await res.json();
      if (res.ok) {
        setOpStatus({ type: 'success', text: `Renamed "${renameOldName}" to "${renameNewName}".` });
        if (selectedManufacturer === renameOldName) {
          setSelectedManufacturer(renameNewName);
        }
        setRenameOldName('');
        setRenameNewName('');
        await fetchManufacturerStats();
        onRefreshStats();
      } else {
        setOpStatus({ type: 'error', text: data.error || 'Failed to rename.' });
      }
    } catch {
      setOpStatus({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Merge Manufacturers
  const handleMergeMfg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSource || !mergeTarget) return;
    if (mergeSource === mergeTarget) {
      setOpStatus({ type: 'error', text: 'Source and target cannot be matching.' });
      return;
    }
    if (!window.confirm(`Are you sure you want to merge "${mergeSource}" into "${mergeTarget}"? This operation cannot be undone. All part data, quotes and archives under "${mergeSource}" will merge into "${mergeTarget}".`)) {
      return;
    }
    setIsLoading(true);
    setOpStatus(null);
    try {
      const res = await fetch('/api/manufacturers/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceName: mergeSource, targetName: mergeTarget, username: currentUser?.username }),
      });
      const data = await res.json();
      if (res.ok) {
        setOpStatus({ type: 'success', text: `Merged "${mergeSource}" into "${mergeTarget}".` });
        setSelectedManufacturer(mergeTarget);
        setMergeSource('');
        setMergeTarget('');
        await fetchManufacturerStats();
        onRefreshStats();
      } else {
        setOpStatus({ type: 'error', text: data.error || 'Failed to merge.' });
      }
    } catch {
      setOpStatus({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch stats from Express API
  const fetchManufacturerStats = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/manufacturers');
      if (res.ok) {
        const data = await res.json();
        setManufacturers(data);
      }
    } catch (err) {
      console.error('Failed to retrieve manufacturers meta', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchManufacturerStats();
  }, []);

  // Drag and Drop files handlers
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    const file = files[0];
    setFileName(file.name);
    setUploadStatus({ type: 'info', text: 'Reading and parsing file metadata...' });

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const bstr = event.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        
        // Parse all rows
        const rawJson: any[] = XLSX.utils.sheet_to_json(ws);
        
        if (rawJson.length === 0) {
          setUploadStatus({ type: 'error', text: 'Spreadsheet seems to be empty.' });
          return;
        }

        setParsedRows(rawJson);
        setUploadStatus({ type: 'info', text: 'Structure mapped successfully! Please confirm columns.' });

        // Grab column headers
        const sheetHeaders = Object.keys(rawJson[0]);
        setHeaders(sheetHeaders);

        // Run smart headers autodetect logic!
        const autoMappings: Record<string, string> = {
          partNumber: '',
          description: '',
          unitPrice: '',
          currency: '',
          uom: '',
          packSize: '',
        };

        sheetHeaders.forEach((h) => {
          const lower = h.toLowerCase().trim();
          if (lower.includes('part') || lower.includes('sku') || lower.includes('model') || lower.includes('no') && lower.includes('part') || lower === 'pn' || lower === 'ref') {
            autoMappings.partNumber = h;
          } else if (lower.includes('desc') || lower.includes('name') || lower.includes('item') || lower === 'detail') {
            autoMappings.description = h;
          } else if (lower.includes('price') || lower.includes('cost') || lower.includes('rate') || lower === 'amount') {
            autoMappings.unitPrice = h;
          } else if (lower.includes('curr') || lower.includes('currency') || lower === 'ccy') {
            autoMappings.currency = h;
          } else if (lower.includes('uom') || lower === 'unit' || lower.includes('measure')) {
            autoMappings.uom = h;
          } else if (lower.includes('pack') || lower.includes('size') || lower.includes('packaging')) {
            autoMappings.packSize = h;
          }
        });

        // Set fallbacks for missing columns
        setMappings(autoMappings);

        // Convert file contents to base64 for backup storing
        const base64Str = btoa(bstr as string);
        setFileBase64(base64Str);

      } catch (err) {
        setUploadStatus({ type: 'error', text: 'Parsing failed. Confirm file is CSV or valid XLSX xls.' });
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleImportSubmit = async () => {
    if (!mappings.partNumber) {
      setUploadStatus({ type: 'error', text: 'Part Number mapping field is mandatory.' });
      return;
    }

    setIsLoading(true);
    setUploadStatus({ type: 'info', text: 'Indexing parts under database registry...' });

    // Format rows to standardized database keys
    const partsArray = parsedRows.map((row) => ({
      partNumber: row[mappings.partNumber] || '',
      description: row[mappings.description] || '',
      unitPrice: parseFloat(row[mappings.unitPrice]) || 0,
      currency: row[mappings.currency] ? String(row[mappings.currency]).toUpperCase() : 'USD',
      uom: row[mappings.uom] || 'PCS',
      packSize: row[mappings.packSize] || '1',
    }));

    try {
      const res = await fetch('/api/manufacturers/import-parts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manufacturer: selectedManufacturer,
          parts: partsArray,
          fileName,
          fileBase64,
          username: currentUser?.username || 'system',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setUploadStatus({
          type: 'success',
          text: `Success! Indexed ${data.count} pricing items under ${selectedManufacturer} database schema.`,
        });
        
        // Reset sheet parsing
        setParsedRows([]);
        setFileName('');
        setFileBase64('');
        
        // Update counts
        fetchManufacturerStats();
        onRefreshStats();
      } else {
        setUploadStatus({ type: 'error', text: 'Error uploading parts. Check backend response.' });
      }
    } catch (err) {
      setUploadStatus({ type: 'error', text: 'Connection failed while indexing DB.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancelMapping = () => {
    setParsedRows([]);
    setFileName('');
    setFileBase64('');
    setUploadStatus(null);
  };

  return (
    <div className="space-y-6 font-sans select-none text-left" id="manufacturer_db_panel">
      {/* Header Description */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Manufacturers Price Lists</h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage local multi-manufacturer folders. Upload pricing files to create instant querying libraries.
        </p>
      </div>

      {/* Manufacturer metadata index grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {manufacturers.map((mfg) => {
          const isActive = selectedManufacturer === mfg.name;
          return (
            <button
              key={mfg.name}
              onClick={() => {
                setSelectedManufacturer(mfg.name);
                setUploadStatus(null);
              }}
              className={`p-4 rounded border text-left transition-all relative overflow-hidden cursor-pointer ${
                isActive 
                  ? 'border-blue-600 bg-blue-50/40 shadow-xs' 
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className={`h-8 w-8 rounded flex items-center justify-center shrink-0 ${
                  isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  <Database className="h-4 w-4" />
                </span>
                <span className="text-[10px] font-mono font-semibold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">
                  FOLDER
                </span>
              </div>
              <h3 className="text-sm font-bold text-gray-900">{mfg.name}</h3>
              <p className="text-[10px] text-gray-400 font-mono mt-1 truncate">{mfg.folderPath}</p>
              
              <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500 font-medium">
                <div>
                  <span className="text-gray-900 font-semibold">{mfg.rowCount}</span> parts
                </div>
                <div>
                  <span className="text-gray-900 font-semibold">{mfg.fileCount}</span> spreadsheets
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Database control modules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload tool panel */}
        <div className="bg-white p-5 rounded border border-slate-200 shadow-xs lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-150">
            <Layers className="h-5 w-5 text-blue-600" />
            <h2 className="text-sm font-bold text-gray-900">Import pricing sheet to: <span className="text-blue-600 font-extrabold">{selectedManufacturer}</span></h2>
          </div>

          {parsedRows.length === 0 ? (
            /* Drag and drop input card */
            <div className="relative border-2 border-dashed border-slate-200 hover:border-blue-500 rounded p-8 text-center transition-colors">
              <input
                type="file"
                accept=".csv, .xlsx, .xls"
                onChange={handleFileUpload}
                id="spreadsheet_files_uploader"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                disabled={currentUser?.role === 'Viewer'}
              />
              <div className="space-y-2 pointer-events-none">
                <div className="mx-auto h-12 w-12 bg-gray-50 rounded-xl flex items-center justify-center text-gray-400">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <div className="text-xs font-semibold text-gray-700">
                  {currentUser?.role === 'Viewer' ? 'Viewer Role Cannot Import Databases' : 'Click to select or drag price spreadsheet'}
                </div>
                <p className="text-[10px] text-gray-400 font-mono">Supports CSV, XLSX, and XLS formats</p>
              </div>
            </div>
          ) : (
            /* Header mappings configuration area */
            <div className="space-y-4 animate-fade-in" id="column_mapper_card">
              <div className="p-3 bg-blue-50/50 border border-blue-150 rounded flex items-center gap-2">
                <Table className="h-4 w-4 text-blue-600 shrink-0" />
                <div className="text-xs font-semibold">
                  Loaded file: <span className="font-semibold text-gray-800 font-mono">{fileName}</span> ({parsedRows.length} rows found)
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-widest mb-2">Column Header Mappings</h3>
                <p className="text-[11px] text-slate-400 mb-4 font-semibold">Coordinate the spreadsheet columns back to standard database registry variables.</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Map Part Number */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700 flex items-center gap-1">
                      Part Number <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={mappings.partNumber}
                      onChange={(e) => setMappings({ ...mappings, partNumber: e.target.value })}
                      className="block w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded p-2 focus:ring-1 focus:ring-blue-500 focus:bg-white cursor-pointer"
                    >
                      <option value="">-- Choose column --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  {/* Map Description */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Description column</label>
                    <select
                      value={mappings.description}
                      onChange={(e) => setMappings({ ...mappings, description: e.target.value })}
                      className="block w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded p-2 focus:ring-1 focus:ring-blue-500 focus:bg-white cursor-pointer"
                    >
                      <option value="">-- Choose column --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  {/* Map Price */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Cost/Price column</label>
                    <select
                      value={mappings.unitPrice}
                      onChange={(e) => setMappings({ ...mappings, unitPrice: e.target.value })}
                      className="block w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded p-2 focus:ring-1 focus:ring-blue-500 focus:bg-white cursor-pointer"
                    >
                      <option value="">-- Choose column --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  {/* Map Currency */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Currency column (Defaults structure to USD)</label>
                    <select
                      value={mappings.currency}
                      onChange={(e) => setMappings({ ...mappings, currency: e.target.value })}
                      className="block w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded p-2 focus:ring-1 focus:ring-blue-500 focus:bg-white cursor-pointer"
                    >
                      <option value="">-- Choose column --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  {/* Map UOM */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">UOM column (Defaults to PCS)</label>
                    <select
                      value={mappings.uom}
                      onChange={(e) => setMappings({ ...mappings, uom: e.target.value })}
                      className="block w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded p-2 focus:ring-1 focus:ring-blue-500 focus:bg-white cursor-pointer"
                    >
                      <option value="">-- Choose column --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>

                  {/* Map Pack Size */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Pack size column (e.g. 100 ML)</label>
                    <select
                      value={mappings.packSize}
                      onChange={(e) => setMappings({ ...mappings, packSize: e.target.value })}
                      className="block w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded p-2 focus:ring-1 focus:ring-blue-500 focus:bg-white cursor-pointer"
                    >
                      <option value="">-- Choose column --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Mapper Action buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  onClick={handleCancelMapping}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                >
                  Discard
                </button>
                <button
                  onClick={handleImportSubmit}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded flex items-center gap-1 cursor-pointer"
                >
                  Confirm Mapping & Index database <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {uploadStatus && (
            <div className={`p-4 rounded text-xs flex items-start gap-2.5 ${
              uploadStatus.type === 'success' ? 'bg-emerald-50/50 border border-emerald-500/10 text-emerald-800' :
              uploadStatus.type === 'error' ? 'bg-red-50/50 border border-red-500/10 text-red-800' :
              'bg-blue-50 border border-blue-500/10 text-blue-900'
            }`} id="upload_feedback_panel">
              {uploadStatus.type === 'success' ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" /> :
               uploadStatus.type === 'error' ? <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" /> :
               <RefreshCw className="h-4 w-4 text-blue-500 shrink-0 mt-0.5 animate-spin" />}
              <span>{uploadStatus.text}</span>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* Manufacturer Operations Card */}
          <div className="bg-white p-5 rounded border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-150 justify-between">
              <div className="flex items-center gap-1.5">
                <Database className="h-4.5 w-4.5 text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">Manufacturer Operations</h2>
              </div>
            </div>

            {/* Operations Tabs */}
            <div className="flex border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider">
              <button
                type="button"
                onClick={() => { setActiveOpTab('add'); setOpStatus(null); }}
                className={`flex-1 pb-2 text-center border-b-2 cursor-pointer ${
                  activeOpTab === 'add' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Add New
              </button>
              <button
                type="button"
                onClick={() => { setActiveOpTab('rename'); setOpStatus(null); }}
                className={`flex-1 pb-2 text-center border-b-2 cursor-pointer ${
                  activeOpTab === 'rename' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Rename
              </button>
              <button
                type="button"
                onClick={() => { setActiveOpTab('merge'); setOpStatus(null); }}
                className={`flex-1 pb-2 text-center border-b-2 cursor-pointer ${
                  activeOpTab === 'merge' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Merge
              </button>
            </div>

            {/* TAB PANELS */}
            {activeOpTab === 'add' && (
              <form onSubmit={handleAddMfg} className="space-y-3 pt-1 animate-fade-in">
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">New Manufacturer Name</label>
                  <input
                    type="text"
                    required
                    value={newMfgName}
                    onChange={(e) => setNewMfgName(e.target.value)}
                    disabled={currentUser?.role === 'Viewer'}
                    placeholder="e.g. Rockwell Automation"
                    className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded p-2 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={currentUser?.role === 'Viewer' || isLoading}
                  className="w-full py-2 bg-blue-600 text-white rounded font-semibold text-xs hover:bg-blue-500 transition-colors cursor-pointer"
                >
                  Create Directory & Schema
                </button>
              </form>
            )}

            {activeOpTab === 'rename' && (
              <form onSubmit={handleRenameMfg} className="space-y-3 pt-1 animate-fade-in">
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">Select Manufacturer</label>
                  <select
                    value={renameOldName}
                    onChange={(e) => setRenameOldName(e.target.value)}
                    required
                    disabled={currentUser?.role === 'Viewer'}
                    className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-2 focus:bg-white cursor-pointer"
                  >
                    <option value="">-- Select Target --</option>
                    {manufacturers.map(m => (
                      <option key={m.name} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">New Identity Name</label>
                  <input
                    type="text"
                    required
                    value={renameNewName}
                    onChange={(e) => setRenameNewName(e.target.value)}
                    disabled={currentUser?.role === 'Viewer'}
                    placeholder="e.g. Rockwell Automation Inc."
                    className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded p-2 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={currentUser?.role === 'Viewer' || isLoading}
                  className="w-full py-2 bg-blue-600 text-white rounded font-semibold text-xs hover:bg-blue-500 transition-colors cursor-pointer"
                >
                  Rename physical folders
                </button>
              </form>
            )}

            {activeOpTab === 'merge' && (
              <form onSubmit={handleMergeMfg} className="space-y-3 pt-1 animate-fade-in">
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">Source Manufacturer (Will be deleted)</label>
                  <select
                    value={mergeSource}
                    onChange={(e) => setMergeSource(e.target.value)}
                    required
                    disabled={currentUser?.role === 'Viewer'}
                    className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-2 focus:bg-white cursor-pointer text-red-700"
                  >
                    <option value="">-- Choose source (Delete) --</option>
                    {manufacturers.map(m => (
                      <option key={m.name} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">Destination Manufacturer (Will absorb items)</label>
                  <select
                    value={mergeTarget}
                    onChange={(e) => setMergeTarget(e.target.value)}
                    required
                    disabled={currentUser?.role === 'Viewer'}
                    className="block w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded p-2 focus:bg-white cursor-pointer text-emerald-700"
                  >
                    <option value="">-- Choose target (Absorb) --</option>
                    {manufacturers.map(m => (
                      <option key={m.name} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={currentUser?.role === 'Viewer' || isLoading}
                  className="w-full py-2 bg-slate-900 border border-slate-700 text-white rounded font-semibold text-xs hover:text-white hover:bg-red-600 transition-colors cursor-pointer"
                >
                  Merge Lists & Redefine references
                </button>
              </form>
            )}

            {opStatus && (
              <div className={`p-3 rounded text-[11px] font-medium flex items-center gap-1.5 ${
                opStatus.type === 'success' ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'
              }`}>
                {opStatus.type === 'success' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <AlertCircle className="h-3.5 w-3.5 text-red-500" />}
                <span>{opStatus.text}</span>
              </div>
            )}
          </div>

          {/* Local database structure schema info card */}
          <div className="bg-slate-900 text-slate-300 p-5 rounded border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
              <FolderOpen className="h-4.5 w-4.5 text-emerald-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-white">Physical Storage Directories</h2>
            </div>
            
            <p className="text-xs text-slate-400 font-medium">This application holds full folders mapped in isolated Docker disk space representing desktop paths:</p>
            
            <div className="space-y-3 font-mono text-[10px] leading-relaxed">
              <div className="p-2.5 bg-slate-950/60 rounded-lg border border-slate-800/40">
                <span className="text-emerald-400">Tender_System/</span>
                <div className="pl-3 mt-1.5 text-slate-500 space-y-1">
                  <div>├── Manufacturers/ <span className="text-indigo-400">(Indexed CSV sheets)</span></div>
                  {manufacturers.slice(0, 5).map(m => (
                    <div key={m.name} className="pl-3">├── {m.name}/</div>
                  ))}
                  {manufacturers.length > 5 && <div className="pl-3 text-slate-600">└── ... (+{manufacturers.length - 5} more)</div>}
                  <div>├── Tenders/ <span className="text-indigo-400">(Saved quotes files)</span></div>
                  <div>├── Database/ <span className="text-indigo-400">(Local JSON system core)</span></div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/50 text-[11px] text-slate-400">
              <span className="font-semibold text-white">Import Policy:</span> High speed row normalization handles partial space-hyphen characters automatically during costing lookups.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
