/**
 * Analytica-Audit Web — 100% Client-Side Medical Excel Forensic Engine
 * Runs entirely in the browser using JSZip + SheetJS (xlsx). Zero server uploads.
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */

(function (global) {
  "use strict";

  // =========================================================================
  // 1. Pure-JS Statistical Distributions (Gamma, Chi2, Normal, Beta, Welch t, F)
  // =========================================================================
  function lgamma(z) {
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function gammaincc(a, x) {
    if (x <= 0) return 1;
    if (a <= 0) return 0;
    if (x < a + 1) {
      let ap = a, sum = 1 / a, del = sum;
      for (let i = 0; i < 300; i++) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
      }
      const p = sum * Math.exp(-x + a * Math.log(x) - lgamma(a));
      return Math.max(0, Math.min(1, 1 - p));
    } else {
      let b = x + 1 - a, c = 1 / 1e-30, d = 1 / b, h = d;
      for (let i = 1; i <= 300; i++) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < 1e-30) d = 1e-30;
        c = b + an / c;
        if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-12) break;
      }
      const q = Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
      return Math.max(0, Math.min(1, q));
    }
  }

  function chi2SF(stat, df) {
    if (stat <= 0 || df <= 0) return 1;
    return gammaincc(df / 2, stat / 2);
  }

  function erfc(x) {
    const z = Math.abs(x);
    const t = 1 / (1 + 0.5 * z);
    const ans = t * Math.exp(
      -z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
      t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
      t * (-0.82215223 + t * 0.17087277))))))))
    );
    return x >= 0 ? ans : 2 - ans;
  }

  function normalTwoSidedP(z) {
    return Math.max(0, Math.min(1, erfc(Math.abs(z) / Math.SQRT2)));
  }

  function betacf(a, b, x) {
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
      c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
      c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d;
      const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-12) break;
    }
    return h;
  }

  function betainc(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
    return 1 - bt * betacf(b, a, 1 - x) / b;
  }

  function welchTTestP(x, y) {
    const n1 = x.length, n2 = y.length;
    if (n1 < 3 || n2 < 3) return null;
    const m1 = mean(x), m2 = mean(y);
    const v1 = variance(x, m1), v2 = variance(y, m2);
    const se2 = v1 / n1 + v2 / n2;
    if (se2 <= 0) return null;
    const t = Math.abs(m1 - m2) / Math.sqrt(se2);
    const dfDen = Math.pow(v1 / n1, 2) / (n1 - 1) + Math.pow(v2 / n2, 2) / (n2 - 1);
    if (dfDen <= 0) return null;
    const df = (se2 * se2) / dfDen;
    return Math.max(0, Math.min(1, betainc(df / 2, 0.5, df / (df + t * t))));
  }

  function fSF(fStat, df1, df2) {
    if (fStat <= 0 || df1 <= 0 || df2 <= 0) return 1;
    return Math.max(0, Math.min(1, betainc(df2 / 2, df1 / 2, df2 / (df2 + df1 * fStat))));
  }

  function mean(arr) { return arr.reduce((a, b) => a + b, 0) / arr.length; }
  function variance(arr, m) {
    const mu = m !== undefined ? m : mean(arr);
    let s = 0;
    for (let i = 0; i < arr.length; i++) s += (arr[i] - mu) ** 2;
    return s / Math.max(1, arr.length - 1);
  }
  function std(arr, m) { return Math.sqrt(variance(arr, m)); }
  function median(arr) {
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  function pearsonR(x, y) {
    if (x.length < 5) return null;
    const mx = mean(x), my = mean(y);
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < x.length; i++) {
      const a = x[i] - mx, b = y[i] - my;
      num += a * b; dx += a * a; dy += b * b;
    }
    if (dx <= 0 || dy <= 0) return null;
    return num / Math.sqrt(dx * dy);
  }

  function invertMatrix(M) {
    const n = M.length;
    const A = M.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      const piv = A[i][i];
      if (Math.abs(piv) < 1e-12) return null;
      for (let j = 0; j < 2 * n; j++) A[i][j] /= piv;
      for (let k = 0; k < n; k++) {
        if (k === i) continue;
        const f = A[k][i];
        for (let j = 0; j < 2 * n; j++) A[k][j] -= f * A[i][j];
      }
    }
    return A.map((row) => row.slice(n));
  }

  // =========================================================================
  // 2. Medical Column Aliases & Forensics Dictionaries
  // =========================================================================
  const CODE_SIGNATURES = [
    "openpyxl", "xlsxwriter", "libxlsxwriter", "pandas", "openxlsx",
    "writexl", "python", "apache poi", "phpexcel", "phpspreadsheet",
    "closedxml", "epplus", "sheetjs", "exceljs",
  ];
  const SUSPICIOUS_STRINGS = [
    "chatgpt", "openai", "claude", "gemini", "synthetic", "simulated",
    "fake_data", "dummy_data", "generated_by", "lorem ipsum",
  ];
  const PHI_NAME_PATTERNS = [
    /(^|_)(patient_?)?name($|_)/i, /full_?name/i, /national_?id/i, /\bssn\b/i,
    /phone|mobile|tel($|_)/i, /email/i, /address/i, /\bdob\b|birth_?date/i,
    // Arabic identifier headers (name, national ID, phone, address, birth date, email)
    /^\s*(ال)?اسم(\s*(المريض|المريضة|بالكامل|الرباعي|الثلاثي|الكامل))?\s*$|اسم[\s_]*(ال)?مريض/,
    /(ال)?رقم[\s_]*(ال)?قومي|بطاقة|(ال)?هوية/, /تليفون|تلفون|هاتف|موبايل|محمول|جوال|واتس/,
    /^\s*(ال)?عنوان|محل[\s_]*(ال)?إقامة|السكن/, /تاريخ[\s_]*(ال)?ميلاد|^\s*(ال)?ميلاد/, /(ال)?بريد|[اإ]يميل/,
  ];
  const CLINICAL_ALIASES = {
    age: [/^age($|_|s)/, /patient_?age/],
    sex: [/^(sex|gender)($|_)/],
    pregnant: [/pregnan/],
    sbp: [/^sbp($|_)/, /systolic/],
    dbp: [/^dbp($|_)/, /diastolic/],
    weight: [/^weight($|_)/, /^wt($|_)/, /body_?weight/],
    height: [/^height($|_)/, /^ht($|_)/, /body_?height/],
    bmi: [/^bmi($|_)/, /body_?mass/],
    hb: [/^(hb|hgb|hemoglobin|haemoglobin)($|_)/],
    hct: [/^(hct|pcv|hematocrit|haematocrit)($|_)/],
    tc: [/^(tc|total_?chol|cholesterol)($|_)/],
    hdl: [/^hdl($|_)/],
    ldl: [/^ldl($|_)/],
    tg: [/^(tg|triglyceride)s?($|_)/],
    tbil: [/^(t_?bil|total_?bilirubin|tbil)($|_)/],
    dbil: [/^(d_?bil|direct_?bilirubin|dbil)($|_)/],
    tprot: [/^(total_?protein|t_?protein|tp)($|_)/],
    alb: [/^(alb|albumin)($|_)/],
    ph: [/^(ph|abg_?ph|arterial_?ph)($|_)/],
    paco2: [/^(paco2|pco2)($|_)/],
    hco3: [/^(hco3|bicarb)($|_)/],
    gravidity: [/^gravid/],
    parity: [/^parit|^para($|_)/],
    os: [/^(os|overall_?survival)(_months|_days|_time)?$/],
    pfs: [/^(pfs|progression_?free)(_months|_days|_time)?$/],
    dfs: [/^(dfs|disease_?free)(_months|_days|_time)?$/],
    smoker: [/^(smok|current_?smoker)/],
    pack_years: [/pack_?year/],
    glucose: [/^(fbg|fbs|rbs|glucose|blood_?sugar)($|_)/],
    hba1c: [/hba1c|a1c/],
    crp: [/^crp($|_)|c_?reactive/],
    ferritin: [/ferritin/],
    d_dimer: [/d_?dimer/],
    los: [/^(los|length_?of_?stay|hospital_?stay)($|_)/],
    ast: [/^(ast|sgot)($|_)/],
    alt: [/^(alt|sgpt)($|_)/],
    creatinine: [/^(cr|creat|creatinine|s_?cr|serum_?creatinine)($|_)/],
    egfr: [/egfr|gfr/],
    group: [/^(group|arm|cohort|study_?group|case_?control|allocation|treatment_?arm)($|_)/],
  };

  const SKEWED_CONCEPTS = new Set(["crp", "ferritin", "d_dimer", "tbil", "dbil", "tg", "los", "ast", "alt", "creatinine"]);
  const NON_NEGATIVE_CONCEPTS = new Set([
    "age", "sbp", "dbp", "weight", "height", "bmi", "hb", "hct", "tc", "hdl", "ldl", "tg",
    "tbil", "dbil", "tprot", "alb", "paco2", "hco3", "glucose", "hba1c", "crp", "ferritin",
    "d_dimer", "los", "ast", "alt", "creatinine", "egfr", "pack_years", "os", "pfs", "dfs",
  ]);
  const ZERO_IMPOSSIBLE_CONCEPTS = new Set(["age", "sbp", "dbp", "weight", "height", "bmi", "hb", "hct", "ph", "glucose", "hba1c"]);

  function matchClinicalColumns(headers) {
    const map = {};
    headers.forEach((h, idx) => {
      const norm = String(h || "").trim().toLowerCase().replace(/[\s\-/().]+/g, "_").replace(/^_|_$/g, "");
      for (const [concept, pats] of Object.entries(CLINICAL_ALIASES)) {
        if (concept in map) continue;
        if (pats.some((p) => p.test(norm))) map[concept] = idx;
      }
    });
    return map;
  }

  function isNum(v) { return typeof v === "number" && !Number.isNaN(v) && Number.isFinite(v); }
  function isMale(v) { return /^(m|male|man|1_male)$/i.test(String(v || "").trim()); }
  function isYes(v) { return /^(1|yes|y|true|positive|\+)$/i.test(String(v || "").trim()); }
  function isNo(v) { return /^(0|no|n|false|negative|-)$/i.test(String(v || "").trim()); }

  // =========================================================================
  // 3. OOXML Zip & XML Dissection (JSZip)
  // =========================================================================
  async function inspectXlsxXml(arrayBuffer, fileName, findings) {
    const meta = {
      isXlsx: false,
      core: {},
      app: {},
      sheets: [],
      ieee754Artifacts: [],
      rawHighPrecCount: 0,
      sharedStringsCount: 0,
      invisibleUnicodeHits: 0,
      emDashHits: 0,
      pivotPaths: [],
      externalLinks: [],
      hasVba: false,
      hasCalcChain: false,
    };

    if (!global.JSZip || !/\.xlsx$/i.test(fileName)) return meta;

    let zip;
    try {
      zip = await global.JSZip.loadAsync(arrayBuffer);
      meta.isXlsx = true;
    } catch {
      return meta;
    }

    const parser = new DOMParser();
    const names = Object.keys(zip.files);
    meta.hasVba = names.some((n) => n.includes("vbaProject"));
    meta.hasCalcChain = names.includes("xl/calcChain.xml");
    meta.externalLinks = names.filter((n) => n.startsWith("xl/externalLinks/"));

    const readXmlText = async (path) => {
      if (!zip.files[path]) return null;
      return await zip.files[path].async("string");
    };

    // core.xml
    const coreTxt = await readXmlText("docProps/core.xml");
    if (coreTxt) {
      const doc = parser.parseFromString(coreTxt, "application/xml");
      if (doc.documentElement) {
        Array.from(doc.documentElement.children).forEach((el) => {
          const k = el.localName || el.tagName.split(":").pop();
          if (el.textContent && el.textContent.trim()) meta.core[k] = el.textContent.trim();
        });
      }
    }

    // app.xml
    const appTxt = await readXmlText("docProps/app.xml");
    if (appTxt) {
      const doc = parser.parseFromString(appTxt, "application/xml");
      if (doc.documentElement) {
        Array.from(doc.documentElement.children).forEach((el) => {
          const k = el.localName || el.tagName.split(":").pop();
          if (el.textContent && el.textContent.trim()) meta.app[k] = el.textContent.trim();
        });
      }
    }

    const metaBlob = [...Object.values(meta.core), ...Object.values(meta.app)].join(" ").toLowerCase();
    const hitLibs = CODE_SIGNATURES.filter((lib) => metaBlob.includes(lib));
    if (hitLibs.length) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Programmatic Excel library signature in XML metadata (${hitLibs.join(", ")})`,
        titleAr: `بصمة مكتبة برمجية داخل خصائص ملف Excel (${hitLibs.join(", ")})`,
        evidence: `core.xml=${JSON.stringify(meta.core)}, app.xml=${JSON.stringify(meta.app)}`,
        guardrail: "Legitimate EHR exports or documented scripted cleaning pipelines also write these tags.",
        guardrailAr: "تصدير أنظمة المستشفيات (EHR) أو سكريبتات التنظيف البرمجية الموثقة تترك نفس البصمة أيضاً.",
      });
    }

    if (meta.core.created && meta.core.modified && meta.core.created === meta.core.modified) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: "Created and Modified timestamps are identical to the second",
        titleAr: "تاريخ إنشاء الملف وتاريخ آخر تعديل متطابقان بالثانية",
        evidence: `created=${meta.core.created}, modified=${meta.core.modified}, TotalTime=${meta.app.TotalTime || "absent"}`,
        guardrail: "Common for single-shot programmatic exports or fresh Save As copies.",
        guardrailAr: "يحدث طبيعياً عند التصدير مرة واحدة من نظام إلكتروني أو حفظ نسخة جديدة (Save As).",
      });
    } else if (meta.app.TotalTime === "0" || meta.app.TotalTime === "1") {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Suspiciously low Excel editing duration (TotalTime = ${meta.app.TotalTime} min)`,
        titleAr: `مدة تعديل منخفضة جداً في خصائص الملف (${meta.app.TotalTime} دقيقة)`,
        evidence: `app.xml TotalTime=${meta.app.TotalTime} min.`,
        guardrail: "May occur for one-time REDCap/EHR exports.",
        guardrailAr: "قد يكون طبيعياً إذا كان الملف تصديراً مباشراً من REDCap أو المعمل.",
      });
    }

    // workbook.xml -> VeryHidden & Hidden sheets
    const wbTxt = await readXmlText("xl/workbook.xml");
    if (wbTxt) {
      const doc = parser.parseFromString(wbTxt, "application/xml");
      Array.from(doc.getElementsByTagName("*")).forEach((el) => {
        if ((el.localName || el.tagName) === "sheet") {
          const sName = el.getAttribute("name") || "";
          const sState = el.getAttribute("state") || "visible";
          meta.sheets.push({ name: sName, state: sState });
          if (sState === "veryHidden") {
            findings.push({
              severity: "RED",
              domain: "code_gen",
              category: "XML Forensics",
              title: `VeryHidden worksheet detected: '${sName}'`,
              titleAr: `شيت مخفي بعمق (VeryHidden) لا يظهر بـ Unhide العادي: '${sName}'`,
              evidence: `xl/workbook.xml marks sheet '${sName}' as state='veryHidden'.`,
              guardrail: "Occasionally used in hospital VBA templates; inspect its contents immediately.",
              guardrailAr: "يُستخدم أحياناً في قوالب VBA؛ يجب فحص محتواه فوراً.",
            });
          } else if (sState === "hidden") {
            findings.push({
              severity: "AMBER",
              domain: "hygiene",
              category: "Structure & Hygiene",
              title: `Hidden worksheet detected: '${sName}'`,
              titleAr: `ورقة عمل مخفية داخل الملف: '${sName}'`,
              evidence: `xl/workbook.xml marks sheet '${sName}' as state='hidden'.`,
              guardrail: "Verify whether excluded patients or helper calculations live in hidden tabs.",
              guardrailAr: "تأكد أن الشيت المخفي لا يحتوي على حالات مستبعدة أو حسابات توليد.",
            });
          }
        }
      });
    }

    // sharedStrings.xml
    let collectedStrings = [];
    const ssTxt = await readXmlText("xl/sharedStrings.xml");
    if (ssTxt) {
      const doc = parser.parseFromString(ssTxt, "application/xml");
      Array.from(doc.getElementsByTagName("*")).forEach((el) => {
        if ((el.localName || el.tagName) === "si") {
          collectedStrings.push(el.textContent || "");
        }
      });
    }

    // sheet*.xml -> IEEE 754, raw >=9 decimals, inline strings
    const ieeeRe = /^-?\d+\.\d*(00000000|99999999)\d*$/;
    const highPrecRe = /^-?\d+\.\d{9,}$/;
    const sheetFiles = names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    for (const sf of sheetFiles) {
      const txt = await readXmlText(sf);
      if (!txt) continue;
      // Fast regex extraction of <v> and <t>
      const vMatches = txt.matchAll(/<v>([^<]+)<\/v>/g);
      for (const m of vMatches) {
        const v = m[1].trim();
        if (ieeeRe.test(v)) {
          if (meta.ieee754Artifacts.length < 8) meta.ieee754Artifacts.push(`${sf}:${v}`);
        } else if (highPrecRe.test(v)) {
          meta.rawHighPrecCount++;
        }
      }
      if (collectedStrings.length === 0) {
        const tMatches = txt.matchAll(/<t[^>]*>([^<]+)<\/t>/g);
        for (const m of tMatches) collectedStrings.push(m[1]);
      }
    }

    meta.sharedStringsCount = collectedStrings.length;
    const invHits = collectedStrings.filter((s) => /[\u00A0\u200B\uFEFF]/.test(s)).length;
    const emHits = collectedStrings.filter((s) => s.includes("\u2014")).length;
    meta.invisibleUnicodeHits = invHits;
    meta.emDashHits = emHits;

    if (invHits > 0) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Invisible Unicode characters in ${invHits} text string(s)`,
        titleAr: `رموز Unicode مخفية في ${invHits} نص داخل الملف`,
        evidence: "Found non-breaking space (\\u00A0) or zero-width space (\\u200B) — common from PDF, web or text-generator copy-paste.",
        guardrail: "Can also come from copying text out of Word/PDF hospital reports.",
        guardrailAr: "قد تنتج أيضاً من النسخ من تقارير Word أو PDF.",
      });
    }
    if (emHits >= 3) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Frequent em-dash ('—') in clinical text (${emHits} strings)`,
        titleAr: `تكرار علامة (—) في النصوص الطبية (${emHits} نص)`,
        evidence: "Uncommon in routine clinical Excel entry; frequent in machine-generated notes.",
        guardrail: "Check whether notes were edited or summarized with a text-generation tool.",
        guardrailAr: "تحقق مما إذا كانت الملاحظات الإكلينيكية صيغت أو لُخصت بأداة توليد نصوص.",
      });
    }
    const lowerBlob = collectedStrings.join(" || ").toLowerCase();
    const susHits = SUSPICIOUS_STRINGS.filter((w) => lowerBlob.includes(w));
    if (susHits.length) {
      findings.push({
        severity: "RED",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Suspicious generator/synthetic keywords inside XML strings: ${susHits.join(", ")}`,
        titleAr: `كلمات مفتاحية مريبة (أدوات توليد / Synthetic) داخل نصوص الملف: ${susHits.join(", ")}`,
        evidence: `Matched terms in worksheet/sharedStrings XML: ${susHits.join(", ")}.`,
        guardrail: "Inspect exact cell/sheet where these words appear.",
        guardrailAr: "راجع الخلية أو الشيت المخفي الذي ظهرت فيه هذه الكلمات.",
      });
    }

    if (meta.ieee754Artifacts.length > 0) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `IEEE 754 floating-point storage artifacts in XML (${meta.ieee754Artifacts.length}+ cells)`,
        titleAr: `آثار حسابات عشرية برمجية (IEEE 754) داخل XML (${meta.ieee754Artifacts.length}+ خلية)`,
        evidence: `Samples: ${meta.ieee754Artifacts.slice(0, 4).join(", ")}. Cannot be typed from a keyboard.`,
        guardrail: "Legitimate Excel formulas (BMI, eGFR) or unit conversions also create IEEE 754 floats.",
        guardrailAr: "المعادلات العادية (مثل BMI أو تحويل الوحدات) تنتج نفس الأرقام العشرية.",
      });
    }
    if (meta.rawHighPrecCount >= 15) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `High raw floating-point precision (≥9 decimals) in ${meta.rawHighPrecCount} cells`,
        titleAr: `دقة عشرية خام مفرطة (≥9 خانات) في ${meta.rawHighPrecCount} خلية`,
        evidence: "Classic signature of NORM.INV(RAND()), np.random.normal, or rnorm pasted as values.",
        guardrail: "Confirm whether these belong to computed columns or Excel datetime serials.",
        guardrailAr: "تأكد أنها ليست ناتجة عن أعمدة محسوبة أو تواريخ/أوقات مخزنة ككسور.",
      });
    }

    // PivotCache local path leaks
    const pivotFiles = names.filter((n) => n.startsWith("xl/pivotCache/") && n.endsWith(".xml"));
    for (const pf of pivotFiles) {
      const txt = await readXmlText(pf);
      if (txt) {
        const paths = txt.match(/[A-Za-z]:\\[^"<>]+|\/Users\/[^"<>]+/g);
        if (paths) meta.pivotPaths.push(...paths);
      }
    }
    if (meta.pivotPaths.length) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "XML Forensics",
        title: "Local filesystem path preserved in PivotCache XML",
        titleAr: "تسرب مسار ملف محلي داخل PivotCache",
        evidence: meta.pivotPaths.slice(0, 4).join("; "),
        guardrail: "Informational artifact from Excel PivotTables.",
        guardrailAr: "أثر تقني يظهر أحياناً عند إنشاء PivotTable.",
      });
    }
    if (meta.hasVba) {
      findings.push({
        severity: "AMBER",
        domain: "code_gen",
        category: "XML Forensics",
        title: "Embedded VBA macro binary (vbaProject.bin) detected",
        titleAr: "وجود ماكرو VBA مضمّن داخل الملف",
        evidence: "xl/vbaProject.bin present in workbook archive.",
        guardrail: "Inspect VBA code before trusting workbook calculations.",
        guardrailAr: "افحص كود الماكرو قبل اعتماد القيم.",
      });
    }

    return meta;
  }

  // =========================================================================
  // 4. Main Workbook Forensic Engine
  // =========================================================================
  async function analyzeWorkbookBuffer(arrayBuffer, fileName, options = {}) {
    if (!global.XLSX) throw new Error("SheetJS (XLSX) library failed to load.");
    const findings = [];
    const xmlMeta = await inspectXlsxXml(arrayBuffer, fileName, findings);

    const wb = global.XLSX.read(arrayBuffer, { type: "array", cellFormula: true, cellDates: true, cellStyles: false });
    const sheetNames = wb.SheetNames;
    const targetSheet = options.sheetName && sheetNames.includes(options.sheetName) ? options.sheetName : sheetNames[0];
    const ws = wb.Sheets[targetSheet];

    const range = ws["!ref"] ? global.XLSX.utils.decode_range(ws["!ref"]) : null;
    if (!range || range.e.r < 1) {
      throw new Error("Selected worksheet is empty or has fewer than 2 rows.");
    }

    // Structure checks
    if (ws["!merges"] && ws["!merges"].length > 0) {
      findings.push({
        severity: "AMBER",
        domain: "hygiene",
        category: "Structure & Hygiene",
        title: `Merged cells detected (${ws["!merges"].length} range(s))`,
        titleAr: `خلايا مدمجة (Merged Cells) في ${ws["!merges"].length} موضع`,
        evidence: `Merged ranges can break SPSS/R imports.`,
        guardrail: "Unmerge and repeat values across rows on a working copy.",
        guardrailAr: "فك الدمج واملأ القيم في نسخة العمل قبل التحليل.",
      });
    }
    const hiddenRows = (ws["!rows"] || []).reduce((acc, r, idx) => (r && r.hidden ? acc + 1 : acc), 0);
    const hiddenCols = (ws["!cols"] || []).reduce((acc, c, idx) => (c && c.hidden ? acc + 1 : acc), 0);
    if (hiddenRows > 0 || hiddenCols > 0) {
      findings.push({
        severity: "AMBER",
        domain: "hygiene",
        category: "Structure & Hygiene",
        title: `Hidden rows (${hiddenRows}) / hidden columns (${hiddenCols}) detected`,
        titleAr: `صفوف مخفية (${hiddenRows}) / أعمدة مخفية (${hiddenCols}) داخل الشيت`,
        evidence: "Hidden rows/columns may conceal excluded patients or formulas.",
        guardrail: "Unhide and document all exclusions per CONSORT/STROBE.",
        guardrailAr: "أظهر كل المخفي ووثق أسباب الاستبعاد.",
      });
    }
    if (ws["!autofilter"]) {
      findings.push({
        severity: "GREEN",
        domain: "hygiene",
        category: "Structure & Hygiene",
        title: `AutoFilter active on range ${ws["!autofilter"].ref}`,
        titleAr: `تصفية (AutoFilter) مفعلة على النطاق ${ws["!autofilter"].ref}`,
        evidence: "Confirm no patient rows are filtered out before analysis.",
        guardrail: "Standard Excel viewing filter.",
        guardrailAr: "فلتر عرض عادي — فقط تأكد من شمول كل الصفوف.",
      });
    }

    // Extract table + scan formulas / errors
    let maxC = range.e.c;
    const headers = [];
    for (let c = range.s.c; c <= maxC; c++) {
      const cell = ws[global.XLSX.utils.encode_cell({ r: range.s.r, c })];
      headers.push(cell ? String(cell.v ?? "").trim() : "");
    }
    while (headers.length > 0 && headers[headers.length - 1] === "") {
      headers.pop();
      maxC--;
    }
    const nCols = headers.length;

    const rows = [];
    let formulaCells = 0, randFormulaCells = 0;
    const errorCells = [];

    for (let r = range.s.r + 1; r <= range.e.r; r++) {
      const row = [];
      let nonEmpty = false;
      for (let c = range.s.c; c <= range.s.c + nCols - 1; c++) {
        const addr = global.XLSX.utils.encode_cell({ r, c });
        const cell = ws[addr];
        if (!cell) { row.push(null); continue; }
        if (cell.f) {
          formulaCells++;
          if (/\b(RAND|RANDBETWEEN|RANDARRAY|NORM\.?INV)\b/i.test(cell.f)) randFormulaCells++;
        }
        if (cell.t === "e") errorCells.push(`${addr}:${cell.w || cell.v}`);
        const val = cell.v !== undefined ? cell.v : null;
        if (val !== null && String(val).trim() !== "") nonEmpty = true;
        row.push(val);
      }
      if (nonEmpty) rows.push(row);
    }

    const nRows = rows.length;
    if (randFormulaCells > 0) {
      findings.push({
        severity: "RED",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Active random-number Excel formulas in ${randFormulaCells} cell(s)`,
        titleAr: `معادلات توليد عشوائي نشطة (RAND/NORM.INV) في ${randFormulaCells} خلية`,
        evidence: "Found RAND / RANDBETWEEN / NORM.INV formulas directly inside worksheet cells.",
        guardrail: "None — random formulas should not exist inside real patient raw data.",
        guardrailAr: "لا يوجد مبرر إكلينيكي لوجود دوال عشوائية داخل بيانات مرضى حقيقية.",
      });
    } else if (formulaCells > 0) {
      findings.push({
        severity: "GREEN",
        domain: "hygiene",
        category: "Structure & Hygiene",
        title: `Worksheet contains ${formulaCells} active formula cell(s)`,
        titleAr: `الشيت يحتوي على ${formulaCells} معادلة نشطة`,
        evidence: "Verify formulas compute derived clinical metrics accurately.",
        guardrail: "Normal for BMI, eGFR, or follow-up duration calculations.",
        guardrailAr: "طبيعي لحساب المؤشرات المشتقة مثل BMI أو مدة المتابعة.",
      });
    }
    if (errorCells.length > 0) {
      findings.push({
        severity: "RED",
        domain: "hygiene",
        category: "Structure & Hygiene",
        title: `Excel formula error values in ${errorCells.length} cell(s)`,
        titleAr: `أخطاء معادلات Excel في ${errorCells.length} خلية`,
        evidence: `Samples: ${errorCells.slice(0, 6).join(", ")}`,
        guardrail: "Fix broken formula references before analysis.",
        guardrailAr: "أصلح أخطاء المعادلات قبل استيراد الشيت لـ SPSS/R.",
      });
    }

    // script-export index fingerprint
    if (headers.length > 0 && (headers[0] === "" || headers[0].startsWith("Unnamed:"))) {
      const sample = rows.slice(0, Math.min(20, nRows)).map((r) => r[0]);
      if (sample.length >= 5 && sample.every((v, i) => v === i)) {
        findings.push({
          severity: "AMBER",
          domain: "code_gen",
          category: "Code & Generator Forensics",
          title: "Classic script-export index column detected (Unnamed: 0 → 0, 1, 2...)",
          titleAr: "عمود فهرسة التصدير البرمجي الكلاسيكي (Unnamed: 0 → 0,1,2...)",
          evidence: `Column 1 header='${headers[0]}', sequential 0..${sample.length - 1}.`,
          guardrail: "Common in legitimate scripted cleaning pipelines; cross-check with clinical & statistical forensics.",
          guardrailAr: "شائع في سكريبتات التنظيف البرمجية الحقيقية؛ يُقيّم مع باقي القرائن.",
        });
      }
    }

    // Strict snake_case header hint
    const snakeCnt = headers.filter((h) => /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(h)).length;
    if (nCols >= 6 && snakeCnt / nCols >= 0.75) {
      findings.push({
        severity: "GREEN",
        domain: "code_gen",
        category: "Code & Generator Forensics",
        title: `Majority of headers use strict snake_case (${snakeCnt}/${nCols})`,
        titleAr: `أغلب أسماء الأعمدة بصيغة snake_case برمجية (${snakeCnt}/${nCols})`,
        evidence: "Typical of scripted pipelines and machine-generated tables; uncommon in raw clinician Excel sheets.",
        guardrail: "Often results from disciplined data cleaning.",
        guardrailAr: "قد يكون نتيجة تنظيف وتنظيم جيد للأعمدة قبل التحليل.",
      });
    }

    // Embedded summary row check
    for (let r = Math.max(0, nRows - 5); r < nRows; r++) {
      const first = String(rows[r][0] || "").trim().toLowerCase();
      if (["total", "sum", "mean", "average", "sd", "median", "summary"].includes(first)) {
        findings.push({
          severity: "AMBER",
          domain: "hygiene",
          category: "Structure & Hygiene",
          title: `Summary row ('${rows[r][0]}') embedded inside data at row ${r + 2}`,
          titleAr: `صف ملخص ('${rows[r][0]}') محشور داخل البيانات في الصف ${r + 2}`,
          evidence: "Embedded summary rows corrupt means, sample sizes, and tests if imported directly.",
          guardrail: "Remove embedded Total/Mean rows before statistical analysis.",
          guardrailAr: "احذف صفوف المجموع/المتوسط قبل التحليل.",
        });
      }
    }

    // PHI / Privacy scan
    const phiCols = headers.filter((h) => PHI_NAME_PATTERNS.some((p) => p.test(h)));
    let idHits = 0, phoneHits = 0;
    for (let r = 0; r < Math.min(nRows, 250); r++) {
      for (let c = 0; c < nCols; c++) {
        const v = rows[r][c];
        if (typeof v === "string" || typeof v === "number") {
          const s = String(v).trim();
          if (/^[23]\d{13}$/.test(s)) idHits++;
          else if (/^(\+?20)?01[0125]\d{8}$/.test(s)) phoneHits++;
        }
      }
    }
    if (phiCols.length || idHits || phoneHits) {
      findings.push({
        severity: "RED",
        domain: "phi",
        category: "Privacy & Ethics (PHI)",
        title: "Potential patient-identifying information (PHI) detected!",
        titleAr: "تم رصد بيانات تعريفية شخصية للمرضى (PHI)!",
        evidence: `PHI headers=[${phiCols.join(", ")}], National-ID cells=${idHits}, Phone cells=${phoneHits}.`,
        guardrail: "All analysis ran 100% locally in your browser; de-identify this file before sharing.",
        guardrailAr: "التحليل تم 100% محلياً داخل متصفحك؛ لكن يجب إزالة البيانات التعريفية قبل مشاركة الملف.",
      });
    }

    // Exact Duplicate Rows
    const seenRowKeys = new Set();
    let exactDupCount = 0;
    for (const r of rows) {
      const k = r.map((v) => (v === null ? "" : String(v))).join("\u001F");
      if (seenRowKeys.has(k)) exactDupCount++;
      else seenRowKeys.add(k);
    }
    if (exactDupCount > 0) {
      findings.push({
        severity: "RED",
        domain: "forensics",
        category: "Fabrication / Duplication",
        title: `Exact duplicate patient rows detected: ${exactDupCount} row(s)`,
        titleAr: `صفوف مرضى متطابقة تماماً (Exact Duplicates): ${exactDupCount} صف`,
        evidence: `${exactDupCount} of ${nRows} rows are identical across every column.`,
        guardrail: "Verify whether accidental double-entry or copy-paste padding.",
        guardrailAr: "تأكد إن كان إدخالاً مكرراً بالخطأ أم نسخاً مقصوداً لتكبير العينة.",
      });
    }

    // P-hacking helper columns
    const pHackCols = headers.filter((h) => /(cut_?off|cut_?\d+|_cat\d|exclud|outlier_?rem)/i.test(h));
    if (pHackCols.length >= 2) {
      findings.push({
        severity: "AMBER",
        domain: "forensics",
        category: "Fabrication / P-hacking",
        title: `Multiple cutoff/exclusion helper columns: ${pHackCols.slice(0, 5).join(", ")}`,
        titleAr: `أعمدة تقسيمات أو استبعاد متعددة (احتمال P-hacking): ${pHackCols.slice(0, 5).join(", ")}`,
        evidence: "Multiple ad-hoc cutoffs often indicate post-hoc p-value fishing.",
        guardrail: "Verify cutoffs were pre-specified in the approved protocol.",
        guardrailAr: "تأكد من وجود نقاط القطع مسبقاً في البروتوكول المعتمد.",
      });
    }

    // Per-column parsing, summary stats, hygiene traps
    const numericCols = {};
    const missingRates = {};
    const summaryStats = [];
    const censorHits = [], mixedTypeCols = [], spaceCaseCols = [], partialSortCols = [], autofillCols = [];

    for (let c = 0; c < nCols; c++) {
      const h = headers[c] || `Col_${c + 1}`;
      const colVals = rows.map((r) => r[c]);
      const nonNull = colVals.filter((v) => v !== null && String(v).trim() !== "");
      const missPct = (100 * (nRows - nonNull.length)) / nRows;
      missingRates[h] = missPct;

      const nums = nonNull.filter((v) => isNum(v));
      const strs = nonNull.filter((v) => typeof v === "string");
      const dates = nonNull.filter((v) => v instanceof Date && !Number.isNaN(v.getTime()));

      if (nums.length >= 5 && strs.length >= 1) {
        const cens = strs.filter((s) => /^\s*[<>≤≥]\s*\d/.test(s));
        if (cens.length) censorHits.push(`${h} (${cens.length} e.g. '${cens[0]}')`);
        else mixedTypeCols.push(`${h} (${nums.length} num, ${strs.length} str e.g. '${strs[0]}')`);
      }

      if (strs.length >= 5 && dates.length >= 1 && dates.length <= strs.length * 0.4) {
        findings.push({
          severity: "AMBER",
          domain: "hygiene",
          category: "Silent Excel Corruption",
          title: `Possible Excel Auto-Date corruption in column '${h}'`,
          titleAr: `احتمال تحويل Excel تلقائي للأكواد إلى تواريخ في عمود '${h}'`,
          evidence: `${strs.length} strings mixed with ${dates.length} Date cells.`,
          guardrail: "Common when gene symbols (SEPT2, MARCH1) or codes (1-2) are pasted into Excel.",
          guardrailAr: "شائع عند لصق أكواد مثل 1-2 أو أسماء جينات في Excel.",
        });
      }

      if (strs.length >= 5 && nums.length === 0) {
        const rawSet = new Set(strs);
        const normSet = new Set(strs.map((s) => s.trim().toLowerCase()));
        if (rawSet.size > normSet.size) {
          spaceCaseCols.push(`${h} (${rawSet.size} raw → ${normSet.size} normalized)`);
        }
      }

      if (nums.length >= Math.max(5, Math.floor(0.6 * nonNull.length)) && nonNull.length >= 5) {
        const arr = colVals.map((v) => (isNum(v) ? v : null));
        numericCols[c] = arr;
        const clean = arr.filter((v) => v !== null);
        const m = mean(clean);
        const s = std(clean, m);
        const med = median(clean);
        const minV = Math.min(...clean);
        const maxV = Math.max(...clean);
        const z = s > 1e-12 ? clean.map((v) => (v - m) / s) : clean.map(() => 0);
        const skew = s > 1e-12 ? mean(z.map((v) => v ** 3)) : 0;

        summaryStats.push({
          colIdx: c,
          column: h,
          n: clean.length,
          missingPct: Number(missPct.toFixed(1)),
          mean: Number(m.toFixed(3)),
          sd: Number(s.toFixed(3)),
          median: Number(med.toFixed(3)),
          min: Number(minV.toFixed(3)),
          max: Number(maxV.toFixed(3)),
          skew: Number(skew.toFixed(2)),
          clipped: false,
        });

        const isIdLike = /(^id$|_id$|^no\.?$|^serial|^case_?no|^patient_?no|^index|^unnamed)/i.test(h);
        if (!isIdLike && clean.length >= 15 && new Set(clean).size >= 8) {
          const isAsc = clean.every((v, i) => i === 0 || clean[i - 1] <= v);
          const isDesc = clean.every((v, i) => i === 0 || clean[i - 1] >= v);
          if (isAsc || isDesc) partialSortCols.push(h);

          let run = 1, maxRun = 1;
          for (let i = 1; i < clean.length; i++) {
            if (Math.abs((clean[i] - clean[i - 1]) - 1) < 1e-9) { run++; maxRun = Math.max(maxRun, run); }
            else run = 1;
          }
          if (maxRun >= 8) autofillCols.push(`${h} (${maxRun} consecutive +1 steps)`);
        }
      }

      // Calendar & Rapid Timestamp Burst
      if (dates.length >= 20) {
        const wknd = dates.filter((d) => d.getDay() === 5 || d.getDay() === 6).length; // Fri/Sat
        const wkndRatio = wknd / dates.length;
        if (wkndRatio >= 0.24 && wkndRatio <= 0.34) {
          findings.push({
            severity: "GREEN",
            domain: "operational",
            category: "Operational Reality",
            title: `Uniform Fri/Sat enrollment in '${h}' (${wknd}/${dates.length} = ${(wkndRatio * 100).toFixed(0)}%)`,
            titleAr: `توزيع متساوٍ للزيارات أيام الجمعة والسبت في '${h}' (${(wkndRatio * 100).toFixed(0)}%)`,
            evidence: "Verify if this is a 24/7 unit (ER/ICU) vs an outpatient clinic closed on weekends.",
            guardrail: "Normal for ER, ICU, or 7-day inpatient wards.",
            guardrailAr: "طبيعي لأقسام الطوارئ والعناية المركزة؛ مريب للعيادات الخارجية.",
          });
        }
        const dts = dates.filter((d) => d.getHours() || d.getMinutes() || d.getSeconds()).sort((a, b) => a - b);
        if (dts.length >= 15) {
          let rapid = 0;
          for (let i = 1; i < dts.length; i++) {
            const diffSec = (dts[i] - dts[i - 1]) / 1000;
            if (diffSec > 0 && diffSec <= 60) rapid++;
          }
          if (rapid >= 5) {
            findings.push({
              severity: "RED",
              domain: "operational",
              category: "Operational Reality",
              title: `Rapid survey submission bursts in '${h}' (${rapid} pairs ≤60s apart)`,
              titleAr: `إدخالات إلكترونية متتالية بسرعة غير بشرية في '${h}' (${rapid} زوج بفارق ≤60 ثانية)`,
              evidence: "Strong signature of electronic form stuffing / researcher self-filling.",
              guardrail: "Check whether batch transcription from paper CRFs occurred.",
              guardrailAr: "تأكد ما إذا كان تفريغاً جماعياً من استمارات ورقية أصلية.",
            });
          }
        }
      }
    }

    if (censorHits.length) {
      findings.push({
        severity: "AMBER", domain: "hygiene", category: "Structure & Hygiene",
        title: `Censored lab values (< or > LOD/LOQ) in ${censorHits.length} column(s)`,
        titleAr: `قيم معملية مقيدة بحدود الكشف (< أو >) في ${censorHits.length} عمود`,
        evidence: censorHits.slice(0, 5).join("; "),
        guardrail: "Document LOD handling (e.g., LOD/√2) instead of silent zeroing.",
        guardrailAr: "عالج حدود الكشف إحصائياً بتوثيق واضح بدل حذفها أو تحويلها لصفر.",
      });
    }
    if (mixedTypeCols.length) {
      findings.push({
        severity: "AMBER", domain: "hygiene", category: "Structure & Hygiene",
        title: `Mixed text and numbers in ${mixedTypeCols.length} numeric column(s)`,
        titleAr: `خلط نصوص وأرقام في ${mixedTypeCols.length} عمود رقمي`,
        evidence: mixedTypeCols.slice(0, 5).join("; "),
        guardrail: "Standardize values before SPSS/R import.",
        guardrailAr: "وحّد نوع البيانات قبل الاستيراد لـ SPSS/R.",
      });
    }
    if (spaceCaseCols.length) {
      findings.push({
        severity: "AMBER", domain: "hygiene", category: "Structure & Hygiene",
        title: `Whitespace or case inconsistency in ${spaceCaseCols.length} categorical column(s)`,
        titleAr: `مسافات زائدة أو اختلاف حالة الأحرف في ${spaceCaseCols.length} عمود فئوي`,
        evidence: spaceCaseCols.slice(0, 5).join("; "),
        guardrail: "Trim whitespace and normalize categories on a working copy.",
        guardrailAr: "نظف المسافات الزائدة ووحد الفئات في نسخة العمل.",
      });
    }
    if (partialSortCols.length >= 1 && partialSortCols.length <= 2) {
      findings.push({
        severity: "RED", domain: "hygiene", category: "Silent Excel Corruption",
        title: `Suspected Partial Column Sort in: ${partialSortCols.join(", ")}`,
        titleAr: `اشتباه فرز جزئي لعمود واحد (Partial Column Sort) في: ${partialSortCols.join(", ")}`,
        evidence: "Column is strictly monotonic while adjacent columns are unsorted — may have detached values from patients!",
        guardrail: "Verify if the entire table was intentionally sorted by this variable.",
        guardrailAr: "تحقق ما إذا كان الجدول بالكامل مرتباً بهذا العمود عن قصد.",
      });
    }
    if (autofillCols.length) {
      findings.push({
        severity: "RED", domain: "hygiene", category: "Silent Excel Corruption",
        title: `Suspected Excel Drag-Fill (+1 auto-increment) in: ${autofillCols.join(", ")}`,
        titleAr: `اشتباه سحب تلقائي خاطئ (Excel Drag-Fill +1) في: ${autofillCols.join(", ")}`,
        evidence: "≥8 consecutive +1 increments inside a non-ID clinical variable.",
        guardrail: "Verify against source records.",
        guardrailAr: "راجع الصفوف مقابل التذاكر الأصلية.",
      });
    }

    // Missingness forensics
    const allMiss = Object.values(missingRates);
    if (nRows >= 100 && nCols >= 6 && Math.max(...allMiss) === 0) {
      findings.push({
        severity: "AMBER", domain: "forensics", category: "Fabrication / Missingness",
        title: `Zero missing values across entire ${nRows}×${nCols} clinical dataset`,
        titleAr: `انعدام القيم المفقودة تماماً (0%) عبر ${nRows}×${nCols} خلية`,
        evidence: "0.0% missing across every variable in a ≥100-patient dataset.",
        guardrail: "Innocent if pre-filtered complete-case or mandatory REDCap fields — confirm CONSORT/STROBE flow.",
        guardrailAr: "قد يكون طبيعياً في عينات Complete-case المفلترة؛ اطلب الشيت الخام قبل الاستبعاد.",
      });
    }
    const nzMiss = allMiss.filter((m) => m > 0).map((m) => Number(m.toFixed(1)));
    if (nzMiss.length >= 5) {
      const counts = {};
      nzMiss.forEach((m) => (counts[m] = (counts[m] || 0) + 1));
      const [topRate, topCnt] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      if (topCnt >= Math.max(4, Math.floor(0.6 * nzMiss.length))) {
        findings.push({
          severity: "AMBER", domain: "code_gen", category: "Code & Generator Forensics",
          title: `Identical missingness rate (${topRate}%) across ${topCnt}/${nzMiss.length} columns`,
          titleAr: `نسبة مفقودات متطابقة تماماً (${topRate}%) عبر ${topCnt}/${nzMiss.length} أعمدة`,
          evidence: "Exact constant missingness across unrelated variables is a classic synthetic MCAR pattern.",
          guardrail: "Check whether dropouts missed an entire scheduled lab visit simultaneously.",
          guardrailAr: "تحقق إن كانت هذه التحاليل تنتمي لزيارة متابعة واحدة غاب عنها نفس المرضى.",
        });
      }
    }

    // =========================================================================
    // 5. Clinical Plausibility & Specialty Physiological Equations
    // =========================================================================
    const cmap = matchClinicalColumns(headers);
    const colF = (concept) => (concept in cmap ? numericCols[cmap[concept]] || null : null);

    // Negative values (CTGAN Boundary Smearing)
    const negHits = [];
    for (const concept of NON_NEGATIVE_CONCEPTS) {
      const arr = colF(concept);
      if (arr) {
        const negs = arr.filter((x) => x !== null && x < 0);
        if (negs.length) negHits.push(`${headers[cmap[concept]]} (${negs.length} neg, min=${Math.min(...negs).toFixed(2)})`);
      }
    }
    if (negHits.length) {
      findings.push({
        severity: "RED", domain: "clinical", category: "Clinical Plausibility / Synthetic Boundary Smearing",
        title: "Impossible negative values in strictly non-negative clinical variable(s)",
        titleAr: "قيم سالبة مستحيلة طبياً (علامة CTGAN / ضوضاء Gaussian)",
        evidence: negHits.join("; "),
        guardrail: "Verify whether negative code (e.g., -1, -99) represents missing values.",
        guardrailAr: "تأكد أن القيمة السالبة ليست كوداً للـ Missing مثل -1 أو -99.",
      });
    }

    // Zero-impossible checks
    const zeroHits = [];
    for (const concept of ZERO_IMPOSSIBLE_CONCEPTS) {
      const arr = colF(concept);
      if (arr) {
        const zs = arr.filter((x) => x === 0).length;
        if (zs > 0) zeroHits.push(`${headers[cmap[concept]]} (${zs})`);
      }
    }
    if (zeroHits.length) {
      findings.push({
        severity: "AMBER", domain: "clinical", category: "Clinical Plausibility",
        title: "Physiologically impossible 0 values (likely uncoded missing data)",
        titleAr: "قيم صفرية مستحيلة فسيولوجياً (غالباً Missing غير مرمّز)",
        evidence: zeroHits.join("; "),
        guardrail: "Recode 0 to Missing if confirmed against source charts.",
        guardrailAr: "حوّل الأصفار غير المنطقية إلى Missing بعد مراجعة الملفات.",
      });
    }

    // Fractional BP values are a precision-review signal, not inherently invalid.
    const sbp = colF("sbp"), dbp = colF("dbp");
    const bpFractional = [];
    for (const [concept, values] of [["sbp", sbp], ["dbp", dbp]]) {
      if (values) {
        const count = values.filter((x) => x !== null && Math.abs(x - Math.round(x)) > 1e-9).length;
        if (count) bpFractional.push(`${headers[cmap[concept]]}: ${count}`);
      }
    }
    if (bpFractional.length) findings.push({
      severity: "AMBER", domain: "clinical", category: "Measurement Precision",
      title: "Fractional blood-pressure value(s) recorded",
      titleAr: "توجد قيم ضغط دم بكسور عشرية",
      evidence: `${bpFractional.join("; ")}. Confirm device precision, export behavior, units, and the study's rounding convention.`,
      guardrail: "Some monitors and pipelines legitimately retain decimal precision; this is not by itself evidence of error or fabrication.",
      guardrailAr: "قد تحتفظ بعض الأجهزة أو أنظمة التصدير بدقة عشرية مشروعة؛ لا يثبت ذلك وحده وجود خطأ أو تلفيق.",
    });
    // SBP <= DBP
    if (sbp && dbp) {
      let bad = 0;
      for (let i = 0; i < nRows; i++) if (sbp[i] !== null && dbp[i] !== null && sbp[i] <= dbp[i]) bad++;
      if (bad > 0) {
        findings.push({
          severity: "RED", domain: "clinical", category: "Clinical Plausibility",
          title: `Systolic BP ≤ Diastolic BP in ${bad} row(s)`,
          titleAr: `ضغط الدم الانقباضي أقل من أو يساوي الانبساطي في ${bad} صف`,
          evidence: `Columns: ${headers[cmap.sbp]} vs ${headers[cmap.dbp]}.`,
          guardrail: "Check for swapped columns or independent random generation.",
          guardrailAr: "تحقق من تبديل القيم أو توليد العمودين بشكل مستقل.",
        });
      }
    }

    // Compare explicit date columns only; status labels or row ordering alone
    // are not enough to establish a post-death specimen chronology.
    const deathCols = [], specimenCols = [];
    headers.forEach((header, idx) => {
      const h = String(header || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
      if (/(death|deceased|died).*(date|time|timestamp)|(date|time|timestamp).*(death|deceased|died)/.test(h)) deathCols.push(idx);
      if (/(sample|specimen|collection|collected|draw|obtained|lab).*(date|time|timestamp)|(date|time|timestamp).*(sample|specimen|collection|collected|draw|obtained|lab)/.test(h)) specimenCols.push(idx);
    });
    const asDate = (value) => {
      if (value instanceof Date && !Number.isNaN(value.getTime())) return value.getTime();
      if (typeof value === "string" && value.trim()) {
        const text = value.trim();
        if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(text)) return null;
        const parsed = Date.parse(text);
        return Number.isNaN(parsed) ? null : parsed;
      }
      return null;
    };
    const chronologyRows = [];
    if (deathCols.length && specimenCols.length) {
      rows.forEach((row, idx) => {
        const deaths = deathCols.map((c) => asDate(row[c])).filter((v) => v !== null);
        const specimens = specimenCols.map((c) => asDate(row[c])).filter((v) => v !== null);
        if (deaths.length && specimens.length && Math.max(...specimens) > Math.min(...deaths)) chronologyRows.push(idx + 2);
      });
    }
    if (chronologyRows.length) findings.push({
      severity: "AMBER", domain: "clinical", category: "Temporal Sequence",
      title: `Specimen/lab date later than recorded death date in ${chronologyRows.length} row(s)`,
      titleAr: `تاريخ عينة/تحليل لاحق لتاريخ الوفاة المسجل في ${chronologyRows.length} صف`,
      evidence: `Worksheet rows: ${chronologyRows.slice(0, 20).join(", ")}; compare ${deathCols.map((c) => headers[c]).join(", ")} with ${specimenCols.map((c) => headers[c]).join(", ")}.`,
      guardrail: "Post-mortem/autopsy sampling, timezone conventions, date-only precision, or data-entry errors may explain this; verify against source records and protocol.",
      guardrailAr: "قد يفسر ذلك أخذ عينة بعد الوفاة/التشريح، أو فرق المنطقة الزمنية، أو دقة التاريخ، أو خطأ إدخال؛ راجع المصدر والبروتوكول.",
    });

    // Male + Pregnant
    if ("sex" in cmap && "pregnant" in cmap) {
      let bad = 0;
      for (const r of rows) if (isMale(r[cmap.sex]) && isYes(r[cmap.pregnant])) bad++;
      if (bad > 0) {
        findings.push({
          severity: "RED", domain: "clinical", category: "Clinical Plausibility",
          title: `Male patients marked Pregnant in ${bad} row(s)`,
          titleAr: `مرضى ذكور مسجلون كحوامل (Male + Pregnant) في ${bad} صف`,
          evidence: `Columns: ${headers[cmap.sex]} vs ${headers[cmap.pregnant]}.`,
          guardrail: "Verify sex coding (1/2 swapped) or independent synthetic columns.",
          guardrailAr: "تحقق من كود النوع (Male/Female) أو الفبركة المستقلة.",
        });
      }
    }

    // BMI recomputation
    const wt = colF("weight"), ht = colF("height"), bmi = colF("bmi");
    if (wt && ht && bmi) {
      const htVals = ht.filter((x) => x !== null && x > 0);
      const inCm = htVals.length ? mean(htVals) > 3 : true;
      let bad = 0, chk = 0;
      for (let i = 0; i < nRows; i++) {
        if (wt[i] && ht[i] && bmi[i] && ht[i] > 0) {
          const hm = inCm ? ht[i] / 100 : ht[i];
          const calc = wt[i] / (hm * hm);
          chk++;
          if (Math.abs(calc - bmi[i]) > 1.0) bad++;
        }
      }
      if (chk >= 5 && bad > 0) {
        findings.push({
          severity: bad / chk > 0.15 ? "RED" : "AMBER",
          domain: "clinical", category: "Derived Clinical Score",
          title: `BMI mismatch vs recomputed Weight/Height² in ${bad}/${chk} row(s)`,
          titleAr: `تعارض عمود BMI مع المحسوب من الوزن والطول في ${bad}/${chk} صف`,
          evidence: "Reported BMI deviates by >1.0 kg/m² from Weight / Height².",
          guardrail: "Always recompute BMI directly from raw weight and height.",
          guardrailAr: "أعد حساب BMI من القيم الخام دائماً وراجع سبب التعارض.",
        });
      }
    }

    // Hb x 3 ≈ Hct
    const hb = colF("hb"), hct = colF("hct");
    if (hb && hct) {
      let bad = 0, chk = 0;
      for (let i = 0; i < nRows; i++) {
        if (hb[i] && hct[i] && hb[i] > 0 && hct[i] > 0) {
          const hctPct = hct[i] < 1 ? hct[i] * 100 : hct[i];
          chk++;
          if (Math.abs(hctPct - hb[i] * 3) > 6.0) bad++;
        }
      }
      if (chk >= 10 && bad / chk > 0.25) {
        findings.push({
          severity: "RED", domain: "clinical", category: "Specialty Physiology (Hematology)",
          title: `Hb–Hct physiological rule (Hct ≈ 3×Hb) violated in ${bad}/${chk} row(s)`,
          titleAr: `كسر قاعدة الهيموجلوبين والهيماتوكريت (Hct ≈ 3×Hb) في ${bad}/${chk} صف`,
          evidence: "Deviation >±6% in >25% of rows strongly suggests independently fabricated Hb & Hct.",
          guardrail: "Severe microcytosis/hemolysis can widen variance slightly, not break coupling across >25%.",
          guardrailAr: "لا تفسر الأنيميا الشديدة هذا الكسر الواسع إلا إذا تم توليد العمودين بشكل مستقل.",
        });
      }
    }

    // Friedewald Lipid Equation
    const tc = colF("tc"), hdl = colF("hdl"), ldl = colF("ldl"), tg = colF("tg");
    if (tc && hdl && ldl && tg) {
      let bad = 0, chk = 0;
      for (let i = 0; i < nRows; i++) {
        if (tc[i] !== null && hdl[i] !== null && ldl[i] !== null && tg[i] !== null && tg[i] < 400 && tc[i] > 40) {
          chk++;
          if (Math.abs(hdl[i] + ldl[i] + tg[i] / 5 - tc[i]) > 25) bad++;
        }
      }
      if (chk >= 10 && bad / chk > 0.30) {
        findings.push({
          severity: "RED", domain: "clinical", category: "Specialty Physiology (Lipids)",
          title: `Friedewald lipid equation violated in ${bad}/${chk} row(s)`,
          titleAr: `كسر معادلة Friedewald للدهون في ${bad}/${chk} صف`,
          evidence: "TC diverges >25 mg/dL from HDL + LDL + TG/5 in >30% of rows.",
          guardrail: "Confirm whether direct LDL assay or mmol/L units were used.",
          guardrailAr: "تأكد من وحدة القياس (mg/dL مقابل mmol/L) أو قياس Direct LDL.",
        });
      }
    }

    // Total vs Direct Bilirubin & Total Protein vs Albumin
    const tbil = colF("tbil"), dbil = colF("dbil");
    if (tbil && dbil) {
      let bad = 0;
      for (let i = 0; i < nRows; i++) if (tbil[i] !== null && dbil[i] !== null && dbil[i] > tbil[i] + 0.05) bad++;
      if (bad > 0) findings.push({ severity: "RED", domain: "clinical", category: "Specialty Physiology (Hepatology)", title: `Direct Bilirubin > Total Bilirubin in ${bad} row(s)`, titleAr: `البيليروبين المباشر أكبر من الكلي في ${bad} صف`, evidence: "Mathematically impossible fractionation.", guardrail: "Inspect raw lab exports.", guardrailAr: "راجع نتائج المعمل الأصلية." });
    }
    const tprot = colF("tprot"), alb = colF("alb");
    if (tprot && alb) {
      let bad = 0;
      for (let i = 0; i < nRows; i++) if (tprot[i] !== null && alb[i] !== null && alb[i] > tprot[i] + 0.1) bad++;
      if (bad > 0) findings.push({ severity: "RED", domain: "clinical", category: "Specialty Physiology (Internal Med)", title: `Albumin > Total Protein in ${bad} row(s)`, titleAr: `الألبيومين أكبر من البروتين الكلي في ${bad} صف`, evidence: "Mathematically impossible fractionation.", guardrail: "Verify units (g/dL vs g/L).", guardrailAr: "تأكد من توحيد الوحدات (g/dL مقابل g/L)." });
    }

    // ABG Henderson-Hasselbalch
    const ph = colF("ph"), paco2 = colF("paco2"), hco3 = colF("hco3");
    if (ph && paco2 && hco3) {
      let bad = 0, chk = 0;
      for (let i = 0; i < nRows; i++) {
        if (ph[i] && paco2[i] && hco3[i] && paco2[i] > 0 && hco3[i] > 0) {
          const calcPh = 6.1 + Math.log10(hco3[i] / (0.03 * paco2[i]));
          chk++;
          if (Math.abs(calcPh - ph[i]) > 0.08) bad++;
        }
      }
      if (chk >= 5 && bad / chk > 0.15) {
        findings.push({
          severity: "RED", domain: "clinical", category: "Specialty Physiology (ICU / ABG)",
          title: `Henderson–Hasselbalch ABG equation violated in ${bad}/${chk} row(s)`,
          titleAr: `كسر معادلة Henderson–Hasselbalch لغازات الدم (ABG) في ${bad}/${chk} صف`,
          evidence: "Reported pH diverges >0.08 from 6.1 + log10(HCO3 / (0.03 × PaCO2)). Very strong fabrication signal.",
          guardrail: "Verify blood gas analyzer units (mmHg vs kPa for PaCO2).",
          guardrailAr: "تأكد فقط إن كانت PaCO2 بوحدة mmHg وليست kPa.",
        });
      }
    }

    // OB/GYN & Oncology
    const grav = colF("gravidity"), par = colF("parity");
    if (grav && par) {
      let bad = 0;
      for (let i = 0; i < nRows; i++) if (grav[i] !== null && par[i] !== null && par[i] > grav[i]) bad++;
      if (bad > 0) findings.push({ severity: "AMBER", domain: "clinical", category: "Specialty Physiology (OB/GYN)", title: `Parity > Gravidity in ${bad} row(s)`, titleAr: `عدد الولادات (Parity) أكبر من مرات الحمل (Gravidity) في ${bad} صف`, evidence: "Check multiple gestations (twins) or entry error.", guardrail: "Valid only if twins/triplets are documented.", guardrailAr: "ممكن فقط في حالات التوائم الموثقة." });
    }
    const osC = colF("os"), pfsC = colF("pfs"), dfsC = colF("dfs");
    if (osC && pfsC) {
      let bad = 0;
      for (let i = 0; i < nRows; i++) if (osC[i] !== null && pfsC[i] !== null && pfsC[i] > osC[i] + 1e-6) bad++;
      if (bad > 0) findings.push({ severity: "RED", domain: "clinical", category: "Specialty Physiology (Oncology)", title: `PFS > Overall Survival (OS) in ${bad} row(s)`, titleAr: `مدة PFS أكبر من البقاء الكلي OS في ${bad} صف`, evidence: "Progression-free survival cannot exceed overall survival.", guardrail: "Verify time units (months vs days).", guardrailAr: "تأكد من تطابق وحدات الزمن (شهور/أيام)." });
    }
    if (osC && dfsC) {
      let bad = 0;
      for (let i = 0; i < nRows; i++) if (osC[i] !== null && dfsC[i] !== null && dfsC[i] > osC[i] + 1e-6) bad++;
      if (bad > 0) findings.push({ severity: "RED", domain: "clinical", category: "Specialty Physiology (Oncology)", title: `DFS > Overall Survival (OS) in ${bad} row(s)`, titleAr: `مدة DFS أكبر من البقاء الكلي OS في ${bad} صف`, evidence: "Disease-free survival cannot exceed overall survival.", guardrail: "Verify time units.", guardrailAr: "تأكد من تطابق وحدات الزمن." });
    }
    if ("smoker" in cmap && "pack_years" in cmap) {
      const py = colF("pack_years");
      if (py) {
        let bad = 0;
        for (let i = 0; i < nRows; i++) if (isNo(rows[i][cmap.smoker]) && py[i] !== null && py[i] > 0) bad++;
        if (bad > 0) findings.push({ severity: "AMBER", domain: "clinical", category: "Clinical Plausibility", title: `Non-smokers with Pack-years > 0 in ${bad} row(s)`, titleAr: `غير مدخنين لديهم Pack-years > 0 في ${bad} صف`, evidence: "Check ex-smoker classification.", guardrail: "Valid if 'No' means non-current smoker.", guardrailAr: "طبيعي إذا كانت 'No' تعني غير مدخن حالياً (Ex-smoker)." });
      }
    }

    // =========================================================================
    // 6. Statistical Forensics & Chart Telemetry
    // =========================================================================
    const anaCols = Object.keys(numericCols).map(Number).filter((c) => !/(^id$|_id$|^no\.?$|^serial|^unnamed|^index)/i.test(headers[c]));
    const idxToConcept = {};
    for (const [k, v] of Object.entries(cmap)) idxToConcept[v] = k;

    const chartData = {
      terminalDigits: {},
      correlations: { labels: [], matrix: [] },
      baselinePValues: [],
      missingProfile: headers.map((h) => ({ col: h, pct: Number((missingRates[h] || 0).toFixed(1)) })),
    };

    const clipHits = [], roundHits = [], tdHits = [], runsHits = [], driftHits = [], skewNormHits = [];

    for (const c of anaCols) {
      const h = headers[c];
      const clean = numericCols[c].filter((v) => v !== null);
      if (clean.length < 20) continue;
      const m = mean(clean), s = std(clean, m);
      if (s <= 1e-12) continue;
      const z = clean.map((v) => (v - m) / s);
      const skew = mean(z.map((v) => v ** 3));
      const exKurt = mean(z.map((v) => v ** 4)) - 3;
      const uniqCnt = new Set(clean).size;

      // Skewed-looking-Normal
      const concept = idxToConcept[c];
      if (SKEWED_CONCEPTS.has(concept) && clean.length >= 30 && Math.abs(skew) < 0.25 && Math.abs(exKurt) < 0.55) {
        skewNormHits.push(`${h} (skew=${skew.toFixed(2)}, kurt=${exKurt.toFixed(2)})`);
      }

      // Hard Clipping
      if (uniqCnt >= 15 && clean.length >= 30) {
        const minV = Math.min(...clean), maxV = Math.max(...clean);
        const nMin = clean.filter((v) => v === minV).length;
        const nMax = clean.filter((v) => v === maxV).length;
        if ((nMin >= 5 && nMin / clean.length >= 0.06) || (nMax >= 5 && nMax / clean.length >= 0.06)) {
          clipHits.push(`${h} (min=${minV}:${nMin}, max=${maxV}:${nMax})`);
          const st = summaryStats.find((x) => x.colIdx === c);
          if (st) st.clipped = true;
        }
      }

      // Round Generative Parameters
      if (uniqCnt >= 15 && clean.length >= 40) {
        const nearM = Math.abs(m - Math.round(m / 5) * 5) <= 0.35 && Math.abs(m) >= 10;
        const nearS = Math.abs(s - Math.round(s / 5) * 5) <= 0.25 && s >= 4.5;
        if (nearM && nearS) roundHits.push(`${h} (${m.toFixed(2)} ± ${s.toFixed(2)})`);
      }

      // Terminal Digit Chi-Square + Chart Data
      if (uniqCnt >= 10 && clean.length >= 30) {
        const obs = Array(10).fill(0);
        let totD = 0;
        for (const v of clean) {
          const str = Math.abs(v).toFixed(6).replace(/\.?0+$/, "");
          const ch = str[str.length - 1];
          if (ch >= "0" && ch <= "9") { obs[Number(ch)]++; totD++; }
        }
        if (totD >= 30) {
          const exp = totD / 10;
          const chi2 = obs.reduce((acc, o) => acc + ((o - exp) ** 2) / exp, 0);
          const p = chi2SF(chi2, 9);
          chartData.terminalDigits[h] = { counts: obs, total: totD, p };
          if (uniqCnt >= 15 && totD >= 40 && p < 0.001) {
            const top = [0,1,2,3,4,5,6,7,8,9].sort((a, b) => obs[b] - obs[a]).slice(0, 2);
            tdHits.push(`${h} (p=${p.toExponential(1)}, top=[${top.join(",")}])`);
          }
        }
      }

      // Wald-Wolfowitz Runs Test
      if (uniqCnt >= 10 && clean.length >= 30) {
        const med = median(clean);
        const sg = clean.filter((v) => v !== med).map((v) => (v > med ? 1 : 0));
        const n1 = sg.filter((v) => v === 1).length;
        const n0 = sg.length - n1;
        if (n1 >= 10 && n0 >= 10) {
          let runs = 1;
          for (let i = 1; i < sg.length; i++) if (sg[i] !== sg[i - 1]) runs++;
          const expR = 1 + (2 * n1 * n0) / (n1 + n0);
          const varR = (2 * n1 * n0 * (2 * n1 * n0 - n1 - n0)) / (((n1 + n0) ** 2) * (n1 + n0 - 1));
          if (varR > 0) {
            const zR = (runs - expR) / Math.sqrt(varR);
            const pR = normalTwoSidedP(zR);
            if (pR < 0.001) {
              runsHits.push(`${h} (Z=${zR.toFixed(2)}, p=${pR.toExponential(1)})`);
            }
          }
        }
      }

      // Block-by-Block Drift (3 sequential blocks ANOVA)
      if (uniqCnt >= 10 && clean.length >= 45) {
        const bSize = Math.floor(clean.length / 3);
        const blocks = [clean.slice(0, bSize), clean.slice(bSize, 2 * bSize), clean.slice(2 * bSize)];
        const ssb = blocks.reduce((acc, b) => acc + b.length * ((mean(b) - m) ** 2), 0);
        const ssw = blocks.reduce((acc, b) => {
          const bm = mean(b);
          return acc + b.reduce((s2, v) => s2 + (v - bm) ** 2, 0);
        }, 0);
        const df1 = 2, df2 = clean.length - 3;
        if (ssw > 0 && df2 > 0) {
          const fStat = (ssb / df1) / (ssw / df2);
          const pF = fSF(fStat, df1, df2);
          if (pF < 0.001) {
            driftHits.push(`${h} (blocks=[${blocks.map((b) => mean(b).toFixed(1)).join(", ")}], p=${pF.toExponential(1)})`);
          }
        }
      }

      // Unit-Conversion Ghost
      const convFactors = { glucose: 18.0182, tc: 38.67, hdl: 38.67, ldl: 38.67, tg: 88.57 };
      if (concept in convFactors && clean.length >= 25 && m > 30) {
        const fac = convFactors[concept];
        const ratio = clean.filter((v) => Math.abs((v / fac) * 10 - Math.round((v / fac) * 10)) < 0.08).length / clean.length;
        if (ratio >= 0.80) {
          findings.push({
            severity: "AMBER", domain: "forensics", category: "Fabrication / Unit-Conversion Ghost",
            title: `Column '${h}' matches mmol/L × ${fac} conversion (${(ratio * 100).toFixed(0)}%)`,
            titleAr: `اشتباه شبح تحويل الوحدات في '${h}' (${(ratio * 100).toFixed(0)}% مضاعفات ${fac})`,
            evidence: "Dividing by mmol/L conversion factor recovers clean 0.1-step values.",
            guardrail: "Verify if hospital analyzer natively measures in mmol/L and auto-converts.",
            guardrailAr: "تأكد ما إذا كان جهاز المعمل يقيس بـ mmol/L ويحول تلقائياً لـ mg/dL.",
          });
        }
      }
    }

    if (skewNormHits.length) findings.push({ severity: "AMBER", domain: "forensics", category: "Fabrication / Distribution", title: `Naturally skewed medical lab(s) appear suspiciously Normal: ${skewNormHits.join(", ")}`, titleAr: `تحاليل طبية بطبيعتها Skewed تظهر متوزعة Normal بشكل مريب: ${skewNormHits.join(", ")}`, evidence: "CRP, Ferritin, D-dimer, Bilirubin, TG, AST/ALT, and LOS are almost always right-skewed.", guardrail: "Inspect histograms for synthetic Gaussian generation.", guardrailAr: "راجع التوزيع للتأكد من عدم توليده بـ np.random.normal / rnorm." });
    if (clipHits.length) findings.push({ severity: "AMBER", domain: "code_gen", category: "Code & Generator Forensics", title: `Hard boundary clipping (np.clip pile-up) in ${clipHits.length} column(s)`, titleAr: `قصّ حاد للحواف (تكدس عند Min/Max) في ${clipHits.length} عمود`, evidence: clipHits.slice(0, 5).join("; "), guardrail: "Can occur from assay LOD/LOQ caps or strict age inclusion criteria.", guardrailAr: "قد يكون بريئاً في حدود الأجهزة أو شروط الإدراج العمرية." });
    if (roundHits.length >= 2) findings.push({ severity: "AMBER", domain: "code_gen", category: "Code & Generator Forensics", title: `Suspiciously round Mean ± SD in ${roundHits.length} column(s)`, titleAr: `متوسطات وانحرافات معيارية مدوّرة بشكل مريب في ${roundHits.length} عمود`, evidence: roundHits.slice(0, 5).join("; "), guardrail: "Resembles hand-typed arguments in rnorm/np.random.normal.", guardrailAr: "تشبه البارامترات المكتوبة يدوياً في دوال التوليد." });
    if (tdHits.length) findings.push({ severity: "AMBER", domain: "forensics", category: "Fabrication / Digit Preference", title: `Non-uniform terminal digit distribution (p < 0.001) in ${tdHits.length} column(s)`, titleAr: `انحياز واضح في آخر خانة عشرية (p < 0.001) في ${tdHits.length} عمود`, evidence: tdHits.slice(0, 5).join("; "), guardrail: "Manual BP cuffs (multiples of 2/5) naturally exhibit digit preference.", guardrailAr: "أجهزة الضغط اليدوية تسبب تفضيل 0 و 5 طبيعياً؛ ركز على التحاليل الآلية." });
    if (runsHits.length) findings.push({ severity: "AMBER", domain: "forensics", category: "Fabrication / Sequence", title: `Non-random row sequence (Runs test p < 0.001) in ${runsHits.length} column(s)`, titleAr: `تسلسل صفوف غير عشوائي (Runs Test p < 0.001) في ${runsHits.length} عمود`, evidence: runsHits.slice(0, 5).join("; "), guardrail: "Expected if sheet is sorted by group (Cases first, Controls second).", guardrailAr: "متوقع إذا كان الشيت مرتباً حسب المجموعات (Cases ثم Controls)." });
    if (driftHits.length) findings.push({ severity: "AMBER", domain: "forensics", category: "Fabrication / Block Drift", title: `Sequential block mean shift in ${driftHits.length} column(s)`, titleAr: `قفزة إحصائية بين بلوكات الصفوف المتتالية في ${driftHits.length} عمود`, evidence: driftHits.slice(0, 5).join("; "), guardrail: "Expected if sorted by study arm; suspicious if chronologically mixed.", guardrailAr: "متوقع لو الشيت مرتب بالمجموعات؛ مريب لو مفروض يكون عشوائياً زمنياً." });

    // Correlation Matrix (for heatmap + biological decoupling + clones)
    const heatCols = anaCols.slice(0, 14);
    chartData.correlations.labels = heatCols.map((c) => headers[c]);
    chartData.correlations.matrix = heatCols.map((ca) =>
      heatCols.map((cb) => {
        if (ca === cb) return 1;
        const x = [], y = [];
        for (let r = 0; r < nRows; r++) {
          if (numericCols[ca][r] !== null && numericCols[cb][r] !== null) {
            x.push(numericCols[ca][r]); y.push(numericCols[cb][r]);
          }
        }
        const rv = pearsonR(x, y);
        return rv === null ? 0 : Number(rv.toFixed(2));
      })
    );

    const bioPairs = [
      ["hb", "hct", 0.50], ["weight", "bmi", 0.50], ["sbp", "dbp", 0.25],
      ["ast", "alt", 0.30], ["creatinine", "egfr", 0.40], ["tbil", "dbil", 0.40],
    ];
    const brokenBio = [];
    for (const [c1, c2, minR] of bioPairs) {
      if (c1 in cmap && c2 in cmap && cmap[c1] in numericCols && cmap[c2] in numericCols) {
        const i1 = cmap[c1], i2 = cmap[c2];
        const x = [], y = [];
        for (let r = 0; r < nRows; r++) {
          if (numericCols[i1][r] !== null && numericCols[i2][r] !== null) {
            x.push(numericCols[i1][r]); y.push(numericCols[i2][r]);
          }
        }
        if (x.length >= 20) {
          const rv = pearsonR(x, y);
          if (rv !== null && Math.abs(rv) < minR) brokenBio.push(`${headers[i1]}↔${headers[i2]} (r=${rv.toFixed(2)}, expected |r|≥${minR})`);
        }
      }
    }
    if (brokenBio.length) {
      findings.push({
        severity: "RED", domain: "forensics", category: "Fabrication / Biological Decoupling",
        title: `Expected physiological correlations are missing (${brokenBio.length} pair(s))!`,
        titleAr: `اختفاء العلاقات الفسيولوجية الطبيعية (${brokenBio.length} زوج)!`,
        evidence: brokenBio.join("; "),
        guardrail: "Strongest indicator of independent column-by-column fabrication or np.random generation.",
        guardrailAr: "أقوى دليل إحصائي على توليد أو فبركة كل عمود بشكل مستقل.",
      });
    }

    // Near-Duplicates & Mahalanobis Multivariate Outliers
    const contCols = anaCols.filter((c) => new Set(numericCols[c].filter((v) => v !== null)).size >= 10);
    if (contCols.length >= 4 && nRows >= 15 && nRows <= 1500) {
      const mCols = contCols.slice(0, 14);
      const Z = Array.from({ length: nRows }, () => Array(mCols.length).fill(0));
      mCols.forEach((c, j) => {
        const clean = numericCols[c].filter((v) => v !== null);
        const med = median(clean), mu = mean(clean), sd = std(clean, mu) || 1;
        for (let i = 0; i < nRows; i++) {
          const v = numericCols[c][i] !== null ? numericCols[c][i] : med;
          Z[i][j] = (v - mu) / sd;
        }
      });

      const nearDups = [];
      for (let i = 0; i < nRows; i++) {
        let bestD = Infinity, bestJ = -1;
        for (let j = i + 1; j < nRows; j++) {
          let sum2 = 0;
          for (let k = 0; k < mCols.length; k++) sum2 += (Z[i][k] - Z[j][k]) ** 2;
          const rms = Math.sqrt(sum2 / mCols.length);
          if (rms > 1e-9 && rms < bestD) { bestD = rms; bestJ = j; }
        }
        if (bestD < 0.08 && bestJ !== -1) {
          nearDups.push(`rows ${i + 2}&${bestJ + 2} (z-dist=${bestD.toFixed(4)})`);
        }
      }
      if (nearDups.length) {
        findings.push({
          severity: "RED", domain: "forensics", category: "Fabrication / Near-Duplicates",
          title: `Suspiciously close near-duplicate rows (${nearDups.length} pair(s))`,
          titleAr: `صفوف شبه متطابقة (نسخ معدّل بذكاء) في ${nearDups.length} زوج`,
          evidence: `Samples: ${nearDups.slice(0, 6).join(", ")}`,
          guardrail: "Inspect rows side-by-side to verify copy-paste perturbation.",
          guardrailAr: "قارن الصفين جنباً إلى جنب للتأكد من عدم النسخ مع تعديل طفيف.",
        });
      }

      // Mahalanobis
      if (nRows >= mCols.length + 10) {
        const pDim = mCols.length;
        const cov = Array.from({ length: pDim }, (_, a) =>
          Array.from({ length: pDim }, (_, b) => {
            let s = 0;
            for (let i = 0; i < nRows; i++) s += Z[i][a] * Z[i][b];
            return s / (nRows - 1) + (a === b ? 1e-4 : 0);
          })
        );
        const inv = invertMatrix(cov);
        if (inv) {
          const extreme = [];
          for (let i = 0; i < nRows; i++) {
            let d2 = 0;
            for (let a = 0; a < pDim; a++) {
              let rowSum = 0;
              for (let b = 0; b < pDim; b++) rowSum += inv[a][b] * Z[i][b];
              d2 += Z[i][a] * rowSum;
            }
            if (chi2SF(d2, pDim) < 0.0005) extreme.push(i + 2);
          }
          if (extreme.length) {
            findings.push({
              severity: "AMBER", domain: "forensics", category: "Multivariate Outliers (Mahalanobis)",
              title: `${extreme.length} extreme multivariate outlier row(s) (p < 0.0005)`,
              titleAr: `رصد ${extreme.length} حالة شاذة متعددة المتغيرات (Mahalanobis p < 0.0005)`,
              evidence: `Excel rows: [${extreme.slice(0, 12).join(", ")}]`,
              guardrail: "Check for individually normal values forming an impossible clinical phenotype.",
              guardrailAr: "افحص هل هي حالات حرجة حقيقية أم توليفات طبية مستحيلة.",
            });
          }
        }
      }
    }

    // Group / RCT Integrity (Carlisle Baseline P-values + Separation)
    let gIdx = null;
    if (options.groupCol) {
      const idx = headers.findIndex((h) => h.toLowerCase() === options.groupCol.toLowerCase());
      if (idx >= 0) gIdx = idx;
    } else if ("group" in cmap) {
      gIdx = cmap.group;
    }

    if (gIdx !== null) {
      const gCounts = {};
      rows.forEach((r) => {
        const g = String(r[gIdx] ?? "").trim();
        if (g) gCounts[g] = (gCounts[g] || 0) + 1;
      });
      const labels = Object.keys(gCounts);
      if (labels.length === 2) {
        const [g1, g2] = labels;
        if (gCounts[g1] === gCounts[g2] && gCounts[g1] >= 40) {
          findings.push({
            severity: "GREEN", domain: "operational", category: "RCT / Group Integrity",
            title: `Exact equal group sizes (${g1}=${gCounts[g1]}, ${g2}=${gCounts[g2]})`,
            titleAr: `تساوي تام في أحجام المجموعتين (${g1}=${gCounts[g1]} مقابل ${g2}=${gCounts[g2]})`,
            evidence: "Confirm block randomization or matched design in the protocol.",
            guardrail: "Normal under permuted block randomization; unlikely under simple randomization.",
            guardrailAr: "طبيعي مع Block Randomization؛ مستبعد إحصائياً مع Simple Randomization.",
          });
        }
        const sepHits = [];
        for (const c of contCols) {
          if (c === gIdx) continue;
          const x1 = [], x2 = [];
          for (let r = 0; r < nRows; r++) {
            const g = String(rows[r][gIdx] ?? "").trim();
            const v = numericCols[c][r];
            if (v === null) continue;
            if (g === g1) x1.push(v); else if (g === g2) x2.push(v);
          }
          const p = welchTTestP(x1, x2);
          if (p !== null) chartData.baselinePValues.push({ col: headers[c], p });
          if (x1.length >= 15 && x2.length >= 15) {
            if (Math.max(...x1) < Math.min(...x2) || Math.max(...x2) < Math.min(...x1)) sepHits.push(headers[c]);
          }
        }
        if (sepHits.length) {
          findings.push({
            severity: "RED", domain: "forensics", category: "Fabrication / Separation",
            title: `Complete non-overlapping separation between groups in: ${sepHits.join(", ")}`,
            titleAr: `فصل كامل بنسبة 100% بلا تداخل بيولوجي بين المجموعتين في: ${sepHits.join(", ")}`,
            evidence: "Zero overlap between clinical groups is highly implausible unless defining eligibility.",
            guardrail: "Valid only if the variable literally defines the group cutoff.",
            guardrailAr: "مبرر فقط إذا كان هذا المتغير هو نفسه شرط تقسيم المجموعتين.",
          });
        }
        if (chartData.baselinePValues.length >= 5) {
          const ps = chartData.baselinePValues.map((x) => x.p);
          const meanP = mean(ps);
          const highFrac = ps.filter((p) => p > 0.80).length / ps.length;
          if (highFrac >= 0.60 || meanP > 0.82) {
            findings.push({
              severity: "RED", domain: "operational", category: "RCT Forensics (Carlisle Signal)",
              title: `Suspiciously high group-comparison P-values (mean p=${meanP.toFixed(2)}, ${(highFrac * 100).toFixed(0)}% > 0.80)`,
              titleAr: `قيم P-values متقاربة بشكل مريب من 1.0 (مؤشر Carlisle: المتوسط=${meanP.toFixed(2)})`,
              evidence: "Under true randomization, baseline P-values follow Uniform(0,1) with mean ~0.50.",
              guardrail: "Check for manual balancing or non-random allocation.",
              guardrailAr: "قد ينتج عن موازنة يدوية للمجموعات أو بيانات غير عشوائية.",
            });
          }
          const border = chartData.baselinePValues.filter((x) => x.p >= 0.040 && x.p <= 0.0499);
          if (border.length >= 3) {
            findings.push({
              severity: "AMBER", domain: "forensics", category: "Fabrication / P-hacking",
              title: `Cluster of borderline P-values (0.040–0.049) across ${border.length} variables`,
              titleAr: `تكدّس مريب لـ P-values على الشعرة (0.040–0.049) في ${border.length} متغيرات`,
              evidence: border.map((x) => `${x.col} (p=${x.p.toFixed(3)})`).join("; "),
              guardrail: "Review primary vs exploratory outcomes against protocol.",
              guardrailAr: "راجع النتائج الأساسية مقابل الثانوية في البروتوكول.",
            });
          }
        }
      }
    }

    // Psychometric Straight-Lining
    const likertCols = anaCols.filter((c) => {
      const vals = numericCols[c].filter((v) => v !== null);
      const u = new Set(vals);
      return vals.length >= 20 && vals.every((v) => Number.isInteger(v) && v >= 0 && v <= 7) && u.size >= 3 && u.size <= 7;
    });
    if (likertCols.length >= 6) {
      let sl = 0;
      for (let r = 0; r < nRows; r++) {
        const rv = likertCols.map((c) => numericCols[c][r]).filter((v) => v !== null);
        if (rv.length >= 6 && new Set(rv).size === 1) sl++;
      }
      if (sl >= 3 && sl / nRows >= 0.05) {
        findings.push({
          severity: "AMBER", domain: "hygiene", category: "Psychometric Audit",
          title: `Straight-lining in ${sl}/${nRows} (${((100 * sl) / nRows).toFixed(1)}%) respondents`,
          titleAr: `إجابات مستقيمة متكررة (Straight-lining) في ${sl}/${nRows} استمارة`,
          evidence: `Identical Likert value selected across all ${likertCols.length} items.`,
          guardrail: "Check reverse-coded items before computing total scale scores.",
          guardrailAr: "راجع البنود المعكوسة (Reverse-coded) قبل حساب الـ Total Score.",
        });
      }
    }

    // Compute Verdict & Random SDV Sample Rows
    const redCnt = findings.filter((f) => f.severity === "RED").length;
    const amberCnt = findings.filter((f) => f.severity === "AMBER").length;
    const verdict = redCnt >= 3 ? "RED" : redCnt >= 1 || amberCnt >= 4 ? "AMBER" : "GREEN";

    // Pick deterministic SDV worksheet row numbers only. Never copy identifiers
    // from the first column into reports: it may contain PHI or a re-identifiable ID.
    const sdvSample = [];
    const step = Math.max(1, Math.floor(nRows / 8));
    for (let i = 0; i < nRows && sdvSample.length < 8; i += step) {
      sdvSample.push({ excelRow: i + 2 });
    }

    return {
      fileName,
      sheetNames,
      sheetAudited: targetSheet,
      groupColDetected: gIdx !== null ? headers[gIdx] : null,
      headers,
      nRows,
      nCols,
      timestamp: new Date().toISOString().slice(0, 19).replace("T", " "),
      verdict,
      counts: {
        RED: redCnt,
        AMBER: amberCnt,
        GREEN: findings.filter((f) => f.severity === "GREEN").length,
      },
      findings,
      xmlMeta,
      summaryStats,
      chartData,
      sdvSample,
    };
  }

  // =========================================================================
  // 5. Built-In Demo Workbook Generators (Clean vs Synthetic Audit Challenge)
  // =========================================================================
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randNorm(rng, mu, sd) {
    const u1 = Math.max(1e-9, rng()), u2 = rng();
    return mu + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function buildDemoWorkbook(kind) {
    const rng = mulberry32(kind === "clean" ? 1042 : 9917);
    const wb = global.XLSX.utils.book_new();
    const aoa = [];

    if (kind === "clean") {
      aoa.push(["Demo_ID", "Group", "Age", "Sex", "Weight_kg", "Height_cm", "BMI", "SBP", "DBP", "Hb", "Hct", "CRP", "pH", "PaCO2", "HCO3", "OS_months", "PFS_months"]);
      for (let i = 1; i <= 100; i++) {
        const grp = rng() < 0.49 ? "Treatment" : "Control";
        const age = Math.round(Math.max(23, Math.min(83, randNorm(rng, 54, 11))));
        const sex = rng() < 0.52 ? "Male" : "Female";
        const ht = Number(randNorm(rng, sex === "Male" ? 172 : 160, 6.8).toFixed(1));
        const wt = Number(randNorm(rng, sex === "Male" ? 78 : 68, 11.5).toFixed(1));
        const bmi = Number((wt / ((ht / 100) ** 2)).toFixed(1));
        const sbp = Math.round(108 + 0.48 * age + randNorm(rng, 0, 9.5));
        const dbp = Math.round(0.60 * sbp + randNorm(rng, 0, 5.2));
        const hb = Number(randNorm(rng, sex === "Male" ? 13.8 : 12.2, 1.35).toFixed(1));
        const hct = Number((hb * 3 + randNorm(rng, 0, 1.1)).toFixed(1));
        const crp = rng() < 0.04 ? null : Number(Math.exp(randNorm(rng, 1.4, 0.9)).toFixed(1));
        const paco2 = Number(randNorm(rng, 40, 4.8).toFixed(1));
        const hco3 = Number(randNorm(rng, 24, 2.9).toFixed(1));
        const ph = Number((6.1 + Math.log10(hco3 / (0.03 * paco2))).toFixed(2));
        const os = Number((-18 * Math.log(Math.max(1e-6, rng())) + 2).toFixed(1));
        const pfs = rng() < 0.06 ? null : Number((os * (0.4 + 0.55 * rng())).toFixed(1));
        aoa.push([`C${String(i).padStart(3, "0")}`, grp, age, sex, wt, ht, bmi, sbp, dbp, hb, hct, crp, ph, paco2, hco3, os, pfs]);
      }
      const ws = global.XLSX.utils.aoa_to_sheet(aoa);
      global.XLSX.utils.book_append_sheet(wb, ws, "Clinical_Data");
    } else {
      aoa.push(["Demo_ID", "Training_ID", "Group", "Age", "Sex", "Pregnant", "SBP", "DBP", "Hb", "Hct", "CRP", "pH", "PaCO2", "HCO3", "OS_months", "PFS_months", "Sorted_Lab"]);
      const sortedLab = Array.from({ length: 100 }, () => Number(randNorm(rng, 50, 10).toFixed(2))).sort((a, b) => a - b);
      for (let i = 0; i < 100; i++) {
        const grp = i < 50 ? "Case" : "Control";
        const age = Math.round(Math.max(18, Math.min(80, randNorm(rng, 50, 26))));
        const sex = i % 2 === 0 ? "Male" : "Female";
        const preg = (i === 2 || i === 4 || i === 6) ? "Yes" : "No";
        let sbp = Number(randNorm(rng, 120, 15).toFixed(1));
        let dbp = Number(randNorm(rng, 84, 14).toFixed(1));
        if (i === 5 || i === 10) { sbp = 82; dbp = 96; }
        const hb = Number(randNorm(rng, 13.0, 2.0).toFixed(1));
        const hct = Number(randNorm(rng, 40.0, 5.0).toFixed(1));
        let crp = Number(randNorm(rng, 10.0, 5.0).toFixed(2));
        if (i === 12 || i === 15) crp = -0.85;
        const ph = Number(randNorm(rng, 7.38, 0.08).toFixed(2));
        const paco2 = Number(randNorm(rng, 42, 12).toFixed(1));
        const hco3 = Number(randNorm(rng, 24, 6).toFixed(1));
        const os = Number(randNorm(rng, 15, 4).toFixed(1));
        const pfs = i < 10 ? Number((os + 3.4).toFixed(1)) : Number((os - 2.1).toFixed(1));
        aoa.push([`DEMO-${String(i + 1).padStart(3, "0")}`, `TRAINING-ID-${String(i + 1).padStart(3, "0")}`, grp, age, sex, preg, sbp, dbp, hb, hct, crp, ph, paco2, hco3, os, pfs, sortedLab[i]]);
      }
      // Exact duplicate + near duplicate
      aoa.push([...aoa[1]]);
      const near = [...aoa[2]];
      near[0] = "DEMO-NEAR-001";
      near[6] = Number((near[6] + 0.1).toFixed(1));
      aoa.push(near);
      const ws = global.XLSX.utils.aoa_to_sheet(aoa);
      global.XLSX.utils.book_append_sheet(wb, ws, "Study_Sheet");
      const wsHidden = global.XLSX.utils.aoa_to_sheet([["Log", "Generated by synthetic script"]]);
      global.XLSX.utils.book_append_sheet(wb, wsHidden, "Raw_Generator");
      wb.Workbook = { Sheets: [{ name: "Study_Sheet", Hidden: 0 }, { name: "Raw_Generator", Hidden: 2 }] };
    }

    const out = global.XLSX.write(wb, { bookType: "xlsx", type: "array" });
    return { buffer: out, fileName: kind === "clean" ? "demo_clean_cohort.xlsx" : "demo_audit_challenge.xlsx" };
  }

  // Change this whenever a rule, threshold or wording that affects findings changes.
  const RULESET_VERSION = "2026.12.1";

  global.AnalyticaForensics = {
    RULESET_VERSION,
    analyzeWorkbookBuffer,
    buildDemoWorkbook,
  };
})(window);
