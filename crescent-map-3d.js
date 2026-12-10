/* =========================================================================
   crescent-map-3d.js — מפת ראיית הלבנה העולמית על הגלובוס ב-3D
   • חישוב גלובלי מהיר על רשת קואורדינטות עולמית (2° × 2°) לכל ערב חודש
   • תמיכה מלאה בשני הקריטריונים: Odeh (2004) ו-Yallop (1997) עם פרלקסה טופוצנטרית
   • שכבת צבעים שקופה-למחצה + קווי גבול חדים על גלובוס כדור הארץ (ללא נגיעה בשיידר הקיים)
   ========================================================================= */

const CMAP_AU_KM = 149597870.7;
const CMAP_R_EARTH_KM = 6378.137;
const CMAP_R_MOON_KM = 1737.4;

let showGlobalCrescentMap = false;
let crescentMapCriterion = "odeh";   // "odeh" | "yallop"
let crescentMapEveningMode = "ev1";  // "ev1" | "ev2" | "ev3" | "active"
let crescentMapOpacity = 0.72;
let crescentMapMesh3D = null;
let crescentMapTexture = null;
let crescentMapCanvas = null;
let crescentMapUiInitialized = false;
let lastCrescentMapRenderKey = "";
const crescentMapTextureCache = new Map();

// מציאת מולד אסטרונומי ייחוס עבור התאריך הפעיל (בדיוק לפי החודש העברי או חלון 30 יום)
function getReferenceNewMoonUtcMs(refDate) {
  if (typeof Astronomy === "undefined") return Date.now();
  const y = refDate.getFullYear(), m = refDate.getMonth(), d = refDate.getDate();
  const noonUtc = new Date(Date.UTC(y, m, d, 12, 0, 0));

  try {
    // מחפש מולד אסטרונומי קרוב (החל מ-2.5 ימים אחורה ועד 31 ימים קדימה)
    const backStart = new Date(noonUtc.getTime() - 2.5 * 86400000);
    const nm = Astronomy.SearchMoonPhase(0, backStart, 35);
    if (nm && nm.date) return nm.date.getTime();
  } catch (e) {}
  return noonUtc.getTime();
}

// חישוב תאריך הערב (UTC YYYY-MM-DD) להצגה במפה העולמית
function resolveCrescentMapTargetDate(refDate) {
  const newMoonMs = getReferenceNewMoonUtcMs(refDate);

  if (crescentMapEveningMode === "active") {
    return {
      dateUtc: new Date(Date.UTC(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), 0, 0, 0)),
      newMoonMs,
      eveningIdx: null
    };
  }

  // הערב הראשון העולמי לאחר המולד: אם המולד קורה לפני 18:00 UTC באותו יום — אותו תאריך UTC; אחרת למחרת
  const nmDate = new Date(newMoonMs);
  const nmBaseUtc = Date.UTC(nmDate.getUTCFullYear(), nmDate.getUTCMonth(), nmDate.getUTCDate(), 0, 0, 0);
  const nmHourUtc = nmDate.getUTCHours() + nmDate.getUTCMinutes() / 60.0;
  const baseDayOffset = nmHourUtc >= 18.0 ? 1 : 0;
  const modeOffset = crescentMapEveningMode === "ev1" ? 0 : (crescentMapEveningMode === "ev2" ? 1 : 2);
  const targetUtcMs = nmBaseUtc + (baseDayOffset + modeOffset) * 86400000;

  return {
    dateUtc: new Date(targetUtcMs),
    newMoonMs,
    eveningIdx: modeOffset + 1
  };
}

// טבלת אפמריס שעתית קלילה ל-40 שעות (40 קריאות בלבד -> דיוק של שניות לכל נקודה בכדור הארץ!)
function buildHourlyEphemerisTable(dateUtcMs) {
  const hoursCount = 40; // [0h..39h] מ-00:00 UTC של התאריך הנבחר
  const rows = new Array(hoursCount);
  let prevGast = null;
  let gastWrap = 0;

  for (let h = 0; h < hoursCount; h++) {
    const utcMs = dateUtcMs + h * 3600000;
    const tAstro = Astronomy.MakeTime(new Date(utcMs));
    const rotEqd = Astronomy.Rotation_EQJ_EQD(tAstro);
    const sEqd = Astronomy.RotateVector(rotEqd, Astronomy.GeoVector("Sun", tAstro, true));
    const mEqd = Astronomy.RotateVector(rotEqd, Astronomy.GeoVector("Moon", tAstro, true));

    let gastH = Astronomy.SiderealTime(tAstro);
    if (prevGast !== null && gastH < prevGast - 12.0) gastWrap += 24.0;
    prevGast = gastH;

    rows[h] = {
      sx: sEqd.x * CMAP_AU_KM, sy: sEqd.y * CMAP_AU_KM, sz: sEqd.z * CMAP_AU_KM,
      mx: mEqd.x * CMAP_AU_KM, my: mEqd.y * CMAP_AU_KM, mz: mEqd.z * CMAP_AU_KM,
      gastContH: gastH + gastWrap
    };
  }
  return { baseMs: dateUtcMs, rows };
}

