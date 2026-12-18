"use strict";

importScripts("../../vendor/readers/@e965/xlsx/dist/xlsx.full.min.js");
let book;
onmessage = ({ data }) => {
  try {
    if (data.bytes) {
      book = XLSX.read(data.bytes, { type: "array", raw: data.csv, codepage: data.csv ? 65001 : undefined,
        cellHTML: false, cellFormula: false, bookVBA: false });
      if (!book.SheetNames.length) throw new Error("文件中没有工作表");
      postMessage({ names: book.SheetNames });
      return;
    }
    const { index, row, col } = data;
    const sheet = book.Sheets[book.SheetNames[index]];
    const end = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]).e : { r: -1, c: -1 };
    const width = end.c + 1, height = end.r + 1;
    const columns = [];
    const rows = [];
    const value = (r, c) => XLSX.utils.format_cell(sheet[XLSX.utils.encode_cell({r,c})]);
    for (let c = col; c < Math.min(col + 50, width); c++) columns.push(XLSX.utils.encode_col(c));
    for (let r = row; r < Math.min(row + 200, height); r++) {
      rows.push(columns.map((_, i) => ({ value: value(r, col + i) })));
    }
    for (const {s,e} of sheet["!merges"] || []) {
      const top = Math.max(row, s.r), bottom = Math.min(row + rows.length - 1, e.r);
      const left = Math.max(col, s.c), right = Math.min(col + columns.length - 1, e.c);
      if (top > bottom || left > right) continue;
      for (let r = top; r <= bottom; r++) rows[r-row].fill(null, left-col, right-col+1);
      rows[top-row][left-col] = { value: value(s.r,s.c), width: right-left+1, height: bottom-top+1 };
    }
    postMessage({ row, col, width, height, rows, columns });
  } catch (error) { postMessage({ error: error.message || "无法打开工作表" }); }
};
