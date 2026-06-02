/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const TENDER_SYSTEM_ROOT = path.join(process.cwd(), 'Tender_System');

// Define data directory paths
const DIRS = {
  root: TENDER_SYSTEM_ROOT,
  manufacturers: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers'),
  manufacturersABB: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'ABB'),
  manufacturersSiemens: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'Siemens'),
  manufacturersSchneider: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'Schneider'),
  manufacturersHoneywell: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'Honeywell'),
  manufacturersEmerson: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'Emerson'),
  manufacturersYokogawa: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'Yokogawa'),
  manufacturersOthers: path.join(TENDER_SYSTEM_ROOT, 'Manufacturers', 'Others'),
  tenders: path.join(TENDER_SYSTEM_ROOT, 'Tenders'),
  quotations: path.join(TENDER_SYSTEM_ROOT, 'Quotations'),
  database: path.join(TENDER_SYSTEM_ROOT, 'Database'),
  backup: path.join(TENDER_SYSTEM_ROOT, 'Backup'),
};

// Initialize directories
function initDirectories() {
  Object.values(DIRS).forEach((dirPath) => {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      console.log(`Created directory: ${dirPath}`);
    }
  });
}

const DB_PATH = path.join(DIRS.database, 'db.json');

interface LocalDb {
  users: Array<{ username: string; role: string; passwordHash: string }>;
  auditLogs: Array<{ id: string; timestamp: string; username: string; action: string }>;
  partPrices: Array<{
    partNumber: string;
    description: string;
    manufacturer: string;
    uom: string;
    packSize: string;
    unitPrice: number;
    currency: string;
  }>;
  tenders: any[];
  manufacturers?: string[];
  exchangeRates?: Record<string, number>;
  exchangeRateHistory?: Array<{
    timestamp: string;
    rates: Record<string, number>;
    username: string;
    notes: string;
  }>;
}

// Default DB State
const DEFAULT_DB: LocalDb = {
  users: [
    { username: 'admin', role: 'Admin', passwordHash: 'admin123' },
    { username: 'manager', role: 'Manager', passwordHash: 'manager123' },
    { username: 'viewer', role: 'Viewer', passwordHash: 'viewer123' },
  ],
  auditLogs: [
    { id: '1', timestamp: new Date().toISOString(), username: 'system', action: 'Database initialized' }
  ],
  partPrices: [],
  tenders: [],
  manufacturers: ['ABB', 'Siemens', 'Schneider', 'Honeywell', 'Emerson', 'Yokogawa', 'Others'],
  exchangeRates: {
    USD: 0.305,
    EUR: 0.345,
    GBP: 0.405,
    INR: 0.0036,
    AED: 0.083,
    SAR: 0.081,
    KWD: 1.0,
  },
  exchangeRateHistory: [
    {
      timestamp: new Date().toISOString(),
      rates: {
        USD: 0.305,
        EUR: 0.345,
        GBP: 0.405,
        INR: 0.0036,
        AED: 0.083,
        SAR: 0.081,
        KWD: 1.0,
      },
      username: 'system',
      notes: 'Initial default conversion rates set to KWD base.',
    }
  ],
};

// Load database
function loadDb(): LocalDb {
  try {
    if (fs.existsSync(DB_PATH)) {
      const content = fs.readFileSync(DB_PATH, 'utf-8');
      const data = JSON.parse(content);
      
      let changed = false;
      if (!data.manufacturers || data.manufacturers.length === 0) {
        data.manufacturers = [...DEFAULT_DB.manufacturers!];
        changed = true;
      }
      if (!data.exchangeRates) {
        data.exchangeRates = { ...DEFAULT_DB.exchangeRates! };
        changed = true;
      }
      if (!data.exchangeRateHistory) {
        data.exchangeRateHistory = [...DEFAULT_DB.exchangeRateHistory!];
        changed = true;
      }
      
      if (changed) {
        saveDb(data);
      }
      return data;
    }
  } catch (err) {
    console.error('Error loading database, resetting to default:', err);
  }
  saveDb(DEFAULT_DB);
  return DEFAULT_DB;
}

