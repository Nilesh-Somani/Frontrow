/**
 * RFC-4180 CSV cell escaping with spreadsheet formula-injection neutralization.
 *
 * Neutralizes leading formula trigger characters (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * by prefixing an apostrophe (`'`), and wraps cells containing commas, quotes,
 * CR, or LF in double quotes with doubled internal quotes.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
    let str = value === null || value === undefined ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

/**
 * Serializes a 2D array of CSV rows using CRLF line endings.
 *
 * @param {Array<Array<unknown>>} rows
 * @returns {string}
 */
export function buildCsvContent(rows = []) {
    return rows
        .map((row) => (Array.isArray(row) ? row.map(escapeCsvCell).join(",") : ""))
        .join("\r\n");
}
