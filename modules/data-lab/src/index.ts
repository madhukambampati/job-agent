import type { ToolEntry } from "@platform/core";

const common = { privacy: "local-only", offline: true, status: "available", processing: "On this device" } as const;
const EXCEL = ["read-excel-file (MIT)", "write-excel-file (MIT)"];
const EXCEL_LIMITS = [
  "Not for .xls, .xlsb or password-protected workbooks.",
  "Values only: formulas become their saved result; colours, charts and macros are dropped.",
  "Dates are written as 2026-01-31. Up to 50 MB per workbook and 2 million cells per sheet.",
];

export const tools: ToolEntry[] = [
  { ...common, id: "excel-converter", name: "Excel Converter", route: "/excel-converter", category: "files",
    description: "Convert Excel workbooks to CSV or JSON, and CSV or JSON files to Excel, on your device. Choose one sheet or save them all.",
    keywords: ["excel", "xlsx", "excel to csv", "csv to excel", "excel to json", "json to excel", "spreadsheet", "convert excel", "sheet", "xls", "ఎక్సెల్", "एक्सेल"],
    formats: { input: ["xlsx", "xlsm", "csv", "tsv", "json"], output: ["csv", "tsv", "json", "xlsx", "zip"] }, browserRequirements: [], dependencies: EXCEL, knownLimitations: EXCEL_LIMITS },
  { ...common, id: "excel-to-csv", variantOf: "excel-converter", name: "Excel to CSV", route: "/excel-to-csv", category: "files",
    description: "Save the sheets of an Excel workbook as CSV files, with a comma, semicolon or tab between values.",
    keywords: ["excel to csv", "xlsx to csv", "export csv", "save excel as csv"],
    formats: { input: ["xlsx", "xlsm"], output: ["csv", "tsv", "json", "zip"] }, browserRequirements: [], dependencies: EXCEL, knownLimitations: EXCEL_LIMITS },
  { ...common, id: "csv-to-excel", variantOf: "excel-converter", name: "CSV to Excel", route: "/csv-to-excel", category: "files",
    description: "Turn CSV or JSON files into one Excel workbook with a sheet for each file. Codes such as 007 and long ID numbers stay exact.",
    keywords: ["csv to excel", "csv to xlsx", "json to excel", "make excel file", "import csv"],
    formats: { input: ["csv", "tsv", "json"], output: ["xlsx"] }, browserRequirements: [], dependencies: EXCEL,
    knownLimitations: ["Text is saved as text, never as a formula.", "Up to 20 files of 20 MB each, and 2 million cells per sheet."] },
  { ...common, id: "python-playground", name: "Python Playground", route: "/python-playground", category: "learn",
    description: "Write and run Python 3.14 in your browser, with input, clear error messages and practice examples. Nothing to install and no account.",
    keywords: ["python", "run python", "python online", "compiler", "learn python", "పైథాన్", "पायथन"],
    formats: { input: [], output: [] }, browserRequirements: ["WebAssembly", "Web Workers"], dependencies: ["pyodide (MPL-2.0)", "CPython (PSF-2.0)"],
    knownLimitations: ["Standard library only: no NumPy or pandas, internet or windows.", "The first run downloads about 14 MB. It then works offline.", "Each run starts fresh. Type answers for input() before you run. Code isn't saved."] },
  { ...common, id: "sql-playground", name: "SQL Playground", route: "/sql-playground", category: "learn",
    description: "Practise SQL on a sample shop database or your own SQLite file, and save results as CSV.",
    keywords: ["sql", "sqlite", "run sql", "learn sql", "database", "query"],
    formats: { input: ["sqlite", "db"], output: ["csv", "sqlite"] }, browserRequirements: ["WebAssembly", "Web Workers"], dependencies: ["sql.js (MIT)", "SQLite (public domain)"],
    knownLimitations: ["Uses SQLite, so some MySQL or PostgreSQL commands differ.", "The sample shop is invented data. Changes last until you close or reset the page; use Save database to keep them.", "Shows the first 1,000 rows of each result. Database files up to 100 MB."] },
];
