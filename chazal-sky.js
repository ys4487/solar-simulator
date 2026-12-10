/* =========================================================================
   chazal-sky.js — שכבת "שמיים במסורת ישראל וחז״ל" על כיפת השמיים ב-3D
   • הדגשת קווים, טבעות ותוויות עבריות לכימה, כסיל, עש על בניה, נחש בריח,
     חדרי תימן, נהר דינור, ציר הצפון והיאדות — בקואורדינטות J2000 מדויקות
   • מותאם לשבירה אטמוספרית, תצוגת פרטי מקורות ב"פרטי עצם" וניווט לשיא הלילה
   ========================================================================= */

let showChazalSkyLayer = false;
let chazalSkyGroup3D = null;
let chazalSkyItems = [];
let chazalSkyInitialized = false;
let chazalSkyUiInitialized = false;
let lastChazalDrawerKey = "";
let selectedChazalId = null;

// קטלוג 8 גרמי השמיים והקבוצות המרכזיים במקרא, בגמרא ובפרשנות ישראל
const CHAZAL_SKY_CATALOG = [
  {
    id: "kimah",
    heb: "כימה",
    shortLabel: "✡️ כימה",
    subtitle: "צביר כימה (M45 • שור)",
    raDeg: 56.75,
    decDeg: 24.12,
    ringDeg: 3.4,
    idealFovDeg: 8.5,
    colorHex: 0xfbbf24,
    textHex: "#fde68a",
    con: "Tau",
    verse: "„עֹשֶׂה עָשׁ כְּסִיל וְכִימָה וְחַדְרֵי תֵמָן” (איוב ט׳, ט׳) • „הַתְקַשֵּׁר מַעֲדַנּוֹת כִּימָה” (איוב ל״ח, ל״א)",
    chazal: "ברכות נ״ח ע״ב: „מאי כימה? אמר שמואל כמאה ככבי; אמרי לה דמכנפי (מכונסים יחד)”. וברכות נ״ט ע״א: „אלמלא חמה של כסיל לא נתקיים עולם מפני צינה של כימה”. ובראש השנה י״א ע״ב נדרש שנטל הקב״ה שני כוכבים מכימה להביא את המבול.",
    astroDesc: "צביר כוכבים פתוח בוהק בקבוצת שור (M45 / הפליאדות) במרחק ~444 שנות אור. בעין בלתי מזוינת נראים 6–7 כוכבים צפופים, ובמשקפת או טלסקופ נגלים מאות כוכבים כחולים צעירים עטופים בערפילית החזרה.",
    bestSeason: "סתיו וחורף (אוקטובר–מרץ)"
  },
  {
    id: "kesil",
    heb: "כסיל",
    shortLabel: "✡️ כסיל (אוריון)",
    subtitle: "קבוצת אוריון (חגורת כסיל)",
    raDeg: 83.82,
    decDeg: -2.20,
    ringDeg: 10.5,
    idealFovDeg: 28.0,
    colorHex: 0x38bdf8,
    textHex: "#7dd3fc",
    con: "Ori",
    verse: "„אוֹ מֹשְׁכוֹת כְּסִיל תְּפַתֵּחַ” (איוב ל״ח, ל״א) • „כִּי כוֹכְבֵי הַשָּׁמַיִם וּכְסִילֵיהֶם” (ישעיהו י״ג, י׳)",
    chazal: "ברכות נ״ח ע״ב–נ״ט ע״א: „אלמלא צינה של כימה לא נתקיים עולם מפני חמה של כסיל”. בתרגום, באבן עזרא ובמסורת העברית מזוהה כקבוצת אוריון האדירה (שבה חגורת 3 הכוכבים הבהירים — אלניטק, אלנילם ומינטקה), ויש מפרשים (כגון רש״י ורמב״ן) שקישרוהו גם לכוכב הדרומי הלוהט סוהיל / סיריוס.",
    astroDesc: "אחת מקבוצות הכוכבים הבולטות בשמיים, חוצה את קו המשווה השמיימי. כוללת את העל-ענק האדום ביטלג׳וז, העל-ענק הכחול ריגל, שלושת כוכבי החגורה וערפילית אוריון (M42).",
    bestSeason: "חורף (נובמבר–מרץ)",
    segments: [
      [[88.79, 7.41],  [81.28, 6.35]],   // ביטלג׳וז — בלאטריקס
      [[88.79, 7.41],  [83.78, 9.93]],   // ביטלג׳וז — מייסא (ראש)
      [[81.28, 6.35],  [83.78, 9.93]],   // בלאטריקס — מייסא
      [[88.79, 7.41],  [85.19, -1.94]],  // ביטלג׳וז — אלניטק
      [[81.28, 6.35],  [83.00, -0.30]],  // בלאטריקס — מינטקה
      [[83.00, -0.30], [84.05, -1.20]],  // מינטקה — אלנילם (חגורה)
      [[84.05, -1.20], [85.19, -1.94]],  // אלנילם — אלניטק (חגורה)
      [[85.19, -1.94], [86.94, -9.67]],  // אלניטק — סאיף
      [[83.00, -0.30], [78.63, -8.20]],  // מינטקה — ריגל
      [[86.94, -9.67], [78.63, -8.20]]   // סאיף — ריגל
    ]
  },
  {
    id: "ayish",
    heb: "עש על בניה",
    shortLabel: "✡️ עש על בניה",
    subtitle: "העגלה הגדולה (Ursa Major)",
    raDeg: 185.0,
    decDeg: 56.2,
    ringDeg: 0,
    idealFovDeg: 34.0,
    colorHex: 0x67e8f9,
    textHex: "#a5f3fc",
    con: "UMa",
    verse: "„עֹשֶׂה עָשׁ כְּסִיל וְכִימָה” (איוב ט׳, ט׳) • „וְעַיִשׁ עַל בָּנֶיהָ תַנְחֵם” (איוב ל״ח, ל״ב)",
    chazal: "ברכות נ״ח ע״ב: „מאי עש? אמר רב יהודה יותא”. רבים מהמפרשים והמסורת מזהים את „עש ובניה” עם שבעת כוכבי העגלה הגדולה המקיפים תמיד את הקוטב הצפוני מבלי לשקוע: ארבעת כוכבי גוף העגלה ושלושת כוכבי היצול („בניה”) ההולכים אחריה. (ורש״י בברכות מביא גם ביאור המקשרה להיאדות שליד כימה).",
    astroDesc: "שבעת הכוכבים הבהירים של הדובה הגדולה (דובה, מרק, פקד, מגרז, אליות, מיזר ואלקאיד). קו דמיוני העובר דרך מרק ודובה מוביל ישירות אל כוכב הצפון.",
    bestSeason: "כל השנה בצפון (שיא באביב)",
    segments: [
      [[165.93, 61.75], [165.46, 56.38]], // דובה — מרק
      [[165.46, 56.38], [178.46, 53.69]], // מרק — פקד
      [[178.46, 53.69], [183.86, 57.03]], // פקד — מגרז
      [[183.86, 57.03], [165.93, 61.75]], // מגרז — דובה
      [[183.86, 57.03], [193.51, 55.96]], // מגרז — אליות
      [[193.51, 55.96], [200.98, 54.93]], // אליות — מיזר
      [[200.98, 54.93], [206.89, 49.31]]  // מיזר — אלקאיד
    ]
  },
  {
    id: "nachash",
    heb: "נחש בריח",
    shortLabel: "✡️ נחש בריח",
    subtitle: "קבוצת הדרקון (Draco • ציר התלי)",
    raDeg: 258.0,
    decDeg: 61.5,
    ringDeg: 0,
    idealFovDeg: 42.0,
    colorHex: 0x34d399,
    textHex: "#6ee7b7",
    con: "Dra",
    verse: "„בְּרוּחוֹ שָׁמַיִם שִׁפְרָה חֹלֲלָה יָדוֹ נָחָשׁ בָּרִיחַ” (איוב כ״ו, י״ג)",
    chazal: "אבן עזרא, רלב״ג וברייתא דשמואל מבארים ש„נחש בריח” (או „תלי” בספר יצירה וברמב״ם) הוא הנחש השמיימי המתפתל סביב הקוטב הצפוני שבין העגלה הגדולה והקטנה, כ„בריח” המחזיק את ציר הרקיע. כוכב תובאן שבקבוצה זו שימש ככוכב הצפון לפני כ-4,700 שנה.",
    astroDesc: "קבוצת כוכבים סביב-קוטבית ארוכה ומתפתלת בצפון השמיים (Draco), המקיפה את הקוטב האקליפטי הצפוני ומסתיימת בראש מרובע של ארבעה כוכבים (אלתנין, רסתבן, קומא וגרומיום).",
    bestSeason: "כל השנה בצפון (שיא בקיץ)",
    segments: [
      [[269.15, 51.49], [262.61, 52.30]], // אלתנין — רסתבן
      [[262.61, 52.30], [263.05, 55.18]], // רסתבן — קומא
      [[263.05, 55.18], [268.38, 56.87]], // קומא — שי דרקוניס
      [[268.38, 56.87], [269.15, 51.49]], // שי — אלתנין (ראש הדרקון)
      [[268.38, 56.87], [289.27, 67.66]], // שי — דלתא דרקוניס
      [[289.27, 67.66], [275.26, 72.73]], // דלתא — צ׳י דרקוניס
      [[275.26, 72.73], [257.19, 65.71]], // צ׳י — זתא דרקוניס
      [[257.19, 65.71], [245.99, 61.51]], // זתא — אטא דרקוניס
      [[245.99, 61.51], [240.47, 58.57]], // אטא — תטא דרקוניס
      [[240.47, 58.57], [231.23, 58.97]], // תטא — אדאסיך
      [[231.23, 58.97], [211.09, 64.38]], // אדאסיך — תובאן
      [[211.09, 64.38], [188.37, 69.79]], // תובאן — קפא דרקוניס
      [[188.37, 69.79], [172.85, 69.33]]  // קפא — למדא דרקוניס (גיאוסאר)
    ]
  },
  {
    id: "chadrei_teiman",
    heb: "חדרי תימן",
    shortLabel: "✡️ חדרי תימן",
    subtitle: "שמי הדרום העמוק (צלב הדרום וקנטאורוס)",
    raDeg: 196.0,
    decDeg: -60.5,
    ringDeg: 11.5,
    idealFovDeg: 38.0,
    colorHex: 0xc084fc,
    textHex: "#e9d5ff",
    con: "Cru",
    verse: "„עֹשֶׂה עָשׁ כְּסִיל וְכִימָה וְחַדְרֵי תֵמָן” (איוב ט׳, ט׳)",
    chazal: "רלב״ג, מצודת דוד ומלבי״ם מבארים ש„חדרי תימן” הם קבוצות הכוכבים המוסתרות ב„חדרי” הדרום העמוק שמתחת לאופק של ארץ ישראל, ולכן נקראו „חדרים” — כחדר פנימי נסתר מעין יושבי הצפון (לעומת עש המתגלה תמיד בצפון).",
    astroDesc: "אזור הקוטב הדרומי העשיר בכוכבים בהירים (הצלב הדרומי, אלפא ובטא קנטאורי וערפילית קארינה). מארץ ישראל האזור כולו מתחת לאופק — ניתן לצפות בו על ידי כיבוי שכבת הקרקע (מקש G) או מעבר לעיר בחצי הכדור הדרומי.",
    bestSeason: "סתיו/אביב מחצי הכדור הדרומי (או בכיבוי קרקע G)",
    isDeepSouth: true,
    segments: [
      [[186.65, -63.10], [187.79, -57.11]], // אקרוקס — גאקרוקס (צלב הדרום)
      [[191.93, -59.69], [183.79, -58.75]], // מימוזה — אימאי (צלב הדרום)
      [[219.90, -60.83], [210.96, -60.37]]  // אלפא קנטאורי — האדר (מצביעי הדרום)
    ]
  },
  {
    id: "nehar_dinur",
    heb: "נהר דינור",
    shortLabel: "✡️ נהר דינור (שביל החלב)",
    subtitle: "לב שביל החלב (קשת–עקרב)",
    raDeg: 266.42,
    decDeg: -29.01,
    ringDeg: 9.5,
    idealFovDeg: 36.0,
    colorHex: 0xf472b6,
    textHex: "#fbcfe8",
    con: "Sgr",
    verse: "„נְהַר דִּי נוּר נָגֵד וְנָפֵק מִן קֳדָמוֹהִי” (דניאל ז׳, י׳)",
    chazal: "בברכות נ״ח ע״ב (ובפירושי הגאונים ורש״י) מוזכר „נהר דינור” כשביל של אור ואש ברקיע — הזיהוי המסורתי לרצועת שביל החלב החוצה את שמי הלילה כנהר זוהר, ומרכזו הבוהק ביותר נמצא בין קבוצות קשת ועקרב.",
    astroDesc: "מרכז גלקסיית שביל החלב (כיוון קשת A*) במרחק ~26,000 שנות אור. בלילות קיץ חשוכים נראית באזור זה הבליטה המרכזית העשירה בצבירים ובערפיליות.",
    bestSeason: "קיץ (יוני–ספטמבר)"
  },
  {
    id: "polaris_tzafon",
    heb: "ציר הצפון (העגלה הקטנה)",
    shortLabel: "✡️ ציר הצפון (כוכב הצפון)",
    subtitle: "כוכב הצפון והעגלה הקטנה (Ursa Minor)",
    raDeg: 235.0,
    decDeg: 81.5,
    ringDeg: 0,
    idealFovDeg: 26.0,
    colorHex: 0x93c5fd,
    textHex: "#bfdbfe",
    con: "UMi",
    verse: "„נֹטֶה צָפוֹן עַל תֹּהוּ” (איוב כ״ו, ז׳)",
    chazal: "בברייתא דשמואל ובחיבורי התכונה העבריים מתואר הקוטב הצפוני כנקודה הקבועה שסביבה סובבת כל כיפת השמיים. איתור כוכב הצפון שימש לאורך הדורות לקביעת רוחות השמיים, כיוון מזרח ומערב וכיוון התפילה.",
    astroDesc: "קבוצת העגלה הקטנה (Ursa Minor) שבקצה זנבה יושב כוכב הצפון (Polaris) במרחק של פחות ממעלה אחת מן הקוטב השמיימי הצפוני.",
    bestSeason: "כל השנה בצפון",
    segments: [
      [[37.95,  89.26], [263.05, 86.59]], // פולאריס — יילדון
      [[263.05, 86.59], [251.49, 82.04]], // יילדון — אפסילון
      [[251.49, 82.04], [236.01, 77.79]], // אפסילון — זתא
      [[236.01, 77.79], [222.68, 74.16]], // זתא — כוכב (Kochab)
      [[222.68, 74.16], [230.18, 71.83]], // כוכב — פרקד
      [[230.18, 71.83], [244.38, 75.76]], // פרקד — אטא
      [[244.38, 75.76], [236.01, 77.79]]  // אטא — זתא
    ]
  },
  {
    id: "hyades_shor",
    heb: "אשכול ראש השור (היאדות)",
    shortLabel: "✡️ ראש השור (היאדות)",
    subtitle: "צביר ההיאדות ואלדברן (Taurus)",
    raDeg: 66.80,
    decDeg: 16.00,
    ringDeg: 4.5,
    idealFovDeg: 14.0,
    colorHex: 0xfdba74,
    textHex: "#fed7aa",
    con: "Tau",
    verse: "„וְעַיִשׁ עַל בָּנֶיהָ תַנְחֵם” (איוב ל״ח, ל״ב — לפי פירוש רש״י ורמב״ן)",
    chazal: "בברכות נ״ח ע״ב מביא רש״י את הקשר בין „כימה” ל„עש ובניה” באשכול הכוכבים שבראש מזל שור (היאדות ואלדברן), הנעים יחד בצמידות בשמי החורף ומשמשים סימן מובהק לתקופת הגשמים בארץ ישראל.",
    astroDesc: "צביר פתוח קרוב במיוחד (~153 שנות אור) בצורת האות V, המסמן את פני השור; לצדו מנצנץ הענק הכתום אלדברן.",
    bestSeason: "סתיו וחורף (נובמבר–מרץ)"
  }
];

