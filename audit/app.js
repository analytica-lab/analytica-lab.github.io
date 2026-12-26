/**
 * Analytica-Audit Web — UI Controller, Forensic Canvas Charts & Exporters
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */

(function () {
  "use strict";

  const state = {
    buffer: null,
    fileName: "",
    workbookPreview: null,
    report: null,
    filter: "ALL",
    cleanTarget: "spss",
  };

  const $ = (id) => document.getElementById(id);
  const isAr = () => document.documentElement.lang === "ar";

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // =========================================================================
  // 1. Theme & Language Toggles (shared with the main site)
  // =========================================================================
  function initThemeAndLang() {
    const savedUi = localStorage.getItem("analytica-ui");
    if (savedUi === "dark" || savedUi === "light") {
      document.documentElement.setAttribute("data-ui", savedUi);
    }
    updateThemeIcon();

    $("themeBtn").addEventListener("click", () => {
      const curr = document.documentElement.getAttribute("data-ui")
        || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = curr === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-ui", next);
      localStorage.setItem("analytica-ui", next);
      updateThemeIcon();
      if (state.report) renderAllCharts();
    });

    $("langBtn").addEventListener("click", () => {
      const nextLang = isAr() ? "en" : "ar";
      document.documentElement.lang = nextLang;
      document.documentElement.dir = nextLang === "ar" ? "rtl" : "ltr";
      $("langBtn").textContent = nextLang === "ar" ? "English" : "العربية";
      const grpSel = $("groupSelect");
      if (grpSel.options.length > 0 && grpSel.options[0].value === "") {
        grpSel.options[0].textContent = nextLang === "ar" ? "— اكتشاف تلقائي —" : "— Auto-detect —";
      }
      if (state.report) renderReport(state.report);
    });
  }

  function updateThemeIcon() {
    const isDark =
      document.documentElement.getAttribute("data-ui") === "dark" ||
      (!document.documentElement.getAttribute("data-ui") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    $("themeBtn").setAttribute("aria-pressed", String(isDark));
    $("themeIcon").innerHTML = isDark
      ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
      : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }

  // =========================================================================
  // 2. File Dropzone & Sheet/Group Pre-Scanner
  // =========================================================================
  function setStatus(msg, isError = false) {
    const bar = $("statusBar");
    if (!msg) { bar.classList.add("hidden"); return; }
    bar.textContent = msg;
    bar.classList.toggle("error", isError);
    bar.classList.remove("hidden");
  }

  function loadBuffer(buffer, fileName, autoRun = false) {
    state.buffer = buffer;
    state.fileName = fileName;
    proof.since = performance.now();
    setStatus("");

    try {
      const wb = window.XLSX.read(buffer, { type: "array", sheetRows: 5 });
      state.workbookPreview = wb;
      $("fileLabel").textContent = fileName;
      $("filePill").classList.remove("hidden");

      const sheetSel = $("sheetSelect");
      sheetSel.innerHTML = "";
      wb.SheetNames.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s; opt.textContent = s;
        sheetSel.appendChild(opt);
      });
      sheetSel.disabled = false;
      populateGroupOptions(wb.SheetNames[0]);
      $("runAuditBtn").disabled = false;

      if (autoRun) runAudit();
    } catch (err) {
      setStatus((isAr() ? "تعذر قراءة الملف: " : "Failed to parse file: ") + err.message, true);
    }
  }

  function populateGroupOptions(sheetName) {
    const wb = state.workbookPreview;
    const grpSel = $("groupSelect");
    grpSel.innerHTML = `<option value="">${isAr() ? "— اكتشاف تلقائي —" : "— Auto-detect —"}</option>`;
    if (!wb || !wb.Sheets[sheetName]) { grpSel.disabled = true; return; }
    const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, range: 0 });
    const headers = (rows[0] || []).map((h) => String(h ?? "").trim()).filter(Boolean);
    headers.forEach((h) => {
      const opt = document.createElement("option");
      opt.value = h; opt.textContent = h;
      grpSel.appendChild(opt);
    });
    grpSel.disabled = false;
  }

  async function runAudit() {
    if (!state.buffer) return;
    setStatus(isAr() ? "جاري فك XML وتشغيل الاختبارات الجنائية داخل المتصفح..." : "Unpacking OOXML & running forensic engine locally...");
    await new Promise((r) => setTimeout(r, 30));

    try {
      const report = await window.AnalyticaForensics.analyzeWorkbookBuffer(state.buffer, state.fileName, {
        sheetName: $("sheetSelect").value || undefined,
        groupCol: $("groupSelect").value || undefined,
      });
      report.rulesetVersion = window.AnalyticaForensics.RULESET_VERSION;
      report.fileSha256 = await sha256Hex(state.buffer);
      report.reportId = await buildReportId(report);
      state.report = report;
      state.filter = "ALL";
      setStatus("");
      renderReport(report);
      $("report").classList.remove("hidden");
      $("charts").classList.remove("hidden");
      $("cleaning").classList.remove("hidden");
      $("navReport").classList.remove("hidden");
      $("navCharts").classList.remove("hidden");
      $("navCleaning").classList.remove("hidden");
      $("cleanPreviewBox").classList.add("hidden");
      $("report").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setStatus((isAr() ? "خطأ أثناء التدقيق: " : "Audit error: ") + err.message, true);
    }
  }

  // =========================================================================
  // 3. Report Renderer
  // =========================================================================
  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderReport(r) {
    const ar = isAr();

    // Verdict Banner
    const vCard = $("verdictCard");
    vCard.className = `verdict-card v-${r.verdict}`;
    const vMap = {
      GREEN: {
        badge: ar ? "🟢 أخضر — سليم / مخاطر منخفضة" : "🟢 GREEN — Hygiene / Low Risk",
        title: ar ? "لم تُرصد مؤشرات فبركة متقاطعة في الفحص الآلي" : "No convergent forensic fabrication red flags detected",
        sub: ar ? "يمكنك المتابعة للتحليل الإحصائي بعد مراجعة أي ملاحظات نظافة بسيطة وتنفيذ فحص عينة مصدر (SDV)." : "Safe to proceed after logging minor hygiene corrections and performing standard SDV spot-checks.",
        dots: 11, cls: "on-green", score: "11 / 12",
      },
      AMBER: {
        badge: ar ? "🟡 أصفر — شذوذات تحتاج تحققاً من المصدر" : "🟡 AMBER — Anomalies Requiring Source Verification",
        title: ar ? "توجد مؤشرات تقنية أو إحصائية مريبة تستدعي استفساراً محايداً" : "Suspicious technical or statistical anomalies require clarification",
        sub: ar ? "لا تتهم الباحث من مؤشر منفرد — راجع الأسباب البريئة المحتملة واطلب الـ Raw Export وعينة المصدر." : "Do not accuse from isolated flags — review benign guardrails and request raw exports plus SDV.",
        dots: 6, cls: "on-amber", score: "6 / 12",
      },
      RED: {
        badge: ar ? "🔴 أحمر — قرائن جنائية متقاطعة قوية" : "🔴 RED — Convergent Forensic Red Flags",
        title: ar ? "أوقف التحليل مؤقتاً: تقاطع عدة علامات حمراء مستقلة" : "Pause analysis: multiple independent RED forensic flags converged",
        sub: ar ? "وثّق الأدلة بموضوعية واطلب التحقق من المصدر (SDV) وسجلات المعمل/المستشفى الأصلية قبل أي تحليل." : "Document evidence objectively and require formal Source Data Verification (SDV) before proceeding.",
        dots: 2, cls: "on-red", score: "2 / 12",
      },
    }[r.verdict];

    $("verdictBadge").textContent = vMap.badge;
    $("verdictTitle").textContent = vMap.title;
    $("verdictSubtitle").textContent = vMap.sub;
    $("reportMetaStamp").innerHTML = `${escapeHtml(r.fileName)} · Sheet: ${escapeHtml(r.sheetAudited)}<br>${escapeHtml(r.timestamp)}`;

    const meter = $("integrityMeter");
    meter.innerHTML = "";
    for (let i = 0; i < 12; i++) {
      const dot = document.createElement("i");
      if (i < vMap.dots) dot.className = vMap.cls;
      meter.appendChild(dot);
    }
    $("integrityScoreTxt").textContent = vMap.score;

    $("kpiDim").textContent = `${r.nRows} × ${r.nCols}`;
    $("kpiRed").textContent = r.counts.RED;
    $("kpiAmber").textContent = r.counts.AMBER;
    $("kpiGreen").textContent = r.counts.GREEN;
    $("kpiNum").textContent = r.summaryStats.length;

    // Report fingerprint block
    $("certSha").textContent = r.fileSha256 || "—";
    $("certReportId").textContent = r.reportId || "—";
    $("certRules").textContent = r.rulesetVersion || "—";
    $("certDate").textContent = r.timestamp ? `${r.timestamp} UTC` : "—";

    // 6-Domain Cards
    const domains = [
      { id: "code_gen", num: "01", ar: "تشريح OOXML والكود وأدوات التوليد", en: "OOXML, Code & Generator Forensics" },
      { id: "hygiene", num: "02", ar: "هيكل الشيت وفخاخ Excel", en: "Structure & Silent Excel Traps" },
      { id: "phi", num: "03", ar: "الخصوصية وبيانات المرضى (PHI)", en: "Privacy & PHI Gate" },
      { id: "clinical", num: "04", ar: "المنطق الطبي والفسيولوجيا", en: "Clinical & Specialty Physiology" },
      { id: "forensics", num: "05", ar: "الاختبارات الإحصائية الجنائية", en: "Statistical Fabrication Forensics" },
      { id: "operational", num: "06", ar: "نزاهة الـ RCT والواقع التشغيلي", en: "RCT & Operational Reality" },
    ];
    $("domainGrid").innerHTML = domains.map((d) => {
      const df = r.findings.filter((f) => f.domain === d.id);
      const rc = df.filter((f) => f.severity === "RED").length;
      const ac = df.filter((f) => f.severity === "AMBER").length;
      const st = rc > 0 ? "RED" : ac > 0 ? "AMBER" : "GREEN";
      const label = rc > 0 ? `${rc} RED` : ac > 0 ? `${ac} AMBER` : ar ? "سليم" : "PASS";
      const desc = df.length === 0
        ? (ar ? "لم تُرصد مخالفات في هذا المحور." : "No automated anomalies flagged in this domain.")
        : (ar ? df[0].titleAr : df[0].title);
      return `
        <article class="domain-card d-${st}">
          <div class="domain-head">
            <span class="domain-num">${d.num}</span>
            <span class="pill-sm pill-${st}">${label}</span>
          </div>
          <h3>${ar ? d.ar : d.en}</h3>
          <p class="domain-desc">${escapeHtml(desc)}</p>
        </article>`;
    }).join("");

    // Findings Table
    renderFindingsTable();

    // XML Meta Snapshot
    const xm = r.xmlMeta;
    const metaRows = [
      [ar ? "منشئ الملف (creator)" : "Creator (core.xml)", xm.core.creator || "—"],
      [ar ? "آخر معدّل (lastModifiedBy)" : "Last Modified By", xm.core.lastModifiedBy || "—"],
      [ar ? "البرنامج (Application)" : "Application (app.xml)", xm.app.Application || "—"],
      [ar ? "وقت التعديل (TotalTime)" : "Editing Time (min)", xm.app.TotalTime || "—"],
      [ar ? "الإنشاء / التعديل" : "Created / Modified", xm.core.created ? `${xm.core.created} / ${xm.core.modified || "—"}` : "—"],
      [ar ? "أوراق العمل وحالتها" : "Worksheets & Visibility", xm.sheets.length ? xm.sheets.map((s) => `${s.name} (${s.state})`).join(", ") : r.sheetNames.join(", ")],
      [ar ? "آثار IEEE 754 / دقة ≥9" : "IEEE 754 / ≥9-Dec Cells", `${xm.ieee754Artifacts.length} / ${xm.rawHighPrecCount}`],
      [ar ? "Unicode مخفي / Em-dash" : "Invisible Unicode / Em-dash", `${xm.invisibleUnicodeHits} / ${xm.emDashHits}`],
      [ar ? "VBA / calcChain / Links" : "VBA / calcChain / Links", `${xm.hasVba} / ${xm.hasCalcChain} / ${xm.externalLinks.length}`],
    ];
    $("xmlMetaList").innerHTML = metaRows.map(([k, v]) => `
      <div class="meta-item"><span class="meta-k">${escapeHtml(k)}</span><span class="meta-v ltr">${escapeHtml(v)}</span></div>
    `).join("");

    // SDV Advice & Random Sample Chips (row references only; never expose IDs)
    const advice = {
      RED: ar
        ? "1. أوقف التحليل الإحصائي مؤقتاً.<br>2. وجّه استفساراً مهنياً محايداً لطلب الصادر الخام من المعمل/EHR أو REDCap + البروتوكول المعتمد.<br>3. طابق الحالات الـ 8 أدناه مع التذاكر الورقية أو تقارير المعمل الأصلية (SDV)."
        : "1. Pause statistical analysis until convergent RED flags are resolved.<br>2. Send a neutral request for raw EHR/lab/REDCap exports and the approved study protocol.<br>3. Verify the 8 randomly sampled records below against primary source charts (SDV).",
      AMBER: ar
        ? "1. راجع كل تنبيه أصفر مقابل السبب البريء المحتمل قبل اتخاذ قرار.<br>2. وثّق أي تنظيف للبيانات في Data_Cleaning_Log.md على نسخة عمل منفصلة.<br>3. نفّذ مراجعة عشوائية سريعة (SDV) للحالات أدناه."
        : "1. Evaluate every AMBER flag against its benign guardrail.<br>2. Log all approved cleaning steps in Data_Cleaning_Log.md on a working copy.<br>3. Spot-check the sampled records below against source documents.",
      GREEN: ar
        ? "1. البيانات اجتازت الفحوصات الآلية بدون علامات فبركة متقاطعة.<br>2. تذكّر أن الفحص الآلي لا يكشف التعديل الطفيف المقصود (Subtle Falsification)، لذا يُوصى بمطابقة سريعة لـ 5–8 حالات مع المصدر."
        : "1. Dataset passed automated checks with no convergent fabrication flags.<br>2. Remember automated checks cannot rule out subtle falsification; still spot-check 5–8 source records.",
    }[r.verdict];
    $("triageAdvice").innerHTML = advice;
    $("sdvChips").innerHTML = r.sdvSample.map((s) => `<span class="ltr">Row ${s.excelRow}</span>`).join("");

    // Numeric Summary Table
    $("summaryBody").innerHTML = r.summaryStats.length === 0
      ? `<tr><td colspan="10" style="text-align:center;color:var(--soft);">${ar ? "لا توجد أعمدة رقمية كافية" : "No numeric variables detected"}</td></tr>`
      : r.summaryStats.map((s) => `
          <tr>
            <td class="mono ltr"><strong>${escapeHtml(s.column)}</strong></td>
            <td class="num">${s.n}</td>
            <td class="num">${s.missingPct}%</td>
            <td class="num">${s.mean}</td>
            <td class="num">${s.sd}</td>
            <td class="num">${s.median}</td>
            <td class="num">${s.min}</td>
            <td class="num">${s.max}</td>
            <td class="num">${s.skew}</td>
            <td>${s.clipped ? '<span class="pill-sm pill-AMBER">CLIP</span>' : '<span class="pill-sm pill-GREEN">OK</span>'}</td>
          </tr>`).join("");

    // Setup Terminal Digit Dropdown & Render Charts
    const tdSel = $("tdVarSelect");
    const tdKeys = Object.keys(r.chartData.terminalDigits);
    tdSel.innerHTML = tdKeys.length
      ? tdKeys.map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join("")
      : `<option value="">—</option>`;

    renderAllCharts();
  }

  function renderFindingsTable() {
    const r = state.report;
    if (!r) return;
    const ar = isAr();
    const order = { RED: 0, AMBER: 1, GREEN: 2 };
    const filtered = r.findings
      .filter((f) => state.filter === "ALL" || f.severity === state.filter)
      .sort((a, b) => order[a.severity] - order[b.severity]);

    if (!filtered.length) {
      $("findingsBody").innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--soft);padding:24px;">${
        ar ? "لا توجد ملاحظات ضمن هذا الفلتر." : "No findings match this filter."
      }</td></tr>`;
      return;
    }

    $("findingsBody").innerHTML = filtered.map((f) => `
      <tr>
        <td><span class="pill-sm pill-${f.severity}">${f.severity === "RED" ? "🔴 RED" : f.severity === "AMBER" ? "🟡 AMBER" : "🟢 INFO"}</span></td>
        <td>${escapeHtml(f.category)}</td>
        <td><strong>${escapeHtml(ar ? f.titleAr : f.title)}</strong></td>
        <td class="mono ltr" style="font-size:12px;">${escapeHtml(f.evidence)}</td>
        <td class="fp-note">${escapeHtml(ar ? (f.guardrailAr || "—") : (f.guardrail || "—"))}</td>
      </tr>`).join("");
  }

  // =========================================================================
  // 4. Pure-Canvas Forensic Plots (Styled in Analytica Palette)
  // =========================================================================
  function prepCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || 480));
    const h = 260;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function renderAllCharts() {
    if (!state.report) return;
    drawTerminalDigitChart();
    drawCorrelationHeatmap();
    drawMissingnessChart();
    drawCarlisleChart();
  }

  function drawTerminalDigitChart() {
    const canvas = $("tdCanvas");
    const { ctx, w, h } = prepCanvas(canvas);
    const key = $("tdVarSelect").value;
    const td = state.report.chartData.terminalDigits[key];
    const ink = cssVar("--ink"), soft = cssVar("--soft"), navy = cssVar("--navy"), accent = cssVar("--accent"), rule = cssVar("--rule");

    if (!td) {
      $("tdMeta").textContent = "";
      ctx.fillStyle = soft; ctx.font = "13px IBM Plex Sans, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("Need ≥30 observations with ≥10 unique values", w / 2, h / 2);
      return;
    }
    $("tdMeta").textContent = `Chi² p = ${td.p < 0.0001 ? td.p.toExponential(1) : td.p.toFixed(4)} (n=${td.total})`;

    const pad = { l: 38, r: 16, t: 24, b: 30 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const pcts = td.counts.map((c) => (100 * c) / td.total);
    const maxY = Math.max(20, Math.ceil(Math.max(...pcts) / 5) * 5 + 2);

    // 10% expected uniform dashed line (label placed cleanly in top margin to avoid bar overlap)
    const y10 = pad.t + ph * (1 - 10 / maxY);
    ctx.strokeStyle = accent; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pad.l, y10); ctx.lineTo(w - pad.r, y10); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent; ctx.font = "10.5px IBM Plex Mono, monospace"; ctx.textAlign = "right";
    ctx.fillText("— — 10% uniform expected", w - pad.r, 14);

    // Bars
    const bw = (pw / 10) * 0.68;
    const gap = pw / 10;
    pcts.forEach((pct, d) => {
      const bh = (pct / maxY) * ph;
      const x = pad.l + d * gap + (gap - bw) / 2;
      const y = pad.t + ph - bh;
      ctx.fillStyle = Math.abs(pct - 10) > 6 ? accent : navy;
      ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = soft; ctx.font = "11.5px IBM Plex Mono, monospace"; ctx.textAlign = "center";
      ctx.fillText(String(d), x + bw / 2, h - 10);
      ctx.fillStyle = ink; ctx.font = "10.5px IBM Plex Mono, monospace";
      ctx.fillText(`${pct.toFixed(0)}%`, x + bw / 2, y - 4);
    });

    ctx.strokeStyle = rule; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, pad.t + ph); ctx.lineTo(w - pad.r, pad.t + ph); ctx.stroke();
  }

  function drawCorrelationHeatmap() {
    const canvas = $("corrCanvas");
    const { ctx, w, h } = prepCanvas(canvas);
    const { labels, matrix } = state.report.chartData.correlations;
    const n = labels.length;
    const soft = cssVar("--soft");

    if (n < 2) {
      ctx.fillStyle = soft; ctx.font = "13px IBM Plex Sans, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("Need ≥2 numeric columns", w / 2, h / 2);
      return;
    }

    const padL = 74, padB = 46, padT = 10, padR = 12;
    const size = Math.min((w - padL - padR) / n, (h - padT - padB) / n);
    const gridW = size * n;
    const ox = padL + Math.max(0, (w - padL - padR - gridW) / 2);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const r = matrix[i][j];
        const alpha = Math.min(1, Math.abs(r));
        ctx.fillStyle = r >= 0
          ? `rgba(27, 92, 158, ${0.08 + alpha * 0.85})`
          : `rgba(184, 73, 42, ${0.08 + alpha * 0.85})`;
        ctx.fillRect(ox + j * size, padT + i * size, size - 1, size - 1);
        if (size >= 24) {
          ctx.fillStyle = alpha > 0.55 ? "#ffffff" : cssVar("--ink");
          ctx.font = "9.5px IBM Plex Mono, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(r.toFixed(1), ox + j * size + size / 2, padT + i * size + size / 2);
        }
      }
      // Y labels
      ctx.fillStyle = soft; ctx.font = "10px IBM Plex Mono, monospace";
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(labels[i].slice(0, 10), ox - 6, padT + i * size + size / 2);
    }
    // X labels
    for (let j = 0; j < n; j++) {
      ctx.save();
      ctx.translate(ox + j * size + size / 2, padT + n * size + 8);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = soft; ctx.font = "10px IBM Plex Mono, monospace";
      ctx.textAlign = "right";
      ctx.fillText(labels[j].slice(0, 10), 0, 0);
      ctx.restore();
    }
  }

  function drawMissingnessChart() {
    const canvas = $("missCanvas");
    const { ctx, w, h } = prepCanvas(canvas);
    const prof = state.report.chartData.missingProfile.slice(0, 12);
    const navy = cssVar("--navy"), accent = cssVar("--accent"), soft = cssVar("--soft"), rule = cssVar("--rule");

    if (!prof.length) return;
    const maxPct = Math.max(10, ...prof.map((p) => p.pct));
    const padL = 105, padR = 44, padT = 14, padB = 14;
    const rowH = (h - padT - padB) / prof.length;

    prof.forEach((p, idx) => {
      const y = padT + idx * rowH;
      const bw = ((w - padL - padR) * p.pct) / maxPct;
      ctx.fillStyle = soft; ctx.font = "11px IBM Plex Mono, monospace";
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(p.col.slice(0, 13), padL - 8, y + rowH / 2);

      ctx.fillStyle = rule;
      ctx.fillRect(padL, y + rowH * 0.22, w - padL - padR, Math.max(6, rowH * 0.56));
      ctx.fillStyle = p.pct > 15 ? accent : navy;
      ctx.fillRect(padL, y + rowH * 0.22, Math.max(2, bw), Math.max(6, rowH * 0.56));

      ctx.fillStyle = cssVar("--ink"); ctx.textAlign = "left";
      ctx.fillText(`${p.pct}%`, padL + Math.max(2, bw) + 6, y + rowH / 2);
    });
  }

  function drawCarlisleChart() {
    const canvas = $("carlisleCanvas");
    const { ctx, w, h } = prepCanvas(canvas);
    const ps = state.report.chartData.baselinePValues;
    const soft = cssVar("--soft"), navy = cssVar("--navy"), accent = cssVar("--accent"), rule = cssVar("--rule");

    if (!ps || ps.length === 0) {
      $("carlisleMeta").textContent = isAr() ? "لا يوجد عمود مجموعة ثنائي" : "No 2-arm group column detected";
      ctx.fillStyle = soft; ctx.font = "13px IBM Plex Sans, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(isAr() ? "اختر عمود مجموعة ثنائي (Case/Control أو Arm) لعرض مؤشر Carlisle" : "Select a 2-arm Group column to plot baseline P-values", w / 2, h / 2);
      return;
    }

    const avgP = ps.reduce((a, b) => a + b.p, 0) / ps.length;
    $("carlisleMeta").textContent = `Mean P = ${avgP.toFixed(3)} (expected ~0.50)`;

    const pad = { l: 46, r: 20, t: 20, b: 54 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;

    // Reference lines: 0.05 and 0.80
    const y05 = pad.t + ph * (1 - 0.05);
    const y80 = pad.t + ph * (1 - 0.80);
    ctx.strokeStyle = accent; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(pad.l, y05); ctx.lineTo(w - pad.r, y05); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pad.l, y80); ctx.lineTo(w - pad.r, y80); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent; ctx.font = "10px IBM Plex Mono, monospace"; ctx.textAlign = "right";
    ctx.fillText("0.80", pad.l - 5, y80 + 3);
    ctx.fillText("0.05", pad.l - 5, y05 + 3);

    // Axis
    ctx.strokeStyle = rule; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, pad.t + ph); ctx.lineTo(w - pad.r, pad.t + ph); ctx.stroke();

    // Points + rotated non-overlapping labels
    const show = ps.slice(0, 14);
    const step = pw / Math.max(1, show.length);
    show.forEach((item, idx) => {
      const cx = pad.l + idx * step + step / 2;
      const cy = pad.t + ph * (1 - item.p);
      ctx.fillStyle = item.p > 0.80 || (item.p >= 0.04 && item.p <= 0.0499) ? accent : navy;
      ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(cx, pad.t + ph + 8);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = soft; ctx.font = "10px IBM Plex Mono, monospace"; ctx.textAlign = "right";
      ctx.fillText(item.col.slice(0, 10), 0, 0);
      ctx.restore();
    });
  }

  function renderChangePreview(cleaned) {
    const ar = isAr();
    const ch = cleaned.changes || [];
    const head = `<div style="margin-top:10px;"><strong>${ar ? "قائمة التغييرات قبل وبعد" : "Before-and-after change list"}:</strong> ${ch.length}${cleaned.changesTruncated ? "+" : ""} ${ar ? "تغيير (القائمة كاملة في الملف Changes_before_after.csv داخل الحزمة)" : "change(s) (full list in Changes_before_after.csv inside the bundle)"}</div>`;
    if (!ch.length) return head;
    const rows = ch.slice(0, 8).map((c) => `<tr><td class="ltr">${escapeHtml(String(c.row))}</td><td>${escapeHtml(c.column)}</td><td>${escapeHtml(c.before)}</td><td>${escapeHtml(c.after)}</td><td>${escapeHtml(c.rule)}</td></tr>`).join("");
    return head + `<div style="overflow-x:auto;"><table class="change-table"><thead><tr><th>${ar ? "صف Excel" : "Excel row"}</th><th>${ar ? "العمود" : "Column"}</th><th>${ar ? "قبل" : "Before"}</th><th>${ar ? "بعد" : "After"}</th><th>${ar ? "القاعدة" : "Rule"}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  // =========================================================================
  // Report fingerprint (repeatable) and no-upload proof
  // =========================================================================
  async function sha256Hex(data) {
    const buf = data instanceof ArrayBuffer ? data : new TextEncoder().encode(String(data));
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // Report ID = hash of the file hash, rule set, sheet and findings. The run date is left out on purpose.
  async function buildReportId(r) {
    const core = {
      file: r.fileSha256,
      rules: r.rulesetVersion,
      sheet: r.sheetAudited,
      group: r.groupColDetected,
      verdict: r.verdict,
      findings: r.findings.map((f) => [f.severity, f.category, f.title, f.evidence]),
    };
    const hex = await sha256Hex(JSON.stringify(core));
    return `AN-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`.toUpperCase();
  }

  const proof = { since: 0 };

  function countRequestsSince(t) {
    return performance.getEntriesByType("resource").filter((e) => e.startTime >= t && !/^(blob|data):/.test(e.name)).length;
  }

  function refreshProof() {
    const ar = isAr();
    if (proof.since) $("proofReqCount").textContent = String(countRequestsSince(proof.since));
    const el = $("proofOffline");
    const ready = "serviceWorker" in navigator && navigator.serviceWorker.controller;
    el.textContent = ready ? (ar ? "جاهز ✓" : "ready ✓") : (ar ? "قيد التجهيز... (افتح الصفحة مرة أخرى)" : "preparing… (open the page once more)");
    el.className = ready ? "ok" : "";
  }

  function initNoUploadProof() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready).then(refreshProof).catch(() => {});
      navigator.serviceWorker.addEventListener("controllerchange", refreshProof);
    }
    refreshProof();
    setInterval(refreshProof, 2000);
  }

  // =========================================================================
  // 5. Markdown & JSON Exporters
  // =========================================================================
  function buildMarkdown(r) {
    const lines = [
      `# Analytica-Audit Medical Excel Forensic Report`,
      "",
      `- **File:** \`${r.fileName}\``,
      `- **Sheet:** \`${r.sheetAudited}\` (${r.nRows} rows × ${r.nCols} columns)`,
      `- **Checked on:** \`${r.timestamp} UTC\``,
      `- **File fingerprint (SHA-256):** \`${r.fileSha256 || "n/a"}\``,
      `- **Rule set version:** \`${r.rulesetVersion || "n/a"}\``,
      `- **Report ID:** \`${r.reportId || "n/a"}\` (same file + same rule set = same Report ID)`,
      `- **Upload:** none. The check ran inside the browser.`,
      `- **Verdict:** **${r.verdict}** (RED: ${r.counts.RED} | AMBER: ${r.counts.AMBER} | INFO: ${r.counts.GREEN})`,
      "",
      "## Findings",
      "",
      "| Severity | Category | Finding | Evidence | False-Positive Guardrail |",
      "| --- | --- | --- | --- | --- |",
      ...r.findings.map((f) => `| ${f.severity} | ${f.category} | **${f.title}** | ${f.evidence.replace(/\|/g, "\\|")} | ${(f.guardrail || "—").replace(/\|/g, "\\|")} |`),
      "",
      "## Random Source Data Verification (SDV) Sample",
      r.sdvSample.map((s) => `- Excel Row ${s.excelRow} (verify identifier locally against the source record)`).join("\n"),
      "",
      "## Numeric Variable Profile",
      "",
      "| Column | N | Miss% | Mean | SD | Median | Min | Max | Skew |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
      ...r.summaryStats.map((s) => `| \`${s.column}\` | ${s.n} | ${s.missingPct}% | ${s.mean} | ${s.sd} | ${s.median} | ${s.min} | ${s.max} | ${s.skew} |`),
    ];
    return lines.join("\n") + "\n";
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  // =========================================================================
  // 6. Wire Up Events
  // =========================================================================
  document.addEventListener("DOMContentLoaded", () => {
    initThemeAndLang();

    const dz = $("dropzone");
    const fi = $("fileInput");

    const handleFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => loadBuffer(e.target.result, file.name, true);
      reader.readAsArrayBuffer(file);
    };

    dz.addEventListener("click", () => fi.click());
    dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } });
    fi.addEventListener("change", (e) => handleFile(e.target.files[0]));

    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
    dz.addEventListener("drop", (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      handleFile(e.dataTransfer.files[0]);
    });

    $("clearFileBtn").addEventListener("click", () => {
      state.buffer = null; state.fileName = ""; fi.value = "";
      $("filePill").classList.add("hidden");
      $("sheetSelect").disabled = true; $("groupSelect").disabled = true;
      $("runAuditBtn").disabled = true;
    });

    $("sheetSelect").addEventListener("change", (e) => populateGroupOptions(e.target.value));
    $("runAuditBtn").addEventListener("click", runAudit);

    $("demoFabBtn").addEventListener("click", () => {
      const demo = window.AnalyticaForensics.buildDemoWorkbook("fabricated");
      loadBuffer(demo.buffer, demo.fileName, true);
    });
    $("demoCleanBtn").addEventListener("click", () => {
      const demo = window.AnalyticaForensics.buildDemoWorkbook("clean");
      loadBuffer(demo.buffer, demo.fileName, true);
    });

    $("filterBar").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-btn");
      if (!btn) return;
      state.filter = btn.dataset.filter;
      $("filterBar").querySelectorAll(".filter-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderFindingsTable();
    });

    $("tdVarSelect").addEventListener("change", drawTerminalDigitChart);
    window.addEventListener("resize", () => { if (state.report) renderAllCharts(); });

    $("printPdfBtn").addEventListener("click", () => window.print());
    $("exportMdBtn").addEventListener("click", () => {
      if (!state.report) return;
      const base = state.report.fileName.replace(/\.[^.]+$/, "");
      downloadBlob(buildMarkdown(state.report), `${base}_audit_report.md`, "text/markdown;charset=utf-8");
    });
    $("exportJsonBtn").addEventListener("click", () => {
      if (!state.report) return;
      const base = state.report.fileName.replace(/\.[^.]+$/, "");
      downloadBlob(JSON.stringify(state.report, null, 2), `${base}_audit_report.json`, "application/json;charset=utf-8");
    });

    initNoUploadProof();

    // --- Data Cleaning Studio & SPSS/R/JASP/Stata Export ---
    const getCleanOpts = () => ({
      targetSoftware: state.cleanTarget,
      dropUnnamed: true,
      removeSummaryRows: true,
      removePhi: $("optRemovePhi").checked,
      removeDuplicates: $("optRemoveDups").checked,
      trimSpaces: $("optTrimSpaces").checked,
      standardizeCase: $("optStdCase").checked,
      fixDecimalComma: $("optDecimalComma").checked,
      isoDates: $("optIsoDates").checked,
      zeroToMissing: $("optZeroMissing").checked,
      recomputeBmi: $("optRecomputeBmi").checked,
      numericEncodeCats: $("optNumericCats").checked,
      lodMode: $("optLodMode").value,
    });

    $("targetPills").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-btn");
      if (!btn) return;
      state.cleanTarget = btn.dataset.target;
      $("targetPills").querySelectorAll(".filter-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });

    $("previewCleanBtn").addEventListener("click", () => {
      if (!state.buffer || !window.AnalyticaCleaner) return;
      const cleaned = window.AnalyticaCleaner.cleanDataset(state.buffer, $("sheetSelect").value, getCleanOpts());
      const box = $("cleanPreviewBox");
      box.innerHTML = `<strong>${isAr() ? "معاينة خطة التنظيف" : "Cleaning Plan Preview"} (${cleaned.target.toUpperCase()}):</strong><br>` +
        `${cleaned.origRowCount}×${cleaned.origColCount} → <strong>${cleaned.cleanRowCount}×${cleaned.cleanColCount}</strong>` +
        `<ul style="margin:8px 0 0;padding-inline-start:18px;">${cleaned.log.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` +
        renderChangePreview(cleaned);
      box.classList.remove("hidden");
    });

    $("downloadCleanBtn").addEventListener("click", async () => {
      if (!state.buffer || !window.AnalyticaCleaner) return;
      const cleaned = window.AnalyticaCleaner.cleanDataset(state.buffer, $("sheetSelect").value, getCleanOpts());
      const { blob, zipName } = await window.AnalyticaCleaner.buildExportZip(cleaned, state.fileName);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = zipName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
  });
})();