function sampleHourlyTable(tbl, utcMs) {
  const hFloat = Math.max(0, Math.min(tbl.rows.length - 1.0001, (utcMs - tbl.baseMs) / 3600000.0));
  const i0 = Math.floor(hFloat);
  const f = hFloat - i0;
  const a = tbl.rows[i0];
  const b = tbl.rows[i0 + 1];

  const sx = a.sx + (b.sx - a.sx) * f;
  const sy = a.sy + (b.sy - a.sy) * f;
  const sz = a.sz + (b.sz - a.sz) * f;
  const mx = a.mx + (b.mx - a.mx) * f;
  const my = a.my + (b.my - a.my) * f;
  const mz = a.mz + (b.mz - a.mz) * f;
  const gastRad = (((a.gastContH + (b.gastContH - a.gastContH) * f) % 24 + 24) % 24) * (Math.PI / 12.0);
  return { sx, sy, sz, mx, my, mz, gastRad };
}

// חישוב Odeh V ו-Yallop q עבור נקודה בודדת (latDeg, lonDeg) בערב הנתון
function evalCrescentAtLatLon(tbl, latDeg, lonDeg, newMoonMs) {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const SIN_HOR_SUN = -0.0145439; // sin(-0.8333°)

  // 1. שקיעה מקומית ב-2 איטרציות אנליטיות מדויקות (< שנייה אחת שגיאה)
  let tSetMs = tbl.baseMs + (18.0 - lonDeg / 15.0) * 3600000.0;
  for (let iter = 0; iter < 3; iter++) {
    const ep = sampleHourlyTable(tbl, tSetMs);
    const sDist = Math.hypot(ep.sx, ep.sy, ep.sz);
    const sinDecS = ep.sz / sDist;
    const cosDecS = Math.sqrt(Math.max(1e-9, 1.0 - sinDecS * sinDecS));
    const cosH0 = (SIN_HOR_SUN - sinLat * sinDecS) / Math.max(1e-6, cosLat * cosDecS);
    if (cosH0 <= -1.0 || cosH0 >= 1.0) return { code: 0, odehV: -99, yallopQ: -99 }; // שמש חצות / ליל קוטב

    const h0Rad = Math.acos(cosH0);
    const raSunRad = Math.atan2(ep.sy, ep.sx);
    const lstRad = ep.gastRad + lon;
    let curHa = ((lstRad - raSunRad) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    const dHa = h0Rad - curHa;
    // המרה מרדיאנים לדקות שמשיות
    tSetMs += (dHa * RAD_TO_DEG / 15.04107) * 3600000.0;
    if (Math.abs(dHa) < 1e-4) break;
  }

  // אם השקיעה התרחשה לפני המולד האסטרונומי — הסהר החדש טרם נולד
  if (tSetMs < newMoonMs) {
    return { code: 0, odehV: -99, yallopQ: -99, beforeConj: true };
  }

  // פונקציית עזר לגאומטריית שמש-ירח טופוצנטרית וגאוצנטרית ברגע utcMs
  const evalAt = (utcMs) => {
    const ep = sampleHourlyTable(tbl, utcMs);
    const lst = ep.gastRad + lon;
    const cosLst = Math.cos(lst), sinLst = Math.sin(lst);
    const zx = cosLat * cosLst, zy = cosLat * sinLst, zz = sinLat;

    // מיקום הצופה על כדוה״א במערכת EQD (ק״מ)
    const ox = CMAP_R_EARTH_KM * zx;
    const oy = CMAP_R_EARTH_KM * zy;
    const oz = CMAP_R_EARTH_KM * zz;

    const sDist = Math.hypot(ep.sx, ep.sy, ep.sz);
    const mDistGeo = Math.hypot(ep.mx, ep.my, ep.mz);

    // וקטורים טופוצנטריים (ממיקום הצופה)
    const mtx = ep.mx - ox, mty = ep.my - oy, mtz = ep.mz - oz;
    const mDistTopo = Math.hypot(mtx, mty, mtz);

    const sinAltSunGeo = (ep.sx * zx + ep.sy * zy + ep.sz * zz) / sDist;
    const sinAltMoonGeo = (ep.mx * zx + ep.my * zy + ep.mz * zz) / mDistGeo;
    const sinAltMoonTopo = (mtx * zx + mty * zy + mtz * zz) / mDistTopo;

    const altSunDeg = Math.asin(Math.max(-1, Math.min(1, sinAltSunGeo))) * RAD_TO_DEG;
    const altMoonGeoDeg = Math.asin(Math.max(-1, Math.min(1, sinAltMoonGeo))) * RAD_TO_DEG;
    const altMoonTopoDeg = Math.asin(Math.max(-1, Math.min(1, sinAltMoonTopo))) * RAD_TO_DEG;

    const dotGeo = Math.max(-1, Math.min(1, (ep.sx * ep.mx + ep.sy * ep.my + ep.sz * ep.mz) / (sDist * mDistGeo)));
    const dotTopo = Math.max(-1, Math.min(1, (ep.sx * mtx + ep.sy * mty + ep.sz * mtz) / (sDist * mDistTopo)));

    return {
      altSunDeg,
      altMoonGeoDeg,
      altMoonTopoDeg,
      arclGeoDeg: Math.acos(dotGeo) * RAD_TO_DEG,
      arclTopoDeg: Math.acos(dotTopo) * RAD_TO_DEG,
      sdTopoArcmin: Math.asin(CMAP_R_MOON_KM / mDistTopo) * RAD_TO_DEG * 60.0
    };
  };

  const gSet = evalAt(tSetMs);
  // אם הירח כבר מתחת לאופק בשקיעה — לא ניתן לראותו
  if (gSet.altMoonTopoDeg <= -0.833) {
    return { code: 0, odehV: -99, yallopQ: -99 };
  }

  // 2. חישוב זמן שהייה (Lag) מהיר ומדויק דרך נגזרת הגובה
  const gStep = evalAt(tSetMs + 10 * 60000);
  const dropPerMin = Math.max(0.03, (gSet.altMoonTopoDeg - gStep.altMoonTopoDeg) / 10.0);
  let lagMin = (gSet.altMoonTopoDeg + 0.833) / dropPerMin;
  lagMin = Math.max(2, Math.min(180, lagMin));
  // חידוד שני של שקיעת הירח
  const gLagCheck = evalAt(tSetMs + lagMin * 60000);
  lagMin = Math.max(2, Math.min(180, lagMin + (gLagCheck.altMoonTopoDeg + 0.833) / dropPerMin));

  // 3. הערכה ברגע הצפייה המיטבי T_b = T_sunset + (4/9) * Lag
  const bestMs = tSetMs + (4.0 / 9.0) * lagMin * 60000;
  const gBest = evalAt(bestMs);

  // Odeh (2004): ARCV ו-ARCL טופוצנטריים עם SD' טופוצנטרי
  const arcvTopo = gBest.altMoonTopoDeg - gBest.altSunDeg;
  const wOdeh = gBest.sdTopoArcmin * (1.0 - Math.cos(gBest.arclTopoDeg * DEG_TO_RAD));
  const arcvMinOdeh = -0.1018 * (wOdeh ** 3) + 0.7319 * (wOdeh ** 2) - 6.3226 * wOdeh + 7.1651;
  const odehV = arcvTopo - arcvMinOdeh;

  // Yallop (1997): ARCV ו-ARCL גאוצנטריים עם SD' טופוצנטרי
  const arcvGeo = gBest.altMoonGeoDeg - gBest.altSunDeg;
  const wYallop = gBest.sdTopoArcmin * (1.0 - Math.cos(gBest.arclGeoDeg * DEG_TO_RAD));
  const arcvMinYallop = 11.8371 - 6.3226 * wYallop + 0.7319 * (wYallop ** 2) - 0.1018 * (wYallop ** 3);
  const yallopQ = (arcvGeo - arcvMinYallop) / 10.0;

  let code = 0;
  if (crescentMapCriterion === "yallop") {
    if (yallopQ > 0.216) code = 3;       // Zone A — נראה בקלות בעין
    else if (yallopQ > -0.014) code = 2; // Zone B — נראה בעין בתנאים טובים
    else if (yallopQ > -0.232) code = 1; // Zone C–D — דרוש עזר אופטי (משקפת/טלסקופ)
  } else {
    if (odehV >= 5.65) code = 3;         // Zone A — נראה בקלות בעין
    else if (odehV >= 2.00) code = 2;    // Zone B — נראה בעין בתנאי ראות מצוינים
    else if (odehV >= -0.96) code = 1;   // Zone C — נראה במשקפת / טלסקופ
  }

  return { code, odehV, yallopQ, lagMin };
}

// יצירת טקסטורת קנבס equirectangular עם רצועות צבע חלקות + קווי גבול חדים
function generateGlobalCrescentCanvasTexture(dateUtc, newMoonMs, criterion) {
  const y = dateUtc.getUTCFullYear(), m = dateUtc.getUTCMonth() + 1, d = dateUtc.getUTCDate();
  const cacheKey = `${y}-${m}-${d}_${Math.round(newMoonMs / 600000)}_${criterion}`;
  const cached = crescentMapTextureCache.get(cacheKey);
  if (cached) return cached;

  const gridW = 180; // כל 2° אורך (-180° עד +180°)
  const gridH = 90;  // כל 2° רוחב (+90° עד -90°)
  const tbl = buildHourlyEphemerisTable(dateUtc.getTime());

  const codes = new Uint8Array(gridW * gridH);
  for (let iy = 0; iy < gridH; iy++) {
    const latDeg = 90.0 - (iy + 0.5) * (180.0 / gridH);
    if (Math.abs(latDeg) > 66.0) continue; // קווי קוטב נשארים שקופים ונקיים
    for (let ix = 0; ix < gridW; ix++) {
      const lonDeg = -180.0 + (ix + 0.5) * (360.0 / gridW);
      const res = evalCrescentAtLatLon(tbl, latDeg, lonDeg, newMoonMs);
      codes[iy * gridW + ix] = res.code;
    }
  }

  // ציור לרמת פיקסל עם זיהוי קווי גבול חדים בין האזורים
  const offCanvas = document.createElement("canvas");
  offCanvas.width = gridW;
  offCanvas.height = gridH;
  const offCtx = offCanvas.getContext("2d");
  const imgData = offCtx.createImageData(gridW, gridH);
  const px = imgData.data;

  // מפת צבעים אסטרונומית קלאסית (שקופה-למחצה על רקע כדור הארץ)
  const palette = {
    3: [16, 185, 129, 172],  // ירוק אמרלד — עין בלתי מזוינת בקלות (Zone A)
    2: [234, 179, 8, 165],   // צהוב-זהוב — עין בתנאי ראות מצוינים (Zone B)
    1: [249, 115, 22, 152]   // כתום — משקפת / טלסקופ (Zone C)
  };
  const borderPalette = {
    3: [110, 231, 183, 245],
    2: [254, 240, 138, 240],
    1: [253, 186, 116, 230]
  };

  for (let iy = 0; iy < gridH; iy++) {
    for (let ix = 0; ix < gridW; ix++) {
      const idx = iy * gridW + ix;
      const c = codes[idx];
      if (c === 0) continue;

      const left = codes[iy * gridW + ((ix - 1 + gridW) % gridW)];
      const right = codes[iy * gridW + ((ix + 1) % gridW)];
      const up = iy > 0 ? codes[(iy - 1) * gridW + ix] : 0;
      const down = iy < gridH - 1 ? codes[(iy + 1) * gridW + ix] : 0;
      const isEdge = (left < c || right < c || up < c || down < c);

      const rgba = isEdge ? borderPalette[c] : palette[c];
      const o = idx * 4;
      px[o]     = rgba[0];
      px[o + 1] = rgba[1];
      px[o + 2] = rgba[2];
      px[o + 3] = rgba[3];
    }
  }
  offCtx.putImageData(imgData, 0, 0);

  // הגדלה חלקה ל-720×360 ליצירת עקומות פרבולה זורמות על הכדור ב-3D
  const hiCanvas = document.createElement("canvas");
  hiCanvas.width = 720;
  hiCanvas.height = 360;
  const hiCtx = hiCanvas.getContext("2d");
  hiCtx.imageSmoothingEnabled = true;
  hiCtx.imageSmoothingQuality = "high";
  hiCtx.drawImage(offCanvas, 0, 0, 720, 360);

  const tex = new THREE.CanvasTexture(hiCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  if (crescentMapTextureCache.size > 24) {
    const firstKey = crescentMapTextureCache.keys().next().value;
    const oldTex = crescentMapTextureCache.get(firstKey);
    if (oldTex && oldTex.dispose) oldTex.dispose();
    crescentMapTextureCache.delete(firstKey);
  }
  crescentMapTextureCache.set(cacheKey, { tex, tbl });
  return { tex, tbl };
}

function ensureGlobalCrescentMapMesh() {
  if (crescentMapMesh3D || !threeEarthMesh) return crescentMapMesh3D;
  const geo = new THREE.SphereGeometry(3.205, 64, 48);
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: crescentMapOpacity,
    depthWrite: false
  });
  crescentMapMesh3D = new THREE.Mesh(geo, mat);
  crescentMapMesh3D.renderOrder = 1;
  crescentMapMesh3D.visible = false;
  threeEarthMesh.add(crescentMapMesh3D);
  return crescentMapMesh3D;
}

