/**
 * Analytica-Audit Web — Medical Data Cleaning & Multi-Software Export Engine
 * Strictly read-only on raw files: builds a cleaned working copy + full Data_Cleaning_Log.md
 * Exports tailored packages for: SPSS (.csv + .sps syntax), R (.csv + .R script),
 * JASP/Jamovi (.csv), Stata (.csv + .do script), and Clean Excel (.xlsx).
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */

(function (global) {
  "use strict";

  const PHI_COL_RE = /(^|_)(patient_?)?name($|_)|full_?name|national_?id|\bssn\b|phone|mobile|tel($|_)|email|address|\bdob\b|birth_?date|^\s*(ال)?اسم(\s*(المريض|المريضة|بالكامل|الرباعي|الثلاثي|الكامل))?\s*$|اسم[\s_]*(ال)?مريض|(ال)?رقم[\s_]*(ال)?قومي|بطاقة|(ال)?هوية|تليفون|تلفون|هاتف|موبايل|محمول|جوال|واتس|^\s*(ال)?عنوان|محل[\s_]*(ال)?إقامة|السكن|تاريخ[\s_]*(ال)?ميلاد|^\s*(ال)?ميلاد|(ال)?بريد|[اإ]يميل/i;
  const ZERO_IMPOSSIBLE_RE = /^(age|sbp|dbp|systolic|diastolic|weight|wt|height|ht|bmi|hb|hgb|hemoglobin|hct|ph|fbg|fbs|glucose|hba1c)($|_)/i;

  // Common Arabic medical headers -> standard short variable names
  const AR_TERMS = [
    [/^(ال)?(رقم|كود)\s*(ال)?(مريض|حالة|ملف)|^(ال)?مسلسل$|^م$|^(ال)?كود$|^(ال)?رقم$/, "id"],
    [/^(ال)?عمر|^(ال)?سن($|\s)/, "age"],
    [/^(ال)?(نوع|جنس)/, "sex"],
    [/^(ال)?وزن/, "weight"],
    [/^(ال)?طول/, "height"],
    [/مؤشر\s*كتلة|كتلة\s*(ال)?جسم/, "bmi"],
    [/(ال)?ضغط\s*(ال)?انقباضي/, "sbp"],
    [/(ال)?ضغط\s*(ال)?انبساطي/, "dbp"],
    [/^(ال)?ضغط/, "bp"],
    [/(ال)?نبض|ضربات\s*(ال)?قلب/, "heart_rate"],
    [/(ال)?حرارة/, "temperature"],
    [/(ال)?هيموجلوبين|^(ال)?هيموغلوبين/, "hb"],
    [/(ال)?سكر\s*(ال)?صائم/, "fbg"],
    [/(ال)?سكر\s*(ال)?تراكمي/, "hba1c"],
    [/^(ال)?سكر/, "glucose"],
    [/(ال)?كرياتينين/, "creatinine"],
    [/(ال)?صفائح/, "platelets"],
    [/(ال)?تشخيص/, "diagnosis"],
    [/(ال)?مجموعة|(ال)?مجموعه|(ال)?ذراع/, "group"],
    [/(ال)?محافظة|(ال)?مدينة|(ال)?منطقة/, "region"],
    [/(ال)?(حالة|حاله)\s*(ال)?اجتماعية/, "marital_status"],
    [/(ال)?تعليم|(ال)?مؤهل/, "education"],
    [/(ال)?(وظيفة|مهنة|عمل)$/, "occupation"],
    [/(ال)?تدخين|مدخن/, "smoking"],
    [/(ال)?نتيجة|(ال)?مآل/, "outcome"],
    [/(ال)?وفاة/, "death"],
    [/مدة\s*(ال)?(إقامة|اقامة|حجز)/, "length_of_stay"],
    [/^(ال)?تاريخ/, "date"],
  ];
  const AR_LATIN = {
    "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ء": "", "ؤ": "o", "ئ": "e", "ب": "b", "ت": "t", "ث": "th", "ج": "g", "ح": "h", "خ": "kh",
    "د": "d", "ذ": "z", "ر": "r", "ز": "z", "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh",
    "ف": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "ة": "a", "و": "w", "ي": "y", "ى": "a",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  };

  function latinFromArabic(raw) {
    const txt = String(raw || "").replace(/[\u064B-\u0652\u0640]/g, "");
    const term = AR_TERMS.find(([re]) => re.test(txt.trim()));
    if (term) {
      const extra = txt.replace(/[^A-Za-z0-9\s_]/g, " ").trim();
      return extra ? `${term[1]}_${extra}` : term[1];
    }
    return txt.split("").map((ch) => (ch in AR_LATIN ? AR_LATIN[ch] : ch)).join("");
  }

  function sanitizeVarName(raw, target, used) {
    let s = String(raw || "var").trim();
    if (/[\u0600-\u06FF]/.test(s) && target !== "jasp" && target !== "excel") s = latinFromArabic(s);
    if (target === "spss" || target === "stata") {
      s = s.replace(/[^A-Za-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
      if (!s || !/^[A-Za-z]/.test(s)) s = "V_" + s;
      s = s.slice(0, target === "stata" ? 32 : 64).replace(/_$/, "");
    } else if (target === "r") {
      s = s.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
      if (!s || !/^[a-z]/.test(s)) s = "v_" + s;
    } else {
      s = s.replace(/[\u00A0\u200B\uFEFF]/g, "").replace(/\s+/g, "_").trim() || "Var";
    }
    let out = s, k = 2;
    while (used.has(out.toLowerCase())) {
      out = `${s}_${k++}`;
    }
    used.add(out.toLowerCase());
    return out;
  }

  function cleanDataset(arrayBuffer, sheetName, opts) {
    const wb = global.XLSX.read(arrayBuffer, { type: "array", cellDates: true });
    const targetSheet = sheetName && wb.SheetNames.includes(sheetName) ? sheetName : wb.SheetNames[0];
    const ws = wb.Sheets[targetSheet];
    const aoa = global.XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
    if (!aoa || aoa.length < 2) throw new Error("Empty worksheet");

    const log = [];
    const origHeaders = aoa[0].map((h, i) => String(h ?? `Col_${i + 1}`).replace(/[\u00A0\u200B\uFEFF]/g, "").trim());
    // Keep each row's Excel row number so every change can be traced back to the raw file
    const rowPairs = aoa.slice(1).map((r, i) => ({ r, n: i + 2 })).filter((x) => x.r.some((v) => v !== null && String(v).trim() !== ""));
    let rows = rowPairs.map((x) => x.r);
    let rowNums = rowPairs.map((x) => x.n);
    let headers = [...origHeaders];
    const changes = []; // { row, column, before, after, rule }
    const MAX_CHANGES = 50000;
    const showVal = (v) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
    const addChange = (row, column, before, after, rule) => {
      if (changes.length < MAX_CHANGES) changes.push({ row, column, before: showVal(before), after: showVal(after), rule });
    };
    const origRowCount = rows.length;

    // 1. Remove script-export Unnamed: 0 index column
    if (opts.dropUnnamed && headers.length > 0 && (headers[0] === "" || /^unnamed:\s*0$/i.test(headers[0]))) {
      const sample = rows.slice(0, Math.min(15, rows.length)).map((r) => r[0]);
      if (sample.every((v, i) => v === i)) {
        headers = headers.slice(1);
        rows = rows.map((r) => r.slice(1));
        log.push("Removed auto-generated index column (`Unnamed: 0`).");
      }
    }

    // 2. Remove embedded Total/Mean/Summary rows at bottom
    if (opts.removeSummaryRows) {
      let removed = 0;
      while (rows.length > 0) {
        const first = String(rows[rows.length - 1][0] ?? "").trim().toLowerCase();
        if (["total", "sum", "mean", "average", "sd", "median", "summary"].includes(first)) {
          const gone = rows.pop();
          const gn = rowNums.pop();
          addChange(gn, "(whole row)", gone.map(showVal).filter(Boolean).join(" | ").slice(0, 200), "", "Summary row removed");
          removed++;
        } else break;
      }
      if (removed) log.push(`Removed ${removed} embedded summary row(s) (Total/Mean/SD) at bottom of table.`);
    }

    // 3. PHI De-identification (drop PHI columns & pseudonymize ID if present)
    const droppedPhi = [];
    if (opts.removePhi) {
      const keepIdx = [];
      headers.forEach((h, idx) => {
        if (PHI_COL_RE.test(h)) droppedPhi.push(h);
        else keepIdx.push(idx);
      });
      if (droppedPhi.length) {
        headers = keepIdx.map((i) => headers[i]);
        rows = rows.map((r) => keepIdx.map((i) => r[i]));
        log.push(`PHI De-identification: dropped ${droppedPhi.length} direct-identifier column(s): ${droppedPhi.join(", ")}.`);
        droppedPhi.forEach((h) => addChange("(all rows)", h, "(identifier column)", "", "Identifier column removed"));
      }
    }

    // 4. Trim whitespace, invisible Unicode, decimal comma fix, ISO dates, LOD handling, zero->NA
    let trimCount = 0, unicodeCount = 0, commaCount = 0, lodCount = 0, zeroToNaCount = 0, dateCount = 0;
    const lodMode = opts.lodMode || "keep"; // "keep" | "lod_sqrt2" | "lod_half" | "na"

    const cleanCell = (v, h) => {
      if (v === null || v === undefined) return [null, ""];

      if (v instanceof Date && !Number.isNaN(v.getTime())) {
        if (opts.isoDates) {
          dateCount++;
          return [v.toISOString().slice(0, 10), "Date to ISO-8601"];
        }
        return [v, ""];
      }

      const rules = [];
      if (typeof v === "string") {
        const orig = v;
        if (/[\u00A0\u200B\uFEFF]/.test(v)) {
          v = v.replace(/[\u00A0\u200B\uFEFF]/g, " ");
          unicodeCount++;
          rules.push("Invisible characters removed");
        }
        if (opts.trimSpaces) {
          const t = v.replace(/\s+/g, " ").trim();
          if (t !== v || (v !== orig && t !== orig)) { trimCount++; rules.push("Extra spaces trimmed"); }
          v = t;
        }
        if (v === "" || /^(n\/?a|na|null|nil|none|missing|-|--|\.+)$/i.test(v)) return [null, [...rules, "Missing-value text set to blank"].join("; ")];

        // European decimal comma (e.g. "12,5" -> 12.5)
        if (opts.fixDecimalComma && /^-?\d+,\d+$/.test(v)) {
          commaCount++;
          return [Number(v.replace(",", ".")), [...rules, "Decimal comma to dot"].join("; ")];
        }

        // LOD/LOQ censored strings (<0.01, >500)
        const lodMatch = v.match(/^([<>≤≥])\s*(\d+(?:\.\d+)?)$/);
        if (lodMatch && lodMode !== "keep") {
          const sym = lodMatch[1], num = Number(lodMatch[2]);
          lodCount++;
          const rule = [...rules, `Censored lab value (${lodMode})`].join("; ");
          if (lodMode === "na") return [null, rule];
          if (sym === "<" || sym === "≤") {
            return [Number((lodMode === "lod_sqrt2" ? num / Math.SQRT2 : num / 2).toFixed(4)), rule];
          }
          return [num, rule];
        }

        // Numbers typed as text ("13.1") become real numbers; the value itself does not change
        if (/^-?\d+(\.\d+)?$/.test(v)) v = Number(v);
      }

      // Impossible zeros -> missing
      if (opts.zeroToMissing && typeof v === "number" && v === 0 && (ZERO_IMPOSSIBLE_RE.test(h) || ZERO_IMPOSSIBLE_RE.test(latinFromArabic(h)))) {
        zeroToNaCount++;
        return [null, "Impossible zero set to missing"];
      }
      return [v, rules.join("; ")];
    };

    rows = rows.map((r, ri) =>
      headers.map((h, c) => {
        const before = r[c];
        const [after, rule] = cleanCell(before, h);
        if (rule && showVal(before) !== showVal(after)) addChange(rowNums[ri], h, before, after, rule);
        else if (rule && before instanceof Date) addChange(rowNums[ri], h, before, after, rule);
        return after;
      })
    );

    if (unicodeCount) log.push(`Stripped invisible Unicode characters (\\u00A0/\\u200B/BOM) from ${unicodeCount} cell(s).`);
    if (trimCount) log.push(`Trimmed extra whitespace in ${trimCount} cell(s).`);
    if (commaCount) log.push(`Converted European decimal commas to numeric dots in ${commaCount} cell(s).`);
    if (lodCount) log.push(`Handled ${lodCount} censored lab values (< or > LOD/LOQ) using rule: \`${lodMode}\`.`);
    if (zeroToNaCount) log.push(`Recoded ${zeroToNaCount} physiologically impossible zero(s) to Missing (NA).`);
    if (dateCount) log.push(`Standardized ${dateCount} date cells to ISO-8601 (\`YYYY-MM-DD\`).`);

    // 5. Standardize categorical letter-case (Title Case canonicalization per column)
    const catStdCols = [];
    if (opts.standardizeCase) {
      headers.forEach((h, c) => {
        const strVals = rows.map((r) => r[c]).filter((v) => typeof v === "string");
        if (strVals.length >= 5 && strVals.length >= rows.length * 0.5) {
          const uniqRaw = new Set(strVals);
          const lowerMap = new Map();
          strVals.forEach((s) => {
            const k = s.toLowerCase();
            if (!lowerMap.has(k)) lowerMap.set(k, new Map());
            const m = lowerMap.get(k);
            m.set(s, (m.get(s) || 0) + 1);
          });
          if (uniqRaw.size > lowerMap.size && lowerMap.size <= 25) {
            // Pick most frequent original casing as canonical label
            const canon = new Map();
            lowerMap.forEach((counts, k) => {
              const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
              canon.set(k, best);
            });
            rows.forEach((r, ri) => {
              if (typeof r[c] === "string") {
                const nv = canon.get(r[c].toLowerCase()) || r[c];
                if (nv !== r[c]) addChange(rowNums[ri], h, r[c], nv, "Category spelling unified");
                r[c] = nv;
              }
            });
            catStdCols.push(`${h} (${uniqRaw.size} → ${lowerMap.size} levels)`);
          }
        }
      });
      if (catStdCols.length) log.push(`Unified inconsistent category casing in: ${catStdCols.join(", ")}.`);
    }

    // 6. Remove Exact Duplicate Rows
    let dupRemoved = 0;
    if (opts.removeDuplicates) {
      const seen = new Map();
      const deduped = [];
      const dedupedNums = [];
      rows.forEach((r, ri) => {
        const key = r.map((v) => (v === null ? "" : String(v))).join("\u001F");
        if (seen.has(key)) {
          dupRemoved++;
          addChange(rowNums[ri], "(whole row)", `Same as Excel row ${seen.get(key)}`, "", "Duplicate row removed");
        } else { seen.set(key, rowNums[ri]); deduped.push(r); dedupedNums.push(rowNums[ri]); }
      });
      rows = deduped;
      rowNums = dedupedNums;
      if (dupRemoved) log.push(`Removed ${dupRemoved} exact duplicate row(s).`);
    }

    // 7. Recompute verified BMI column if Weight & Height exist
    if (opts.recomputeBmi) {
      const wIdx = headers.findIndex((h) => /^(weight|wt|body_?weight)($|_)/i.test(h) || /^weight($|_)/.test(latinFromArabic(h)));
      const hIdx = headers.findIndex((h) => /^(height|ht|body_?height)($|_)/i.test(h) || /^height($|_)/.test(latinFromArabic(h)));
      if (wIdx >= 0 && hIdx >= 0) {
        const hVals = rows.map((r) => r[hIdx]).filter((v) => typeof v === "number" && v > 0);
        const inCm = hVals.length ? hVals.reduce((a, b) => a + b, 0) / hVals.length > 3 : true;
        headers.push("BMI_recomputed");
        let nCalc = 0;
        rows.forEach((r) => {
          const w = r[wIdx], hv = r[hIdx];
          if (typeof w === "number" && typeof hv === "number" && w > 0 && hv > 0) {
            const hm = inCm ? hv / 100 : hv;
            r.push(Number((w / (hm * hm)).toFixed(2)));
            nCalc++;
          } else r.push(null);
        });
        log.push(`Appended recomputed \`BMI_recomputed\` (${nCalc} valid rows, height interpreted as ${inCm ? "cm" : "m"}).`);
      }
    }

    // 8. Target-Software Formatting & Variable Metadata
    const target = opts.targetSoftware || "spss"; // spss | r | jasp | stata | excel
    const usedNames = new Set();
    const origToClean = [];
    const cleanHeaders = headers.map((h) => {
      const cn = sanitizeVarName(h, target, usedNames);
      origToClean.push({ orig: h, clean: cn });
      return cn;
    });

    // Detect categorical columns for SPSS/Stata numeric value coding & R factor() script
    const valueLabels = {}; // cleanName -> [{code, label}]
    const colTypes = [];    // "numeric" | "categorical" | "date" | "id"

    cleanHeaders.forEach((cn, c) => {
      const nonNull = rows.map((r) => r[c]).filter((v) => v !== null && v !== "");
      const numCnt = nonNull.filter((v) => typeof v === "number").length;
      const strVals = nonNull.filter((v) => typeof v === "string");
      const isoCnt = strVals.filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)).length;
      const isId = /(^id$|_id$|^patient|^subj|^case_?no)/i.test(cn) || /^(ال)?(رقم|كود)\s*(ال)?(مريض|حالة|ملف)|^(ال)?مسلسل$/.test(headers[c] || "");

      if (isId) {
        colTypes.push("id");
      } else if (isoCnt >= nonNull.length * 0.7 && isoCnt >= 3) {
        colTypes.push("date");
      } else if (numCnt >= nonNull.length * 0.8 && numCnt >= 3) {
        colTypes.push("numeric");
      } else {
        const uniq = [...new Set(strVals)].sort();
        if (uniq.length >= 2 && uniq.length <= 20) {
          colTypes.push("categorical");
          valueLabels[cn] = uniq.map((lbl, idx) => ({ code: idx + 1, label: lbl }));
        } else {
          colTypes.push("string");
        }
      }
    });

    // For SPSS & Stata: optionally encode categorical columns as integer codes (1, 2, ...) with Value Labels!
    const exportRows = rows.map((r) =>
      r.map((v, c) => {
        if ((target === "spss" || target === "stata") && opts.numericEncodeCats && colTypes[c] === "categorical") {
          if (v === null || v === "") return null;
          const map = valueLabels[cleanHeaders[c]];
          const hit = map.find((m) => m.label === String(v));
          return hit ? hit.code : null;
        }
        return v;
      })
    );
    if ((target === "spss" || target === "stata") && opts.numericEncodeCats && Object.keys(valueLabels).length) {
      log.push(`Numerically encoded ${Object.keys(valueLabels).length} categorical variable(s) for ${target.toUpperCase()} with companion VALUE LABELS syntax.`);
    }

    if (log.length === 0) log.push("No structural or cell-level modifications were needed; exported clean standardized copy.");

    return {
      target,
      origRowCount,
      cleanRowCount: exportRows.length,
      origColCount: origHeaders.length,
      cleanColCount: cleanHeaders.length,
      headers: cleanHeaders,
      origToClean,
      colTypes,
      valueLabels,
      rows: exportRows,
      log,
      changes,
      changesTruncated: changes.length >= MAX_CHANGES,
      stats: { droppedPhi: droppedPhi.length, dupRemoved, trimCount, unicodeCount, commaCount, lodCount, zeroToNaCount },
    };
  }

  // =========================================================================
  // Target-Software Script Generators (.sps / .R / .do / Data_Cleaning_Log.md)
  // =========================================================================
  function toCsvString(headers, rows) {
    const esc = (v) => {
      if (v === null || v === undefined) return "";
      const s = String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return "\uFEFF" + [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n") + "\r\n";
  }

  function buildSpssSyntax(cleaned, csvFileName) {
    const lines = [
      `* ========================================================================== .`,
      `* Analytica-Audit — Auto-Generated SPSS Import & Labelling Syntax (.sps)     .`,
      `* Target Data File: ${csvFileName}`,
      `* Generated: ${new Date().toISOString().slice(0, 19).replace("T", " ")}`,
      `* ========================================================================== .`,
      ``,
      `* Arabic labels need Unicode mode: Edit > Options > Language > Unicode, or the line below.`,
      `SET UNICODE=ON.`,
      `PRESERVE.`,
      `SET DECIMAL DOT.`,
      ``,
      `GET DATA /TYPE=TXT`,
      `  /FILE="${csvFileName}"`,
      `  /ENCODING='UTF8'`,
      `  /DELCASE=LINE`,
      `  /DELIMITERS=","`,
      `  /QUALIFIER='"'`,
      `  /ARRANGEMENT=DELIMITED`,
      `  /FIRSTCASE=2`,
      `  /VARIABLES=`,
    ];
    cleaned.headers.forEach((cn, idx) => {
      const t = cleaned.colTypes[idx];
      const fmt = t === "numeric" ? "F8.2" : (t === "categorical" && Object.keys(cleaned.valueLabels).includes(cn)) ? "F4.0" : "A255";
      lines.push(`  ${cn} ${fmt}`);
    });
    lines.push(`.`, `CACHE.`, `EXECUTE.`, ``);

    // Variable Labels
    lines.push(`VARIABLE LABELS`);
    cleaned.origToClean.forEach((m) => {
      lines.push(`  ${m.clean} "${m.orig.replace(/"/g, "'")}"`);
    });
    lines.push(`.`, ``);

    // Value Labels
    const vlKeys = Object.keys(cleaned.valueLabels);
    if (vlKeys.length) {
      lines.push(`VALUE LABELS`);
      vlKeys.forEach((cn, i) => {
        const pairs = cleaned.valueLabels[cn].map((p) => `${p.code} "${p.label.replace(/"/g, "'")}"`).join(" ");
        lines.push(`  ${cn} ${pairs}${i < vlKeys.length - 1 ? " /" : ""}`);
      });
      lines.push(`.`, ``);
    }

    // Variable Level (SCALE vs NOMINAL)
    const scales = cleaned.headers.filter((_, i) => cleaned.colTypes[i] === "numeric");
    const noms = cleaned.headers.filter((_, i) => cleaned.colTypes[i] === "categorical");
    if (scales.length) lines.push(`VARIABLE LEVEL ${scales.join(" ")} (SCALE).`);
    if (noms.length) lines.push(`VARIABLE LEVEL ${noms.join(" ")} (NOMINAL).`);
    lines.push(``, `DESCRIPTIVES VARIABLES=${scales.slice(0, 15).join(" ") || "ALL"} /STATISTICS=MEAN STDDEV MIN MAX.`, `RESTORE.`, ``);
    return "\uFEFF" + lines.join("\r\n");
  }

  function buildRScript(cleaned, csvFileName) {
    const lines = [
      `# ==============================================================================`,
      `# Analytica-Audit — Auto-Generated R Clean Data Loader & Verification Script`,
      `# Data File: ${csvFileName}`,
      `# ==============================================================================`,
      ``,
      `df <- read.csv("${csvFileName}", stringsAsFactors = FALSE, fileEncoding = "UTF-8-BOM")`,
      ``,
      `# Explicit factor & date typing`,
    ];
    cleaned.headers.forEach((cn, idx) => {
      const t = cleaned.colTypes[idx];
      if (t === "categorical" && cleaned.valueLabels[cn]) {
        const lvls = cleaned.valueLabels[cn].map((x) => `"${x.label.replace(/"/g, '\\"')}"`).join(", ");
        lines.push(`df$${cn} <- factor(df$${cn}, levels = c(${lvls}))`);
      } else if (t === "date") {
        lines.push(`df$${cn} <- as.Date(df$${cn})`);
      }
    });
    lines.push(``, `# Original column names kept as variable labels (shown by View(df) and by labelled/haven tools)`);
    cleaned.origToClean.forEach((m) => {
      lines.push(`attr(df$${m.clean}, "label") <- "${m.orig.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
    });
    lines.push(``, `# Quick post-import verification`, `str(df)`, `summary(df)`, ``);
    return lines.join("\n");
  }

  function buildStataDo(cleaned, csvFileName) {
    const lines = [
      `* Analytica-Audit — Auto-Generated Stata Import & Labelling Do-File (Stata 14 or later for Arabic labels)`,
      `import delimited using "${csvFileName}", varnames(1) encoding("utf-8") clear`,
      ``,
    ];
    cleaned.origToClean.forEach((m) => {
      lines.push(`label variable ${m.clean} "${m.orig.replace(/"/g, "'")}"`);
    });
    lines.push(``);
    Object.entries(cleaned.valueLabels).forEach(([cn, list]) => {
      const pairs = list.map((p) => `${p.code} "${p.label.replace(/"/g, "'")}"`).join(" ");
      lines.push(`label define lbl_${cn} ${pairs}`);
      lines.push(`label values ${cn} lbl_${cn}`);
    });
    lines.push(``, `codebook, compact`, ``);
    return lines.join("\n");
  }

  function buildCleaningLog(cleaned, rawFileName) {
    return [
      `# Data Cleaning Log — Analytica-Audit`,
      ``,
      `- **Source Raw File (Locked / Unmodified):** \`${rawFileName}\``,
      `- **Target Statistical Software:** \`${cleaned.target.toUpperCase()}\``,
      `- **Cleaning Timestamp:** \`${new Date().toISOString().slice(0, 19).replace("T", " ")}\``,
      `- **Dimensions:** ${cleaned.origRowCount}×${cleaned.origColCount} → **${cleaned.cleanRowCount}×${cleaned.cleanColCount}**`,
      ``,
      `## Applied Cleaning Operations`,
      ...cleaned.log.map((item, i) => `${i + 1}. ${item}`),
      ``,
      `## Cell-Level Changes`,
      `${cleaned.changes.length}${cleaned.changesTruncated ? "+" : ""} change(s) are listed one by one in \`Changes_before_after.csv\` (Excel row, column, value before, value after, rule).`,
      ``,
      `## Variable Name Mapping`,
      `| Original Header | Clean Export Name | Detected Type |`,
      `| --- | --- | --- |`,
      ...cleaned.origToClean.map((m, i) => `| \`${m.orig}\` | \`${m.clean}\` | ${cleaned.colTypes[i]} |`),
      ``,
    ].join("\n");
  }

  async function buildExportZip(cleaned, rawFileName) {
    const base = rawFileName.replace(/\.[^.]+$/, "");
    const zip = new global.JSZip();
    const csvName = `${base}_clean_${cleaned.target}.csv`;
    const csvTxt = toCsvString(cleaned.headers, cleaned.rows);

    zip.file("Data_Cleaning_Log.md", buildCleaningLog(cleaned, rawFileName));
    zip.file("Changes_before_after.csv", toCsvString(
      ["Excel row", "Column", "Before", "After", "Rule"],
      cleaned.changes.map((c) => [c.row, c.column, c.before, c.after, c.rule])
    ));

    if (cleaned.target === "excel") {
      const wb = global.XLSX.utils.book_new();
      const ws = global.XLSX.utils.aoa_to_sheet([cleaned.headers, ...cleaned.rows]);
      global.XLSX.utils.book_append_sheet(wb, ws, "Clean_Data");
      const xbuf = global.XLSX.write(wb, { bookType: "xlsx", type: "array" });
      zip.file(`${base}_clean.xlsx`, xbuf);
    } else {
      zip.file(csvName, csvTxt);
      if (cleaned.target === "spss") zip.file(`${base}_import_spss.sps`, buildSpssSyntax(cleaned, csvName));
      if (cleaned.target === "r") zip.file(`${base}_load_verify.R`, buildRScript(cleaned, csvName));
      if (cleaned.target === "stata") zip.file(`${base}_import_stata.do`, buildStataDo(cleaned, csvName));
    }

    const blob = await zip.generateAsync({ type: "blob" });
    return { blob, zipName: `${base}_clean_${cleaned.target}_bundle.zip` };
  }

  global.AnalyticaCleaner = {
    cleanDataset,
    buildExportZip,
    buildCleaningLog,
  };
})(window);
