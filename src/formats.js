"use strict";

(() => {
  const groups = {
    markdown: ["md", "markdown", "mdown", "mkd", "mdwn"],
    text: ["txt", "log", "json", "xml", "sql", "yaml", "yml", "properties"],
    sheet: ["xls", "xlsx", "csv"],
    word: ["docx"],
    pdf: ["pdf"],
    external: ["doc"],
  };
  const kinds = new Map(Object.entries(groups).flatMap(([kind, list]) => list.map(ext => [ext, kind])));
  const extension = path => /\.([^.\\/]+)$/.exec(path)?.[1].toLowerCase();
  const kind = path => kinds.get(extension(path));
  const writable = path => ["markdown", "text"].includes(kind(path));
  const formats = { groups, extension, kind, writable, extensions: [...kinds.keys()] };
  if (typeof module === "object") module.exports = formats;
  else window.formats = formats;
})();