function applyGlobalCrescentMapVisibility() {
  const visible3D = Boolean(showGlobalCrescentMap && !isGroundMode && activeView === "solar");
  if (crescentMapMesh3D) {
    crescentMapMesh3D.visible = visible3D;
  }
  const legendCard = document.getElementById("crescentMapLegendCard");
  if (legendCard) {
    legendCard.classList.toggle("hidden", !visible3D);
  }
  const cbMenu = document.getElementById("chkGlobalCrescentMap");
  if (cbMenu) cbMenu.checked = showGlobalCrescentMap;
}

function renderGlobalCrescentMap3D(force = false) {
  if (!showGlobalCrescentMap || typeof Astronomy === "undefined") {
    applyGlobalCrescentMapVisibility();
    return;
  }
  if (!threeEarthMesh) return;

  const mesh = ensureGlobalCrescentMapMesh();
  const target = resolveCrescentMapTargetDate(activeDate);
  const dU = target.dateUtc;
  const key = `${dU.getUTCFullYear()}-${dU.getUTCMonth()}-${dU.getUTCDate()}_${crescentMapCriterion}_${crescentMapEveningMode}_${activeLocationKey}`;
  if (!force && key === lastCrescentMapRenderKey && mesh.material.map) {
    applyGlobalCrescentMapVisibility();
    return;
  }
  lastCrescentMapRenderKey = key;

  const { tex, tbl } = generateGlobalCrescentCanvasTexture(dU, target.newMoonMs, crescentMapCriterion);
  mesh.material.map = tex;
  mesh.material.opacity = crescentMapOpacity;
  mesh.material.needsUpdate = true;
  applyGlobalCrescentMapVisibility();

  // עדכון כותרת ונתוני העיר הפעילה בכרטיס המקרא הצף
  const dateEl = document.getElementById("crescentMapDateSubtitle");
  const cityEl = document.getElementById("crescentMapCityReadout");

  const monthsHeb = [
    "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
    "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"
  ];
  const localGreg = new Date(dU.getUTCFullYear(), dU.getUTCMonth(), dU.getUTCDate());
  let hebEvening = "";
  if (window.hebcal && window.hebcal.HDate) {
    try { hebEvening = ` • אור ל${new window.hebcal.HDate(localGreg).next().renderGematriya(true)}`; } catch (e) {}
  }
  if (dateEl) {
    const evPrefix = target.eveningIdx ? `ערב ${target.eveningIdx} לאחר המולד — ` : "";
    dateEl.textContent = `${evPrefix}${dU.getUTCDate()} ב${monthsHeb[dU.getUTCMonth()]} ${dU.getUTCFullYear()}${hebEvening}`;
  }

  if (cityEl) {
    const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
    const cityRes = evalCrescentAtLatLon(tbl, loc.lat, loc.lon, target.newMoonMs);
    let badgeTxt, badgeCls;
    if (cityRes.code === 3) { badgeTxt = "נראה בקלות בעין"; badgeCls = "text-emerald-300"; }
    else if (cityRes.code === 2) { badgeTxt = "נראה בתנאים מצוינים"; badgeCls = "text-amber-300"; }
    else if (cityRes.code === 1) { badgeTxt = "נראה במשקפת/טלסקופ"; badgeCls = "text-orange-300"; }
    else if (cityRes.beforeConj) { badgeTxt = "טרם חלף המולד בשקיעה"; badgeCls = "text-slate-400"; }
    else { badgeTxt = "אינו נראה בערב זה"; badgeCls = "text-rose-300"; }

    const metricStr = (cityRes.odehV > -50)
      ? (crescentMapCriterion === "yallop"
        ? `q=${cityRes.yallopQ >= 0 ? "+" : ""}${cityRes.yallopQ.toFixed(3)}`
        : `V=${cityRes.odehV >= 0 ? "+" : ""}${cityRes.odehV.toFixed(2)}`)
      : "";
    cityEl.innerHTML = `📍 <strong class="text-slate-200">${loc.name}:</strong> <span class="font-bold ${badgeCls}">${badgeTxt}</span>${metricStr ? ` <span dir="ltr" class="font-sci-fi text-slate-400">(${metricStr})</span>` : ""}`;
  }
}

