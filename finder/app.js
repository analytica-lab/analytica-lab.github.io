/**
 * Analytica Topic Studio — Live PubMed Search, Variation Engine,
 * Feasibility & Red-Flag Detector, Interactive 6-Phase Methodology Chain,
 * Dynamic Gantt Timeline Canvas & Analytica Lab CTAs.
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */

(function () {
  "use strict";

  // Secretary WhatsApp number, same as the main Analytica site (digits with country code).
  const ANALYTICA_WHATSAPP_NUMBER = "201289792832";

  const state = {
    selectedCaps: new Set(["cbc_routine", "adv_chem", "vent", "pocus"]),
    selectedMods: new Set(["biomarker", "diag_roc"]),
    papers: [],
    selectedPaper: null,
    selectedVars: new Set(["diff_comp", "diff_outcome"]),
    selectedSubOpts: {}, // variationId -> chosen sub-option id
    supervisorDna: null, // { name, univ, count, keywords[], recentTitles[] }
    activePhase: 0,
    phases: [],
  };

  const $ = (id) => document.getElementById(id);
  const isAr = () => document.documentElement.lang === "ar";
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // PubMed allows about 3 requests per second without a key; space calls out and retry once.
  let pubmedQueue = Promise.resolve();
  function pubmedFetch(url) {
    const run = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(url);
          if (res.ok || attempt === 1) return res;
        } catch (err) {
          if (attempt === 1) throw err;
        }
        await new Promise((r) => setTimeout(r, 1100));
      }
    };
    const result = pubmedQueue.then(run);
    pubmedQueue = result.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 380)));
    return result;
  }

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // =========================================================================
  // 1. Theme & Language Toggles
  // =========================================================================
  function initThemeAndLang() {
    const saved = localStorage.getItem("analytica-ui");
    if (saved === "dark" || saved === "light") document.documentElement.setAttribute("data-ui", saved);
    updateThemeIcon();

    $("themeBtn").addEventListener("click", () => {
      const curr = document.documentElement.getAttribute("data-ui")
        || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = curr === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-ui", next);
      localStorage.setItem("analytica-ui", next);
      updateThemeIcon();
      if (state.selectedPaper) drawGanttCanvas();
    });

    $("langBtn").addEventListener("click", () => {
      const next = isAr() ? "en" : "ar";
      document.documentElement.lang = next;
      document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
      $("langBtn").textContent = next === "ar" ? "English" : "العربية";
      renderSelectors();
      loadDepartmentSupervisors();
      renderPapers();
      if (state.selectedPaper) renderStudioAndTimeline();
    });
  }

  function updateThemeIcon() {
    const dark =
      document.documentElement.getAttribute("data-ui") === "dark" ||
      (!document.documentElement.getAttribute("data-ui") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    $("themeBtn").setAttribute("aria-pressed", String(dark));
    $("themeIcon").innerHTML = dark
      ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
      : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }

  // =========================================================================
  // 2. Render Specialty, All Select Dropdowns (100% Bilingual), Capabilities & Modalities
  // =========================================================================
  const BILINGUAL_SELECTS = {
    fDegree: [
      { v: "msc", ar: "MSc — رسالة ماجستير", en: "MSc Thesis (Focused)" },
      { v: "md", ar: "MD / PhD — رسالة دكتوراه", en: "MD / PhD Thesis" },
    ],
    fDuration: [
      { v: "6", ar: "3 – 6 شهور (سريعة)", en: "3 – 6 months (Fast)" },
      { v: "9", ar: "6 – 9 شهور (متوازنة للماجستير)", en: "6 – 9 months (Balanced MSc)" },
      { v: "12", ar: "9 – 12 شهر", en: "9 – 12 months" },
      { v: "18", ar: "12 – 24 شهر (دكتوراه / متابعة)", en: "12 – 24 months (Longer Follow-Up)" },
    ],
    fNovelty: [
      { v: "semi_novel", ar: "Semi-Novel — شبه جديد (الأفضل للماجستير)", en: "Semi-Novel (Best for MSc & Publishing)" },
      { v: "proven", ar: "Proven — مثبت وسريع التنفيذ", en: "Proven / Replicable (Low Risk)" },
      { v: "novel", ar: "Novel — جديد ومبتكر (أنسب للدكتوراه)", en: "Novel / Exploratory (Ideal for MD)" },
    ],
    fPopulation: [
      { v: "any", ar: "كل الفئات (حسب التخصص)", en: "All Populations (By Specialty)" },
      { v: "icu", ar: "العناية المركزة (ICU)", en: "Critically Ill / ICU" },
      { v: "adults", ar: "البالغون (Adults)", en: "Adults" },
      { v: "elderly", ar: "كبار السن (≥65 سنة)", en: "Elderly / Geriatric (≥65y)" },
      { v: "peds", ar: "الأطفال (Pediatrics)", en: "Pediatrics" },
      { v: "nicu", ar: "حديثو الولادة (NICU)", en: "Neonates / NICU" },
      { v: "ob", ar: "الحوامل (Obstetric)", en: "Pregnant / Obstetric" },
      { v: "chronic", ar: "الأمراض المزمنة (DM/CKD/CLD)", en: "Chronic Disease (DM / CKD / CLD)" },
      { v: "onco", ar: "مرضى الأورام (Oncology)", en: "Oncology" },
    ],
    fDesign: [
      { v: "any", ar: "تلقائي (الأنسب لإمكانياتك)", en: "Auto-Recommend (Best Fit)" },
      { v: "cross_sectional", ar: "Cross-Sectional (مقطعية — أسرع)", en: "Cross-Sectional (Fastest)" },
      { v: "case_control", ar: "Case-Control (حالات وشواهد)", en: "Case-Control" },
      { v: "diagnostic", ar: "Diagnostic Accuracy (ROC / STARD)", en: "Diagnostic Accuracy (ROC / STARD)" },
      { v: "prospective_cohort", ar: "Prospective Cohort (مستقبلية)", en: "Prospective Cohort" },
      { v: "retrospective_cohort", ar: "Retrospective Cohort (من السجلات)", en: "Retrospective Cohort (Archive)" },
      { v: "rct", ar: "RCT / Clinical Trial (تجربة سريرية)", en: "RCT / Clinical Trial" },
      { v: "sys_review", ar: "Systematic Review / Meta-Analysis", en: "Systematic Review & Meta-Analysis" },
    ],
    fBudget: [
      { v: "zero", ar: "صفر تكلفة (تحاليل روتينية فقط)", en: "Zero Extra Cost (Routine Labs Only)" },
      { v: "low", ar: "ميزانية بسيطة (فحوصات محدودة)", en: "Low Budget (Limited Extra Tests)" },
      { v: "funded", ar: "ميزانية متوسطة / كيتات ELISA", en: "Moderate / Funded (ELISA / Kits)" },
    ],
  };

  function renderSelectors() {
    const ar = isAr();
    document.title = ar
      ? "Analytica Topic Studio — اختيار وتصميم فكرة رسالة الماجستير والدكتوراه الطبية"
      : "Analytica Topic Studio — Medical Thesis Topic & Methodology Designer";

    const specSel = $("fSpecialty");
    const prevSpec = specSel.value || "icu";
    specSel.innerHTML = window.TopicCatalog.SPECIALTIES.map(
      (s) => `<option value="${s.id}">${esc(ar ? s.ar : s.en)}</option>`
    ).join("");
    specSel.value = prevSpec;

    const univSel = $("fUniversity");
    if (univSel && window.TopicCatalog.EGYPT_UNIVERSITIES) {
      const prevU = univSel.value || "egypt";
      univSel.innerHTML = window.TopicCatalog.EGYPT_UNIVERSITIES.map(
        (u) => `<option value="${u.id}">${esc(ar ? u.ar : u.en)}</option>`
      ).join("");
      univSel.value = prevU;
    }

    const deptSel = $("fDepartment");
    if (deptSel && window.TopicCatalog.EGYPT_DEPARTMENTS) {
      const prevD = deptSel.value || prevSpec || "icu";
      deptSel.innerHTML = window.TopicCatalog.EGYPT_DEPARTMENTS.map(
        (d) => `<option value="${d.id}">${esc(ar ? d.ar : d.en)}</option>`
      ).join("");
      if ([...deptSel.options].some((o) => o.value === prevD)) deptSel.value = prevD;
    }

    for (const [id, opts] of Object.entries(BILINGUAL_SELECTS)) {
      const el = $(id);
      if (!el) continue;
      const prev = el.value || opts[0].v;
      el.innerHTML = opts.map((o) => `<option value="${o.v}">${esc(ar ? o.ar : o.en)}</option>`).join("");
      el.value = prev;
    }

    if ($("customVarInput")) {
      $("customVarInput").placeholder = ar
        ? "مثلاً: مرضى العناية المسنين ≥65 سنة + قياس Day 1 و Day 3..."
        : "e.g., Elderly ICU patients ≥65y + Serial Day 1 & Day 3 measurements...";
    }
    if ($("fabWa")) {
      $("fabWa").title = ar ? "تواصل مع Analytica Lab لكتابة البروتوكول" : "Contact Analytica Lab for Protocol & Sample Size";
    }

    $("capChips").innerHTML = window.TopicCatalog.CAPABILITIES.map((c) => `
      <button type="button" class="chip ${state.selectedCaps.has(c.id) ? "active" : ""}" data-cap="${c.id}">
        ${esc(ar ? c.ar : c.en)}
      </button>`).join("");
    if ($("capCountBadge")) $("capCountBadge").textContent = `${state.selectedCaps.size}`;

    $("modChips").innerHTML = window.TopicCatalog.MODALITIES.map((m) => `
      <button type="button" class="chip ${state.selectedMods.has(m.id) ? "active" : ""}" data-mod="${m.id}">
        ${esc(ar ? m.ar : m.en)}
      </button>`).join("");
    if ($("modCountBadge")) $("modCountBadge").textContent = `${state.selectedMods.size}`;
  }

  // =========================================================================
  // 3. Live PubMed (NCBI E-utilities CORS) + Curated Seed Bank Search
  // =========================================================================
  function buildPubmedQuery() {
    const specId = $("fSpecialty").value;
    const spec = window.TopicCatalog.SPECIALTIES.find((s) => s.id === specId) || window.TopicCatalog.SPECIALTIES[0];
    const mods = window.TopicCatalog.MODALITIES.filter((m) => state.selectedMods.has(m.id));
    const kw = $("fKeyword").value.trim();
    const design = $("fDesign").value;

    const parts = [`(${spec.mesh})`];
    if (mods.length) parts.push(`(${mods.slice(0, 2).map((m) => m.query).join(" OR ")})`);
    if (kw) parts.push(`(${kw}[Title/Abstract])`);
    const designMap = {
      case_control: '("case-control"[Title/Abstract])',
      cross_sectional: '("cross-sectional"[Title/Abstract])',
      diagnostic: '("diagnostic accuracy"[Title/Abstract] OR "ROC"[Title/Abstract])',
      prospective_cohort: '("prospective"[Title/Abstract] AND "cohort"[Title/Abstract])',
      retrospective_cohort: '("retrospective"[Title/Abstract])',
      rct: '("randomized controlled trial"[Publication Type])',
      sys_review: '("systematic review"[Title] AND "meta-analysis"[Title])',
    };
    if (design in designMap) parts.push(designMap[design]);
    parts.push('("2018"[Date - Publication] : "3000"[Date - Publication])');
    return parts.join(" AND ");
  }

  function rankOfflineTemplates() {
    const specId = $("fSpecialty").value;
    const kw = $("fKeyword").value.trim().toLowerCase();
    return (window.TopicCatalog.OFFLINE_TEMPLATES || [])
      .map((tpl) => {
        let score = 0;
        if (tpl.specialty === specId) score += 50;
        tpl.modalities.forEach((m) => { if (state.selectedMods.has(m)) score += 20; });
        if (kw && tpl.title.toLowerCase().includes(kw)) score += 40;
        return { ...tpl, source: "template", score };
      })
      .sort((a, b) => b.score - a.score);
  }

  let searchReqSeq = 0;
  async function searchPublishedStudies(autoSelectFirst = false, customTermOverride = null) {
    const reqId = ++searchReqSeq;
    globeSpinBoost = 0.035;
    if ($("quickTopics")) $("quickTopics").classList.add("hidden");
    const ar = isAr();
    const st = $("searchStatus");
    st.textContent = ar ? "جاري البحث الحي في قاعدة بيانات PubMed (NCBI) لجلب دراسات حقيقية موثّقة..." : "Querying live PubMed (NCBI E-utilities) for verified published studies...";
    st.classList.remove("hidden");

    let livePapers = [];
    try {
      const qStr = customTermOverride || buildPubmedQuery();
      const term = encodeURIComponent(qStr);
      const esRes = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=8&sort=relevance&term=${term}`);
      if (esRes.ok) {
        const esData = await esRes.json();
        const ids = esData?.esearchresult?.idlist || [];
        if (ids.length) {
          const sumRes = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`);
          if (sumRes.ok) {
            const sumData = await sumRes.json();
            livePapers = ids.map((id) => {
              const item = sumData?.result?.[id];
              if (!item || !item.title) return null;
              return {
                pmid: String(id),
                title: item.title.replace(/\.$/, ""),
                journal: item.fulljournalname || item.source || "PubMed Indexed",
                year: (item.pubdate || "").slice(0, 4) || "Recent",
                specialty: $("fSpecialty").value,
                modalities: [...state.selectedMods],
                design: $("fDesign").value,
                population: $("fPopulation").value,
                reqCaps: [],
                equator: inferEquator($("fDesign").value, item.title),
                source: "live",
                cite: citeFromSummary(item),
              };
            }).filter(Boolean);
          }
        }
      }
    } catch {
      // Network offline or blocked
    }

    if (reqId !== searchReqSeq) return; // ignore stale response

    if (livePapers.length > 0) {
      state.papers = livePapers;
      st.textContent = ar
        ? `✓ تم جلب ${livePapers.length} دراسة منشورة حقيقية مباشرة من PubMed (كل روابط PMID موثّقة 100%).`
        : `✓ Loaded ${livePapers.length} verified published studies live from PubMed (100% real PMIDs).`;
    } else {
      state.papers = rankOfflineTemplates();
      st.textContent = ar
        ? "تعذر الوصول لـ PubMed أو لا توجد نتائج مطابقة بدقة للفلاتر — تم عرض قوالب إرشادية بدون PMID (وسّع الفلاتر أو أعد البحث)."
        : "No exact live PubMed hits or offline — showing conceptual templates (no PMID). Broaden filters and search again.";
    }

    renderPapers();
    if (autoSelectFirst && state.papers.length) {
      selectAnchorPaper(state.papers[0]);
    }
  }

  // -------------------------------------------------------------------------
  // Quick path: skip the remaining filters and suggest 5 topics
  // -------------------------------------------------------------------------
  const QUICK_VARS = ["diff_pop", "serial_time", "diff_pop", "serial_time", "diff_pop"];
  // Title words that keep each suggestion inside the chosen specialty
  const SPEC_HINTS = {
    icu: [/sepsis|septic|intensive care|\bicu\b|critically ill|ventilat|shock|resuscitat/i],
    cardio: [/cardi|heart|coronary|myocard|atrial|ventric|hypertens|valv/i],
    internal: [/diabet|metabolic|thyroid|obes|insulin|glyc|lipid|hypertens/i],
    chest: [/pneumon|copd|pulmonar|lung|respirat|asthma|ventilat|tubercul/i],
    peds: [/child|pediatric|paediatric|neonat|infant|newborn|preterm infant|nicu|picu|adolescen/i, /cerclage|pregnan|maternal|gestational|women/i],
    obgyn: [/pregnan|preeclampsia|pre-eclampsia|eclampsia|cesarean|caesarean|obstetric|miscarriage|gestation|ovari|uter|endometri|labou?r|preterm birth|placent|fetal|women/i],
    surgery: [/surg|operative|appendic|cholecyst|laparoscop|hernia|anastomo|gastrectomy|colectomy|colorectal|pancrea|trauma/i, /cerclage|coronary|cardiac surgery|newborn|neonat/i],
    anesthesia: [/anesth|anaesth|nerve block|analges|intubat|airway|sedation|postoperative|delirium/i],
    neuro: [/stroke|epilep|seizure|neuro|cerebral|brain|dementia|parkinson|multiple sclerosis|migraine/i],
    nephro: [/kidney|renal|dialysis|nephr|\baki\b|\bckd\b/i],
    hepato: [/liver|cirrho|hepat|pancrea|bowel|colitis|crohn|gastro|varic|biliary/i],
    onco: [/cancer|carcinoma|tumou?r|oncolog|lymphoma|leuk|chemotherap|malignan|metasta/i],
    ortho: [/fracture|arthroplast|orthop|bone|spine|spinal|knee|hip|osteo|tendon/i],
    ophth: [/retin|glaucoma|cataract|ocular|\beye|macul|optic|cornea|uveit|myopi/i],
    psych: [/depress|schizophren|bipolar|anxiety|psychiat|psychos|suicid|autism|adhd/i],
    derm: [/psoria|dermat|eczema|acne|vitiligo|skin|alopecia|urticaria|melanoma/i],
  };
  function fitsSpecialty(title) {
    const h = SPEC_HINTS[$("fSpecialty").value];
    if (!h) return true;
    return h[0].test(title) && !(h[1] && h[1].test(title));
  }
  let quickList = [];

  function applyQuickDefaults() {
    const md = $("fDegree").value === "md";
    $("fNovelty").value = md ? "novel" : "semi_novel";
    $("fDuration").value = md ? "18" : "9";
    $("fPopulation").value = "any";
    $("fDesign").value = "any";
    $("fBudget").value = "zero";
  }

  async function fetchQuickAnchors() {
    const specId = $("fSpecialty").value;
    const spec = window.TopicCatalog.SPECIALTIES.find((s) => s.id === specId) || window.TopicCatalog.SPECIALTIES[0];
    const kw = $("fKeyword").value.trim();
    const parts = [
      `(${spec.mesh})`,
      '(predictor[Title] OR predictors[Title] OR predicts[Title] OR predicting[Title] OR "prognostic value"[Title] OR "predictive value"[Title] OR "diagnostic accuracy"[Title] OR "diagnostic value"[Title] OR "prognostic accuracy"[Title])',
      '(ratio[Title] OR score[Title] OR index[Title] OR level[Title] OR levels[Title] OR ultrasound[Title] OR biomarker[Title] OR marker[Title])',
      "hasabstract",
      '("2019"[Date - Publication] : "3000"[Date - Publication])',
    ];
    if (kw) parts.push(`(${kw}[Title/Abstract])`);
    const term = encodeURIComponent(`${parts.join(" AND ")} NOT (review[Publication Type] OR "meta-analysis"[Title] OR "systematic review"[Title] OR "case report"[Title])`);
    const esRes = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=60&sort=relevance&term=${term}`);
    if (!esRes.ok) return [];
    const ids = (await esRes.json())?.esearchresult?.idlist || [];
    if (!ids.length) return [];
    const sumRes = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`);
    if (!sumRes.ok) return [];
    const sumData = await sumRes.json();
    return ids.map((id) => {
      const item = sumData?.result?.[id];
      if (!item || !item.title) return null;
      return {
        pmid: String(id),
        title: item.title.replace(/\.$/, ""),
        journal: item.fulljournalname || item.source || "PubMed Indexed",
        year: (item.pubdate || "").slice(0, 4) || "Recent",
        specialty: specId,
        modalities: [...state.selectedMods],
        design: "any",
        population: "any",
        reqCaps: [],
        equator: inferEquator("any", item.title),
        source: "live",
        cite: citeFromSummary(item),
      };
    }).filter(Boolean);
  }

  const words = (t) => String(t || "").split(/\s+/).filter(Boolean).length;
  function isGoodAnchor(p) {
    if (/case report|protocol|guideline|consensus|review|meta-analysis|letter|erratum|comment|machine learning|deep learning|artificial intelligence|mendelian|genome|genetic|polygenic|metabolomic|proteomic|transcriptom|nomogram|questionnaire|survey|radiomic/i.test(p.title)) return false;
    if (!fitsSpecialty(p.title)) return false;
    const parts = parseAnchorTitle(p.title);
    if (!parts.index || !parts.outcome) return false;
    if (words(parts.index) > 7 || words(parts.outcome) > 7 || parts.index.length < 3) return false;
    if (/\b(is|are|was|were|reveals?|identified|using|among|versus|vs)\b/i.test(parts.index)) return false;
    if (/^(feasibility|diagnostic|prognostic|predictive|predict\w*|multiple|construction|development|validation|maternal|personal|risk|outcomes?|factors?|association|clinical|evaluation|assessment|comparison|novel|new|single|simple|exploring|investigating|evaluating|assessing|determining)\b/i.test(parts.index)) return false;
    if (/^(the\s+)?(general\s+)?population$/i.test(parts.population)) return false;
    return true;
  }

  function proposalFor(paper, varId, subIdx) {
    const pool = window.TopicCatalog.getVariationPool($("fSpecialty").value, $("fPopulation").value, paper.title);
    let v = varId;
    if (!(pool[v] || []).length) v = "diff_pop";
    const list = pool[v] || [];
    let sub = list.length ? list[subIdx % list.length] : null;
    if (v === "diff_pop" && sub && /mortality|death|survival|icu|shock|ventilat/i.test(paper.title)) {
      const ok = list.filter((x) => !/primary care|outpatient|attending/i.test(x.en));
      if (ok.length) sub = ok[subIdx % ok.length];
    }
    if (v === "serial_time" && list.length) {
      const acute = /sepsis|septic|icu|intensive|critically|neonat|newborn|acute|emergency|admission|mortality|shock|distress|surgery|postoperative|trauma|febrile/i.test(paper.title);
      sub = (acute && list.find((x) => /admission|72-hour|day-3/i.test(x.en))) || list[0];
    }
    const saved = { sp: state.selectedPaper, sv: state.selectedVars, so: state.selectedSubOpts };
    state.selectedPaper = paper;
    state.selectedVars = new Set(sub ? [v] : []);
    state.selectedSubOpts = sub ? { [v]: sub.id } : {};
    try {
      return { paper, varId: v, subId: sub ? sub.id : null, prop: buildProposalData(), feas: evaluateFeasibility() };
    } finally {
      state.selectedPaper = saved.sp; state.selectedVars = saved.sv; state.selectedSubOpts = saved.so;
    }
  }

  function renderQuickTopics(live) {
    const ar = isAr();
    const box = $("quickTopics");
    const designLabel = (d) => {
      const o = BILINGUAL_SELECTS.fDesign.find((x) => x.v === d);
      return o ? (ar ? o.ar : o.en) : d;
    };
    const varLabel = (id) => {
      const v = window.TopicCatalog.VARIATIONS.find((x) => x.id === id);
      return v ? (ar ? v.ar : v.en) : id;
    };
    box.innerHTML = `
      <div class="qt-head">
        <h3>${ar ? "5 موضوعات مقترحة لك" : "5 suggested topics for you"}</h3>
        <p>${live
          ? (ar ? "كل موضوع مبني على دراسة حقيقية منشورة في PubMed مع تعديل يجعله جديداً. افتح أي موضوع لتعديله ورؤية الـ PICO وخطة الرسالة." : "Each topic builds on a real published PubMed study with a change that makes it new. Open any topic to adjust it and see the PICO and thesis plan.")
          : (ar ? "تعذر الوصول إلى PubMed الآن، فهذه موضوعات من قوالب إرشادية بدون PMID. أعد المحاولة لاحقاً للحصول على أبحاث حقيقية." : "PubMed could not be reached, so these come from guide templates without a PMID. Try again later for real studies.")}</p>
      </div>
      ${quickList.map((t, i) => `
        <article class="qt-card">
          <div class="qt-num">${i + 1}</div>
          <div class="qt-body">
            <div class="qt-title ltr">${esc(t.prop.title1)}</div>
            <div class="qt-title-ar" dir="rtl">${esc(t.prop.titleAr)}</div>
            <div class="qt-meta">
              <span class="pill-tag">${esc(designLabel(t.prop.design))}</span>
              <span class="pill-tag">${esc(varLabel(t.varId))}</span>
              ${t.paper.pmid ? `<a href="https://pubmed.ncbi.nlm.nih.gov/${esc(t.paper.pmid)}/" target="_blank" rel="noopener" class="ltr">${ar ? "مبني على" : "Based on"} PMID: ${esc(t.paper.pmid)} ↗</a>` : `<span>${ar ? "قالب إرشادي (بدون PMID)" : "Guide template (no PMID)"}</span>`}
            </div>
          </div>
          <button type="button" class="btn sm" data-open-topic="${i}">${ar ? "افتح الموضوع بالتفصيل" : "Open this topic"}</button>
        </article>`).join("")}`;
    box.classList.remove("hidden");
  }

  async function suggestFiveTopics() {
    const ar = isAr();
    const reqId = ++searchReqSeq; // cancel any search still running
    applyQuickDefaults();
    const box = $("quickTopics");
    const btn = $("quickFiveBtn");
    btn.disabled = true;
    box.classList.remove("hidden");
    box.innerHTML = `<div class="qt-head"><h3>${ar ? "جاري تجهيز 5 موضوعات من PubMed..." : "Preparing 5 topics from PubMed..."}</h3></div>`;
    $("pubmed").scrollIntoView({ behavior: "smooth", block: "start" });

    let papers = [];
    try { papers = await fetchQuickAnchors(); } catch { papers = []; }
    if (reqId !== searchReqSeq) { btn.disabled = false; return; }
    const live = papers.length > 0;
    if (!live) papers = rankOfflineTemplates();

    const picks = [], seen = new Set();
    const keyOf = (p) => parseAnchorTitle(p.title).index.toLowerCase().split(/\s+/).slice(0, 3).join(" ");
    for (const p of papers) {
      if (picks.length >= 5) break;
      if (!isGoodAnchor(p)) continue;
      const k = keyOf(p);
      if (seen.has(k)) continue;
      seen.add(k); picks.push(p);
    }
    if (picks.length < 5) {
      for (const p of rankOfflineTemplates().filter((x) => x.specialty === $("fSpecialty").value)) { if (picks.length >= 5) break; const k = keyOf(p); if (!seen.has(k)) { seen.add(k); picks.push(p); } }
    }

    const used = {};
    quickList = picks.map((p, i) => {
      const v = QUICK_VARS[i % QUICK_VARS.length];
      used[v] = (used[v] || 0) + 1;
      return proposalFor(p, v, v === "serial_time" ? 0 : used[v] - 1);
    });

    state.papers = [...picks, ...papers.filter((p) => !picks.includes(p))].slice(0, 8);
    renderPapers();
    const st = $("searchStatus");
    st.classList.remove("hidden");
    st.textContent = live
      ? (ar ? `✓ تم جلب الدراسات من PubMed وبناء ${quickList.length} موضوعات مقترحة (الفلاتر الأخرى ضُبطت على قيم مناسبة لدرجتك).` : `✓ Loaded studies from PubMed and built ${quickList.length} suggested topics (other filters set to sensible defaults for your degree).`)
      : (ar ? "تعذر الوصول إلى PubMed — تم عرض قوالب إرشادية بدون PMID." : "PubMed unreachable — showing guide templates without PMID.");
    renderQuickTopics(live);
    btn.disabled = false;
  }

  function openQuickTopic(i) {
    const t = quickList[i];
    if (!t) return;
    state.selectedVars = new Set(t.subId ? [t.varId] : []);
    if (!state.papers.includes(t.paper)) { state.papers.unshift(t.paper); }
    selectAnchorPaper(t.paper);
    if (t.subId) {
      state.selectedSubOpts[t.varId] = t.subId;
      renderStudioAndTimeline();
    }
  }

  function inferEquator(design, title = "") {
    const t = title.toLowerCase();
    if (design === "sys_review" || t.includes("meta-analysis") || t.includes("systematic review")) return "PRISMA 2020";
    if (design === "rct" || t.includes("randomized")) return "CONSORT 2025 / SPIRIT 2025";
    if (design === "diagnostic" || t.includes("diagnostic") || t.includes("accuracy") || t.includes("roc") || t.includes("predict")) return "STARD 2015 / TRIPOD+AI";
    return "STROBE";
  }

  function renderPapers() {
    const ar = isAr();
    $("pubmedCountBadge").textContent = `${state.papers.length} ${ar ? "دراسة مرجعية" : "Anchor Studies"}`;
    $("papersGrid").innerHTML = state.papers.map((p, idx) => {
      const isSel = state.selectedPaper && ((p.pmid && state.selectedPaper.pmid === p.pmid) || state.selectedPaper.title === p.title);
      const pmidHtml = p.pmid
        ? `<a href="https://pubmed.ncbi.nlm.nih.gov/${esc(p.pmid)}/" target="_blank" rel="noopener" class="ltr">PMID: ${esc(p.pmid)} ↗</a>`
        : `<span class="ltr">${ar ? "قالب مفاهيمي (بدون PMID)" : "Template (No PMID)"}</span>`;
      return `
        <article class="paper-card anim-in ${isSel ? "selected" : ""}" style="animation-delay:${Math.min(idx * 45, 260)}ms;">
          <div>
            <div class="paper-meta">
              <span class="pill-tag ${p.source === "live" ? "live" : "seed"}">${p.source === "live" ? "PubMed Verified" : (ar ? "قالب إرشادي" : "Offline Template")}</span>
              ${pmidHtml}
              <span>${esc(p.year)}</span>
              <span>${esc(p.journal)}</span>
            </div>
            <div class="paper-title ltr" style="margin-top:10px;">${esc(p.title)}</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--rule);">
            <span class="pill-tag">${esc(p.equator || "STROBE")}</span>
            <button type="button" class="btn sm ${isSel ? "" : "ghost"}" data-pick="${idx}">
              ${isSel ? (ar ? "✓ مختارة حالياً" : "✓ Selected Anchor") : (ar ? "اختار واصنع Variation" : "Select & Build Variation")}
            </button>
          </div>
        </article>`;
    }).join("");
  }

  function selectAnchorPaper(paper) {
    state.selectedPaper = paper;
    // Reset sub-options cleanly to match the newly selected paper's clinical domain (e.g. Pediatrics vs ICU vs OB)
    state.selectedSubOpts = {};
    renderPapers();
    $("studio").classList.remove("hidden");
    $("timeline").classList.remove("hidden");
    $("navStudio").classList.remove("hidden");
    $("navTimeline").classList.remove("hidden");
    renderStudioAndTimeline();
    $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function getChosenSubOption(varId, pool) {
    const list = pool[varId] || [];
    if (!list.length) return null;
    const savedId = state.selectedSubOpts[varId];
    return list.find((x) => x.id === savedId) || list[0];
  }

  // =========================================================================
  // 4. Variation Studio, Feasibility Scorecard & Red-Flag Engine
  // =========================================================================
  function getActiveDesign() {
    const sel = $("fDesign").value;
    if (sel !== "any") return sel;
    if (state.selectedVars.has("design_up")) return "prospective_cohort";
    if (state.selectedMods.has("sys_review")) return "sys_review";
    if (state.selectedMods.has("drug_rct")) return "rct";
    if (state.selectedMods.has("diag_roc") || state.selectedMods.has("biomarker")) return "diagnostic";
    return state.selectedPaper?.design || "prospective_cohort";
  }

  function evaluateFeasibility() {
    const ar = isAr();
    const dur = Number($("fDuration").value);
    const degree = $("fDegree").value;
    const budget = $("fBudget").value;
    const design = getActiveDesign();
    const novelty = $("fNovelty").value;
    let score = 92;
    const flags = [];

    if (design === "rct" && dur <= 6) {
      score -= 24;
      flags.push(ar
        ? "تنبيه لجنة أخلاقيات: تجربة سريرية عشوائية (RCT) خلال 3–6 شهور فقط قد تتعثر في إجراءات الـ IRB والتجنيد — يُفضل مدة 9–12 شهر أو التحول لدراسة Cohort/Diagnostic."
        : "Committee Warning: An RCT in 3–6 months is tight after IRB delays — consider 9–12 months or a Prospective Diagnostic/Cohort design.");
    }
    if (state.selectedCaps.has("elisa") && budget === "zero") {
      score -= 22;
      flags.push(ar
        ? "تعارض ميزانية: اخترت كيتات ELISA مع ميزانية «صفر تكلفة»! بدّل لـ Biomarker روتيني مجاني (مثل NLR / PLR / SII / TyG / LAR) أو عدّل الميزانية."
        : "Budget Conflict: ELISA kits selected with zero extra budget — switch to zero-cost routine ratios (NLR, PLR, SII, TyG) or adjust budget.");
    }
    if (state.selectedMods.has("us_pocus") && !state.selectedCaps.has("pocus") && !state.selectedCaps.has("doppler")) {
      score -= 20;
      flags.push(ar
        ? "تعارض إمكانيات: اخترت دراسة سونار (POCUS) لكن لم تحدد توفر جهاز السونار في قسمك!"
        : "Equipment Gap: Ultrasound modality selected without bedside POCUS/Doppler checked in your center capabilities.");
    }
    if (state.selectedMods.has("echo") && !state.selectedCaps.has("echo")) {
      score -= 20;
      flags.push(ar
        ? "تعارض إمكانيات: اخترت دراسة إيكو بدون تحديد توفر جهاز Echocardiography في مكانك."
        : "Equipment Gap: Echocardiography modality selected without Echo checked in center capabilities.");
    }
    if (state.selectedMods.has("mv") && !state.selectedCaps.has("vent")) {
      score -= 22;
      flags.push(ar
        ? "تعارض إمكانيات: اخترت موضوع تنفس صناعي (MV) بدون تحديد توفر ICU/Ventilators في قسمك."
        : "Equipment Gap: Mechanical Ventilation selected without ICU/MV unit checked.");
    }
    if (degree === "msc" && novelty === "novel" && dur <= 6) {
      score -= 10;
      flags.push(ar
        ? "نصيحة للماجستير: اختيار Novel + مدة قصيرة يحمل مخاطرة؛ مستوى Semi-Novel (فكرة مثبتة + Variation ذكي) هو الأضمن للمناقشة السريعة والنشر."
        : "MSc Tip: High-novelty exploratory studies carry timeline risk for a short MSc; Semi-Novel with a clear Variation has the highest approval rate.");
    }
    if (state.selectedVars.size === 0) {
      score -= 15;
      flags.push(ar
        ? "مخاطرة تكرار (Duplication): اختر Variation واحداً على الأقل حتى لا ترفض لجنة الأخلاقيات أو المشرف الفكرة بدعوى أنها مكررة حرفياً."
        : "Duplication Risk: Select at least one Variation so your protocol demonstrates clear incremental novelty over the anchor study.");
    }
    if (state.selectedVars.size >= 4) {
      score -= 8;
      flags.push(ar
        ? "توسّع زائد في النطاق (Scope Creep): اختيار 4+ Variations معاً قد يعقّد الرسالة — الأفضل التركيز على 1 إلى 3 Variations قوية ومحددة."
        : "Scope Creep Warning: Combining 4+ variations may overcomplicate an MSc thesis — focus on 1–3 crisp variations.");
    }

    score = Math.max(25, Math.min(98, score));
    return { score, flags };
  }

  // -------------------------------------------------------------------------
  // Reference export (RIS, opens in Zotero, EndNote and Mendeley)
  // -------------------------------------------------------------------------
  function citeFromSummary(item) {
    const ids = item.articleids || [];
    return {
      authors: (item.authors || []).filter((a) => a.authtype === "Author" || !a.authtype).map((a) => a.name).filter(Boolean),
      journalAbbr: item.source || "",
      volume: item.volume || "",
      issue: item.issue || "",
      pages: item.pages || "",
      issn: item.issn || item.essn || "",
      doi: (ids.find((x) => x.idtype === "doi") || {}).value || "",
      pubdate: item.pubdate || "",
    };
  }

  function risRecord(p, note) {
    const c = p.cite || {};
    const out = ["TY  - JOUR", `TI  - ${p.title}`];
    (c.authors || []).forEach((a) => out.push(`AU  - ${a}`));
    out.push(`T2  - ${p.journal}`);
    if (c.journalAbbr) out.push(`J2  - ${c.journalAbbr}`);
    if (/^\d{4}$/.test(p.year)) out.push(`PY  - ${p.year}`);
    if (c.pubdate) out.push(`DA  - ${c.pubdate}`);
    if (c.volume) out.push(`VL  - ${c.volume}`);
    if (c.issue) out.push(`IS  - ${c.issue}`);
    if (c.pages) {
      const [sp, ep] = c.pages.split("-");
      out.push(`SP  - ${sp}`);
      if (ep) out.push(`EP  - ${ep}`);
    }
    if (c.issn) out.push(`SN  - ${c.issn}`);
    if (c.doi) out.push(`DO  - ${c.doi}`);
    out.push(`AN  - ${p.pmid}`, `DB  - PubMed`, `UR  - https://pubmed.ncbi.nlm.nih.gov/${p.pmid}/`);
    if (note) out.push(`N1  - ${note}`);
    out.push("ER  - ");
    return out.join("\r\n");
  }

  function exportRis() {
    const ar = isAr();
    const live = state.papers.filter((p) => p.source === "live" && p.pmid);
    const anchor = state.selectedPaper && state.selectedPaper.pmid ? state.selectedPaper : null;
    const list = anchor ? [anchor, ...live.filter((p) => p.pmid !== anchor.pmid)] : live;
    const fb = $("refExportStatus");
    if (!list.length) {
      if (fb) { fb.textContent = ar ? "لا توجد مراجع من PubMed لتصديرها. ابحث أولاً." : "No PubMed references to export yet. Search first."; fb.classList.remove("hidden"); }
      return;
    }
    const body = list.map((p, i) => risRecord(p, i === 0 && anchor ? "Anchor study" : "Related study")).join("\r\n\r\n") + "\r\n";
    const blob = new Blob([body], { type: "application/x-research-info-systems;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Analytica_topic_references_${new Date().toISOString().slice(0, 10)}.ris`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    if (fb) {
      fb.textContent = ar ? `تم تصدير ${list.length} مرجع (افتح الملف في Zotero أو EndNote).` : `Exported ${list.length} references (open the file in Zotero or EndNote).`;
      fb.classList.remove("hidden");
    }
  }

  // -------------------------------------------------------------------------
  // Share link: the topic's settings live in the address after "#"
  // -------------------------------------------------------------------------
  const SHARE_SELECTS = { sp: "fSpecialty", dg: "fDegree", du: "fDuration", nv: "fNovelty", po: "fPopulation", de: "fDesign", bu: "fBudget", un: "fUniversity", dp: "fDepartment" };

  function buildShareUrl() {
    const q = new URLSearchParams();
    Object.entries(SHARE_SELECTS).forEach(([k, id]) => { if ($(id) && $(id).value) q.set(k, $(id).value); });
    if ($("fKeyword").value.trim()) q.set("kw", $("fKeyword").value.trim());
    q.set("ca", [...state.selectedCaps].join(","));
    q.set("mo", [...state.selectedMods].join(","));
    q.set("va", [...state.selectedVars].join(","));
    const subs = Object.entries(state.selectedSubOpts).map(([k, v]) => `${k}:${v}`).join(",");
    if (subs) q.set("so", subs);
    const cv = $("customVarInput").value.trim();
    if (cv) q.set("cv", cv);
    if (state.selectedPaper && state.selectedPaper.pmid) q.set("pmid", state.selectedPaper.pmid);
    q.set("v", "1");
    return `${location.origin}${location.pathname}#${q.toString()}`;
  }

  async function copyShareLink() {
    const ar = isAr();
    const url = buildShareUrl();
    history.replaceState(null, "", url);
    const fb = $("refExportStatus");
    try {
      await navigator.clipboard.writeText(url);
      if (fb) fb.textContent = ar ? "تم نسخ رابط الفكرة. من يفتحه يرى الموضوع والاختيارات نفسها." : "Topic link copied. Anyone who opens it sees the same topic and choices.";
    } catch {
      if (fb) fb.textContent = url;
    }
    if (fb) fb.classList.remove("hidden");
  }

  function readShareHash() {
    if (!location.hash || location.hash.length < 4) return null;
    const q = new URLSearchParams(location.hash.slice(1));
    return q.get("v") === "1" ? q : null;
  }

  async function restoreFromShare(q) {
    Object.entries(SHARE_SELECTS).forEach(([k, id]) => {
      const el = $(id);
      const v = q.get(k);
      if (el && v && [...el.options].some((o) => o.value === v)) el.value = v;
    });
    if (q.get("kw")) $("fKeyword").value = q.get("kw");
    const ids = (key, list) => (q.get(key) || "").split(",").filter((x) => list.some((o) => o.id === x));
    if (q.has("ca")) state.selectedCaps = new Set(ids("ca", window.TopicCatalog.CAPABILITIES));
    if (q.has("mo")) state.selectedMods = new Set(ids("mo", window.TopicCatalog.MODALITIES));
    if (q.has("va")) state.selectedVars = new Set(ids("va", window.TopicCatalog.VARIATIONS));
    const subs = {};
    (q.get("so") || "").split(",").forEach((pair) => {
      const [k, v] = pair.split(":");
      if (k && v) subs[k] = v;
    });
    if (q.get("cv")) $("customVarInput").value = q.get("cv");
    renderSelectors();

    const pmid = (q.get("pmid") || "").replace(/\D/g, "");
    if (!pmid) { searchPublishedStudies(false); return; }
    await searchPublishedStudies(false);
    let paper = state.papers.find((p) => p.pmid === pmid);
    if (!paper) {
      try {
        const r = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${pmid}`);
        const item = r.ok ? (await r.json())?.result?.[pmid] : null;
        if (item && item.title) {
          paper = {
            pmid, title: item.title.replace(/\.$/, ""), journal: item.fulljournalname || item.source || "PubMed Indexed",
            year: (item.pubdate || "").slice(0, 4) || "Recent", specialty: $("fSpecialty").value, modalities: [...state.selectedMods],
            design: $("fDesign").value, population: $("fPopulation").value, reqCaps: [],
            equator: inferEquator($("fDesign").value, item.title), source: "live", cite: citeFromSummary(item),
          };
          state.papers = [paper, ...state.papers.filter((p) => p.pmid !== pmid)];
        }
      } catch { /* offline */ }
    }
    if (!paper) return;
    selectAnchorPaper(paper);
    state.selectedSubOpts = subs;
    renderStudioAndTimeline();
  }

  // -------------------------------------------------------------------------
  // Title builder: split the anchor title into index / outcome / population,
  // then write one correctly structured title per study design.
  // -------------------------------------------------------------------------
  const POP_HEAD = /\b(patients|children|neonates|newborns|infants|adults|women|men|subjects|individuals|participants|cases|survivors|pregnancies|pregnant|population|cohort|recipients|smokers|athletes|students|residents|elderly|preterm)\b/i;

  function tidyPhrase(t) {
    return String(t || "").replace(/\s+/g, " ").replace(/^[\s,;:.\-–—]+|[\s,;:.\-–—]+$/g, "").trim();
  }

  function splitPopulation(text) {
    const re = /\s(?:in|among)\s+/gi;
    let m;
    while ((m = re.exec(text)) !== null) {
      const tail = text.slice(m.index + m[0].length);
      if (POP_HEAD.test(tail.split(/\s+/).slice(0, 7).join(" "))) {
        return { head: tidyPhrase(text.slice(0, m.index)), population: tidyPhrase(tail) };
      }
    }
    return { head: tidyPhrase(text), population: "" };
  }

  function parseAnchorTitle(rawTitle) {
    let t = tidyPhrase(String(rawTitle || "").replace(/\[|\]/g, ""));
    t = t.split(/:\s/)[0];
    t = t.replace(/\s*[-–—,]\s*(a|an)\s+[^,]*?(study|trial|analysis|review)$/i, "").replace(/\.$/, "");
    const lead = t.match(/^(?:the\s+)?(diagnostic\s+accuracy|prognostic\s+value|predictive\s+value|diagnostic\s+value|clinical\s+utility|role|value|utility|usefulness|significance|impact|effects?|efficacy|safety|accuracy|performance)\s+of\s+/i);
    if (lead) t = t.slice(lead[0].length);
    const isEffect = lead && /impact|effect|efficacy|safety/i.test(lead[1]);
    let index = t, rest = "";
    if (isEffect) {
      const em = t.match(/^(.*?)\s+(?:on|in\s+(?:reducing|preventing|improving|treating))\s+(.*)$/i);
      if (em) { index = em[1]; rest = em[2]; }
    } else {
      const verbRe = /\s+(?:as\s+(?:a|an)\s+(?:novel\s+|early\s+|independent\s+|simple\s+|potential\s+)?(?:predictor|marker|biomarker|indicator|tool|determinant)s?\s+(?:of|for)|as\s+(?:novel\s+|early\s+|independent\s+|potential\s+)?(?:predictors|markers|biomarkers|indicators)\s+(?:of|for)|predicts?|predicting|for\s+(?:the\s+)?(?:early\s+)?(?:prediction|diagnosis|detection|assessment|evaluation)\s+of|for\s+predicting|for\s+diagnosing|in\s+predicting|in\s+the\s+(?:early\s+)?(?:prediction|diagnosis|detection)\s+of|and\s+(?:its\s+)?(?:association|correlation|relationship)\s+with|(?:is|are)\s+associated\s+with|associated\s+with|correlates?\s+with|to\s+predict|for)\s+/i;
      const vm = t.match(verbRe);
      if (vm && vm.index > 3) { index = t.slice(0, vm.index); rest = t.slice(vm.index + vm[0].length); }
    }
    let population = "", outcome = "";
    if (rest) {
      const sp = splitPopulation(rest);
      outcome = sp.head; population = sp.population;
    } else {
      const sp = splitPopulation(index);
      index = sp.head; population = sp.population;
    }
    if (!population) {
      const sp = splitPopulation(index);
      if (sp.population) { index = sp.head; population = sp.population; }
    }
    return { index: tidyPhrase(index).replace(/^(the|a|an)\s+/i, ""), outcome: tidyPhrase(outcome), population: tidyPhrase(population) };
  }

  function capFirst(t) {
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  }

  function outcomeNoun(text) {
    return tidyPhrase(String(text || "").replace(/^for\s+/i, "").replace(/^(predicting|monitoring|assessing|diagnosing|detecting|evaluating)\s+/i, ""));
  }

  function composeTitles({ design, parts, popSub, compSub, outSub, serSub, combSub, customVar, spec, popLabel }) {
    const I = capFirst(parts.index) || "The Selected Index Test";
    const asPred = / and |, /i.test(I) ? "as Predictors of" : "as a Predictor of";
    const serial = serSub ? ` (${tidyPhrase(serSub.en.replace(/^(using|measured|across)\s+/i, ""))})` : "";
    const combined = combSub ? ` ${tidyPhrase(combSub.en).replace(/^Combined with/i, "Combined with")}` : "";
    const indexPhrase = `${I}${serial}${combined}`;
    const O = outSub ? outcomeNoun(outSub.en) : outcomeNoun(parts.outcome);
    const P = popSub ? tidyPhrase(popSub.en.replace(/^in\s+/i, "")) : (parts.population || (spec ? `${spec.en} Patients` : "Patients"));
    const C = compSub ? tidyPhrase(compSub.en.replace(/^Compared with\s+/i, "")) : "";
    const extra = customVar ? ` (${customVar})` : "";

    const byDesign = {
      diagnostic: `${/mortality|survival|death|prognos|recurrence|readmission|length of stay|complication|failure/i.test(O) ? "Prognostic" : "Diagnostic"} Accuracy of ${indexPhrase}${C ? ` Compared with ${C}` : ""}${O ? ` for ${O}` : ""} in ${P}${extra}: A Prospective Study`,
      prospective_cohort: `${indexPhrase} ${asPred} ${O || "Clinical Outcome"} in ${P}${C ? `, Compared with ${C}` : ""}${extra}: A Prospective Cohort Study`,
      retrospective_cohort: `${indexPhrase} ${asPred} ${O || "Clinical Outcome"} in ${P}${C ? `, Compared with ${C}` : ""}${extra}: A Retrospective Cohort Study`,
      rct: `${indexPhrase} versus ${C || "Standard Care"}${O ? ` for ${O}` : ""} in ${P}${extra}: A Randomized Controlled Trial`,
      case_control: `${indexPhrase} in ${P}${O ? ` and Its Association with ${O}` : ""}${extra}: A Case-Control Study`,
      cross_sectional: `${indexPhrase} and Its Association with ${O || "Disease Severity"} in ${P}${extra}: A Cross-Sectional Study`,
      sys_review: `${indexPhrase}${O ? ` for ${O}` : ""} in ${P}${extra}: A Systematic Review and Meta-Analysis`,
    };
    const title1 = (byDesign[design] || byDesign.cross_sectional).replace(/\s+/g, " ");
    const title2 = `Role of ${indexPhrase} in ${O ? `Predicting ${O}` : "Clinical Assessment"} among ${P}${C ? ` Compared with ${C}` : ""}: An Egyptian University Hospital Experience`.replace(/\s+/g, " ");

    const designAr = {
      diagnostic: "دراسة دقة تشخيصية مستقبلية",
      prospective_cohort: "دراسة أترابية مستقبلية",
      retrospective_cohort: "دراسة أترابية استرجاعية",
      rct: "تجربة سريرية عشوائية منضبطة",
      case_control: "دراسة حالات وشواهد",
      cross_sectional: "دراسة مقطعية تحليلية",
      sys_review: "مراجعة منهجية وتحليل تلوي",
    }[design] || "دراسة تحليلية";
    const isPrognostic = /mortality|survival|death|prognos|recurrence|readmission|length of stay|complication|failure/i.test(O);
    const designArFinal = design === "diagnostic" && isPrognostic ? "دراسة دقة تنبؤية مستقبلية" : designAr;
    const outAr = outSub
      ? outSub.ar.replace(/^لل/, "في ال").replace(/^ل(?!ل)/, "في ")
      : (O ? `في التنبؤ بـ ${O}` : "في التقييم الإكلينيكي");
    const popAr = popSub ? popSub.ar : (parts.population ? `لدى ${parts.population}` : (popLabel ? `لدى ${popLabel}` : "لدى المرضى"));
    const compAr = compSub ? ` ${compSub.ar}` : "";
    const serAr = serSub ? ` ${serSub.ar}` : "";
    const combAr = combSub ? ` ${combSub.ar}` : "";
    const titleAr = `دور ${I}${serAr}${combAr} ${outAr} ${popAr}${compAr}${customVar ? ` (${customVar})` : ""}: ${designArFinal}`.replace(/\s+/g, " ");
    return { title1, title2, titleAr };
  }

  function buildProposalData() {
    const ar = isAr();
    const p = state.selectedPaper;
    const dur = Number($("fDuration").value);
    const specId = $("fSpecialty").value;
    const popFilter = $("fPopulation").value;
    const spec = window.TopicCatalog.SPECIALTIES.find((s) => s.id === specId);
    const pool = window.TopicCatalog.getVariationPool(specId, popFilter, p.title);
    const vars = window.TopicCatalog.VARIATIONS.filter((v) => state.selectedVars.has(v.id));
    const chosenSubs = vars.map((v) => ({ varDef: v, sub: getChosenSubOption(v.id, pool) })).filter((x) => x.sub);
    const customVar = $("customVarInput").value.trim();
    const popLabel = $("fPopulation").options[$("fPopulation").selectedIndex].text;

    // Smart design coherence: if user chose a longitudinal outcome or serial timepoint, never label the title "Cross-Sectional"!
    let design = getActiveDesign();
    const needsLongitudinal = chosenSubs.some((x) => x.sub.longitudinal);
    const forced = chosenSubs.find((x) => x.sub.forceDesign);
    if (forced && $("fDesign").value === "any") design = forced.sub.forceDesign;
    else if (needsLongitudinal && design === "cross_sectional") design = "prospective_cohort";

    const popSub = chosenSubs.find((x) => x.varDef.id === "diff_pop")?.sub;
    const compSub = chosenSubs.find((x) => x.varDef.id === "diff_comp")?.sub;
    const outSub = chosenSubs.find((x) => x.varDef.id === "diff_outcome")?.sub;
    const serSub = chosenSubs.find((x) => x.varDef.id === "serial_time")?.sub;
    const combSub = chosenSubs.find((x) => x.varDef.id === "combined")?.sub;

    const parts = parseAnchorTitle(p.title);
    const titles = composeTitles({ design, parts, popSub, compSub, outSub, serSub, combSub, customVar, spec, popLabel });
    const title1 = titles.title1;
    const title2 = titles.title2;
    const titleAr = titles.titleAr;

    const pico = {
      P: popSub ? popSub.en.replace(/^in\s+/i, "") : (p.defaultPico?.p || parts.population || `${spec ? spec.en : "Clinical"} cohort (${popLabel})`),
      I: `${p.defaultPico?.i || parts.index || "Index marker / ultrasound / clinical score from anchor study"}${serSub ? ` (${serSub.en})` : ""}${combSub ? ` + ${combSub.en}` : ""}`,
      C: compSub ? compSub.en.replace(/^Compared with\s+/i, "") : (p.defaultPico?.c || "Standard clinical care / reference diagnostic criteria"),
      O: outSub ? outSub.en.replace(/^for\s+/i, "") : (p.defaultPico?.o || parts.outcome || "Primary diagnostic accuracy (AUC, sensitivity, specificity) or clinical endpoint"),
      T: `${dur} months recruitment & follow-up (${$("fDegree").value.toUpperCase()})`,
    };

    const statsMap = {
      diagnostic: ar
        ? "منحنى ROC وحساب AUC مع 95% CI، نقطة القطع المثلى (Youden Index)، الحساسية والنوعية (Sensitivity/Specificity)، ومقارنة المنحنيات باختبار DeLong + تحليل انحدار لوجستي متعدد المتغيرات."
        : "ROC curve & AUC with 95% CI, optimal cutoff (Youden Index), Sensitivity/Specificity/PPV/NPV, DeLong pairwise AUC test, and multivariable logistic regression.",
      prospective_cohort: ar
        ? "مقارنة الخصائص الأساسية (t-test / Mann-Whitney / Chi-square)، منحنيات البقاء Kaplan-Meier و Log-rank، ونموذج Cox Proportional Hazards أو Logistic Regression مع Effect Sizes و 95% CI."
        : "Baseline comparisons (t-test / Mann-Whitney / Chi-square), Kaplan–Meier survival curves with Log-rank test, and multivariable Cox or Logistic regression reporting adjusted HR/OR with 95% CIs.",
      rct: ar
        ? "تحليل Intention-to-Treat (ITT)، فحص التوازن الأساسي، مقارنة النتائج الأولية مع Effect Size و 95% CI، وتحليل القياسات المتكررة (Repeated-Measures ANOVA / Mixed Models)."
        : "Intention-to-Treat (ITT) primary analysis, baseline balance verification, Effect Sizes + 95% CIs, and Repeated-Measures / Linear Mixed Models for longitudinal endpoints.",
      sys_review: ar
        ? "نموذج Random-Effects Meta-Analysis (DerSimonian-Laird / REML)، قياس التباين (I² و Q-test)، مخطط Forest Plot، وفحص تحيز النشر (Funnel Plot + Egger's test) مع تقييم جودة الدراسات (RoB 2 / NOS / QUADAS-2)."
        : "Random-effects meta-analysis (REML), heterogeneity (I² / Cochran's Q), Forest plots, publication bias (Funnel + Egger's), and risk-of-bias appraisal (RoB 2 / NOS / QUADAS-2).",
      default: ar
        ? "إحصاء وصفي (Mean±SD أو Median/IQR حسب اختبار Shapiro-Wilk)، مقارنات ثنائية (t-test / Mann-Whitney / Chi-square)، ارتباطات Spearman/Pearson، وانحدار متعدد المتغيرات لضبط الـ Confounders."
        : "Normality testing (Shapiro–Wilk), descriptive stats (Mean±SD or Median/IQR), bivariate tests, Spearman/Pearson correlation, and multivariable regression adjusting for confounders.",
    };

    return {
      title1,
      title2,
      titleAr,
      pico,
      design,
      equator: inferEquator(design, title1),
      statsText: statsMap[design] || statsMap.default,
      vars,
      dur,
    };
  }

  function renderStudioAndTimeline() {
    const ar = isAr();
    const p = state.selectedPaper;
    if (!p) return;

    $("selectedAnchorMeta").innerHTML = `
      <span class="pill-tag ${p.source === "live" ? "live" : "seed"}">${p.source === "live" ? "PubMed Verified Anchor" : (ar ? "قالب إرشادي" : "Offline Template")}</span>
      ${p.pmid ? `<a href="https://pubmed.ncbi.nlm.nih.gov/${esc(p.pmid)}/" target="_blank" rel="noopener" class="ltr">PMID: ${esc(p.pmid)} ↗</a>` : ""}
      <span>${esc(p.journal)} (${esc(p.year)})</span>`;
    $("selectedAnchorTitle").textContent = p.title;

    // Render Variation Cards + Specialty-Matched Sub-Option Picker!
    const pool = window.TopicCatalog.getVariationPool($("fSpecialty").value, $("fPopulation").value, p.title);
    $("varGrid").innerHTML = window.TopicCatalog.VARIATIONS.map((v) => {
      const on = state.selectedVars.has(v.id);
      return `
        <button type="button" class="var-card ${on ? "active" : ""}" data-var="${v.id}">
          <div class="var-card-head">
            <h4>${esc(ar ? v.ar : v.en)}</h4>
            <span class="pill-tag">${on ? "✓" : "+"}</span>
          </div>
          <p>${esc(ar ? v.descAr : v.descEn)}</p>
        </button>`;
    }).join("");

    // Render interactive sub-options for each active variation
    const subBox = $("varSubOptionsBox");
    if (subBox) {
      const activeList = window.TopicCatalog.VARIATIONS.filter((v) => state.selectedVars.has(v.id));
      subBox.innerHTML = activeList.map((v) => {
        const opts = pool[v.id] || [];
        if (!opts.length) return "";
        const chosen = getChosenSubOption(v.id, pool);
        return `
          <div style="margin-top:10px;padding:12px 14px;border-radius:10px;background:var(--tint);border:1px solid var(--rule);">
            <div style="font-size:12.5px;font-weight:600;color:var(--navy);margin-bottom:6px;">
              ${esc(ar ? `اختر الصيغة الدقيقة لـ «${v.ar}»:` : `Pick exact option for "${v.en}":`)}
            </div>
            <div class="chip-grid" style="margin-top:4px;">
              ${opts.map((o) => `
                <button type="button" class="chip ${chosen && chosen.id === o.id ? "active" : ""}" data-sub-var="${v.id}" data-sub-id="${o.id}">
                  ${esc(ar ? o.ar : o.en)}
                </button>`).join("")}
            </div>
          </div>`;
      }).join("");
    }

    const prop = buildProposalData();
    const feas = evaluateFeasibility();

    $("equatorBadge").textContent = `EQUATOR: ${prop.equator}`;
    $("titlesList").innerHTML = `
      <div class="title-opt ltr"><span class="mono" style="font-size:11px;color:var(--accent);display:block;">TITLE OPTION 1 (DIRECT VARIATION)</span>${esc(prop.title1)}</div>
      <div class="title-opt ltr"><span class="mono" style="font-size:11px;color:var(--blue);display:block;">TITLE OPTION 2 (JOURNAL-STYLE)</span>${esc(prop.title2)}</div>` +
      (ar ? `<div class="title-opt"><span class="mono" style="font-size:11px;color:var(--soft);display:block;">العنوان المقترح بالعربية (للعرض المبدئي)</span>${esc(prop.titleAr)}</div>` : "");

    $("picoList").innerHTML = [
      ["P · Population", prop.pico.P],
      ["I/E · Index", prop.pico.I],
      ["C · Comparator", prop.pico.C],
      ["O · Outcome", prop.pico.O],
      ["T · Timeframe", prop.pico.T],
    ].map(([k, v]) => `<div class="pico-item"><span class="pico-k ltr">${k}</span><span class="ltr">${esc(v)}</span></div>`).join("");

    $("statsPreview").textContent = prop.statsText;

    // Feasibility Ring & Meter
    const cls = feas.score >= 80 ? "ok" : feas.score >= 60 ? "warn" : "err";
    const fNum = $("feasScoreNum");
    fNum.textContent = `${feas.score}%`;
    fNum.className = `score-big ${cls}`;
    $("feasLabel").textContent = cls === "ok"
      ? (ar ? "واقعية ممتازة — مناسبة جداً لإمكانيات مكانك ومدتك" : "High Feasibility — Well-Matched to Your Center")
      : cls === "warn"
        ? (ar ? "واقعية متوسطة — تحتاج تعديل نقطة أو اثنتين أدناه" : "Moderate Feasibility — Review Warnings Below")
        : (ar ? "مخاطرة مرتفعة — راجع تعارضات الإمكانيات أو المدة" : "High Risk — Resolve Equipment/Timeline Conflicts");

    const dotsOn = Math.round((feas.score / 100) * 12);
    $("feasMeter").innerHTML = Array.from({ length: 12 }, (_, i) => `<i class="${i < dotsOn ? "on-" + cls : ""}"></i>`).join("");

    // Monthly Recruitment Pace Guidance
    const recMonths = Math.max(2, Math.round(prop.dur * 0.55));
    $("paceBox").innerHTML = prop.design === "sys_review"
      ? (ar ? `<strong>وتيرة العمل المقترحة:</strong> لا تحتاج تجنيد مرضى! فحص الدراسات واستخراج البيانات خلال ~${recMonths} شهور.` : `<strong>Pace Estimate:</strong> Zero patient recruitment! Literature screening & extraction over ~${recMonths} months.`)
      : (ar
        ? `<strong>وتيرة التجنيد الواقعية:</strong> نافذة جمع المرضى الفعلية ≈ <strong>${recMonths} شهور</strong> (بعد خصم وقت الـ IRB والتحليل). لو حجم العينة التقريبي بعد حساب Analytica كان 80–120 مريضاً → ستحتاج فحص <strong>3–5 حالات أسبوعياً فقط</strong>.`
        : `<strong>Recruitment Pace:</strong> Active enrollment window ≈ <strong>${recMonths} months</strong> (after IRB & before writing). For a typical MSc cohort of 80–120 patients, expect <strong>3–5 screened patients/week</strong>.`);

    // Red Flags
    $("redFlagsContainer").innerHTML = feas.flags.length === 0
      ? `<div class="flag-box ok">${ar ? "✓ لم تُرصد تعارضات بين إمكانيات المستشفى والميزانية والمدة المختارة." : "✓ Zero conflicts detected between center capabilities, budget, and timeline."}</div>`
      : feas.flags.map((fl) => `<div class="flag-box">⚠ ${esc(fl)}</div>`).join("");

    // Supervisor Pitch Readiness Q&A
    const pitchItems = [
      {
        q: ar ? "1. إيه الجديد في رسالتك ومش مكررة ليه؟" : "1. What is novel here vs published studies?",
        a: ar
          ? `ننطلق من دراسة مرجعية منشورة (PMID: ${p.pmid}) ونضيف عليها Variation محدد: ${prop.vars.map((v) => v.ar).join(" + ") || "تطبيق محلي معياري"} لسد فجوة بحثية حقيقية في مرضى مستشفانا.`
          : `Built on published anchor PMID: ${p.pmid}, adding focused novelty via: ${prop.vars.map((v) => v.en).join(" + ") || "standardized local validation"}.`,
      },
      {
        q: ar ? "2. هل إمكانيات المستشفى تسمح بتنفيذها بدون تعطيل؟" : "2. Can our hospital execute this without delays?",
        a: ar
          ? `درجة الواقعية المحسوبة ${feas.score}% بناءً على الأجهزة والتحاليل المتاحة فعلياً في القسم (${state.selectedCaps.size} إمكانية مفعّلة) وبميزانية متوافقة.`
          : `Feasibility score is ${feas.score}% aligned directly with your ${state.selectedCaps.size} selected center capabilities and budget tier.`,
      },
      {
        q: ar ? "3. إيه الـ Primary Outcome المحدد وإزاي هيتقاس؟" : "3. What is your single Primary Outcome?",
        a: prop.pico.O,
      },
      {
        q: ar ? "4. على أي دليل دولي (EQUATOR) هتمشي الرسالة؟" : "4. Which international reporting guideline applies?",
        a: ar
          ? `ستلتزم الرسالة بإرشادات ${prop.equator} من مرحلة البروتوكول حتى جداول النتائج والمناقشة لتسهيل النشر الدولي.`
          : `Full adherence to ${prop.equator} from protocol registration through results reporting for international publishability.`,
      },
    ];
    $("pitchGrid").innerHTML = pitchItems.map((it) => `
      <div class="pitch-item"><div class="pitch-q">${esc(it.q)}</div><p class="pitch-a">${esc(it.a)}</p></div>`).join("");

    // Interactive 6-Stage Methodology Map & Gantt Timeline
    buildMethodologyPhases(prop);
    renderPhaseChain();
    drawGanttCanvas();
    updateAnalyticaCtaLinks(prop, feas);
    // Automatically run live Analytica National Thesis & University check whenever a paper is selected
    runEgyptAndSupervisorScan();
  }

  // =========================================================================
  // 4B. Department Supervisors (PubMed)
  // =========================================================================
  function getSelectedSupervisorName() {
    const sel = $("fSupervisorSelect");
    if (!sel) return ($("fSupervisor")?.value || "").trim();
    if (sel.value === "__custom__") return ($("fSupervisor")?.value || "").trim();
    return sel.value.trim();
  }

  const supervisorCache = new Map();
  let supLoadSeq = 0;

  async function loadDepartmentSupervisors() {
    const sel = $("fSupervisorSelect");
    const hint = $("supLoadHint");
    if (!sel) return;

    const ar = isAr();
    const uId = $("fUniversity")?.value || "egypt";
    const dId = $("fDepartment")?.value || "icu";
    const uObj = (window.TopicCatalog.EGYPT_UNIVERSITIES || []).find((u) => u.id === uId);
    const dObj = (window.TopicCatalog.EGYPT_DEPARTMENTS || []).find((d) => d.id === dId);
    if (!uObj || !dObj) return;

    const cacheKey = `${uId}__${dId}`;
    const prevVal = sel.value;

    const renderList = (authors) => {
      const arNow = isAr();
      const opts = [
        `<option value="">${arNow ? `— اختر مشرفاً من قسم ${dObj.ar} —` : `— Select ${dObj.en} Supervisor —`}</option>`,
      ];
      if (authors.length) {
        opts.push(`<optgroup label="${arNow ? `أساتذة قسم ${dObj.ar} (الأبحاث المنشورة)` : `${dObj.en} Published Senior Faculty`}">` +
          authors.map((a) => `<option value="${esc(a.name)}">${esc(a.name)} (${a.count} ${arNow ? "بحث" : "papers"})</option>`).join("") + `</optgroup>`);
      }
      opts.push(`<option value="__custom__">${arNow ? "✎ كتابة اسم مشرف آخر يدوياً..." : "✎ Type another supervisor name..."}</option>`);

      sel.innerHTML = opts.join("");
      if (prevVal && [...sel.options].some((o) => o.value === prevVal)) sel.value = prevVal;
      if ($("fSupervisor")) $("fSupervisor").classList.toggle("hidden", sel.value !== "__custom__");

      if (hint) {
        const tot = authors.length;
        hint.textContent = tot
          ? (arNow
            ? `✓ ${uObj.ar} · قسم ${dObj.ar}: ${tot} من أساتذة ومشرفي القسم النشطين.`
            : `✓ ${uObj.en} · ${dObj.en}: ${tot} active department supervisors loaded.`)
          : (arNow
            ? "لم يُعثر على أسماء مسجلة لهذا القسم — يمكنك كتابة اسم المشرف يدوياً."
            : "Few exact department matches — pick 'Type another supervisor name...' above.");
      }
    };

    if (supervisorCache.has(cacheKey)) {
      const c = supervisorCache.get(cacheKey);
      renderList(c.authors);
      return;
    }

    const reqId = ++supLoadSeq;
    sel.innerHTML = `<option value="">${ar ? `جاري تحميل أساتذة قسم ${dObj.ar}...` : `Loading ${dObj.en} faculty...`}</option>`;
    if (hint) hint.textContent = "";

    // 1. Fetch PubMed senior authors strictly filtered by BOTH University AND Department [Affiliation]!
    const pubmedPromise = (async () => {
      try {
        const term = encodeURIComponent(`("${uObj.pubmed}"[Affiliation] AND ${dObj.affil}) AND ("2019"[Date - Publication] : "3000"[Date - Publication])`);
        const esR = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=35&sort=pub+date&term=${term}`);
        if (!esR.ok) return [];
        const esD = await esR.json();
        const ids = esD?.esearchresult?.idlist || [];
        if (!ids.length) return [];
        const sumR = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`);
        if (!sumR.ok) return [];
        const sumD = await sumR.json();
        const scores = new Map();
        ids.forEach((id) => {
          const authors = sumD?.result?.[id]?.authors || [];
          const lastIdx = authors.length - 1;
          authors.forEach((a, idx) => {
            const nm = String(a?.name || "").trim();
            if (!nm || nm.length < 4 || a.authtype === "CollectiveName") return;
            const cur = scores.get(nm) || { name: nm, count: 0, weight: 0 };
            cur.count += 1;
            cur.weight += idx === lastIdx ? 3 : (idx === lastIdx - 1 ? 2 : 1);
            scores.set(nm, cur);
          });
        });
        return [...scores.values()].sort((a, b) => (b.weight - a.weight) || (b.count - a.count)).slice(0, 18);
      } catch { return []; }
    })();

    const authors = await pubmedPromise;
    if (reqId !== supLoadSeq) return;
    supervisorCache.set(cacheKey, { authors });
    renderList(authors);
  }

  const STOP_WORDS = new Set([
    "the", "and", "for", "with", "from", "into", "that", "this", "these", "those", "have", "been",
    "were", "was", "are", "using", "used", "use", "among", "between", "within", "during", "after",
    "before", "over", "under", "about", "versus", "vs", "role", "value", "effect", "effects",
    "evaluation", "assessment", "study", "clinical", "patients", "patient", "cases", "control",
    "prospective", "retrospective", "cross", "sectional", "cohort", "randomized", "controlled",
    "trial", "analysis", "comparison", "comparative", "early", "late", "acute", "chronic",
    "diagnosis", "diagnostic", "prognosis", "prognostic", "outcome", "outcomes", "predictor",
    "predictors", "predicting", "prediction", "association", "associated", "correlation", "factor",
    "factors", "risk", "marker", "markers", "index", "ratio", "score", "scores", "level", "levels",
    "serum", "blood", "plasma", "hospital", "center", "centre", "egypt", "egyptian", "university",
    "faculty", "medicine", "department", "thesis", "adult", "adults", "children", "pediatric",
    "paediatric", "neonatal", "infants", "women", "men", "elderly", "intensive", "care", "unit",
  ]);

  function extractCoreKeywords(text) {
    const tokens = String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff\s-]/g, " ")
      .split(/[\s-]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3 && !/^\d+$/.test(w));
    const filtered = tokens.filter((w) => !STOP_WORDS.has(w));
    const base = filtered.length ? filtered : tokens;
    return [...new Set(base)];
  }

  async function runEgyptAndSupervisorScan() {
    const ar = isAr();
    const out = $("egyptScanResult");
    if (!out || !state.selectedPaper) return;
    out.classList.remove("hidden");
    out.textContent = ar ? "جاري البحث في PubMed عن أبحاث جامعتك ومشرفك..." : "Scanning PubMed for your university and supervisor...";

    const uId = $("fUniversity")?.value || "egypt";
    const uObj = (window.TopicCatalog.EGYPT_UNIVERSITIES || []).find((u) => u.id === uId) || { en: "All Egyptian Universities", ar: "كل الجامعات المصرية", pubmed: "Egypt" };
    const sup = getSelectedSupervisorName();
    const kws = extractCoreKeywords(state.selectedPaper.title).slice(0, 3);
    const kwClause = kws.map((k) => `"${k}"[Title/Abstract]`).join(" AND ");

    const lines = [];

    // 1. Live PubMed Egypt & University Affiliation Overlap Check
    try {
      const qEgy = encodeURIComponent(`(${kwClause}) AND ("${uObj.pubmed}"[Affiliation])`);
      const r1 = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=3&term=${qEgy}`);
      if (r1.ok) {
        const d1 = await r1.json();
        const cnt = Number(d1?.esearchresult?.count || 0);
        const ids = d1?.esearchresult?.idlist || [];
        lines.push(`<div style="margin-top:8px;"><strong>${ar ? "رادار النشر الدولي من جامعتك (PubMed):" : "Published PubMed Papers from University:"}</strong> ` +
          (cnt === 0
            ? (ar ? `🟢 صفر أبحاث منشورة من (${esc(uObj.ar)}).` : `🟢 0 PubMed papers from ${esc(uObj.en)}.`)
            : (ar ? `🟡 ${cnt} بحث منشور من (${esc(uObj.ar)}).` : `🟡 ${cnt} published PubMed papers from ${esc(uObj.en)}.`)) +
          (ids.length ? ` <span class="mono ltr">(${ids.map((id) => `<a href="https://pubmed.ncbi.nlm.nih.gov/${id}/" target="_blank" rel="noopener">PMID:${id}</a>`).join(", ")})</span>` : "") + `</div>`);
      }
    } catch { /* ignore */ }

    // 2. Live Supervisor Style DNA (PubMed)
    if (sup) {
      try {
        const pmSupR = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=10&sort=pub+date&term=${encodeURIComponent(`"${sup}"[Author] AND ("${uObj.pubmed}"[Affiliation] OR "Egypt"[Affiliation])`)}`).catch(() => null);
        if (pmSupR && pmSupR.ok) {
          const ds = await pmSupR.json();
          const sIds = ds?.esearchresult?.idlist || [];
          if (sIds.length) {
            const sumR = await pubmedFetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${sIds.join(",")}`);
            if (sumR.ok) {
              const sumD = await sumR.json();
              const titles = sIds.map((id) => sumD?.result?.[id]?.title || "").filter(Boolean);
              const freq = {};
              titles.forEach((t) => extractCoreKeywords(t).forEach((w) => { freq[w] = (freq[w] || 0) + 1; }));
              const topKw = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
              state.supervisorDna = { name: sup, univ: uObj.en, count: Number(ds.esearchresult.count || sIds.length), keywords: topKw, recentTitles: titles.slice(0, 3) };
              lines.push(`<div style="margin-top:6px;">🧬 <strong>${ar ? `بصمة المشرف (${esc(sup)}):` : `Supervisor DNA (${esc(sup)}):`}</strong> ${state.supervisorDna.count} ${ar ? "بحث" : "papers"} · <span class="mono ltr">${esc(topKw.join(" · "))}</span></div>`);
            }
          }
        }
      } catch { /* ignore */ }
    }

    out.innerHTML = lines.length
      ? lines.join("")
      : (ar ? "تعذّر الوصول إلى PubMed الآن. حاول مرة أخرى بعد قليل." : "PubMed could not be reached right now. Please try again shortly.");
  }

  // =========================================================================
  // 5. Interactive 6-Phase Study Methodology Map & Gantt Canvas
  // =========================================================================
  function buildMethodologyPhases(prop) {
    const ar = isAr();
    const totalM = Math.max(6, prop.dur + 3); // Recruitment/follow-up + IRB + Writing/Defense
    const p1 = [0, Math.max(1.2, totalM * 0.16)];
    const p2 = [p1[1] * 0.75, p1[1] + Math.max(0.8, totalM * 0.10)];
    const p3 = [p2[1] * 0.9, p2[1] + Math.max(2.5, prop.dur * 0.58)];
    const p4 = [p3[0] + 0.3, Math.min(totalM - 2.0, p3[1] + 0.6)];
    const p5 = [p3[1] - 0.5, Math.min(totalM - 1.5, p4[1] + Math.max(0.8, prop.dur * 0.14))];
    const p6 = [p5[1] - 0.4, totalM];

    state.phases = [
      {
        num: "01",
        start: p1[0], end: p1[1],
        titleAr: "البروتوكول وموافقة IRB",
        titleEn: "Protocol & IRB Approval",
        durTxt: ar ? `الشهر 1 – ${Math.ceil(p1[1])}` : `Mo 1–${Math.ceil(p1[1])}`,
        tasksAr: [
          "صياغة البروتوكول الكامل متوافقاً مع إرشادات " + prop.equator + " ومراجعة الأدبيات الحديثة.",
          "حساب حجم العينة رسمياً (Sample Size) وتحديد معايير الإدراج والاستبعاد (Inclusion / Exclusion) بدقة.",
          "التقديم لموافقة لجنة الأخلاقيات (IRB / REC) وتسجيل الدراسة (ClinicalTrials.gov / PACTR للـ RCT).",
        ],
        tasksEn: [
          `Draft full IRB-ready protocol aligned with ${prop.equator} and targeted literature review.`,
          "Perform formal Sample Size Justification and lock operational Inclusion/Exclusion definitions.",
          "Obtain Ethics Committee (IRB/REC) approval and trial registration if interventional.",
        ],
        analyticaTipAr: "دور Analytica Lab: نجهز لك البروتوكول الكامل، حساب العينة المرجعي، ونموذج جمع البيانات (CRF) جاهزاً لموافقة القسم.",
        analyticaTipEn: "Analytica Lab Support: Full protocol drafting, justified sample size calculation, and audit-ready CRF design.",
      },
      {
        num: "02",
        start: p2[0], end: p2[1],
        titleAr: "التجربة الاستطلاعية (Pilot)",
        titleEn: "Pilot & Setup",
        durTxt: ar ? `الشهر ${Math.max(1, Math.floor(p2[0])+1)} – ${Math.ceil(p2[1])}` : `Mo ${Math.max(1, Math.floor(p2[0])+1)}–${Math.ceil(p2[1])}`,
        tasksAr: [
          "اختبار شيت جمع البيانات (Excel / REDCap) على 5 إلى 10 مرضى للتأكد من وضوح كل متغير وتوحيد الوحدات.",
          "معايرة القياسات الإكلينيكية (مثل توحيد بروتوكول السونار أو الإيكو وتقليل التباين بين الفاحصين Inter-observer variability).",
          "إضافة قواعد Validation في شيت Excel لمنع أخطاء الإدخال الصامتة مبكراً.",
        ],
        tasksEn: [
          "Pilot-test your Excel / REDCap CRF on 5–10 patients to validate units and coding.",
          "Standardize bedside ultrasound/echo/lab measurement protocols to minimize inter-observer drift.",
          "Lock Excel dropdown validations and pseudonymized Subject IDs (zero PHI).",
        ],
        analyticaTipAr: "دور Analytica Lab: تصميم شيت إدخال إحصائي محصّن ضد أخطاء التكويد والـ Missing Data.",
        analyticaTipEn: "Analytica Lab Support: Pre-coded Excel/REDCap sheet engineered for seamless SPSS/R import.",
      },
      {
        num: "03",
        start: p3[0], end: p3[1],
        titleAr: "التجنيد والفحص (Recruitment)",
        titleEn: "Screening & Recruitment",
        durTxt: ar ? `الشهر ${Math.floor(p3[0])+1} – ${Math.ceil(p3[1])}` : `Mo ${Math.floor(p3[0])+1}–${Math.ceil(p3[1])}`,
        tasksAr: [
          "فحص كل الحالات المتتالية (Consecutive Sampling) وتسجيل أعداد المستبعدين وأسبابهم لرسم مخطط التدفق (CONSORT / STROBE Flow).",
          "الحصول على الموافقة المستنيرة (Informed Consent) وتوثيق البيانات الأساسية عند الدخول (Baseline Demographics & Comorbidities).",
          "مراجعة معدل التجنيد كل أسبوعين للتأكد من عدم وجود تأخير عن الجدول.",
        ],
        tasksEn: [
          "Enroll consecutive eligible patients and log every exclusion reason for your CONSORT/STROBE flow diagram.",
          "Collect written Informed Consent and standardized Baseline demographics/comorbidities.",
          "Audit bi-weekly enrollment pace to stay ahead of your thesis deadline.",
        ],
        analyticaTipAr: "نصيحة ذهبية: احتفظ بملف سجل الفحص (Screening Log) — المحكمون والمجلات يطلبونه دائماً!",
        analyticaTipEn: "Pro Tip: Maintain a Screening Log from Patient #1 — journals strictly require exclusion counts.",
      },
      {
        num: "04",
        start: p4[0], end: p4[1],
        titleAr: "القياسات والمتابعة (Measurements)",
        titleEn: "Index Test & Follow-Up",
        durTxt: ar ? `الشهر ${Math.floor(p4[0])+1} – ${Math.ceil(p4[1])}` : `Mo ${Math.floor(p4[0])+1}–${Math.ceil(p4[1])}`,
        tasksAr: [
          `تطبيق القياس الأساسي للدراسة (${prop.pico.I}) بنفس التوقيت المعياري لكل مريض مع حفظ صور/نتائج المصدر.`,
          "الالتزام بالتعمية (Blinding) قدر الإمكان بحيث لا يتأثر تقييم الـ Outcome بمعرفة نتيجة المؤشر.",
          "إدخال البيانات أسبوعياً (لا تؤجل التفريغ لآخر شهر!) لتفادي فقدان التحاليل والملفات.",
        ],
        tasksEn: [
          `Execute the standardized index measurement (${prop.pico.I}) and archive raw source printouts/scans.`,
          "Preserve outcome assessor blinding wherever clinically feasible to minimize bias.",
          "Enter data weekly rather than batch-transcribing at the end to prevent missing values.",
        ],
        analyticaTipAr: "نصيحة ذهبية: يمكنك فحص شيتك في منتصف الجمع عبر أداة Analytica-Audit للتأكد من سلامة البيانات مبكراً.",
        analyticaTipEn: "Pro Tip: Run a mid-study check using Analytica-Audit to catch unit/coding errors early.",
      },
      {
        num: "05",
        start: p5[0], end: p5[1],
        titleAr: "آخر متابعة وإغلاق الداتا (Last FU)",
        titleEn: "Last Follow-Up & Data Lock",
        durTxt: ar ? `الشهر ${Math.floor(p5[0])+1} – ${Math.ceil(p5[1])}` : `Mo ${Math.floor(p5[0])+1}–${Math.ceil(p5[1])}`,
        tasksAr: [
          `إتمام آخر زيارة متابعة (Last Patient Last Visit — LPLV) وتوثيق الـ Primary & Secondary Outcomes (${prop.pico.O}).`,
          "مراجعة حالات الانقطاع عن المتابعة (Loss to Follow-Up) وإجراء تدقيق عشوائي على 10% من التذاكر الأصلية (SDV).",
          "إغلاق قاعدة البيانات (Database Lock) وحفظ نسخة خام محمية + إزالة أي بيانات تعريفية شخصية (PHI).",
        ],
        tasksEn: [
          `Complete Last Patient Last Visit (LPLV) and adjudicate primary/secondary endpoints (${prop.pico.O}).`,
          "Document all Loss-to-Follow-Up cases and spot-check 10% of rows against source charts (SDV).",
          "Lock a read-only raw master copy and strip all PHI identifiers before statistical hand-off.",
        ],
        analyticaTipAr: "دور Analytica Lab: ننفذ لك Data Audit & Cleaning كامل مع سجل تنظيف موثّق قبل التحليل.",
        analyticaTipEn: "Analytica Lab Support: Complete Data Audit & Cleaning with reproducible Data_Cleaning_Log.md.",
      },
      {
        num: "06",
        start: p6[0], end: p6[1],
        titleAr: "التحليل والكتابة والمناقشة",
        titleEn: "Statistics, Writing & Defense",
        durTxt: ar ? `الشهر ${Math.floor(p6[0])+1} – ${Math.ceil(p6[1])}` : `Mo ${Math.floor(p6[0])+1}–${Math.ceil(p6[1])}`,
        tasksAr: [
          `تنفيذ التحليل الإحصائي الكامل بـ R / SPSS / JASP (${prop.statsText}).`,
          "تجهيز الجداول والرسوم البيانية عالية الدقة (ROC / Kaplan-Meier / Boxplots) وكتابة فصلي النتائج والمناقشة.",
          "تجهيز عرض المناقشة (Defense Slides) واستخراج ورقة بحثية للنشر الدولي من الرسالة.",
        ],
        tasksEn: [
          `Execute full biostatistical analysis in R / SPSS / JASP (${prop.statsText}).`,
          "Build publication-ready Tables & Figures and draft Results & Discussion chapters.",
          "Prepare thesis defense slides and extract an international journal manuscript.",
        ],
        analyticaTipAr: "دور Analytica Lab: التحليل الإحصائي الكامل مع Effect Sizes & 95% CI، ومراجعة المخطوطة، والرد على المحكمين.",
        analyticaTipEn: "Analytica Lab Support: End-to-end statistical analysis, manuscript review, and reply to reviewers.",
      },
    ];
    $("ganttTotalBadge").textContent = ar ? `إجمالي خطة الرسالة ≈ ${Math.ceil(totalM)} شهر` : `Total Thesis Plan ≈ ${Math.ceil(totalM)} months`;
  }

  function renderPhaseChain() {
    const ar = isAr();
    $("phaseChain").innerHTML = state.phases.map((ph, idx) => `
      <button type="button" class="chain-step ${idx === state.activePhase ? "active" : ""}" data-phase="${idx}">
        <div class="chain-dot">${ph.num}</div>
        <div class="chain-title">${esc(ar ? ph.titleAr : ph.titleEn)}</div>
        <div class="chain-dur">${esc(ph.durTxt)}</div>
      </button>`).join("");

    const cur = state.phases[state.activePhase] || state.phases[0];
    const fill = $("chainRailFill");
    if (fill && state.phases.length > 1) {
      fill.style.width = `${(state.activePhase / (state.phases.length - 1)) * 100}%`;
    }
    const tasks = ar ? cur.tasksAr : cur.tasksEn;
    $("phaseDetail").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <h3><span class="mono" style="color:var(--accent);margin-inline-end:8px;">${cur.num}</span>${esc(ar ? cur.titleAr : cur.titleEn)}</h3>
        <span class="pill-tag">${esc(cur.durTxt)}</span>
      </div>
      <ul style="margin:12px 0 14px;padding-inline-start:20px;font-size:14.5px;color:var(--ink);display:grid;gap:6px;">
        ${tasks.map((t) => `<li>${esc(t)}</li>`).join("")}
      </ul>
      <div style="padding:10px 14px;border-radius:8px;background:var(--tint);font-size:13.5px;color:var(--navy);">
        <strong>★</strong> ${esc(ar ? cur.analyticaTipAr : cur.analyticaTipEn)}
      </div>`;
  }

  function drawGanttCanvas() {
    const canvas = $("ganttCanvas");
    if (!canvas || !state.phases.length) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(340, Math.floor(rect.width || 720));
    const h = 270;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const ar = isAr();
    const navy = cssVar("--navy"), blue = cssVar("--blue"), accent = cssVar("--accent"), soft = cssVar("--soft"), rule = cssVar("--rule"), ink = cssVar("--ink");
    const totalM = Math.ceil(state.phases[state.phases.length - 1].end);
    const pad = { l: 175, r: 22, t: 30, b: 26 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const rowH = ph / state.phases.length;

    // Month vertical gridlines
    ctx.font = "11px IBM Plex Mono, monospace";
    ctx.textAlign = "center";
    const stepM = totalM > 14 ? 2 : 1;
    for (let m = 0; m <= totalM; m += stepM) {
      const x = pad.l + (m / totalM) * pw;
      ctx.strokeStyle = rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, h - pad.b); ctx.stroke();
      ctx.fillStyle = soft;
      ctx.fillText(`M${m}`, x, pad.t - 10);
    }

    // Bars
    const colors = [navy, blue, accent, blue, navy, "#1b6e44"];
    state.phases.forEach((p, idx) => {
      const y = pad.t + idx * rowH;
      const x1 = pad.l + (p.start / totalM) * pw;
      const x2 = pad.l + (p.end / totalM) * pw;
      const bw = Math.max(18, x2 - x1);
      const bh = Math.min(24, rowH * 0.56);
      const by = y + (rowH - bh) / 2;

      // Label on left
      ctx.fillStyle = idx === state.activePhase ? accent : ink;
      ctx.font = `${idx === state.activePhase ? "600" : "400"} 12px ${ar ? "IBM Plex Sans Arabic" : "IBM Plex Sans"}, sans-serif`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const lbl = `${p.num} · ${(ar ? p.titleAr : p.titleEn).slice(0, 22)}`;
      ctx.fillText(lbl, pad.l - 12, y + rowH / 2);

      // Bar
      ctx.fillStyle = idx === state.activePhase ? accent : colors[idx % colors.length];
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x1, by, bw, bh, 6);
      else ctx.rect(x1, by, bw, bh);
      ctx.fill();
    });
  }

  // =========================================================================
  // 6. Branded Brief Copy & Pre-Filled Analytica Lab WhatsApp CTA
  // =========================================================================
  function buildPlainBrief(prop, feas) {
    const p = state.selectedPaper;
    return [
      "=== Analytica Topic Studio — Thesis Proposal Brief ===",
      `Degree: ${$("fDegree").value.toUpperCase()} | Specialty: ${$("fSpecialty").options[$("fSpecialty").selectedIndex].text}`,
      `Duration: ${prop.dur} months | Feasibility Score: ${feas.score}% | EQUATOR: ${prop.equator}`,
      `Anchor Study (PubMed): ${p.title} (PMID: ${p.pmid})`,
      `Selected Variations: ${prop.vars.map((v) => v.en).join(", ") || "Standard local cohort"}`,
      `Proposed Title: ${prop.title1}`,
      `Arabic Title: ${prop.titleAr}`,
      `PICO: P=${prop.pico.P} | I=${prop.pico.I} | C=${prop.pico.C} | O=${prop.pico.O}`,
      `Hospital Capabilities: ${[...state.selectedCaps].join(", ")}`,
      "Request: Protocol drafting, formal Sample Size calculation & CRF/Statistics plan with Analytica Lab.",
    ].join("\n");
  }

  function updateAnalyticaCtaLinks(prop, feas) {
    const briefTxt = buildPlainBrief(prop, feas);
    if (ANALYTICA_WHATSAPP_NUMBER) {
      const url = `https://wa.me/${ANALYTICA_WHATSAPP_NUMBER}?text=${encodeURIComponent(briefTxt)}`;
      $("waCtaBtn").href = url;
      $("fabWa").href = url;
      $("fabWa").target = "_blank";
    } else {
      $("waCtaBtn").href = "https://analytica-lab.github.io/#contact";
      $("fabWa").href = "#analytica-cta";
    }
    $("copyBriefBtn").onclick = () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(briefTxt);
        const fb = $("copyFeedback");
        fb.textContent = isAr()
          ? "✓ تم نسخ ملخص الفكرة بالكامل — الصقه مباشرة في رسالة التواصل مع Analytica Lab!"
          : "✓ Full structured topic brief copied — paste directly when contacting Analytica Lab!";
        fb.classList.remove("hidden");
      }
    };
  }

  // =========================================================================
  // 7B. Frameless 3D Idea-Globe Animation (420 Fibonacci-Sphere Research Dots)
  // Every dot represents a published medical study / thesis idea orbiting in 3D
  // =========================================================================
  let globeSpinBoost = 0;

  function initHeroDotAnimation() {
    const canvas = $("heroCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const N = 420;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const points = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const isSpark = i % 29 === 0; // Highlighted "novel variation / thesis idea" nodes
      const isSecondary = i % 3 === 0;
      return {
        x: Math.cos(theta) * radiusAtY,
        y,
        z: Math.sin(theta) * radiusAtY,
        r: isSpark ? 3.0 : (isSecondary ? 1.85 : 1.35),
        kind: isSpark ? "accent" : (isSecondary ? "blue" : "navy"),
        phase: (i * 0.43) % (Math.PI * 2),
      };
    });

    // Precompute a small set of subtle front-hemisphere constellation pairs between spark nodes & neighbors
    const links = [];
    for (let i = 0; i < N; i++) {
      if (points[i].kind !== "accent") continue;
      for (let j = i + 1; j < N; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const dz = points[i].z - points[j].z;
        if (dx * dx + dy * dy + dz * dz < 0.20) {
          links.push([i, j]);
          if (links.length >= 42) break;
        }
      }
    }

    let w = 320, h = 280;
    let rotY = 0.4, rotX = 0.22;
    let targetTiltX = 0.22;
    let dragging = false, lastX = 0, lastY = 0;
    const hover = { x: -999, y: -999, active: false };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      w = Math.max(240, Math.floor(rect.width || 320));
      h = 280;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    canvas.addEventListener("mousedown", (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
    window.addEventListener("mouseup", () => { dragging = false; });
    window.addEventListener("mousemove", (e) => {
      if (dragging) {
        rotY += (e.clientX - lastX) * 0.008;
        rotX = Math.max(-1.1, Math.min(1.1, rotX + (e.clientY - lastY) * 0.008));
        targetTiltX = rotX;
        lastX = e.clientX; lastY = e.clientY;
      }
    });
    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      hover.x = e.clientX - rect.left;
      hover.y = e.clientY - rect.top;
      hover.active = true;
      if (!dragging) targetTiltX = 0.22 + ((hover.y / h) - 0.5) * 0.45;
    });
    canvas.addEventListener("mouseleave", () => { hover.active = false; targetTiltX = 0.22; });

    let t = 0;
    function tick() {
      t += 0.03;
      if (!reduced && !dragging) {
        rotY += 0.0038 + globeSpinBoost;
        globeSpinBoost *= 0.94;
        rotX += (targetTiltX - rotX) * 0.04;
      }

      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      const R = Math.min(w, h) * 0.43;
      const fov = 3.2;

      const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX), sinX = Math.sin(rotX);

      const navy = cssVar("--navy"), blue = cssVar("--blue"), accent = cssVar("--accent");

      // Project all 3D points
      const proj = new Array(N);
      for (let i = 0; i < N; i++) {
        const p = points[i];
        // Rotate Y then X
        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;

        const scale = fov / (fov - z2);
        const sx = cx + x1 * R * scale;
        const sy = cy + y2 * R * scale;
        proj[i] = { sx, sy, z: z2, scale, p };
      }

      // Faint constellation links on front hemisphere connecting idea clusters
      ctx.lineWidth = 0.8;
      for (const [a, b] of links) {
        const pa = proj[a], pb = proj[b];
        if (pa.z > 0.05 && pb.z > 0.05) {
          const alpha = Math.min(pa.z, pb.z) * 0.24;
          ctx.strokeStyle = blue;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
        }
      }

      // Draw back-to-front for crisp 3D depth + track closest hovered idea node for tooltip!
      const sorted = [...proj].sort((a, b) => a.z - b.z);
      let nearestHover = null;
      let bestHoverDist = 22;

      for (let idx = 0; idx < sorted.length; idx++) {
        const item = sorted[idx];
        const depth = (item.z + 1) * 0.5;
        const isAccent = item.p.kind === "accent";
        const pulse = isAccent ? 1 + 0.22 * Math.sin(t * 2 + item.p.phase) : 1;
        let rad = item.p.r * item.scale * (0.62 + 0.52 * depth) * pulse;
        let alpha = isAccent ? (0.28 + 0.72 * depth) : (0.14 + 0.76 * depth);

        if (hover.active && item.z > 0.05) {
          const dist = Math.hypot(item.sx - hover.x, item.sy - hover.y);
          if (dist < 42) {
            rad *= 1 + (42 - dist) * 0.016;
            alpha = Math.min(1, alpha + 0.25);
          }
          // Prefer terracotta spark dots slightly, or any close front dot
          const effDist = isAccent ? dist * 0.65 : dist;
          if (effDist < bestHoverDist) {
            bestHoverDist = effDist;
            nearestHover = item;
          }
        }

        ctx.fillStyle = isAccent ? accent : (item.p.kind === "blue" ? blue : navy);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, rad, 0, Math.PI * 2);
        ctx.fill();

        if (isAccent && item.z > 0.35) {
          ctx.globalAlpha = alpha * 0.22;
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, rad * 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Render floating idea title tooltip when hovering a dot on the 3D Globe!
      const tip = $("globeTooltip");
      if (tip) {
        if (nearestHover && hover.active && !dragging) {
          const ideaIndex = Math.round((nearestHover.p.phase * 100)) % Math.max(1, state.papers.length || 8);
          const fallbackIdeas = [
            { tag: "ICU · Biomarker", title: "NLR & Lactate/Albumin Ratio in Early Sepsis" },
            { tag: "POCUS · Weaning", title: "Diaphragmatic Thickening Fraction + RSBI" },
            { tag: "Cardiology · Echo", title: "TAPSE/PASP & RV Strain in Heart Failure" },
            { tag: "Pulmonology · US", title: "12-Zone Lung Ultrasound Score vs CURB-65" },
            { tag: "Internal Med · Labs", title: "TyG Index in Diabetic Microvascular Disease" },
            { tag: "Pediatrics · NICU", title: "NLR & CRP/Albumin Ratio in Neonatal Sepsis" },
            { tag: "Nephrology · Doppler", title: "Renal Resistive Index for Early AKI Prediction" },
            { tag: "Hepatology · Score", title: "ALBI Grade vs MELD-Na in Liver Cirrhosis" },
          ];
          const paperHit = state.papers && state.papers.length ? state.papers[ideaIndex % state.papers.length] : null;
          const tagTxt = paperHit ? (paperHit.pmid ? `PUBMED · PMID ${paperHit.pmid}` : "THESIS IDEA") : fallbackIdeas[ideaIndex % fallbackIdeas.length].tag;
          const titleTxt = paperHit ? paperHit.title : fallbackIdeas[ideaIndex % fallbackIdeas.length].title;

          tip.innerHTML = `<span class="gt-tag ltr">${esc(tagTxt)}</span><span class="ltr">${esc(titleTxt.slice(0, 78))}${titleTxt.length > 78 ? "…" : ""}</span>`;
          const left = Math.min(Math.max(8, nearestHover.sx - 90), Math.max(8, w - 230));
          const top = nearestHover.sy > 95 ? nearestHover.sy - 68 : nearestHover.sy + 18;
          tip.style.left = `${left}px`;
          tip.style.top = `${top}px`;
          tip.classList.remove("hidden");
        } else {
          tip.classList.add("hidden");
        }
      }

      ctx.globalAlpha = 1;
      if (!reduced) requestAnimationFrame(tick);
    }
    tick();
  }

  // =========================================================================
  // 7. Wire Up Events & Initial Load
  // =========================================================================
  document.addEventListener("DOMContentLoaded", () => {
    initThemeAndLang();
    renderSelectors();
    initHeroDotAnimation();

    // Automatically fetch real verified live PubMed studies AND department supervisors on initial load!
    const shared = readShareHash();
    if (shared) restoreFromShare(shared);
    else searchPublishedStudies(false);
    loadDepartmentSupervisors();
    if ($("exportRisBtn")) $("exportRisBtn").addEventListener("click", exportRis);
    if ($("shareLinkBtn")) $("shareLinkBtn").addEventListener("click", copyShareLink);

    if ($("sidebarToggleBtn") && $("workspaceLayout")) {
      $("sidebarToggleBtn").addEventListener("click", () => {
        const collapsed = $("workspaceLayout").classList.toggle("sidebar-collapsed");
        $("sidebarToggleBtn").setAttribute("aria-expanded", String(!collapsed));
        if ($("sbToggleLabelAr")) $("sbToggleLabelAr").textContent = collapsed ? "◨ إظهار القائمة الجانبية للفلاتر" : "◧ طيّ القائمة الجانبية للفلاتر";
        if ($("sbToggleLabelEn")) $("sbToggleLabelEn").textContent = collapsed ? "◨ Show Filter Sidebar" : "◧ Hide Filter Sidebar";
        if (state.selectedPaper) setTimeout(drawGanttCanvas, 60);
      });
    }

    let debounceTimer = null;
    const refreshLiveMatches = () => {
      if (state.selectedPaper) renderStudioAndTimeline();
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => searchPublishedStudies(false), 380);
    };

    if ($("resetFiltersBtn")) {
      $("resetFiltersBtn").addEventListener("click", () => {
        $("fKeyword").value = "";
        $("fSpecialty").value = "icu";
        $("fDegree").value = "msc";
        $("fNovelty").value = "semi_novel";
        $("fDuration").value = "9";
        $("fPopulation").value = "any";
        $("fDesign").value = "any";
        $("fBudget").value = "zero";
        state.selectedCaps = new Set(["cbc_routine", "adv_chem", "vent", "pocus"]);
        state.selectedMods = new Set(["biomarker", "diag_roc"]);
        renderSelectors();
        searchPublishedStudies(false);
        if (state.selectedPaper) renderStudioAndTimeline();
      });
    }

    $("capChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cap]");
      if (!btn) return;
      const id = btn.dataset.cap;
      if (state.selectedCaps.has(id)) state.selectedCaps.delete(id);
      else state.selectedCaps.add(id);
      btn.classList.toggle("active", state.selectedCaps.has(id));
      if ($("capCountBadge")) $("capCountBadge").textContent = `${state.selectedCaps.size}`;
      refreshLiveMatches();
    });

    $("modChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mod]");
      if (!btn) return;
      const id = btn.dataset.mod;
      if (state.selectedMods.has(id)) state.selectedMods.delete(id);
      else state.selectedMods.add(id);
      btn.classList.toggle("active", state.selectedMods.has(id));
      if ($("modCountBadge")) $("modCountBadge").textContent = `${state.selectedMods.size}`;
      refreshLiveMatches();
    });

    ["fSpecialty", "fDegree", "fNovelty", "fDuration", "fPopulation", "fDesign", "fBudget"].forEach((id) => {
      $(id).addEventListener("change", refreshLiveMatches);
    });
    if ($("fSpecialty")) {
      $("fSpecialty").addEventListener("change", () => {
        const sp = $("fSpecialty").value;
        if ($("fDepartment") && [...$("fDepartment").options].some((o) => o.value === sp)) {
          $("fDepartment").value = sp;
        }
        loadDepartmentSupervisors();
      });
    }
    if ($("fUniversity")) {
      $("fUniversity").addEventListener("change", () => {
        loadDepartmentSupervisors();
        if (state.selectedPaper) runEgyptAndSupervisorScan();
      });
    }
    if ($("fDepartment")) {
      $("fDepartment").addEventListener("change", loadDepartmentSupervisors);
    }
    if ($("fSupervisorSelect")) {
      $("fSupervisorSelect").addEventListener("change", () => {
        const isCustom = $("fSupervisorSelect").value === "__custom__";
        if ($("fSupervisor")) {
          $("fSupervisor").classList.toggle("hidden", !isCustom);
          if (isCustom) $("fSupervisor").focus();
        }
        if (state.selectedPaper && getSelectedSupervisorName()) runEgyptAndSupervisorScan();
      });
    }

    $("fKeyword").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); searchPublishedStudies(false); }
    });

    if ($("quickFiveBtn")) $("quickFiveBtn").addEventListener("click", suggestFiveTopics);
    if ($("quickTopics")) $("quickTopics").addEventListener("click", (e) => {
      const b = e.target.closest("[data-open-topic]");
      if (b) openQuickTopic(Number(b.dataset.openTopic));
    });

    $("searchBtn").addEventListener("click", () => {
      searchPublishedStudies(false);
      $("pubmed").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("quickDemoBtn").addEventListener("click", () => {
      $("fSpecialty").value = "icu";
      $("fDegree").value = "msc";
      $("fNovelty").value = "semi_novel";
      $("fDuration").value = "9";
      $("fBudget").value = "zero";
      $("fKeyword").value = "neutrophil-lymphocyte ratio sepsis";
      state.selectedCaps = new Set(["cbc_routine", "adv_chem", "vent", "pocus"]);
      state.selectedMods = new Set(["biomarker", "diag_roc"]);
      state.selectedVars = new Set(["diff_pop", "diff_outcome", "serial_time"]);
      renderSelectors();
      searchPublishedStudies(true, '"neutrophil-lymphocyte ratio"[Title] AND "sepsis"[Title] AND ("intensive care"[Title/Abstract] OR "ICU"[Title/Abstract])');
    });

    $("papersGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick]");
      if (!btn) return;
      const p = state.papers[Number(btn.dataset.pick)];
      if (p) selectAnchorPaper(p);
    });

    $("varGrid").addEventListener("click", (e) => {
      const card = e.target.closest("[data-var]");
      if (!card) return;
      const id = card.dataset.var;
      if (state.selectedVars.has(id)) state.selectedVars.delete(id);
      else state.selectedVars.add(id);
      renderStudioAndTimeline();
    });

    if ($("varSubOptionsBox")) {
      $("varSubOptionsBox").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sub-var]");
        if (!btn) return;
        state.selectedSubOpts[btn.dataset.subVar] = btn.dataset.subId;
        renderStudioAndTimeline();
      });
    }

    if ($("luckyVarBtn")) {
      $("luckyVarBtn").addEventListener("click", () => {
        if (!state.selectedPaper) return;
        const pool = window.TopicCatalog.getVariationPool($("fSpecialty").value, $("fPopulation").value, state.selectedPaper.title);
        const allIds = window.TopicCatalog.VARIATIONS.map((v) => v.id);
        // Shuffle and pick 2 clinically compatible variations + random specialty-safe sub-options!
        const shuffled = [...allIds].sort(() => Math.random() - 0.5);
        const picked = shuffled.slice(0, 2);
        state.selectedVars = new Set(picked);
        state.selectedSubOpts = {};
        picked.forEach((vid) => {
          const opts = pool[vid] || [];
          if (opts.length) state.selectedSubOpts[vid] = opts[Math.floor(Math.random() * opts.length)].id;
        });
        globeSpinBoost = 0.04;
        renderStudioAndTimeline();
      });
    }

    $("customVarInput").addEventListener("input", () => {
      if (state.selectedPaper) renderStudioAndTimeline();
    });

    $("phaseChain").addEventListener("click", (e) => {
      const step = e.target.closest("[data-phase]");
      if (!step) return;
      state.activePhase = Number(step.dataset.phase);
      renderPhaseChain();
      drawGanttCanvas();
    });

    if ($("runEgyptScanBtn")) $("runEgyptScanBtn").addEventListener("click", runEgyptAndSupervisorScan);
    if ($("analyzeSupBtn")) {
      $("analyzeSupBtn").addEventListener("click", () => {
        if (state.selectedPaper) {
          $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
          runEgyptAndSupervisorScan();
        } else {
          const sup = getSelectedSupervisorName();
          const uId = $("fUniversity")?.value || "egypt";
          const uObj = (window.TopicCatalog.EGYPT_UNIVERSITIES || []).find((u) => u.id === uId);
          const customQ = sup
            ? `"${sup}"[Author] AND ("${uObj?.pubmed || "Egypt"}"[Affiliation] OR "Egypt"[Affiliation])`
            : `(${buildPubmedQuery()}) AND ("${uObj?.pubmed || "Egypt"}"[Affiliation])`;
          searchPublishedStudies(false, customQ);
        }
      });
    }
    $("printBriefBtn").addEventListener("click", () => window.print());
    window.addEventListener("resize", () => { if (state.selectedPaper) drawGanttCanvas(); });
  });
})();
