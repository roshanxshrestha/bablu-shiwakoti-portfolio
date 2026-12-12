/** @file Zero-dependency RFC 4180 CSV parser. */

/** Splits CSV text into a matrix of raw cell strings. */
function toMatrix(text) {
  const matrix = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (quoted) throw new Error("Malformed CSV: unterminated quoted field");
  if (cell !== "" || row.length) {
    row.push(cell);
    matrix.push(row);
  }
  return matrix;
}

/**
 * Parses CSV into objects keyed by header. Values are trimmed, blank rows
 * are skipped and columns without a header are ignored.
 * @param {string} csvText
 * @returns {Array<Record<string, string>>}
 */
export function parseCSV(csvText) {
  const [head = [], ...body] = toMatrix(
    String(csvText ?? "").replace(/^\uFEFF/, ""),
  );
  const headers = head.map((h) => h.trim());
  return body
    .filter((cells) => cells.some((c) => c.trim() !== ""))
    .map((cells) =>
      Object.fromEntries(
        headers.map((h, i) => [h, (cells[i] ?? "").trim()]).filter(([h]) => h),
      ),
    );
}

/**
 * Flattens `key,value` rows. Keys are normalised: "Full Name" becomes "full_name".
 * @param {Array<Record<string, string>>} rows
 * @returns {Record<string, string>}
 */
export function parseKeyValueSheet(rows) {
  return Object.fromEntries(
    rows
      .map((row) => {
        const r = Object.fromEntries(
          Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]),
        );
        return [
          (r.key ?? "").toLowerCase().replace(/\s+/g, "_"),
          r.value ?? "",
        ];
      })
      .filter(([key]) => key),
  );
}