function setGlobalCrescentMapVisible(visible, focusGlobe = false) {
  showGlobalCrescentMap = Boolean(visible);

  if (showGlobalCrescentMap) {
    if (focusGlobe && typeof switchView === "function" && activeView !== "solar") {
      switchView("solar");
    }
    renderGlobalCrescentMap3D(true);
    if (focusGlobe && threeEarthMesh && typeof focusOnObject === "function") {
      focusOnObject(threeEarthMesh);
      document.getElementById("btnViewSolar")?.classList.remove("active-nav-btn");
      document.getElementById("btnViewGlobe")?.classList.add("active-nav-btn");
      const loc = LOCATIONS[activeLocationKey];
      if (loc && typeof aimCameraAtEarthPoint === "function") {
        aimCameraAtEarthPoint(loc.lat, loc.lon);
      }
    }
    if (focusGlobe && typeof toggleDrawer === "function") toggleDrawer(false);
  } else {
    applyGlobalCrescentMapVisibility();
  }
}

function syncGlobalCrescentMapOnDateOrCityChange() {
  if (!showGlobalCrescentMap) return;
  renderGlobalCrescentMap3D(false);
}

function initGlobalCrescentMapUI() {
  if (crescentMapUiInitialized) return;
  crescentMapUiInitialized = true;

  document.getElementById("btnOpenGlobalCrescentMap")?.addEventListener("click", () => {
    setGlobalCrescentMapVisible(true, true);
  });

  document.getElementById("chkGlobalCrescentMap")?.addEventListener("change", (e) => {
    setGlobalCrescentMapVisible(e.target.checked, e.target.checked);
  });

  document.getElementById("btnCloseCrescentMapLegend")?.addEventListener("click", () => {
    setGlobalCrescentMapVisible(false, false);
  });

  document.querySelectorAll(".cmap-evening-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      crescentMapEveningMode = btn.dataset.mode || "ev1";
      document.querySelectorAll(".cmap-evening-btn").forEach(b => {
        const on = (b === btn);
        b.classList.toggle("bg-sky-600", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("font-bold", on);
        b.classList.toggle("text-slate-300", !on);
        b.classList.toggle("font-semibold", !on);
      });
      renderGlobalCrescentMap3D(true);
    });
  });

  document.querySelectorAll(".cmap-crit-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      crescentMapCriterion = btn.dataset.crit || "odeh";
      document.querySelectorAll(".cmap-crit-btn").forEach(b => {
        const on = (b === btn);
        b.classList.toggle("bg-amber-600", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("font-bold", on);
        b.classList.toggle("text-slate-300", !on);
        b.classList.toggle("font-semibold", !on);
      });
      renderGlobalCrescentMap3D(true);
    });
  });

  const opSlider = document.getElementById("rangeCrescentMapOpacity");
  if (opSlider) {
    opSlider.addEventListener("input", () => {
      crescentMapOpacity = Math.max(0.25, Math.min(0.95, parseFloat(opSlider.value) || 0.72));
      if (crescentMapMesh3D && crescentMapMesh3D.material) {
        crescentMapMesh3D.material.opacity = crescentMapOpacity;
      }
    });
  }
}
