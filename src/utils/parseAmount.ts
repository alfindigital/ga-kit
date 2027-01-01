function toFiniteNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses money entered with either Indonesian or English separators.
 * The original input is never modified; only the returned number is normalized.
 */
export function parseMoney(s: string): number | null {
  if (typeof s !== 'string') return null;

  let value = s.replace(/\s+/g, '');
  if (!value) return null;

  value = value.replace(/^(?:Rp|IDR|USD|\$)/i, '');
  // Someone typing 500.000 passes through "500." on the way.
  value = value.replace(/(\d)[.,]$/, '$1');
  if (!value || !/^[\d.,]+$/.test(value)) return null;

  const hasDot = value.includes('.');
  const hasComma = value.includes(',');

  if (hasDot && hasComma) {
    const decimalSeparator = value.lastIndexOf('.') > value.lastIndexOf(',') ? '.' : ',';
    const thousandsSeparator = decimalSeparator === '.' ? ',' : '.';
    const decimalIndex = value.lastIndexOf(decimalSeparator);
    const integerPart = value.slice(0, decimalIndex);
    const fractionPart = value.slice(decimalIndex + 1);

    if (!/^\d+$/.test(fractionPart) || integerPart.includes(decimalSeparator)) return null;

    const escapedThousandsSeparator = thousandsSeparator === '.' ? '\\.' : ',';
    const thousandsPattern = new RegExp(`^\\d{1,3}(?:${escapedThousandsSeparator}\\d{3})+$`);
    if (!thousandsPattern.test(integerPart)) return null;

    return toFiniteNumber(`${integerPart.split(thousandsSeparator).join('')}.${fractionPart}`);
  }

  if (/^[.,]\d+$/.test(value)) return toFiniteNumber(`0.${value.slice(1)}`);

  const separator = hasDot ? '.' : hasComma ? ',' : null;
  if (!separator) return /^\d+$/.test(value) ? toFiniteNumber(value) : null;

  const parts = value.split(separator);
  if (parts.some((part) => !/^\d+$/.test(part))) return null;

  if (parts.length === 2) {
    const [integerPart, fractionPart] = parts;
    if (Number(integerPart) === 0 || fractionPart.length <= 2) {
      return toFiniteNumber(`${integerPart}.${fractionPart}`);
    }
    // 500.000 is grouped; 500.0000 and 1500.000 are typos we must not guess at.
    return fractionPart.length === 3 && integerPart.length <= 3
      ? toFiniteNumber(`${integerPart}${fractionPart}`)
      : null;
  }

  if (!/^\d{1,3}$/.test(parts[0]) || parts.slice(1).some((part) => part.length !== 3)) {
    return null;
  }

  return toFiniteNumber(parts.join(''));
}

/** Parses percentages and ROAS values; comma and dot always mean decimals. */
export function parseDecimal(s: string): number | null {
  if (typeof s !== 'string') return null;

  let value = s.trim();
  if (!value) return null;

  value = value.replace(/(?:%|x)$/i, '').trim().replace(/(\d)[.,]$/, '$1');
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value)) return null;

  return toFiniteNumber(value.replace(',', '.'));
}
