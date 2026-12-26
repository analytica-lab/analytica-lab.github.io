/**
 * Analytica Topic Studio — Domain Catalog, Hospital Capabilities, Modalities,
 * Curated Real-Concept Medical Seed Bank, and Variation Rules.
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */

(function (global) {
  "use strict";

  const SPECIALTIES = [
    { id: "icu", ar: "العناية المركزة والطوارئ (ICU / ER)", en: "ICU & Critical Care", mesh: "intensive care OR sepsis OR critically ill" },
    { id: "cardio", ar: "القلب والأوعية الدموية (Cardiology)", en: "Cardiology", mesh: "cardiology OR myocardial infarction OR heart failure" },
    { id: "internal", ar: "الباطنة العامة والغدد (Internal Medicine)", en: "Internal Medicine & Endocrinology", mesh: "internal medicine OR diabetes mellitus OR metabolic" },
    { id: "chest", ar: "الصدر والأمراض التنفسية (Pulmonology)", en: "Pulmonology & Chest", mesh: "pneumonia OR COPD OR pulmonary OR mechanical ventilation" },
    { id: "peds", ar: "الأطفال وحديثي الولادة (Pediatrics / NICU)", en: "Pediatrics & NICU", mesh: "pediatric OR neonate OR NICU" },
    { id: "obgyn", ar: "النساء والتوليد (OB/GYN)", en: "Obstetrics & Gynecology", mesh: "preeclampsia OR pregnancy OR cesarean OR gynecology" },
    { id: "surgery", ar: "الجراحة العامة والمناظير (General Surgery)", en: "General Surgery", mesh: "appendicitis OR cholecystectomy OR postoperative OR surgical" },
    { id: "anesthesia", ar: "التخدير وعلاج الألم (Anesthesia)", en: "Anesthesia & Pain", mesh: "anesthesia OR nerve block OR analgesia OR intubation" },
    { id: "neuro", ar: "المخ والأعصاب (Neurology)", en: "Neurology & Stroke", mesh: "ischemic stroke OR epilepsy OR neurology" },
    { id: "nephro", ar: "أمراض الكلى والغسيل (Nephrology)", en: "Nephrology & Dialysis", mesh: "acute kidney injury OR hemodialysis OR chronic kidney disease" },
    { id: "hepato", ar: "الكبد والجهاز الهضمي (Hepatology / GI)", en: "Hepatology & Gastroenterology", mesh: "liver cirrhosis OR pancreatitis OR inflammatory bowel disease" },
    { id: "onco", ar: "الأورام الإكلينيكية (Oncology)", en: "Clinical Oncology", mesh: "cancer OR carcinoma OR chemotherapy prognosis" },
    { id: "ortho", ar: "جراحة العظام (Orthopedics)", en: "Orthopedics", mesh: "fracture OR arthroplasty OR orthopedic" },
    { id: "ophth", ar: "طب وجراحة العيون (Ophthalmology)", en: "Ophthalmology", mesh: "diabetic retinopathy OR glaucoma OR cataract OCT" },
    { id: "psych", ar: "الطب النفسي وطب الأسرة (Psychiatry / Family)", en: "Psychiatry & Family Medicine", mesh: "depression OR anxiety OR burnout OR quality of life" },
    { id: "derm", ar: "الأمراض الجلدية (Dermatology)", en: "Dermatology", mesh: "psoriasis OR atopic dermatitis OR alopecia" },
  ];

  const CAPABILITIES = [
    { id: "cbc_routine", group: "lab", ar: "تحاليل روتينية (CBC / كبد / كلى) — مجاناً", en: "Routine Labs (CBC / LFT / RFT) — Zero Cost" },
    { id: "adv_chem", group: "lab", ar: "CRP / Ferritin / D-dimer / Lactate", en: "CRP / Ferritin / D-dimer / Lactate" },
    { id: "abg", group: "lab", ar: "جهاز غازات دم (ABG)", en: "ABG Analyzer" },
    { id: "elisa", group: "lab", ar: "كيتات ELISA / Biomarkers بحثية", en: "Research ELISA / Biomarker Kits" },
    { id: "pocus", group: "img", ar: "سونار بجانب السرير (POCUS / Lung / Diaphragm US)", en: "Bedside Ultrasound (POCUS)" },
    { id: "echo", group: "img", ar: "إيكو قلب (TTE / Tissue Doppler / Strain)", en: "Echocardiography (TTE / Strain)" },
    { id: "doppler", group: "img", ar: "دوبلر أوعية دموية (Vascular Doppler)", en: "Vascular / Renal Doppler" },
    { id: "ct_mri", group: "img", ar: "أشعة مقطعية / رنين (CT / MRI)", en: "CT / MRI Imaging" },
    { id: "endoscopy", group: "img", ar: "مناظير جهاز هضمي أو شعب (Endoscopy)", en: "GI / Bronchoscopy" },
    { id: "vent", group: "unit", ar: "عناية مركزة وأجهزة تنفس صناعي (ICU / MV)", en: "ICU & Mechanical Ventilation" },
    { id: "nicu", group: "unit", ar: "حضّانات / عناية أطفال (NICU / PICU)", en: "NICU / PICU" },
    { id: "or_anesthesia", group: "unit", ar: "عمليات جراحية وتخدير (OR)", en: "Operating Room / Anesthesia" },
    { id: "outpatient", group: "unit", ar: "عيادة خارجية بتدفق مرضى عالٍ (OPD)", en: "High-Flow Outpatient Clinic" },
    { id: "ehr", group: "unit", ar: "أرشيف ملفات / سجلات سابقة (Retrospective)", en: "Electronic / Archived Records" },
    { id: "oct", group: "img", ar: "OCT / فحوصات رمد أو فسيولوجيا عصبية", en: "OCT / EEG / NCS" },
  ];

  const MODALITIES = [
    { id: "biomarker", ar: "Biomarker / نسب معملية (NLR, PLR, SII, TyG, CAR)", en: "Biomarker & Lab Ratios (NLR, PLR, SII, TyG)", query: "(neutrophil-to-lymphocyte ratio OR systemic immune-inflammation index OR biomarker)", reqAny: ["cbc_routine", "adv_chem", "elisa"] },
    { id: "us_pocus", ar: "سونار بجانب السرير (POCUS / Lung / Diaphragm / ONSD)", en: "Ultrasound / POCUS (Lung, Diaphragm, ONSD)", query: "(point-of-care ultrasound OR lung ultrasound OR diaphragmatic ultrasound)", reqAny: ["pocus", "doppler"] },
    { id: "echo", ar: "إيكو قلب (Echocardiography / Strain / TAPSE)", en: "Echocardiography (TTE / Strain / TAPSE)", query: "(echocardiography OR global longitudinal strain OR TAPSE)", reqAny: ["echo"] },
    { id: "score", ar: "مقاييس وتقييمات إكلينيكية (Score-Based Validation)", en: "Clinical Score Validation (SOFA, NEWS2, GRACE, MELD)", query: "(scoring system OR prognostic score OR validation study)", reqAny: [] },
    { id: "mv", ar: "التنفس الصناعي والفطام (Mechanical Ventilation / Weaning)", en: "Mechanical Ventilation & Weaning Predictors", query: "(mechanical ventilation OR weaning failure OR spontaneous breathing trial)", reqAny: ["vent"] },
    { id: "diag_roc", ar: "دقة تشخيصية (Diagnostic Accuracy — ROC / AUC)", en: "Diagnostic Accuracy (ROC / AUC / Sensitivity)", query: "(diagnostic accuracy OR receiver operating characteristic OR sensitivity specificity)", reqAny: [] },
    { id: "drug_rct", ar: "مقارنة دوائية أو تدخل علاجي (Pharmacological / RCT)", en: "Therapeutic / Pharmacological Comparison (RCT)", query: "(randomized controlled trial OR comparative efficacy)", reqAny: [] },
    { id: "surg_anesth", ar: "تكنيك جراحي أو تخدير موضعي (Surgery / Nerve Block)", en: "Surgical Technique / Regional Anesthesia Block", query: "(ultrasound-guided block OR surgical technique OR postoperative analgesia)", reqAny: ["or_anesthesia"] },
    { id: "qol_quest", ar: "استبيانات وجودة حياة (Questionnaire / Psychometric)", en: "Questionnaire / Quality of Life / Adherence", query: "(quality of life OR questionnaire OR cross-sectional survey)", reqAny: [] },
    { id: "retro_pred", ar: "عوامل خطورة ونموذج تنبؤي (Risk Factors / Nomogram)", en: "Risk Factors & Clinical Prediction Nomogram", query: "(risk factors OR prediction model OR nomogram)", reqAny: [] },
    { id: "sys_review", ar: "مراجعة منهجية وتحليل تلوي (Systematic Review / Meta-Analysis)", en: "Systematic Review & Meta-Analysis (Zero Patients!)", query: "(systematic review AND meta-analysis)", reqAny: [] },
  ];

  // Specialty-Aware Clinical Sub-Options for Every Variation (Prevents Pediatric/Adult/OB/ICU mismatches!)
  const SPECIALTY_VARIATION_OPTIONS = {
    peds: {
      diff_pop: [
        { id: "p_preterm", en: "in Preterm & Low-Birth-Weight Egyptian Neonates", ar: "في حديثي الولادة المبتسرين وناقصي الوزن (NICU)" },
        { id: "p_preschool", en: "in Preschool Children (1–5 Years) Attending Primary Care", ar: "في أطفال ما قبل المدرسة (1–5 سنوات) بالرعاية الأولية" },
        { id: "p_picu", en: "in Critically Ill Children Admitted to PICU", ar: "في أطفال العناية المركزة (PICU)" },
        { id: "p_chronic", en: "in Children with Chronic Hematological or Renal Disease", ar: "في الأطفال المصابين بأمراض دم أو كلى مزمنة" },
      ],
      diff_comp: [
        { id: "c_retic", en: "Compared with Reticulocyte Hemoglobin (Ret-He) & Transferrin Saturation", ar: "بالمقارنة مع Ret-He ونسبة تشبع الترانسفيرين" },
        { id: "c_crp_pct", en: "Compared with CRP-to-Albumin Ratio (CAR) & Pediatric Severity Scores", ar: "بالمقارنة مع نسبة CRP/Albumin ومقاييس شدة المرض للأطفال" },
        { id: "c_rdw", en: "Compared with Zero-Cost CBC Ratios (RDW, Mentzer Index, NLR)", ar: "بالمقارنة مع مؤشرات صورة الدم المجانية (RDW / NLR)" },
      ],
      diff_outcome: [
        { id: "o_growth", en: "for Predicting Growth Delay and Cognitive/Developmental Risk", ar: "للتنبؤ بتأخر النمو والتطور الإدراكي للأطفال" },
        { id: "o_severity", en: "for Predicting Disease Severity and Hospital Admission Need", ar: "للتنبؤ بشدة المرض والاحتياج للحجز بالمستشفى" },
        { id: "o_response", en: "for Monitoring Therapeutic Response at 3 Months", ar: "لمتابعة الاستجابة للعلاج بعد 3 شهور" },
        { id: "o_picu_los", en: "for Predicting NICU/PICU Length of Stay and Complications", ar: "للتنبؤ بمدة الحجز في الحضانة/العناية والمضاعفات" },
      ],
      serial_time: [
        { id: "t_0_3m", en: "Using Serial Baseline vs 3-Month Follow-Up Measurements", ar: "بقياسات متسلسلة عند التشخيص وبعد 3 شهور علاج" },
        { id: "t_d1_d3", en: "Using Dynamic Admission-to-72-Hour Trends", ar: "باعتماد التغير الديناميكي من الدخول حتى 72 ساعة" },
      ],
      combined: [
        { id: "m_cbc_nutr", en: "Combined with Anthropometric Z-Scores & Dietary Risk Assessment", ar: "مدمجاً مع منحنيات النمو (Z-scores) والتقييم الغذائي" },
        { id: "m_pocus_peds", en: "Combined with Bedside Pediatric Ultrasound Assessment", ar: "مدمجاً مع السونار بجانب السرير للأطفال" },
      ],
      design_up: [
        { id: "d_stard", en: "A Prospective Diagnostic Accuracy Study (STARD 2015)", ar: "دراسة دقة تشخيصية مستقبلية متوافقة مع STARD 2015", forceDesign: "diagnostic" },
        { id: "d_cohort", en: "A Prospective Cohort Study (STROBE)", ar: "دراسة تتبعية مستقبلية (Prospective Cohort)", forceDesign: "prospective_cohort" },
      ],
    },
    obgyn: {
      diff_pop: [
        { id: "p_primi", en: "in High-Risk Egyptian Primigravidae", ar: "في الحوامل البكريات عاليات الخطورة" },
        { id: "p_gdm", en: "in Pregnant Women with Gestational Diabetes or Obesity", ar: "في الحوامل المصابات بسكر الحمل أو السمنة" },
        { id: "p_rpl", en: "in Women with History of Recurrent Pregnancy Loss or Preeclampsia", ar: "في السيدات ذوات تاريخ الإجهاض المتكرر أو تسمم الحمل" },
      ],
      diff_comp: [
        { id: "c_doppler", en: "Compared with Uterine Artery Doppler Pulsatility Index", ar: "بالمقارنة مع دوبلر الشريان الرحمي (UtA-PI)" },
        { id: "c_ratios", en: "Compared with Routine First-Trimester PLR & SII Ratios", ar: "بالمقارنة مع مؤشرات صورة الدم في الثلث الأول (PLR / SII)" },
      ],
      diff_outcome: [
        { id: "o_pe", en: "for Early Prediction of Preeclampsia and Maternal Morbidity", ar: "للتنبؤ المبكر بتسمم الحمل ومضاعفات الأم" },
        { id: "o_neo", en: "for Predicting Preterm Birth and NICU Admission", ar: "للتنبؤ بالولادة المبكرة ودخول المولود الحضانة" },
        { id: "o_cs", en: "for Predicting Emergency Cesarean Delivery & Postpartum Complications", ar: "للتنبؤ بالولادة القيصرية الطارئة ومضاعفات ما بعد الولادة" },
      ],
      serial_time: [
        { id: "t_tri", en: "Across First- and Second-Trimester Serial Assessments", ar: "عبر قياسات متسلسلة بين الثلث الأول والثاني من الحمل" },
      ],
      combined: [
        { id: "m_ob_us", en: "Combined with First-Trimester Doppler Ultrasound Indices", ar: "مدمجاً مع مؤشرات الدوبلر في الثلث الأول" },
      ],
      design_up: [
        { id: "d_cohort", en: "A Prospective Antenatal Cohort Study", ar: "دراسة تتبعية مستقبلية لمتابعة الحمل", forceDesign: "prospective_cohort" },
      ],
    },
    icu: {
      diff_pop: [
        { id: "p_elderly_icu", en: "in Elderly Critically Ill ICU Patients (≥65 Years)", ar: "في مرضى العناية المركزة المسنين (≥65 سنة)" },
        { id: "p_cirrh_icu", en: "in Critically Ill Patients with Decompensated Liver Cirrhosis", ar: "في مرضى العناية المصابين بالتليف الكبدي" },
        { id: "p_postop_icu", en: "in High-Risk Post-Operative Surgical ICU Patients", ar: "في مرضى العناية الجراحية بعد العمليات الكبرى" },
        { id: "p_ckd_icu", en: "in Septic ICU Patients with Acute-on-Chronic Kidney Disease", ar: "في مرضى الإنتان بالعناية مع القصور الكلوي" },
      ],
      diff_comp: [
        { id: "c_sofa", en: "Compared with SOFA, qSOFA, and NEWS2 Bedside Scores", ar: "بالمقارنة مع مقاييس SOFA و qSOFA و NEWS2" },
        { id: "c_pct_lac", en: "Compared with Serum Lactate, Lactate/Albumin Ratio, and CRP", ar: "بالمقارنة مع اللاكتات ونسبة Lactate/Albumin و CRP" },
        { id: "c_sii", en: "Compared with SII, SIRI, and CRP-to-Albumin Ratio", ar: "بالمقارنة مع مؤشرات SII و SIRI و CAR" },
      ],
      diff_outcome: [
        { id: "o_28d", en: "for Predicting 28-Day ICU Mortality and Vasopressor Need", ar: "للتنبؤ بوفيات 28 يوماً والاحتياج لرافعات الضغط", longitudinal: true },
        { id: "o_wean", en: "for Predicting Mechanical Ventilation Weaning Failure", ar: "للتنبؤ بفشل الفطام من جهاز التنفس الصناعي", longitudinal: true },
        { id: "o_aki", en: "for Early Prediction of Sepsis-Associated AKI (KDIGO)", ar: "للتنبؤ المبكر بالقصور الكلوي الحاد (AKI)", longitudinal: true },
        { id: "o_diag", en: "for Early Bedside Diagnosis at ICU Admission", ar: "للتشخيص المبكر فور دخول العناية المركزة", longitudinal: false },
      ],
      serial_time: [
        { id: "t_d1_d3", en: "Using Dynamic Admission-to-Day-3 Delta Trends", ar: "باعتماد التغيّر الديناميكي (اليوم الأول مقابل اليوم الثالث)", longitudinal: true },
        { id: "t_pre_sbt", en: "Measured Before and During Spontaneous Breathing Trial (SBT)", ar: "بقياس قبل وأثناء محاولة التنفس التلقائي (SBT)", longitudinal: false },
      ],
      combined: [
        { id: "m_pocus", en: "Combined with Bedside Lung/Diaphragmatic POCUS", ar: "مدمجاً مع السونار بجانب السرير (Lung / Diaphragm POCUS)" },
        { id: "m_score", en: "Combined with Admission SOFA/APACHE II Score into a Composite Model", ar: "مدمجاً مع مقياس SOFA/APACHE II في نموذج تنبؤي مجمّع" },
      ],
      design_up: [
        { id: "d_prosp", en: "A Prospective Cohort & Diagnostic Accuracy Study", ar: "دراسة مستقبلية (Prospective Cohort / STARD)", forceDesign: "prospective_cohort" },
      ],
    },
    default: {
      diff_pop: [
        { id: "p_egypt", en: "in an Egyptian Tertiary University Hospital Cohort", ar: "في عينة من المرضى بمستشفى جامعي مصري" },
        { id: "p_dm_ckd", en: "in Adult Patients with Comorbid Diabetes or CKD", ar: "في المرضى البالغين المصابين بالسكري أو القصور الكلوي" },
        { id: "p_elderly", en: "in Elderly Adult Patients (≥65 Years)", ar: "في كبار السن (≥65 سنة)" },
        { id: "p_newly", en: "in Newly Diagnosed Treatment-Naive Patients", ar: "في المرضى المشخصين حديثاً قبل بدء العلاج" },
      ],
      diff_comp: [
        { id: "c_score", en: "Compared with Standard Clinical Severity Scores", ar: "بالمقارنة مع المقاييس السريرية القياسية" },
        { id: "c_ratios", en: "Compared with Zero-Cost CBC Ratios (NLR, PLR, SII)", ar: "بالمقارنة مع مؤشرات صورة الدم المجانية (NLR / PLR / SII)" },
        { id: "c_gold", en: "Head-to-Head Against Current Gold-Standard Reference Test", ar: "بالمقارنة المباشرة مع الفحص المرجعي القياسي" },
      ],
      diff_outcome: [
        { id: "o_sev", en: "for Assessing Disease Severity and Complication Risk", ar: "لتقييم شدة المرض ومخاطر المضاعفات", longitudinal: false },
        { id: "o_readm", en: "for Predicting 90-Day Readmission and Clinical Progression", ar: "للتنبؤ بإعادة الحجز خلال 90 يوماً وتطور المرض", longitudinal: true },
        { id: "o_resp", en: "for Predicting Short-Term Treatment Response", ar: "للتنبؤ بالاستجابة المبكرة للعلاج", longitudinal: true },
        { id: "o_qol", en: "for Evaluating Functional Outcome and Quality of Life", ar: "لتقييم النتيجة الوظيفية وجودة الحياة", longitudinal: false },
      ],
      serial_time: [
        { id: "t_serial", en: "Using Serial Baseline vs Follow-Up Dynamic Changes", ar: "باعتماد التغير المتسلسل بين البداية والمتابعة", longitudinal: true },
      ],
      combined: [
        { id: "m_combo", en: "Combined with Bedside Clinical/Imaging Parameters", ar: "مدمجاً مع التقييم السريري أو الأشعة/السونار" },
      ],
      design_up: [
        { id: "d_prosp", en: "A Prospective Analytical Study (STROBE / STARD)", ar: "دراسة تحليلية مستقبلية متوافقة مع STROBE/STARD", forceDesign: "prospective_cohort" },
      ],
    },
  };

  function getVariationPool(specialtyId, populationFilter, anchorTitle) {
    const t = String(anchorTitle || "").toLowerCase();
    // Auto-detect pediatric or obstetric anchor papers even if user didn't change specialty dropdown!
    if (specialtyId === "peds" || populationFilter === "peds" || populationFilter === "nicu" || /\b(child|childhood|pediatric|paediatric|neonate|neonatal|infant|nicu|picu)\b/i.test(t)) {
      return SPECIALTY_VARIATION_OPTIONS.peds;
    }
    if (specialtyId === "obgyn" || populationFilter === "ob" || /\b(pregnan|preeclampsia|maternal|obstetric|cesarean|trimester|gestational)\b/i.test(t)) {
      return SPECIALTY_VARIATION_OPTIONS.obgyn;
    }
    if (specialtyId === "icu" || populationFilter === "icu" || /\b(sepsis|septic|intensive care|icu|mechanical ventilation|weaning|critically ill)\b/i.test(t)) {
      return SPECIALTY_VARIATION_OPTIONS.icu;
    }
    return SPECIALTY_VARIATION_OPTIONS.default;
  }

  const VARIATIONS = [
    {
      id: "diff_pop",
      ar: "تغيير فئة المرضى (Different Population)",
      en: "Different Target Population",
      descAr: "اختر الفئة الأنسب لتخصصك ومستشفاك (يتم ضبط الخيارات تلقائياً حسب التخصص).",
      descEn: "Pick a specialty-matched subgroup (options auto-adapt to Pediatrics, OB/GYN, ICU, or Adults).",
    },
    {
      id: "diff_comp",
      ar: "مقارنة بـ Comparator أو Score أحدث",
      en: "Different / Stronger Comparator",
      descAr: "إضافة مقارنة مباشرة (Head-to-Head ROC) ضد مؤشر أو مقياس قياسي.",
      descEn: "Add a head-to-head comparison against a newer index or bedside score.",
    },
    {
      id: "diff_outcome",
      ar: "تغيير الـ Outcome / نقطة النهاية",
      en: "Different Clinical Outcome",
      descAr: "توجيه الدراسة لهدف إكلينيكي واضح يتناسب مع تخصصك ومدتك.",
      descEn: "Target a clinically meaningful endpoint matched to your specialty and duration.",
    },
    {
      id: "serial_time",
      ar: "قياسات متسلسلة (Serial / Delta)",
      en: "Serial Dynamic Measurements",
      descAr: "قياس التغير عبر الزمن بدل لقطة واحدة — يرفع قوة الرسالة وقابليتها للنشر.",
      descEn: "Track dynamic change over time instead of a single static measurement.",
    },
    {
      id: "combined",
      ar: "دمج مؤشرين معاً (Combined Model)",
      en: "Combined Multi-Modal Predictor",
      descAr: "دمج التحليل المعملي مع تقييم سريري أو سونار لرفع الدقة التشخيصية.",
      descEn: "Combine a simple lab index with clinical/ultrasound assessment for higher AUC.",
    },
    {
      id: "design_up",
      ar: "ترقية تصميم الدراسة (Design Upgrade)",
      en: "Design Upgrade (Prospective / STARD)",
      descAr: "ترقية دراسة قديمة إلى تصميم مستقبلي منضبط متوافق مع EQUATOR.",
      descEn: "Upgrade an older observational paper into a prospective EQUATOR-compliant study.",
    },
  ];

  // Offline Conceptual Templates ONLY (NO fake/placeholder PMIDs — Feynman Integrity Rule!)
  // Live PubMed (NCBI E-utilities) is ALWAYS queried automatically for real verified PMIDs.
  // These templates are shown ONLY if the browser is offline or PubMed returns 0 hits.
  const OFFLINE_TEMPLATES = [
    {
      pmid: null,
      title: "Neutrophil-to-lymphocyte ratio in the early diagnosis of sepsis in an intensive care unit",
      journal: "Conceptual Template (Offline — Click Search Live PubMed for Verified PMIDs)",
      year: "Template",
      specialty: "icu",
      modalities: ["biomarker", "diag_roc"],
      design: "case_control",
      population: "icu",
      reqCaps: ["cbc_routine", "vent"],
      equator: "STARD 2015 / STROBE",
      defaultPico: {
        p: "Adult patients admitted to the ICU with suspected sepsis",
        i: "Neutrophil-to-Lymphocyte Ratio (NLR) from routine admission CBC",
        c: "Non-septic ICU controls / CRP & Procalcitonin",
        o: "Early sepsis diagnosis (Sepsis-3 criteria) — Sensitivity, Specificity & ROC AUC",
      },
    },
    {
      pmid: null,
      title: "Diaphragmatic thickening fraction combined with RSBI for predicting weaning outcome in mechanical ventilation",
      journal: "Conceptual Template (Offline — Click Search Live PubMed for Verified PMIDs)",
      year: "Template",
      specialty: "icu",
      modalities: ["us_pocus", "mv", "diag_roc"],
      design: "prospective_cohort",
      population: "icu",
      reqCaps: ["pocus", "vent"],
      equator: "STARD 2015",
      defaultPico: {
        p: "Mechanically ventilated adult ICU patients ready for Spontaneous Breathing Trial (SBT)",
        i: "Bedside Diaphragmatic Thickening Fraction (DTF) + RSBI via POCUS",
        c: "Standard RSBI alone",
        o: "Successful extubation vs 48-hour weaning failure",
      },
    },
    {
      pmid: null,
      title: "Right ventricular strain and TAPSE/PASP ratio in predicting outcomes in acute decompensated heart failure",
      journal: "Conceptual Template (Offline — Click Search Live PubMed for Verified PMIDs)",
      year: "Template",
      specialty: "cardio",
      modalities: ["echo", "diag_roc"],
      design: "prospective_cohort",
      population: "adults",
      reqCaps: ["echo"],
      equator: "STROBE",
      defaultPico: {
        p: "Patients hospitalized with acute decompensated heart failure (ADHF)",
        i: "TAPSE/PASP ratio and RV longitudinal strain by transthoracic echocardiography",
        c: "Conventional LVEF & clinical congestion score",
        o: "In-hospital mortality and 90-day heart failure readmission",
      },
    },
    {
      pmid: null,
      title: "Triglyceride-glucose (TyG) index as a surrogate marker for vascular complications in type 2 diabetes",
      journal: "Conceptual Template (Offline — Click Search Live PubMed for Verified PMIDs)",
      year: "Template",
      specialty: "internal",
      modalities: ["biomarker", "diag_roc"],
      design: "cross_sectional",
      population: "chronic",
      reqCaps: ["cbc_routine", "outpatient"],
      equator: "STROBE",
      defaultPico: {
        p: "Adult patients with Type 2 Diabetes Mellitus attending outpatient clinics",
        i: "Triglyceride-Glucose (TyG) index calculated from fasting lipids & glucose",
        c: "HbA1c and HOMA-IR",
        o: "Microalbuminuria / subclinical atherosclerosis",
      },
    },
  ];

  // Analytica National Academic Thesis Index university scope codes + PubMed affiliation names
  const EGYPT_UNIVERSITIES = [
    { id: "egypt", ar: "كل الجامعات المصرية", en: "All Egyptian Universities", pubmed: "Egypt" },
    { id: "cairo", ar: "جامعة القاهرة (قصر العيني)", en: "Cairo University (Kasr Al-Ainy)", pubmed: "Cairo University" },
    { id: "ainshams", ar: "جامعة عين شمس", en: "Ain Shams University", pubmed: "Ain Shams University" },
    { id: "menoufia", ar: "جامعة المنوفية", en: "Menoufia University", pubmed: "Menoufia University" },
    { id: "mansoura", ar: "جامعة المنصورة", en: "Mansoura University", pubmed: "Mansoura University" },
    { id: "alex", ar: "جامعة الإسكندرية", en: "Alexandria University", pubmed: "Alexandria University" },
    { id: "tanta", ar: "جامعة طنطا", en: "Tanta University", pubmed: "Tanta University" },
    { id: "assiut", ar: "جامعة أسيوط", en: "Assiut University", pubmed: "Assiut University" },
    { id: "zagazig", ar: "جامعة الزقازيق", en: "Zagazig University", pubmed: "Zagazig University" },
    { id: "banha", ar: "جامعة بنها", en: "Benha University", pubmed: "Benha University" },
    { id: "azhar", ar: "جامعة الأزهر", en: "Al-Azhar University", pubmed: "Al-Azhar University" },
    { id: "suez", ar: "جامعة قناة السويس", en: "Suez Canal University", pubmed: "Suez Canal University" },
    { id: "fayoum", ar: "جامعة الفيوم", en: "Fayoum University", pubmed: "Fayoum University" },
    { id: "benisuef", ar: "جامعة بني سويف", en: "Beni-Suef University", pubmed: "Beni-Suef University" },
    { id: "sohag", ar: "جامعة سوهاج", en: "Sohag University", pubmed: "Sohag University" },
    { id: "minia", ar: "جامعة المنيا", en: "Minia University", pubmed: "Minia University" },
    { id: "kfs", ar: "جامعة كفر الشيخ", en: "Kafrelsheikh University", pubmed: "Kafrelsheikh University" },
    { id: "svu", ar: "جامعة جنوب الوادي", en: "South Valley University", pubmed: "South Valley University" },
    { id: "portsaid", ar: "جامعة بورسعيد", en: "Port Said University", pubmed: "Port Said University" },
    { id: "helwan", ar: "جامعة حلوان / العاصمة", en: "Helwan University", pubmed: "Helwan University" },
    { id: "damietta", ar: "جامعة دمياط", en: "Damietta University", pubmed: "Damietta University" },
    { id: "damanhour", ar: "جامعة دمنهور", en: "Damanhour University", pubmed: "Damanhour University" },
    { id: "aswan", ar: "جامعة أسوان", en: "Aswan University", pubmed: "Aswan University" },
    { id: "suez_u", ar: "جامعة السويس", en: "Suez University", pubmed: "Suez University" },
    { id: "luxor", ar: "جامعة الأقصر", en: "Luxor University", pubmed: "Luxor University" },
    { id: "gothi", ar: "الهيئة العامة للمستشفيات والمعاهد التعليمية", en: "Teaching Hospitals & Institutes (GOTHI)", pubmed: "Teaching Hospital" },
  ];

  const EGYPT_DEPARTMENTS = [
    { id: "icu", specId: "icu", ar: "التخدير والعناية المركزة", en: "Anesthesia & Intensive Care", affil: '("Anesthesia"[Affiliation] OR "Intensive Care"[Affiliation] OR "Critical Care"[Affiliation])' },
    { id: "internal", specId: "internal", ar: "الباطنة العامة", en: "Internal Medicine", affil: '("Internal Medicine"[Affiliation])' },
    { id: "cardio", specId: "cardio", ar: "أمراض القلب والأوعية الدموية", en: "Cardiology", affil: '("Cardiology"[Affiliation] OR "Cardiovascular"[Affiliation])' },
    { id: "chest", specId: "chest", ar: "الأمراض الصدرية", en: "Chest / Pulmonology", affil: '("Chest"[Affiliation] OR "Pulmonary"[Affiliation] OR "Pulmonology"[Affiliation])' },
    { id: "peds", specId: "peds", ar: "طب الأطفال", en: "Pediatrics", affil: '("Pediatrics"[Affiliation] OR "Paediatrics"[Affiliation])' },
    { id: "obgyn", specId: "obgyn", ar: "التوليد وأمراض النساء", en: "Obstetrics & Gynecology", affil: '("Obstetrics"[Affiliation] OR "Gynecology"[Affiliation] OR "Gynaecology"[Affiliation])' },
    { id: "surgery", specId: "surgery", ar: "الجراحة العامة", en: "General Surgery", affil: '("General Surgery"[Affiliation] OR "Surgery"[Affiliation])' },
    { id: "anesthesia", specId: "anesthesia", ar: "التخدير وعلاج الألم", en: "Anesthesiology & Pain", affil: '("Anesthesia"[Affiliation] OR "Anesthesiology"[Affiliation] OR "Anaesthesia"[Affiliation])' },
    { id: "neuro", specId: "neuro", ar: "الأمراض العصبية والنفسية", en: "Neurology", affil: '("Neurology"[Affiliation] OR "Neuropsychiatry"[Affiliation])' },
    { id: "nephro", specId: "nephro", ar: "أمراض الكلى", en: "Nephrology", affil: '("Nephrology"[Affiliation])' },
    { id: "hepato", specId: "hepato", ar: "الكبد والجهاز الهضمي", en: "Hepatology & Gastroenterology", affil: '("Hepatology"[Affiliation] OR "Gastroenterology"[Affiliation] OR "Tropical Medicine"[Affiliation])' },
    { id: "onco", specId: "onco", ar: "الأورام الإكلينيكية", en: "Clinical Oncology", affil: '("Oncology"[Affiliation])' },
    { id: "ortho", specId: "ortho", ar: "جراحة العظام", en: "Orthopedic Surgery", affil: '("Orthopedic"[Affiliation] OR "Orthopaedic"[Affiliation])' },
    { id: "ophth", specId: "ophth", ar: "طب وجراحة العيون", en: "Ophthalmology", affil: '("Ophthalmology"[Affiliation])' },
    { id: "psych", specId: "psych", ar: "الطب النفسي وطب الأسرة", en: "Psychiatry / Family Medicine", affil: '("Psychiatry"[Affiliation] OR "Family Medicine"[Affiliation])' },
    { id: "derm", specId: "derm", ar: "الأمراض الجلدية والتناسلية", en: "Dermatology & Andrology", affil: '("Dermatology"[Affiliation])' },
    { id: "clinpath", specId: "internal", ar: "الباثولوجيا الإكلينيكية", en: "Clinical Pathology", affil: '("Clinical Pathology"[Affiliation])' },
    { id: "radiology", specId: "internal", ar: "الأشعة التشخيصية", en: "Diagnostic Radiology", affil: '("Radiology"[Affiliation] OR "Radiodiagnosis"[Affiliation])' },
    { id: "ent", specId: "surgery", ar: "الأنف والأذن والحنجرة", en: "Otorhinolaryngology (ENT)", affil: '("Otorhinolaryngology"[Affiliation] OR "Otolaryngology"[Affiliation])' },
    { id: "urology", specId: "surgery", ar: "جراحة المسالك البولية", en: "Urology", affil: '("Urology"[Affiliation])' },
  ];

  global.TopicCatalog = {
    SPECIALTIES,
    CAPABILITIES,
    MODALITIES,
    VARIATIONS,
    SPECIALTY_VARIATION_OPTIONS,
    getVariationPool,
    OFFLINE_TEMPLATES,
    EGYPT_UNIVERSITIES,
    EGYPT_DEPARTMENTS,
  };
})(window);
