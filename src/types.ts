/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'Admin' | 'Manager' | 'Viewer';

export interface User {
  username: string;
  role: UserRole;
  password?: string; // used in Auth database representation
}

export interface AuditLog {
  id: string;
  timestamp: string;
  username: string;
  action: string;
}

export interface Manufacturer {
  name: string;
  folderPath: string;
  fileCount: number;
  rowCount: number;
  lastUpdated: string;
}

export interface PartPrice {
  partNumber: string;
  description: string;
  manufacturer: string;
  uom: string;
  packSize: string; // e.g., "100 ML", "200 Litres", "1 Box = 10 PCS"
  unitPrice: number; // Cost of the pack
  currency: string;
}

export interface ChargeConfig {
  type: 'fixed' | 'percent' | 'both';
  fixedAmount: number;
  percentage: number;
}

export interface TenderHeader {
  tenderNumber: string;
  tenderDescription: string;
  customerName: string;
  expiryDate: string;
  rfqDate: string;
  manufacturerName: string;
  currency: string;
  exchangeRate: number;
  
  // Dynamic header-level charges configuration
  shipping: ChargeConfig;
  clearance: ChargeConfig;
  
  profitMarginPercent: number;
  discountPercent: number;
  notes: string;

  // Exchange rate locking mechanism
  isRatesLocked?: boolean;
  lockedRates?: Record<string, number>;
}

export interface TenderItem {
  id: string;
  slNo: number;
  partNumber: string;
  description: string;
  manufacturer: string;
  uom: string;
  packSize: string;
  manufacturerQty: number; // how original packs are counted
  requiredQty: number;     // required quantity by customer
  unitCost: number;       // base manufacturer price per pack (Pack Price)
  unitPrice: number;      // unit price = unitCost / packSize multiplier
  currency: string;       // manufacturer currency
  
  // Row calculation results or dynamic overwrites
  shipping: number;
  clearance: number;
  landedCost: number;     // unit landed cost in KWD
  marginPercent: number;
  discountPercent?: number; // item-specific discount percentage
  sellingPrice: number;   // unit selling price in KWD
  totalValue: number;     // total value (equals total selling price in KWD)
  remarks: string;

  // Added fields for specific Excel structures
  exchangeRate?: number;
  shippingPercent?: number;
  clearancePercent?: number;
  unitLandedCost?: number;
  totalLandedCost?: number;
  unitSellingPrice?: number;
  totalSellingPrice?: number;
  
  // Cell styling & Excel-like metadata
  cellColors?: Record<string, string>; // column -> color
  comments?: Record<string, string>;   // column -> comment text
}

export interface TenderVersion {
  versionId: number; // e.g., 1, 2, 3
  timestamp: string;
  updatedBy: string;
  description: string; // change descriptions
  header: TenderHeader;
  items: TenderItem[];
}

export interface Tender {
  tenderNumber: string;
  header: TenderHeader;
  items: TenderItem[];
  currentVersion: number;
  versions: TenderVersion[];
  createdAt: string;
  updatedAt: string;
  status: 'Draft' | 'Submitted' | 'Won' | 'Lost';
}

export interface HistoricalPriceResult {
  partNumber: string;
  description: string;
  manufacturer: string;
  uom: string;
  packSize: string;
  unitCost: number;
  currency: string;
  shipping: number;
  clearance: number;
  landedCost: number;
  marginPercent: number;
  sellingPrice: number;
  totalValue: number;
  tenderNumber: string;
  customerName: string;
  date: string;
  status: string;
}

export interface DashboardStats {
  activeTenders: number;
  expiringTenders: number;
  submittedQuotations: number;
  totalQuotedValue: number; // In base currency, e.g. USD
  winRatio: number;
  topManufacturers: { name: string; value: number }[];
  mostUsedParts: { partNumber: string; count: number; description: string }[];
}