function chazalRaDecToEclipticDir(raDeg, decDeg) {
  const epsJ2000 = 23.439291 * DEG_TO_RAD;
  const ra = raDeg * DEG_TO_RAD;
  const dec = decDeg * DEG_TO_RAD;
  return new THREE.Vector3(
    Math.cos(dec) * Math.cos(ra),
    Math.sin(dec),
    -Math.cos(dec) * Math.sin(ra)
  ).applyAxisAngle(new THREE.Vector3(1, 0, 0), -epsJ2000).normalize();
}

function buildChazalRingGeometry(centerDir, angRadDeg, radius, segs = 72) {
  const n = centerDir.clone().normalize();
  const ref = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const e1 = n.clone().cross(ref).normalize();
  const e2 = n.clone().cross(e1).normalize();
  const ang = angRadDeg * DEG_TO_RAD;
  const cA = Math.cos(ang), sA = Math.sin(ang);
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const v = n.clone().multiplyScalar(cA)
      .addScaledVector(e1, sA * Math.cos(th))
      .addScaledVector(e2, sA * Math.sin(th))
      .normalize().multiplyScalar(radius);
    pts.push(v);
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function initChazalSky3D(parentGroup, radius) {
  if (chazalSkyInitialized || !parentGroup) return;
  chazalSkyInitialized = true;

  chazalSkyGroup3D = new THREE.Group();
  chazalSkyGroup3D.visible = false;
  parentGroup.add(chazalSkyGroup3D);
  chazalSkyItems = [];

  CHAZAL_SKY_CATALOG.forEach(itemData => {
    const grp = new THREE.Group();
    chazalSkyGroup3D.add(grp);

    const dir = chazalRaDecToEclipticDir(itemData.raDeg, itemData.decDeg);

    // 1. קווי הדגשה לקבוצות כוכבים (כסיל/אוריון, עש/העגלה הגדולה, נחש בריח/הדרקון, צלב הדרום, העגלה הקטנה)
    if (Array.isArray(itemData.segments) && itemData.segments.length) {
      const segPos = [];
      itemData.segments.forEach(([[ra1, dec1], [ra2, dec2]]) => {
        const p1 = chazalRaDecToEclipticDir(ra1, dec1).multiplyScalar(radius);
        const p2 = chazalRaDecToEclipticDir(ra2, dec2).multiplyScalar(radius);
        segPos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      });
      const segGeo = new THREE.BufferGeometry();
      segGeo.setAttribute("position", new THREE.Float32BufferAttribute(segPos, 3));
      const segMat = new THREE.LineBasicMaterial({
        color: itemData.colorHex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      });
      if (typeof attachSkyRefractionToMaterial === "function") {
        attachSkyRefractionToMaterial(segMat, `chazalSeg_${itemData.id}`);
      }
      const segLines = new THREE.LineSegments(segGeo, segMat);
      segLines.frustumCulled = false;
      grp.add(segLines);
    }

    // 2. טבעת הדגשה עדינה לאזורים/צבירים (כימה, כסיל, חדרי תימן, נהר דינור, היאדות)
    if (itemData.ringDeg && itemData.ringDeg > 0) {
      const ringGeo = buildChazalRingGeometry(dir, itemData.ringDeg, radius);
      const ringMat = new THREE.LineBasicMaterial({
        color: itemData.colorHex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      if (typeof attachSkyRefractionToMaterial === "function") {
        attachSkyRefractionToMaterial(ringMat, `chazalRing_${itemData.id}`);
      }
      const ringLine = new THREE.Line(ringGeo, ringMat);
      ringLine.frustumCulled = false;
      grp.add(ringLine);
    }

    const pickObj = {
      dir: dir.clone(),
      mag: 0.5,
      name: `✡️ ${itemData.heb}`,
      shortLabel: itemData.shortLabel,
      raDeg: itemData.raDeg,
      decDeg: itemData.decDeg,
      con: itemData.con || "",
      isChazalSky: true,
      chazalData: itemData,
      angRadiusDeg: itemData.ringDeg > 0 ? itemData.ringDeg : 6.0
    };

    chazalSkyItems.push({
      data: itemData,
      dir,
      group: grp,
      pickObj
    });
  });

  applyChazalSkyVisibility();
}

function applyChazalSkyVisibility() {
  if (chazalSkyGroup3D) {
    chazalSkyGroup3D.visible = Boolean(showChazalSkyLayer && isGroundMode);
  }
}

function setChazalSkyLayerVisible(visible) {
  showChazalSkyLayer = Boolean(visible);
  applyChazalSkyVisibility();

  const cbMenu = document.getElementById("chkChazalSkyLayer");
  if (cbMenu) cbMenu.checked = showChazalSkyLayer;
  const cbDrawer = document.getElementById("chkDrawerChazalSky");
  if (cbDrawer) cbDrawer.checked = showChazalSkyLayer;
}

// איסוף תוויות השכבה המסורתית לציור חד על שכבת ה-2D במבט האופק
function collectChazalSkyLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, outCandidates) {
  if (!showChazalSkyLayer || !isGroundMode || !chazalSkyItems.length || !threeCamera) return;
  applyChazalSkyVisibility();

  const gndMask = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  const wPos = new THREE.Vector3();
  const proj = new THREE.Vector3();

  for (let i = 0; i < chazalSkyItems.length; i++) {
    const it = chazalSkyItems[i];
    const appLocal = (typeof refractLocalDir === "function") ? refractLocalDir(it.dir, localUp) : it.dir;
    const sinAlt = appLocal.dot(localUp);
    if (gndMask && sinAlt < -0.02) continue;
    if (appLocal.dot(localCamFwd) < cosViewCone) continue;

    wPos.copy(appLocal).applyQuaternion(zQuat).multiplyScalar(100).add(camPos);
    proj.copy(wPos).project(threeCamera);
    if (proj.z < -1 || proj.z > 1) continue;

    const sx = (proj.x * 0.5 + 0.5) * cssW;
    const sy = (-proj.y * 0.5 + 0.5) * cssH;
    if (sx < -60 || sx > cssW + 60 || sy < -30 || sy > cssH + 30) continue;

    const isSelected = (groundSelectedStar === it.pickObj);
    outCandidates.push({
      sx,
      sy,
      label: it.data.shortLabel,
      type: "chazal",
      priority: isSelected ? 10200 : 880,
      alpha: isSelected ? 1.0 : Math.max(0.72, 0.72 + nightFactor * 0.28),
      isSelected,
      hideIcon: true
    });
  }
}

// זיהוי לחיצה/ריחוף על עצמי שכבת חז״ל במבט האופק (רק כשהשכבה דלוקה)
function findNearestChazalSkyObject(skyRayDir, fovDeg, localUp) {
  if (!showChazalSkyLayer || !isGroundMode || !chazalSkyItems.length) return null;
  const gndMask = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  let best = null;
  let bestDot = -1;

  for (let i = 0; i < chazalSkyItems.length; i++) {
    const it = chazalSkyItems[i];
    if (gndMask && it.dir.dot(localUp) < -0.02) continue;
    const pickRadDeg = Math.max(1.2, Math.min(6.5, Math.max(fovDeg * 0.04, (it.data.ringDeg || 3.5) * 0.75)));
    const minDot = Math.cos(pickRadDeg * DEG_TO_RAD);
    const dot = skyRayDir.dot(it.dir);
    if (dot >= minDot && dot > bestDot) {
      bestDot = dot;
      best = it.pickObj;
    }
  }
  return best;
}

// חישוב גובה נוכחי ושעת צפייה מיטבית הלילה (או תוצאה לעיר הנוכחית)
function evaluateChazalObjectVisibility(itemData) {
  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  if (typeof Astronomy === "undefined") {
    return { altDeg: null, risesToday: true, bestNightMin: null, bestNightAlt: null };
  }

  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const utcDate = new Date((jd - 2440587.5) * 86400000.0);
  const tNow = Astronomy.MakeTime(utcDate);
  const obs = new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0));

  const raH = itemData.raDeg / 15.0;
  const decD = itemData.decDeg;
  const horNow = Astronomy.Horizon(tNow, obs, raH, decD, "normal");

  // האם עולה בכלל מעל האופק בקו הרוחב הנוכחי? maxAlt = 90 - |lat - dec|
  const maxPossibleAlt = 90.0 - Math.abs(loc.lat - decD);
  const risesToday = maxPossibleAlt > 2.0;

  // סריקה קלילה כל 30 דקות בלילה של אותו תאריך לאיתור השעה הלילית הגבוהה ביותר
  const y = activeDate.getFullYear(), m = activeDate.getMonth(), d = activeDate.getDate();
  const midUtcMs = Date.UTC(y, m, d, 0, 0, 0) - activeTz * 3600000;
  let bestNightMin = null;
  let bestNightAlt = -90;
  if (risesToday) {
    for (let min = 0; min < 1440; min += 30) {
      const tS = Astronomy.MakeTime(new Date(midUtcMs + min * 60000));
      const sEq = Astronomy.Equator("Sun", tS, obs, true, true);
      const sHor = Astronomy.Horizon(tS, obs, sEq.ra, sEq.dec, "normal");
      if (sHor.altitude > -8.0) continue; // רק בשעות החשיכה
      const oHor = Astronomy.Horizon(tS, obs, raH, decD, "normal");
      if (oHor.altitude > bestNightAlt) {
        bestNightAlt = oHor.altitude;
        bestNightMin = min;
      }
    }
  }

  return {
    altDeg: horNow.altitude,
    azDeg: horNow.azimuth,
    maxPossibleAlt,
    risesToday,
    bestNightMin,
    bestNightAlt
  };
}