// Save database
function saveDb(data: LocalDb) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving database:', err);
  }
}

// Register an audit event
function addAuditLog(username: string, action: string) {
  const db = loadDb();
  const log = {
    id: String(Date.now() + Math.random()),
    timestamp: new Date().toISOString(),
    username,
    action,
  };
  db.auditLogs.unshift(log); // newest first
  saveDb(db);
}

async function startServer() {
  initDirectories();
  const app = express();
  
  // Moderate payload sizes for spreadsheet imports
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // --- API ROUTING ---

  // Auth Endpoint
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    const db = loadDb();
    const user = db.users.find(u => u.username === username);
    
    if (user && user.passwordHash === password) {
      addAuditLog(username, `Logged in successfully as ${user.role}`);
      res.json({ success: true, username: user.username, role: user.role });
    } else {
      addAuditLog(username || 'anonymous', `Failed login attempt`);
      res.status(401).json({ success: false, message: 'Invalid username or password' });
    }
  });

  // Audit Logs (accessible by Admin/Manager)
  app.get('/api/audit-logs', (req, res) => {
    const db = loadDb();
    res.json(db.auditLogs);
  });

  // Save Audit Log
  app.post('/api/audit-logs', (req, res) => {
    const { username, action } = req.body;
    addAuditLog(username || 'system', action || 'Unknown action');
    res.json({ success: true });
  });

  // Get Manufacturer Folders & File Counts
  app.get('/api/manufacturers', (req, res) => {
    const db = loadDb();
    const manufacturersList = db.manufacturers || ['ABB', 'Siemens', 'Schneider', 'Honeywell', 'Emerson', 'Yokogawa', 'Others'];
    
    const summary = manufacturersList.map((mfg) => {
      const mfgDir = path.join(DIRS.manufacturers, mfg);
      if (!fs.existsSync(mfgDir)) {
        try {
          fs.mkdirSync(mfgDir, { recursive: true });
        } catch (e) {
          console.error(`Error building directory for ${mfg}:`, e);
        }
      }
      let fileCount = 0;
      if (fs.existsSync(mfgDir)) {
        fileCount = fs.readdirSync(mfgDir).filter(f => fs.statSync(path.join(mfgDir, f)).isFile()).length;
      }
      
      const rowCount = db.partPrices.filter(p => p.manufacturer.toLowerCase() === mfg.toLowerCase()).length;
      
      return {
        name: mfg,
        folderPath: `Tender_System/Manufacturers/${mfg}`,
        fileCount,
        rowCount,
        lastUpdated: new Date().toISOString()
      };
    });
    
    res.json(summary);
  });

  // Add a new manufacturer
  app.post('/api/manufacturers/add', (req, res) => {
    const { name, username } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Manufacturer name is required' });
    }
    const cleanName = name.trim();
    const db = loadDb();
    
    if (!db.manufacturers) {
      db.manufacturers = ['ABB', 'Siemens', 'Schneider', 'Honeywell', 'Emerson', 'Yokogawa', 'Others'];
    }
    
    // Case-insensitive check
    if (db.manufacturers.some(m => m.toLowerCase() === cleanName.toLowerCase())) {
      return res.status(400).json({ error: 'Manufacturer already exists' });
    }
    
    db.manufacturers.push(cleanName);
    const mfgDir = path.join(DIRS.manufacturers, cleanName);
    if (!fs.existsSync(mfgDir)) {
      try {
        fs.mkdirSync(mfgDir, { recursive: true });
      } catch (e) {
        console.error('Failed to create directory:', e);
      }
    }
    
    addAuditLog(username || 'system', `Added new manufacturer: ${cleanName}`);
    saveDb(db);
    res.json({ success: true, manufacturers: db.manufacturers });
  });

  // Rename a manufacturer
  app.post('/api/manufacturers/rename', (req, res) => {
    const { oldName, newName, username } = req.body;
    if (!oldName || !newName || !oldName.trim() || !newName.trim()) {
      return res.status(400).json({ error: 'Both old and new names are required' });
    }
    const cleanOld = oldName.trim();
    const cleanNew = newName.trim();
    const db = loadDb();
    
    if (!db.manufacturers) {
      db.manufacturers = ['ABB', 'Siemens', 'Schneider', 'Honeywell', 'Emerson', 'Yokogawa', 'Others'];
    }
    
    const idx = db.manufacturers.findIndex(m => m.toLowerCase() === cleanOld.toLowerCase());
    if (idx === -1) {
      return res.status(404).json({ error: 'Source manufacturer not found' });
    }
    
    if (db.manufacturers.some(m => m.toLowerCase() === cleanNew.toLowerCase() && m.toLowerCase() !== cleanOld.toLowerCase())) {
      return res.status(400).json({ error: 'New manufacturer name already exists' });
    }
    
    // Rename in list
    db.manufacturers[idx] = cleanNew;
    
    // Attempt physical rename of folder
    const oldPath = path.join(DIRS.manufacturers, cleanOld);
    const newPath = path.join(DIRS.manufacturers, cleanNew);
    if (fs.existsSync(oldPath)) {
      try {
        fs.renameSync(oldPath, newPath);
      } catch (e) {
        console.error('Failed to rename physical directory:', e);
      }
    } else if (!fs.existsSync(newPath)) {
      try {
        fs.mkdirSync(newPath, { recursive: true });
      } catch (e) {
        console.error('Failed to create physical directory:', e);
      }
    }
    
    // Update partPrices references
    db.partPrices.forEach(p => {
      if (p.manufacturer.toLowerCase() === cleanOld.toLowerCase()) {
        p.manufacturer = cleanNew;
      }
    });
    
    // Update active and older tender items
    db.tenders.forEach(t => {
      if (t.items && Array.isArray(t.items)) {
        t.items.forEach((item: any) => {
          if (String(item.manufacturer || '').toLowerCase() === cleanOld.toLowerCase()) {
            item.manufacturer = cleanNew;
          }
        });
      }
      if (t.versions && Array.isArray(t.versions)) {
        t.versions.forEach((v: any) => {
          if (v.items && Array.isArray(v.items)) {
            v.items.forEach((item: any) => {
              if (String(item.manufacturer || '').toLowerCase() === cleanOld.toLowerCase()) {
                item.manufacturer = cleanNew;
              }
            });
          }
        });
      }
    });
    
    addAuditLog(username || 'system', `Renamed manufacturer ${cleanOld} to ${cleanNew}`);
    saveDb(db);
    res.json({ success: true, manufacturers: db.manufacturers });
  });

  // Merge manufacturers
  app.post('/api/manufacturers/merge', (req, res) => {
    const { sourceName, targetName, username } = req.body;
    if (!sourceName || !targetName || !sourceName.trim() || !targetName.trim()) {
      return res.status(400).json({ error: 'Both source and target names are required' });
    }
    const cleanSource = sourceName.trim();
    const cleanTarget = targetName.trim();
    if (cleanSource.toLowerCase() === cleanTarget.toLowerCase()) {
      return res.status(400).json({ error: 'Source and target manufacturer cannot be the same' });
    }
    
    const db = loadDb();
    if (!db.manufacturers) {
      db.manufacturers = ['ABB', 'Siemens', 'Schneider', 'Honeywell', 'Emerson', 'Yokogawa', 'Others'];
    }
    
    const sourceIdx = db.manufacturers.findIndex(m => m.toLowerCase() === cleanSource.toLowerCase());
    const targetIdx = db.manufacturers.findIndex(m => m.toLowerCase() === cleanTarget.toLowerCase());
    
    if (sourceIdx === -1) {
      return res.status(404).json({ error: 'Source manufacturer not found' });
    }
    if (targetIdx === -1) {
      return res.status(404).json({ error: 'Target manufacturer not found' });
    }
    
    // Remove source from list
    db.manufacturers.splice(sourceIdx, 1);
    
    // Merge physical files
    const sourcePath = path.join(DIRS.manufacturers, cleanSource);
    const targetPath = path.join(DIRS.manufacturers, cleanTarget);
    if (fs.existsSync(sourcePath)) {
      try {
        const files = fs.readdirSync(sourcePath);
        files.forEach(f => {
          const sFile = path.join(sourcePath, f);
          const tFile = path.join(targetPath, f);
          if (!fs.existsSync(tFile)) {
            fs.renameSync(sFile, tFile);
          } else {
            const parsedName = path.parse(f);
            const renamedFile = path.join(targetPath, `${parsedName.name}_merged_${Date.now()}${parsedName.ext}`);
            fs.renameSync(sFile, renamedFile);
          }
        });
        fs.rmdirSync(sourcePath);
      } catch (e) {
        console.error('Failed to merge directories physically:', e);
      }
    }
    
    // Update database records
    db.partPrices.forEach(p => {
      if (p.manufacturer.toLowerCase() === cleanSource.toLowerCase()) {
        p.manufacturer = cleanTarget;
      }
    });
    
    db.tenders.forEach(t => {
      if (t.items && Array.isArray(t.items)) {
        t.items.forEach((item: any) => {
          if (String(item.manufacturer || '').toLowerCase() === cleanSource.toLowerCase()) {
            item.manufacturer = cleanTarget;
          }
        });
      }
      if (t.versions && Array.isArray(t.versions)) {
        t.versions.forEach((v: any) => {
          if (v.items && Array.isArray(v.items)) {
            v.items.forEach((item: any) => {
              if (String(item.manufacturer || '').toLowerCase() === cleanSource.toLowerCase()) {
                item.manufacturer = cleanTarget;
              }
            });
          }
        });
      }
    });
    
    addAuditLog(username || 'system', `Merged manufacturer ${cleanSource} into ${cleanTarget}`);
    saveDb(db);
    res.json({ success: true, manufacturers: db.manufacturers });
  });

  // Get active Exchange rates & rate change history master
  app.get('/api/exchange-rates', (req, res) => {
    const db = loadDb();
    res.json({
      rates: db.exchangeRates,
      history: db.exchangeRateHistory || [],
    });
  });

  // Update Exchange rate values & add snapshot record
  app.post('/api/exchange-rates', (req, res) => {
    const { rates, notes, username } = req.body;
    if (!rates || typeof rates !== 'object') {
      return res.status(400).json({ error: 'Rates map is required' });
    }
    
    const db = loadDb();
    const previousRates = { ...db.exchangeRates };
    db.exchangeRates = {
      ...previousRates,
      ...rates,
      KWD: 1.0, // Force base currency KWD to always remain 1.0
    };
    
    if (!db.exchangeRateHistory) {
      db.exchangeRateHistory = [];
    }
    
    db.exchangeRateHistory.unshift({
      timestamp: new Date().toISOString(),
      rates: { ...db.exchangeRates },
      username: username || 'system',
      notes: notes || 'Exchange Rates manual edit.',
    });
    
    if (db.exchangeRateHistory.length > 200) {
      db.exchangeRateHistory = db.exchangeRateHistory.slice(0, 200);
    }
    
    addAuditLog(username || 'system', `Updated exchange rates master: ${Object.keys(rates).join(', ')}`);
    saveDb(db);
    res.json({ success: true, rates: db.exchangeRates, history: db.exchangeRateHistory });
  });

  // Import manufacturer pricing excel database
  app.post('/api/manufacturers/import-parts', (req, res) => {
    const { manufacturer, parts, fileName, fileBase64, username } = req.body;
    if (!manufacturer || !Array.isArray(parts)) {
      return res.status(400).json({ error: 'Missing manufacturer or parts array' });
    }

    const db = loadDb();
    
    // 1. Remove existing part numbers for this specific manufacturer to overwrite-update
    const filteredPrices = db.partPrices.filter(
      p => p.manufacturer.toLowerCase() !== manufacturer.toLowerCase()
    );
    
    // 2. Append newly parsed parts
    const parsedParts = parts.map(p => ({
      partNumber: String(p.partNumber || '').trim(),
      description: String(p.description || '').trim(),
      manufacturer: manufacturer,
      uom: String(p.uom || 'PCS').trim(),
      packSize: String(p.packSize || '1').trim(),
      unitPrice: Number(p.unitPrice || 0),
      currency: String(p.currency || 'USD').toUpperCase().trim(),
    })).filter(p => p.partNumber); // skip empties
    
    db.partPrices = [...filteredPrices, ...parsedParts];
    saveDb(db);

    // 3. Save standard physical file copy inside target folder
    if (fileName && fileBase64) {
      try {
        const targetDir = path.join(DIRS.manufacturers, manufacturer);
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }
        const filePath = path.join(targetDir, fileName);
        const buffer = Buffer.from(fileBase64, 'base64');
        fs.writeFileSync(filePath, buffer);
      } catch (err) {
        console.error('Failed to write physical backup spreadsheet file:', err);
      }
    }

    addAuditLog(username || 'system', `Imported ${parsedParts.length} pricing rows for ${manufacturer}`);
    res.json({ success: true, count: parsedParts.length });
  });

  // Fast Part Search Suggestion Engine
  app.get('/api/search/parts', (req, res) => {
    const { query } = req.query;
    if (!query) return res.json([]);
    
    const db = loadDb();
    const queryStr = String(query).replace(/[\s-]/g, '').toLowerCase();
    
    // Quick search against db.partPrices using smart character filtering
    const matches = db.partPrices.filter((p) => {
      const normalizedItemPart = p.partNumber.replace(/[\s-]/g, '').toLowerCase();
      const normalizedDescription = p.description.toLowerCase();
      return normalizedItemPart.includes(queryStr) || normalizedDescription.includes(queryStr);
    });
    
    // Take top 25 matches for high performance smart recommendation
    res.json(matches.slice(0, 25));
  });

  // Smart Historical Quotation Pricing (Search by partNumber and show previous 5 quotations)
  app.get('/api/search/history', (req, res) => {
    const { partNumber } = req.query;
    if (!partNumber) return res.json([]);
    
    const db = loadDb();
    const targetPart = String(partNumber).replace(/[\s-]/g, '').toLowerCase();
    
    const historyList: any[] = [];
    
    // Loop through all tenders and their current / older versions to fetch quotation price points
    db.tenders.forEach((tender) => {
      // Look at items in current tender state
      tender.items.forEach((item: any) => {
        const itemPart = String(item.partNumber || '').replace(/[\s-]/g, '').toLowerCase();
        if (itemPart === targetPart) {
          historyList.push({
            partNumber: item.partNumber,
            description: item.description,
            manufacturer: item.manufacturer,
            uom: item.uom,
            packSize: item.packSize,
            unitCost: item.unitCost,
            currency: item.currency,
            shipping: item.shipping,
            clearance: item.clearance,
            landedCost: item.landedCost,
            marginPercent: item.marginPercent,
            sellingPrice: item.sellingPrice,
            totalValue: item.totalValue,
            tenderNumber: tender.tenderNumber,
            customerName: tender.header.customerName,
            date: tender.updatedAt || tender.createdAt,
            status: tender.status,
          });
        }
      });
    });
    
    // Sort chronologically (latest first) and take top 10 historical records
    historyList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    res.json(historyList.slice(0, 5));
  });

  // Get Tenders List
  app.get('/api/tenders', (req, res) => {
    const db = loadDb();
    res.json(db.tenders);
  });

  // Get single Tender with options for version extraction
  app.get('/api/tenders/:tenderNumber', (req, res) => {
    const { tenderNumber } = req.params;
    const db = loadDb();
    const tender = db.tenders.find(t => t.tenderNumber === tenderNumber);
    if (!tender) return res.status(404).json({ error: 'Tender not found' });
    res.json(tender);
  });

  // Create or Update a Tender (with auto Version snapshotting)
  app.post('/api/tenders', (req, res) => {
    const { tender, username, actionDescription } = req.body;
    if (!tender || !tender.tenderNumber) {
      return res.status(400).json({ error: 'Invalid tender payload' });
    }

    const db = loadDb();
    const tNum = tender.tenderNumber;
    const existingIndex = db.tenders.findIndex(t => t.tenderNumber === tNum);
    const rightNow = new Date().toISOString();

    let savedTender: any;

    if (existingIndex > -1) {
      const prevTender = db.tenders[existingIndex];
      // Increment Version control logic
      const isHeaderChanged = JSON.stringify(prevTender.header) !== JSON.stringify(tender.header);
      const isItemsChanged = JSON.stringify(prevTender.items) !== JSON.stringify(tender.items);
      let newVersionNum = prevTender.currentVersion || 1;
      let versions = prevTender.versions || [];

      if (isHeaderChanged || isItemsChanged) {
        // Increment version number
        newVersionNum += 1;
        
        // Save previous snapshot into versions list
        const snapshot = {
          versionId: prevTender.currentVersion || 1,
          timestamp: prevTender.updatedAt || prevTender.createdAt || rightNow,
          updatedBy: username || 'system',
          description: actionDescription || `Update Tender - V${prevTender.currentVersion || 1}`,
          header: prevTender.header,
          items: prevTender.items,
        };
        versions = [...versions, snapshot];
      }

      savedTender = {
        ...prevTender, // preserve some base data
        ...tender,
        currentVersion: newVersionNum,
        versions: versions,
        updatedAt: rightNow,
      };

      db.tenders[existingIndex] = savedTender;
      addAuditLog(username || 'system', `Updated Tender ${tNum} to V${newVersionNum}`);
    } else {
      // Creating newly initialized tender (V1)
      savedTender = {
        ...tender,
        currentVersion: 1,
        versions: [],
        createdAt: rightNow,
        updatedAt: rightNow,
        status: tender.status || 'Draft',
      };
      db.tenders.push(savedTender);
      addAuditLog(username || 'system', `Created New Tender ${tNum}`);
    }

    saveDb(db);
    
    // Save backup copies physically in the Tenders folder as static record files
    try {
      const filepath = path.join(DIRS.tenders, `tender_${tNum}_v${savedTender.currentVersion}.json`);
      fs.writeFileSync(filepath, JSON.stringify(savedTender, null, 2));
    } catch (err) {
      console.error('Failed to write physical static tender version record file:', err);
    }

    res.json(savedTender);
  });

  // Restore/Revert to an older version of Tender
  app.post('/api/tenders/:tenderNumber/restore-version', (req, res) => {
    const { tenderNumber } = req.params;
    const { versionId, username } = req.body;
    
    const db = loadDb();
    const existingIndex = db.tenders.findIndex(t => t.tenderNumber === tenderNumber);
    if (existingIndex === -1) {
      return res.status(404).json({ error: 'Tender not found' });
    }
    
    const tender = db.tenders[existingIndex];
    const targetVersion = tender.versions.find((v: any) => v.versionId === Number(versionId));
    if (!targetVersion) {
      return res.status(404).json({ error: 'Version not found in history' });
    }
    
    // Create pre-restore snapshot of current state to ensure full undo potential
    const preRestoreSnapshot = {
      versionId: tender.currentVersion,
      timestamp: new Date().toISOString(),
      updatedBy: username || 'system',
      description: `State prior to restoring V${versionId}`,
      header: tender.header,
      items: tender.items
    };
    
    // Overwrite the current active tender variables with the chosen version parameters
    const restoredTender = {
      ...tender,
      header: targetVersion.header,
      items: targetVersion.items,
      currentVersion: tender.currentVersion + 1, // continuous monotonic version bump
      versions: [...tender.versions, preRestoreSnapshot],
      updatedAt: new Date().toISOString()
    };
    
    db.tenders[existingIndex] = restoredTender;
    saveDb(db);
    
    addAuditLog(username || 'system', `Restored Tender ${tenderNumber} to snapshot configuration V${versionId}`);
    res.json(restoredTender);
  });

  // Update Tender Status
  app.patch('/api/tenders/:tenderNumber/status', (req, res) => {
    const { tenderNumber } = req.params;
    const { status, username } = req.body;
    
    const db = loadDb();
    const existingIndex = db.tenders.findIndex(t => t.tenderNumber === tenderNumber);
    if (existingIndex === -1) return res.status(404).json({ error: 'Tender not found' });
    
    db.tenders[existingIndex].status = status;
    db.tenders[existingIndex].updatedAt = new Date().toISOString();
    saveDb(db);
    
    addAuditLog(username || 'system', `Set status of Tender ${tenderNumber} to ${status}`);
    res.json(db.tenders[existingIndex]);
  });

  // Delete a Tender
  app.delete('/api/tenders/:tenderNumber', (req, res) => {
    const { tenderNumber } = req.params;
    const { username } = req.query;
    
    const db = loadDb();
    const filtered = db.tenders.filter(t => t.tenderNumber !== tenderNumber);
    if (filtered.length === db.tenders.length) {
      return res.status(404).json({ error: 'Tender not found' });
    }
    
    db.tenders = filtered;
    saveDb(db);
    
    addAuditLog(String(username || 'system'), `Deleted Tender ${tenderNumber}`);
    res.json({ success: true });
  });

  // Backups: Create backup file
  app.post('/api/backup/create', (req, res) => {
    const { username } = req.body;
    const db = loadDb();
    
    const formattedDate = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `backup_${formattedDate}.json`;
    const targetFilePath = path.join(DIRS.backup, backupName);
    
    try {
      fs.writeFileSync(targetFilePath, JSON.stringify(db, null, 2), 'utf-8');
      addAuditLog(username || 'system', `Created database backup: ${backupName}`);
      res.json({ success: true, backupName });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to write backup snapshot file' });
    }
  });

  // Backups: List Backups
  app.get('/api/backup/list', (req, res) => {
    try {
      const files = fs.readdirSync(DIRS.backup).filter(f => f.startsWith('backup_') && f.endsWith('.json'));
      const details = files.map((file) => {
        const fullPath = path.join(DIRS.backup, file);
        const stats = fs.statSync(fullPath);
        return {
          fileName: file,
          createdAt: stats.mtime.toISOString(),
          sizeBytes: stats.size,
        };
      });
      // Newest backup first
      details.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      res.json(details);
    } catch (err) {
      res.status(500).json({ error: 'Failed to read backup directories' });
    }
  });

  // Backups: Restore Backup file
  app.post('/api/backup/restore', (req, res) => {
    const { fileName, username } = req.body;
    if (!fileName) return res.status(400).json({ error: 'Missing backup fileName' });
    
    const targetPath = path.join(DIRS.backup, fileName);
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Specified backup file does not exist' });
    }
    
    try {
      const content = fs.readFileSync(targetPath, 'utf-8');
      // Validate JSON formatting
      const restoredData = JSON.parse(content);
      
      // Save over DB
      saveDb(restoredData);
      addAuditLog(username || 'system', `Restored database to configuration backup: ${fileName}`);
      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to recover backup details' });
    }
  });

  // Interactive PDF/Excel templates can be easily generated directly inside the React Client!
  // This avoids complex server side PDF drivers, making it purely offline browser-compatible.

  // --- VITE INTERPRETATION & STATIC SITES INTEGRATION ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server successfully started on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Fatal crash on startup:', err);
});
