/**
 * Analytica-Audit Web — Client-Side Calibrated ML Fabrication Risk Scorer
 * Runs a lightweight explainable logistic/feature-contribution model directly in-browser.
 * Ships with default forensic priors AND supports loading custom `forensic_model.json`
 * trained offline on verified medical datasets.
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */

(function (global) {
  "use strict";

  const FEATURE_META = {
    very_hidden_sheets:     { ar: "شيت مخفي بعمق (VeryHidden)", en: "VeryHidden XML worksheet" },
    gen_keywords_hit:       { ar: "كلمات أدوات التوليد / Synthetic داخل XML", en: "Generator/synthetic keywords in XML" },
    code_lib_meta:          { ar: "بصمة مكتبة برمجية", en: "Code library XML signature" },
    created_eq_modified:    { ar: "تطابق تاريخ الإنشاء والتعديل", en: "Created == Modified timestamp" },
    ieee754_present:        { ar: "آثار IEEE 754 العشرية", en: "IEEE 754 float artifacts" },
    high_prec_ratio:        { ar: "دقة عشرية خام ≥9 خانات", en: "Raw ≥9-decimal precision ratio" },
    exact_dup_rate:         { ar: "نسبة الصفوف المكررة تماماً", en: "Exact duplicate row rate" },
    near_dup_flag:          { ar: "صفوف شبه متطابقة (Near-Duplicates)", en: "Near-duplicate perturbed rows" },
    bio_decoupling_count:   { ar: "تفكك العلاقات الفسيولوجية", en: "Broken biological correlations" },
    clinical_red_count:     { ar: "مخالفات فسيولوجية/إكلينيكية حادة", en: "Clinical & physiology RED violations" },
    negative_smearing_flag: { ar: "قيم سالبة مستحيلة (CTGAN Smearing)", en: "Impossible negative values (CTGAN)" },
    zero_missing_large_n:   { ar: "صفر مفقودات في عينة كبيرة", en: "0% missingness in N≥100 cohort" },
    skew_normal_count:      { ar: "تحاليل Skewed تبدو Normal", en: "Naturally skewed labs appearing Normal" },
    clip_col_ratio:         { ar: "قصّ حاد للحواف (np.clip)", en: "Hard boundary clipping ratio" },
    round_param_ratio:      { ar: "بارامترات Mean±SD مدوّرة", en: "Round generative parameters" },
    terminal_digit_sig:     { ar: "انحياز آخر خانة عشرية (p<0.001)", en: "Terminal digit bias (p<0.001)" },
    runs_sig_ratio:         { ar: "تسلسل غير عشوائي (Runs Test)", en: "Non-random Runs sequence ratio" },
    carlisle_red_flag:      { ar: "مؤشر Carlisle لـ Baseline P-values", en: "Carlisle baseline P-value signal" },
    complete_sep_flag:      { ar: "فصل تام بلا تداخل بين المجموعتين", en: "Complete 100% group separation" },
    partial_sort_flag:      { ar: "اشتباه فرز جزئي لعمود واحد", en: "Suspected partial column sort" },
  };

  // Default domain-calibrated baseline weights (upgraded automatically when custom forensic_model.json is loaded)
  const DEFAULT_MODEL = {
    model_name: "Analytica-Audit Baseline Calibrated Scorer (v1.1)",
    trained_on_real: 0,
    trained_on_synthetic: 0,
    intercept: -2.95,
    features: Object.keys(FEATURE_META),
    means: Object.fromEntries(Object.keys(FEATURE_META).map((k) => [k, 0])),
    stds: Object.fromEntries(Object.keys(FEATURE_META).map((k) => [k, 1])),
    weights: {
      very_hidden_sheets: 2.2,
      gen_keywords_hit: 2.6,
      code_lib_meta: 0.35,
      created_eq_modified: 0.25,
      ieee754_present: 0.20,
      high_prec_ratio: 1.4,
      exact_dup_rate: 3.5,
      near_dup_flag: 2.4,
      bio_decoupling_count: 2.1,
      clinical_red_count: 1.35,
      negative_smearing_flag: 2.0,
      zero_missing_large_n: 0.55,
      skew_normal_count: 1.15,
      clip_col_ratio: 1.6,
      round_param_ratio: 1.1,
      terminal_digit_sig: 0.75,
      runs_sig_ratio: 0.70,
      carlisle_red_flag: 2.3,
      complete_sep_flag: 2.1,
      partial_sort_flag: 1.8,
    },
  };

  let activeModel = DEFAULT_MODEL;

  function extractFeatureVector(report) {
    const f = report.findings || [];
    const xm = report.xmlMeta || {};
    const nNum = Math.max(1, (report.summaryStats || []).length);
    const hasTitle = (re) => f.some((x) => re.test(x.title || ""));
    const countCat = (re) => f.filter((x) => re.test(x.category || "") || re.test(x.title || "")).length;

    return {
      very_hidden_sheets: (xm.sheets || []).filter((s) => s.state === "veryHidden").length > 0 ? 1 : 0,
      gen_keywords_hit: hasTitle(/Suspicious generator\/synthetic keywords/i) ? 1 : 0,
      code_lib_meta: hasTitle(/Programmatic Excel library signature/i) ? 1 : 0,
      created_eq_modified: (xm.core?.created && xm.core?.created === xm.core?.modified) ? 1 : 0,
      ieee754_present: (xm.ieee754Artifacts || []).length > 0 ? 1 : 0,
      high_prec_ratio: Math.min(1, (xm.rawHighPrecCount || 0) / Math.max(20, report.nRows * nNum * 0.2)),
      exact_dup_rate: hasTitle(/Exact duplicate/i) ? 0.5 : 0,
      near_dup_flag: hasTitle(/near-duplicate/i) ? 1 : 0,
      bio_decoupling_count: f.filter((x) => /Biological Decoupling/i.test(x.category)).length,
      clinical_red_count: Math.min(4, f.filter((x) => x.domain === "clinical" && x.severity === "RED").length),
      negative_smearing_flag: hasTitle(/Impossible negative values/i) ? 1 : 0,
      zero_missing_large_n: hasTitle(/Zero missing values/i) ? 1 : 0,
      skew_normal_count: hasTitle(/appear suspiciously Normal/i) ? 1 : 0,
      clip_col_ratio: Math.min(1, (report.summaryStats || []).filter((s) => s.clipped).length / nNum),
      round_param_ratio: hasTitle(/Suspiciously round Mean/i) ? 1 : 0,
      terminal_digit_sig: hasTitle(/Non-uniform terminal digit/i) ? 1 : 0,
      runs_sig_ratio: hasTitle(/Non-random row sequence/i) ? 1 : 0,
      carlisle_red_flag: countCat(/Carlisle/i) > 0 ? 1 : 0,
      complete_sep_flag: hasTitle(/Complete non-overlapping separation/i) ? 1 : 0,
      partial_sort_flag: hasTitle(/Partial Column Sort/i) ? 1 : 0,
    };
  }

  function scoreReport(report) {
    const vec = extractFeatureVector(report);
    const m = activeModel;
    let z = m.intercept || 0;
    const contributions = [];

    for (const k of m.features) {
      const val = vec[k] ?? 0;
      const mu = m.means?.[k] ?? 0;
      const sd = m.stds?.[k] || 1;
      const w = m.weights?.[k] ?? 0;
      const contrib = ((val - mu) / sd) * w;
      z += contrib;
      if (contrib > 0.15 && val > 0) {
        contributions.push({
          feature: k,
          labelAr: FEATURE_META[k]?.ar || k,
          labelEn: FEATURE_META[k]?.en || k,
          contribution: Number(contrib.toFixed(2)),
        });
      }
    }

    const prob = 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));
    contributions.sort((a, b) => b.contribution - a.contribution);

    return {
      probabilityPct: Number((prob * 100).toFixed(1)),
      riskTier: prob >= 0.65 ? "HIGH" : prob >= 0.30 ? "MODERATE" : "LOW",
      modelName: m.model_name,
      trainedCounts: { real: m.trained_on_real || 0, synthetic: m.trained_on_synthetic || 0 },
      topDrivers: contributions.slice(0, 5),
      features: vec,
    };
  }

  function loadCustomModel(jsonObj) {
    if (!jsonObj || typeof jsonObj.intercept !== "number" || !jsonObj.weights || !Array.isArray(jsonObj.features)) {
      throw new Error("Invalid forensic_model.json schema.");
    }
    activeModel = jsonObj;
    return activeModel.model_name || "Custom Trained Model";
  }

  function getActiveModelInfo() {
    return {
      name: activeModel.model_name,
      real: activeModel.trained_on_real || 0,
      synthetic: activeModel.trained_on_synthetic || 0,
      isCustom: activeModel !== DEFAULT_MODEL,
    };
  }

  global.AnalyticaMLScorer = {
    scoreReport,
    loadCustomModel,
    getActiveModelInfo,
    extractFeatureVector,
  };
})(window);