// קפיצה ישירה לעצם משכבת חז״ל במבט האופק + פתיחת כרטיס המידע
function jumpToChazalSkyObject(chazalId, mode = "now") {
  const item = chazalSkyItems.find(it => it.data.id === chazalId);
  if (!item) return;

  selectedChazalId = chazalId;
  setChazalSkyLayerVisible(true);

  const vis = evaluateChazalObjectVisibility(item.data);

  if (mode === "night" && vis.bestNightMin !== null && vis.bestNightAlt > 3) {
    activeMinuteOfDay = vis.bestNightMin;
    if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
    if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
    }
  }

  // אם מדובר בעצם שמתחת לאופק (למשל חדרי תימן מארץ ישראל) ובחרנו לצפות בו עכשיו — מכבים קרקע כדי לראות דרומה
  if (mode === "through_ground" || (!vis.risesToday && mode === "now")) {
    if (typeof showGroundHorizon !== "undefined" && showGroundHorizon) {
      if (typeof toggleGroundHorizonVisibility === "function") {
        toggleGroundHorizonVisibility(false);
      } else {
        showGroundHorizon = false;
      }
    }
  }

  if (typeof toggleDrawer === "function") toggleDrawer(false);
  if (typeof switchView === "function" && activeView !== "horizon") switchView("horizon");
  if (typeof refreshActiveView === "function") refreshActiveView();

  if (isGroundMode) {
    groundSelectedStar = item.pickObj;
    groundTrackedTarget = null;
    groundTargetDir = null;
    isGroundLockActive = true;
    if (typeof focusAndZoomGroundTarget === "function") {
      focusAndZoomGroundTarget(item.data.idealFovDeg || 24);
    }
    if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    if (typeof toggleAstroInfoPanel === "function") toggleAstroInfoPanel(true);
  }

  if (typeof updateHalachicTable === "function") updateHalachicTable();
}

