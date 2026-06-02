/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Parses pack size strings to extract numeric capacity and primary unit
 * Examples:
 * - "100 ML" -> { size: 100, unit: "ML" }
 * - "1 Drum = 200 Litres" -> { size: 200, unit: "Litres" }
 * - "1 Box = 10 PCS" -> { size: 10, unit: "PCS" }
 * - "50 KG" -> { size: 50, unit: "KG" }
 * - "Standard Item" -> { size: 1, unit: "PCS" }
 */
export function parsePackSize(packSizeStr: string): { size: number; unit: string } {
  const normalized = String(packSizeStr || '').trim().toUpperCase();
  if (!normalized) {
    return { size: 1, unit: 'PCS' };
  }

  // Check for equality-based nested definition: "1 DRUM = 200 LITRES" or "1 BOX = 10 PCS"
  if (normalized.includes('=')) {
    const parts = normalized.split('=');
    const rightSide = parts[1].trim();
    return parsePackSizeValue(rightSide);
  }

  return parsePackSizeValue(normalized);
}

function parsePackSizeValue(valStr: string): { size: number; unit: string } {
  // Regex to find a number first, then optional letters
  const numRegex = /^(\d+(?:\.\d+)?)\s*([A-Z]*)/i;
  const match = valStr.match(numRegex);
  
  if (match) {
    const size = parseFloat(match[1]);
    const unit = match[2] || 'PCS';
    return { size: size > 0 ? size : 1, unit };
  }

  // Fallback regex to search for any number in the string
  const anyNumMatch = valStr.match(/(\d+(?:\.\d+)?)/);
  if (anyNumMatch) {
    const size = parseFloat(anyNumMatch[1]);
    return { size: size > 0 ? size : 1, unit: 'PCS' };
  }

  return { size: 1, unit: 'PCS' };
}

/**
 * Intelligently calculates packaging requirements, unit price, and cost allocations.
 */
export function calculateUomMetrics(params: {
  packSizeStr: string;
  requiredQty: number;
  unitCost: number; // Cost of the active pack/unit
}) {
  const { packSizeStr, requiredQty, unitCost } = params;
  
  const { size: packCapacity, unit } = parsePackSize(packSizeStr);
  
  // Calculate equivalent packs needed (always round UP to full pack container sizes)
  const reqQty = requiredQty > 0 ? requiredQty : 0;
  const rawPacks = reqQty / packCapacity;
  const packsRequired = Math.max(1, Math.ceil(rawPacks));
  
  // Base cost per single unit (e.g. price per 1 ML)
  const unitCostPerPiece = packCapacity > 0 ? unitCost / packCapacity : unitCost;
  
  // Total cost based on actual integers packs purchased
  const totalMfgCost = packsRequired * unitCost;

  return {
    packCapacity,
    packUnit: unit,
    packsRequired,
    unitCostPerPiece,
    totalMfgCost,
  };
}

/**
 * Excel-Style Simple Formula Evaluator for the spreadsheet grid
 * Support standard calculations (looks at formula string e.g. "=SUM(A1:B1)", or simply multiplies custom math)
 */
export function evaluateExcelFormula(
  formulaStr: string,
  gridData: Array<Record<string, any>>
): string | number {
  if (!formulaStr.startsWith('=')) {
    return formulaStr;
  }
  
  const formula = formulaStr.toUpperCase().substring(1).trim();
  
  try {
    // 1. SUM function e.g. "=SUM(colA, colB)" or custom columns sum
    if (formula.startsWith('SUM(') && formula.endsWith(')')) {
      const argsStr = formula.substring(4, formula.length - 1);
      const parts = argsStr.split(',').map(s => s.trim());
      
      let sum = 0;
      parts.forEach((part) => {
        // Check if argument represents a literal number
        if (!isNaN(Number(part))) {
          sum += Number(part);
        } else {
          // Add up values in current column from all items
          gridData.forEach((row) => {
            const val = parseFloat(row[part.toLowerCase()]);
            if (!isNaN(val)) {
              sum += val;
            }
          });
        }
      });
      return sum;
    }
    
    // 2. Proportional multiplication e.g. "=A*B"
    if (formula.includes('*')) {
      const parts = formula.split('*').map(s => s.trim());
      let product = 1;
      let hasValidRef = false;
      
      parts.forEach((part) => {
        if (!isNaN(Number(part))) {
          product *= Number(part);
          hasValidRef = true;
        }
      });
      return hasValidRef ? product : 0;
    }

    // Direct mathematical expression evaluator (safely filtered)
    const sanitized = formula.replace(/[^0-9+\-*/().]/g, '');
    if (sanitized) {
      // safe evaluation
      const evalFn = new Function(`return (${sanitized});`);
      return evalFn() || 0;
    }
  } catch (err) {
    return '#VALUE!';
  }
  
  return '#REF!';
}