// =========================================================================
// ממשק אקורדיון "✡️ שמיים במסורת ישראל וחז״ל" בלוח הבקרה
// =========================================================================
function updateChazalSkyDrawerList(force = false) {
  const acc = document.getElementById("chazalSkyAccordion");
  const container = document.getElementById("chazalSkyListContainer");
  if (!container) return;
  if (!force && acc && !acc.open) return;

  const key = `${activeLocationKey}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${Math.floor(activeMinuteOfDay / 15)}_${selectedChazalId || ""}`;
  if (!force && key === lastChazalDrawerKey) return;
  lastChazalDrawerKey = key;

  container.innerHTML = "";
  const frag = document.createDocumentFragment();

  CHAZAL_SKY_CATALOG.forEach(itemData => {
    const vis = evaluateChazalObjectVisibility(itemData);
    const isExpanded = (selectedChazalId === itemData.id);

    let statusBadge;
    if (!vis.risesToday) {
      statusBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] bg-purple-950/90 text-purple-200 border border-purple-500/40 whitespace-nowrap">שמי הדרום העמוק</span>`;
    } else if (vis.altDeg !== null && vis.altDeg >= 5) {
      statusBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-500/45 whitespace-nowrap">✓ מעל האופק (${Math.round(vis.altDeg)}°)</span>`;
    } else if (vis.bestNightMin !== null && vis.bestNightAlt > 5) {
      statusBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] bg-sky-950/80 text-sky-300 border border-sky-500/35 whitespace-nowrap">שיא בלילה ${formatTime(vis.bestNightMin, false)}</span>`;
    } else {
      statusBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] bg-slate-900 text-slate-400 border border-slate-800 whitespace-nowrap">נמוך / עונה אחרת</span>`;
    }

    const card = document.createElement("div");
    card.className = `rounded-lg bg-slate-950/80 border transition ${isExpanded ? "border-amber-400/70" : "border-slate-800 hover:border-amber-500/40"} overflow-hidden`;

    const headerBtn = document.createElement("button");
    headerBtn.type = "button";
    headerBtn.className = "w-full text-right px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-900/70 transition";
    headerBtn.innerHTML = `
      <div class="min-w-0">
        <div class="text-[11px] font-bold text-amber-200 truncate">${itemData.shortLabel}</div>
        <div class="text-[10px] text-slate-400 truncate">${itemData.subtitle}</div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${statusBadge}
        <span class="text-slate-500 text-[10px]">${isExpanded ? "▴" : "▾"}</span>
      </div>
    `;
    headerBtn.addEventListener("click", () => {
      selectedChazalId = (selectedChazalId === itemData.id) ? null : itemData.id;
      updateChazalSkyDrawerList(true);
    });
    card.appendChild(headerBtn);

    if (isExpanded) {
      const body = document.createElement("div");
      body.className = "px-2.5 pb-2.5 pt-1.5 border-t border-slate-800/80 space-y-2 text-[10px] leading-relaxed text-slate-300 bg-slate-950/90";

      const hasBestNight = vis.risesToday && vis.bestNightMin !== null && vis.bestNightAlt > 5;
      const showThroughGround = !vis.risesToday;

      body.innerHTML = `
        <div class="px-2 py-1.5 rounded bg-amber-950/30 border border-amber-500/25 text-amber-200 font-semibold">${itemData.verse}</div>
        <div><strong class="text-sky-300">📖 בחז״ל ובפרשנים:</strong> ${itemData.chazal}</div>
        <div><strong class="text-emerald-300">🔭 זיהוי אסטרונומי:</strong> ${itemData.astroDesc}</div>
        <div class="text-slate-400">🗓️ עונת צפייה מיטבית: <span class="text-slate-200">${itemData.bestSeason}</span></div>
        <div class="flex flex-wrap gap-1.5 pt-1">
          <button type="button" class="chazal-go-now flex-1 px-2.5 py-1.5 rounded-lg bg-amber-600/85 hover:bg-amber-500 text-slate-950 font-bold text-[10px] transition cursor-pointer">
            ${showThroughGround ? "🌍 כבה קרקע וצפה בדרום (3D)" : "🔭 צפה בשמיים עכשיו (מבט אופק)"}
          </button>
          ${hasBestNight ? `<button type="button" class="chazal-go-night px-2.5 py-1.5 rounded-lg bg-sky-950/90 hover:bg-sky-900 border border-sky-500/40 text-sky-200 hover:text-white font-bold text-[10px] transition cursor-pointer">🌙 קפוץ לשיא הלילה (${formatTime(vis.bestNightMin, false)})</button>` : ""}
        </div>
      `;

      body.querySelector(".chazal-go-now")?.addEventListener("click", () => {
        jumpToChazalSkyObject(itemData.id, showThroughGround ? "through_ground" : "now");
      });
      body.querySelector(".chazal-go-night")?.addEventListener("click", () => {
        jumpToChazalSkyObject(itemData.id, "night");
      });

      card.appendChild(body);
    }

    frag.appendChild(card);
  });

  container.appendChild(frag);
}

function initChazalSkyUI() {
  if (chazalSkyUiInitialized) return;
  chazalSkyUiInitialized = true;

  const acc = document.getElementById("chazalSkyAccordion");
  if (acc) {
    acc.addEventListener("toggle", () => {
      if (acc.open) updateChazalSkyDrawerList(true);
    });
  }

  document.getElementById("chkChazalSkyLayer")?.addEventListener("change", (e) => {
    setChazalSkyLayerVisible(e.target.checked);
  });
  document.getElementById("chkDrawerChazalSky")?.addEventListener("change", (e) => {
    setChazalSkyLayerVisible(e.target.checked);
  });
}
