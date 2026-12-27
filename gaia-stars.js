/* =========================================================================
   gaia-stars.js — הזרמה דינמית של כוכבי עומק אמיתיים מקטלוג Gaia DR3
   (Harvard CfA VizieR ASU-TSV תומך CORS, 4 מדרגות ממוטבות + קיזוז תנועה + ביטול חכם)
   ========================================================================= */

let showGaiaDeepStars = true;
let gaiaStarsGroup3D = null;
let gaiaPatches = [];           // אריחי שמיים שנטענו (FIFO עד 48 אריחים)
let gaiaInFlightPatches = [];   // בקשות פעילות למניעת כפילויות
let gaiaSourceIdSet = new Set();
let gaiaHipSpatialBuckets = null;
let gaiaHipBucketCount = 0;

let gaiaLastMoveMs = 0;
let gaiaLastCamDir = new THREE.Vector3(0, 1, 0);
let gaiaLastFov = 60;
let gaiaActiveFetches = 0;
let gaiaConsecutiveFails = 0;
let gaiaBackoffUntilMs = 0;

const GAIA_MAX_PATCHES = 48;
const GAIA_MAX_CONCURRENT = 2;
const GAIA_SKY_RADIUS = 393; // זהה לרדיוס של קטלוג Hipparcos (zodiacRadius + 8)
const GAIA_EPS_J2000 = 23.4392911 * DEG_TO_RAD;
const _gaiaXAxis = new THREE.Vector3(1, 0, 0);
const _gaiaCamFwdW = new THREE.Vector3();
const _gaiaLocalFwd = new THREE.Vector3();
const _gaiaEqVec = new THREE.Vector3();

function notifyGaiaLoadingUi() {
  if (typeof updateHorizonZoomGaiaBadge === "function") {
    updateHorizonZoomGaiaBadge();
  }
}

function getGaiaLoadingState() {
  return {
    activeFetches: gaiaActiveFetches,
    loadedStars: gaiaSourceIdSet.size,
    enabled: showGaiaDeepStars,
    offline: typeof navigator !== "undefined" && navigator.onLine === false,
    inBackoff: performance.now() < gaiaBackoffUntilMs
  };
}

function abortStaleGaiaRequests(currentDir, desiredTier, abortAll = false) {
  if (!gaiaInFlightPatches.length) return;
  for (let i = 0; i < gaiaInFlightPatches.length; i++) {
    const tok = gaiaInFlightPatches[i];
    if (!tok || tok.abortedByStale || !tok.controller) continue;
    let shouldAbort = abortAll;
    if (!shouldAbort && typeof desiredTier === "number" && desiredTier > tok.tier) {
      // המשתמש כבר העמיק למדרגה עמוקה יותר — מבטל את הבקשה הרחבה והישנה כדי לפנות תור מיד
      shouldAbort = true;
    }
    if (!shouldAbort && currentDir && tok.centerDir) {
      const maxAngDeg = Math.max(1.5, (tok.radiusDeg || 1.0) * 1.45);
      if (currentDir.dot(tok.centerDir) < Math.cos(maxAngDeg * DEG_TO_RAD)) {
        shouldAbort = true;
      }
    }
    if (shouldAbort) {
      tok.abortedByStale = true;
      try { tok.controller.abort(); } catch (e) {}
    }
  }
}

function setGaiaDeepStarsVisible(v) {
  showGaiaDeepStars = Boolean(v);
  if (showGaiaDeepStars) {
    gaiaConsecutiveFails = 0;
    gaiaBackoffUntilMs = 0;
  } else {
    abortStaleGaiaRequests(null, null, true);
  }
  if (gaiaStarsGroup3D) gaiaStarsGroup3D.visible = showGaiaDeepStars && isGroundMode;
  notifyGaiaLoadingUi();
}

function resetGaiaStarsForSpaceMode() {
  abortStaleGaiaRequests(null, null, true);
  if (gaiaStarsGroup3D) gaiaStarsGroup3D.visible = false;
  notifyGaiaLoadingUi();
}

function ensureGaiaGroup3D() {
  if (gaiaStarsGroup3D) return gaiaStarsGroup3D;
  if (!threeZodiacGroup) return null;
  gaiaStarsGroup3D = new THREE.Group();
  gaiaStarsGroup3D.visible = false;
  threeZodiacGroup.add(gaiaStarsGroup3D);
  return gaiaStarsGroup3D;
}

function gaiaRaDecToLocalDir(raDeg, decDeg) {
  const raRad = raDeg * DEG_TO_RAD;
  const decRad = decDeg * DEG_TO_RAD;
  return new THREE.Vector3(
    Math.cos(decRad) * Math.cos(raRad),
    Math.sin(decRad),
    -Math.cos(decRad) * Math.sin(raRad)
  ).applyAxisAngle(_gaiaXAxis, -GAIA_EPS_J2000).normalize();
}

function gaiaLocalDirToRaDec(localDir) {
  _gaiaEqVec.copy(localDir).applyAxisAngle(_gaiaXAxis, GAIA_EPS_J2000).normalize();
  const decDeg = Math.asin(Math.max(-1, Math.min(1, _gaiaEqVec.y))) * RAD_TO_DEG;
  const raDeg = ((Math.atan2(-_gaiaEqVec.z, _gaiaEqVec.x) * RAD_TO_DEG) % 360 + 360) % 360;
  return { raDeg, decDeg };
}

function rebuildHipSpatialBucketsIfNeeded() {
  if (!Array.isArray(realStarCatalogList) || realStarCatalogList.length === 0) return;
  if (gaiaHipSpatialBuckets && gaiaHipBucketCount === realStarCatalogList.length) return;

  const buckets = new Map();
  for (let i = 0; i < realStarCatalogList.length; i++) {
    const s = realStarCatalogList[i];
    if (s.mag < 6.5) continue;
    const bx = Math.floor((((s.raDeg % 360) + 360) % 360) * 5);
    const by = Math.floor((s.decDeg + 90) * 5);
    const key = bx * 1000 + by;
    let arr = buckets.get(key);
    if (!arr) { arr = []; buckets.set(key, arr); }
    arr.push(s.raDeg, s.decDeg);
  }
  gaiaHipSpatialBuckets = buckets;
  gaiaHipBucketCount = realStarCatalogList.length;
}

function isNearExistingHipStar(raDeg, decDeg) {
  if (!gaiaHipSpatialBuckets) return false;
  const cosDec = Math.max(0.05, Math.cos(decDeg * DEG_TO_RAD));
  const raNorm = ((raDeg % 360) + 360) % 360;
  const bx0 = Math.floor(raNorm * 5);
  const by0 = Math.floor((decDeg + 90) * 5);
  const tolDeg2 = 0.003 * 0.003; // ~10.8 שניות קשת

  for (let dx = -1; dx <= 1; dx++) {
    const bx = (bx0 + dx + 1800) % 1800;
    for (let dy = -1; dy <= 1; dy++) {
      const by = by0 + dy;
      const arr = gaiaHipSpatialBuckets.get(bx * 1000 + by);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i += 2) {
        let dRa = Math.abs(arr[i] - raNorm);
        if (dRa > 180) dRa = 360 - dRa;
        const dDec = arr[i + 1] - decDeg;
        const dist2 = (dRa * cosDec) * (dRa * cosDec) + dDec * dDec;
        if (dist2 <= tolDeg2) return true;
      }
    }
  }
  return false;
}

function isSkyPatchAlreadyCovered(localDir, tier) {
  for (let i = 0; i < gaiaPatches.length; i++) {
    const p = gaiaPatches[i];
    if (p.tier >= tier && localDir.dot(p.centerDir) >= p.cosCover) return true;
  }
  for (let i = 0; i < gaiaInFlightPatches.length; i++) {
    const p = gaiaInFlightPatches[i];
    if (p.tier >= tier && localDir.dot(p.centerDir) >= p.cosCover) return true;
  }
  return false;
}

function gaiaBpRpToBv(bpRp) {
  if (typeof bpRp !== "number" || isNaN(bpRp)) return 0.65;
  return Math.max(-0.35, Math.min(2.0, (bpRp - 0.05) * 0.72));
}

function parseVizierTsvGaiaRows(tsvText) {
  if (typeof tsvText !== "string") throw new Error("Empty TSV");
  const trimmed = tsvText.trim();
  if (!trimmed || /^<!doctype|^<html/i.test(trimmed)) {
    throw new Error("Non-TSV response");
  }

  const lines = tsvText.split(/\r?\n/);
  let sep = "\t";
  let headerIdx = -1;
  let colSrc = -1, colRa = -1, colDec = -1, colMag = -1, colBpRp = -1;
  let sawVizierComment = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim()) continue;
    if (line.charCodeAt(0) === 35) { // '#'
      sawVizierComment = true;
      continue;
    }
    if (headerIdx < 0) {
      sep = line.indexOf("\t") >= 0 ? "\t" : ";";
      const cols = line.split(sep).map(s => s.trim());
      for (let c = 0; c < cols.length; c++) {
        const k = cols[c].toLowerCase();
        if (colSrc < 0 && (k === "source" || k === "source_id")) colSrc = c;
        else if (colRa < 0 && (k === "ra_icrs" || k === "_raj2000" || k === "ra")) colRa = c;
        else if (colDec < 0 && (k === "de_icrs" || k === "_dej2000" || k === "dec")) colDec = c;
        else if (colMag < 0 && (k === "gmag" || k === "phot_g_mean_mag")) colMag = c;
        else if (colBpRp < 0 && (k === "bp-rp" || k === "bp_rp")) colBpRp = c;
      }
      if (colSrc < 0 || colRa < 0 || colDec < 0 || colMag < 0) {
        throw new Error("Unexpected VizieR TSV columns");
      }
      headerIdx = i;
      break;
    }
  }

  if (headerIdx < 0) {
    // תשובת VizieR תקינה עם 0 כוכבים בתחום המבוקש מכילה הערות # בלבד
    if (sawVizierComment) return [];
    throw new Error("Invalid VizieR TSV");
  }

  const rows = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim() || line.charCodeAt(0) === 35) continue;
    if (/^[\s\-;\t]+$/.test(line)) continue; // שורת קווים מפרידים (-----)

    const parts = line.split(sep);
    if (parts.length <= Math.max(colSrc, colRa, colDec, colMag)) continue;

    const srcId = parts[colSrc].trim();
    const ra = parseFloat(parts[colRa]);
    const dec = parseFloat(parts[colDec]);
    const mag = parseFloat(parts[colMag]);
    if (!srcId || isNaN(ra) || isNaN(dec) || isNaN(mag)) continue;

    let bpRp = null;
    if (colBpRp >= 0 && colBpRp < parts.length) {
      const v = parseFloat(parts[colBpRp]);
      if (!isNaN(v)) bpRp = v;
    }
    rows.push([srcId, ra, dec, mag, bpRp]);
  }

  rows.sort((a, b) => a[3] - b[3]);
  return rows;
}

function fetchWithTimeout(url, timeoutMs, externalCtrl) {
  const ctrl = externalCtrl || (typeof AbortController !== "undefined" ? new AbortController() : null);
  const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, timeoutMs) : null;
  return fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
    .then(res => {
      if (tid) clearTimeout(tid);
      return res;
    })
    .catch(err => {
      if (tid) clearTimeout(tid);
      throw err;
    });
}

function fetchGaiaTapRows(raDeg, decDeg, radiusDeg, magMin, magCap, rowLimit, externalCtrl) {
  const raS = raDeg.toFixed(5);
  const decS = decDeg.toFixed(5);
  const radArcmin = (radiusDeg * 60.0).toFixed(2);
  const magMinS = magMin.toFixed(2);
  const magS = magCap.toFixed(2);

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return Promise.reject(new Error("Offline"));
  }

  // שרת Harvard CfA VizieR Mirror (ASU-TSV, תומך CORS ישיר וזמין ברציפות)
  const harvardUrl =
    "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv" +
    "?-source=I/355/gaiadr3" +
    "&-oc.form=dec" +
    `&-c=${encodeURIComponent(`${raS},${decS}`)}` +
    `&-c.rm=${radArcmin}` +
    "&-out=Source&-out=RA_ICRS&-out=DE_ICRS&-out=Gmag&-out=BP-RP" +
    `&Gmag=${magMinS}..${magS}` +
    "&-sort=Gmag" +
    `&-out.max=${rowLimit}`;

  return fetchWithTimeout(harvardUrl, 22000, externalCtrl)
    .then(res => {
      if (!res.ok) throw new Error(`VizieR Harvard HTTP ${res.status}`);
      return res.text();
    })
    .then(tsv => parseVizierTsvGaiaRows(tsv));
}

function addGaiaPatchToScene(rows, centerDir, radiusDeg, tier) {
  const grp = ensureGaiaGroup3D();
  if (!grp || !realStarsMat || !Array.isArray(rows)) return;

  rebuildHipSpatialBucketsIfNeeded();

  const keptStars = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const srcId = String(r[0] || "");
    const ra = Number(r[1]);
    const dec = Number(r[2]);
    const mag = Number(r[3]);
    const bpRp = (r[4] !== null && r[4] !== undefined) ? Number(r[4]) : NaN;

    if (!srcId || isNaN(ra) || isNaN(dec) || isNaN(mag)) continue;
    if (gaiaSourceIdSet.has(srcId)) continue;
    if (mag < 11.2 && isNearExistingHipStar(ra, dec)) continue;

    gaiaSourceIdSet.add(srcId);
    const bv = gaiaBpRpToBv(bpRp);
    const dir = gaiaRaDecToLocalDir(ra, dec);
    keptStars.push({
      dir,
      mag,
      bv,
      raDeg: ra,
      decDeg: dec,
      srcId,
      name: `Gaia DR3 ${srcId}`,
      engName: `Gaia DR3 ${srcId}`,
      hebName: null,
      hipId: "",
      desig: `Gaia DR3 ${srcId}`,
      con: "",
      isGaiaStar: true
    });
  }

  if (!keptStars.length) {
    // עדיין שומרים רישום כיסוי כדי לא לבקש שוב אזור ריק
    gaiaPatches.push({
      centerDir: centerDir.clone(),
      radiusDeg,
      cosCover: Math.cos(Math.max(0.05, radiusDeg * 0.48) * DEG_TO_RAD),
      cosBound: Math.cos(Math.min(89, radiusDeg * 1.15) * DEG_TO_RAD),
      tier,
      mesh: null,
      stars: []
    });
    return;
  }

  const count = keptStars.length;
  const positions = new Float32Array(count * 3);
  const posLow = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const mags = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const st = keptStars[i];
    const gx = st.dir.x * GAIA_SKY_RADIUS;
    const gy = st.dir.y * GAIA_SKY_RADIUS;
    const gz = st.dir.z * GAIA_SKY_RADIUS;
    const gxHi = Math.fround(gx), gyHi = Math.fround(gy), gzHi = Math.fround(gz);
    positions[i * 3] = gxHi;
    positions[i * 3 + 1] = gyHi;
    positions[i * 3 + 2] = gzHi;
    posLow[i * 3] = gx - gxHi;
    posLow[i * 3 + 1] = gy - gyHi;
    posLow[i * 3 + 2] = gz - gzHi;

    const [cr, cg, cb] = bvToRgbColor(st.bv);
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;

    sizes[i] = 1.5;
    alphas[i] = 0.3;
    mags[i] = st.mag;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aPosLow", new THREE.BufferAttribute(posLow, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geo.setAttribute("aMag", new THREE.BufferAttribute(mags, 1));

  const ptsMesh = new THREE.Points(geo, realStarsMat);
  ptsMesh.frustumCulled = false;
  grp.add(ptsMesh);

  gaiaPatches.push({
    centerDir: centerDir.clone(),
    radiusDeg,
    cosCover: Math.cos(Math.max(0.05, radiusDeg * 0.48) * DEG_TO_RAD),
    cosBound: Math.cos(Math.min(89, radiusDeg * 1.15) * DEG_TO_RAD),
    tier,
    mesh: ptsMesh,
    stars: keptStars
  });

  // פינוי אריח ישן אם עוברים את תקרת הזיכרון (48 אריחים)
  while (gaiaPatches.length > GAIA_MAX_PATCHES) {
    const old = gaiaPatches.shift();
    if (old.mesh) {
      grp.remove(old.mesh);
      if (old.mesh.geometry) old.mesh.geometry.dispose();
    }
    if (old.stars) {
      for (let i = 0; i < old.stars.length; i++) {
        gaiaSourceIdSet.delete(old.stars[i].srcId);
      }
    }
  }
}

function updateGaiaDeepStars3D(effectiveDaylight, fovNow, worldUp, magLimitNow) {
  const grp = ensureGaiaGroup3D();
  if (!grp) return;

  const nightFactor = Math.max(0, Math.min(1, 1.0 - effectiveDaylight * 1.45));
  const active = Boolean(
    showGaiaDeepStars &&
    isGroundMode &&
    activeView === "horizon" &&
    groundDiveProgress >= 0.94 &&
    nightFactor > 0.08 &&
    threeCamera &&
    threeZodiacGroup
  );

  const localTilesOn = (typeof hasLocalStarTilesActive === "function" && hasLocalStarTilesActive());
  const localMaxMag = (typeof getLocalStarTilesMaxMag === "function") ? getLocalStarTilesMaxMag() : 12.0;

  grp.visible = active && fovNow < 22.0;
  // כאשר אריחי הכוכבים המקומיים (עד mag 12.0) פעילים — Gaia נכנס רק מעל mag ~11.6 / מתחת ל-FOV 2.2°
  if (!active) return;
  if (localTilesOn) {
    if (fovNow >= 2.2 || magLimitNow < (localMaxMag - 0.5)) return;
  } else if (fovNow >= 4.5) {
    return;
  }

  threeCamera.getWorldDirection(_gaiaCamFwdW);
  const invZQuat = threeZodiacGroup.quaternion.clone().invert();
  _gaiaLocalFwd.copy(_gaiaCamFwdW).applyQuaternion(invZQuat).normalize();

  // מוודא שהמצלמה מסתכלת מעל האופק (אלא אם הקרקע הוסתרה עם G)
  const localUp = worldUp.clone().applyQuaternion(invZQuat).normalize();
  const gndMaskGaia = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  if (gndMaskGaia && _gaiaLocalFwd.dot(localUp) < -0.05) return;

  const nowMs = performance.now();
  const movedAngDeg = Math.acos(Math.max(-1, Math.min(1, _gaiaLocalFwd.dot(gaiaLastCamDir)))) * RAD_TO_DEG;
  const fovChanged = Math.abs(Math.log2(Math.max(0.001, fovNow) / Math.max(0.001, gaiaLastFov))) > 0.08;

  if (isDraggingGround || movedAngDeg > Math.max(0.04, fovNow * 0.03) || fovChanged) {
    gaiaLastMoveMs = nowMs;
    gaiaLastCamDir.copy(_gaiaLocalFwd);
    gaiaLastFov = fovNow;
    return;
  }

  // עצירת שליפה בהאצת זמן (> ×1 קדימה או אחורה) כדי לא לבזבז בקשות על שמיים חולפים
  const curSpeedLvl = (typeof timeSpeedLevel === "number") ? Math.abs(timeSpeedLevel) : 1;
  if (curSpeedLvl > 1) {
    abortStaleGaiaRequests(null, null, true);
    return;
  }

  // המתנה קצרה (320ms) אחרי שהמשתמש עצר גרירה/זום לפני שליפה
  if (nowMs - gaiaLastMoveMs < 320) return;

  // קביעת שכבת העומק — כאשר אריחים מקומיים פעילים שולפים רק כוכבים חלשים מ-11.95 ברדיוס זעיר ומהיר (≤0.90°)
  let tier, radiusDeg, magCap, rowLimit;
  const magMin = localTilesOn ? Math.max(7.6, localMaxMag - 0.05) : 7.6;
  if (!localTilesOn && fovNow >= 2.2) {
    tier = 1;
    radiusDeg = Math.min(1.30, Math.max(0.85, fovNow * 0.36));
    magCap = Math.min(12.2, Math.max(10.8, magLimitNow + 0.7));
    rowLimit = 1000;
  } else if (fovNow >= 1.0) {
    tier = 2;
    radiusDeg = localTilesOn
      ? Math.min(0.90, Math.max(0.50, fovNow * 0.52))
      : Math.min(1.05, Math.max(0.55, fovNow * 0.58));
    magCap = Math.min(13.8, Math.max(12.6, magLimitNow + 0.7));
    rowLimit = 1300;
  } else if (fovNow >= 0.35) {
    tier = 3;
    radiusDeg = Math.min(0.62, Math.max(0.35, fovNow * 0.80));
    magCap = Math.min(15.2, Math.max(13.8, magLimitNow + 0.8));
    rowLimit = 1600;
  } else {
    tier = 4;
    radiusDeg = Math.min(0.35, Math.max(0.20, fovNow * 1.10));
    magCap = Math.min(16.0, Math.max(14.8, magLimitNow + 0.9));
    rowLimit = 1800;
  }

  // ביטול חכם של בקשות קודמות ממדרגה רחבה יותר או מאזור שמיים שכבר עזבנו
  abortStaleGaiaRequests(_gaiaLocalFwd, tier, false);

  if (gaiaActiveFetches >= GAIA_MAX_CONCURRENT) return;
  if (nowMs < gaiaBackoffUntilMs) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (isSkyPatchAlreadyCovered(_gaiaLocalFwd, tier)) return;

  const { raDeg, decDeg } = gaiaLocalDirToRaDec(_gaiaLocalFwd);

  // קיזוז חכם קדימה בכיוון התנועה השמיימית (Lead) כשהזמן רץ ב-×1 והמצלמה לא נעולה על עצם
  let queryRaDeg = raDeg;
  let queryCenterDir = _gaiaLocalFwd.clone();
  const isUnlockedRealTime = Boolean(
    (typeof isPlaying !== "undefined" && isPlaying) &&
    curSpeedLvl === 1 &&
    (typeof isGroundLockActive === "undefined" || !isGroundLockActive)
  );
  if (isUnlockedRealTime) {
    const dirSign = (typeof timeSpeedLevel === "number" && timeSpeedLevel < 0) ? -1 : 1;
    const cosDec = Math.max(0.2, Math.cos(decDeg * DEG_TO_RAD));
    const maxLeadDeg = Math.min(0.035, radiusDeg * 0.22);
    const leadRaDeg = dirSign * Math.min(maxLeadDeg / cosDec, 0.15);
    queryRaDeg = ((raDeg + leadRaDeg) % 360 + 360) % 360;
    queryCenterDir = gaiaRaDecToLocalDir(queryRaDeg, decDeg);
  }

  const reqCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const inflightToken = {
    centerDir: queryCenterDir,
    radiusDeg,
    cosCover: Math.cos(Math.max(0.05, radiusDeg * 0.48) * DEG_TO_RAD),
    tier,
    controller: reqCtrl,
    abortedByStale: false
  };
  gaiaInFlightPatches.push(inflightToken);
  gaiaActiveFetches++;
  notifyGaiaLoadingUi();

  fetchGaiaTapRows(queryRaDeg, decDeg, radiusDeg, magMin, magCap, rowLimit, reqCtrl)
    .then(rows => {
      if (inflightToken.abortedByStale) return;
      gaiaConsecutiveFails = 0;
      gaiaBackoffUntilMs = 0;
      addGaiaPatchToScene(rows, inflightToken.centerDir, radiusDeg, tier);
    })
    .catch(() => {
      // ביטול יזום שלנו בגלל זום מהיר אינו נחשב תקלת שרת ולא מפעיל Backoff
      if (inflightToken.abortedByStale) return;
      // השהיה שקטה הדרגתית (15ש׳ ← 60ש׳ ← 5דק׳) במקרה של ניתוק או חסימה כדי למנוע הצפת הקונסול
      gaiaConsecutiveFails++;
      const waitMs = gaiaConsecutiveFails === 1 ? 15000 : (gaiaConsecutiveFails === 2 ? 60000 : 300000);
      gaiaBackoffUntilMs = performance.now() + waitMs;
    })
    .finally(() => {
      gaiaActiveFetches = Math.max(0, gaiaActiveFetches - 1);
      const idx = gaiaInFlightPatches.indexOf(inflightToken);
      if (idx >= 0) gaiaInFlightPatches.splice(idx, 1);
      notifyGaiaLoadingUi();
    });
}

function findNearestGaiaStar(localRayDir, maxDistSq, localUp, magLimit) {
  if (!showGaiaDeepStars || !gaiaStarsGroup3D || !gaiaStarsGroup3D.visible || !gaiaPatches.length) {
    return null;
  }
  const gndMaskPick = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  const atmoExtPick = (typeof showAtmosphere === "undefined" || showAtmosphere) ? 0.85 : 0.0;
  const rx = localRayDir.x, ry = localRayDir.y, rz = localRayDir.z;
  let best = null;
  let bestScore = -Infinity;

  for (let pIdx = 0; pIdx < gaiaPatches.length; pIdx++) {
    const patch = gaiaPatches[pIdx];
    if (!patch.stars.length || localRayDir.dot(patch.centerDir) < patch.cosBound) continue;
    for (let i = 0; i < patch.stars.length; i++) {
      const s = patch.stars[i];
      if (s.mag > magLimit + 0.25) break; // ממוין לפי בהירות עולה מ-ORDER BY Gmag ASC
      const sinAlt = s.dir.dot(localUp);
      const minGaiaSinAlt = (typeof isSkyRefractionActive === "function" && isSkyRefractionActive()) ? -0.0100 : 0.0;
      if (gndMaskPick && sinAlt < minGaiaSinAlt) continue;
      const tAlt = Math.max(0, Math.min(1, Math.max(0, sinAlt) / 0.26));
      const smoothAlt = tAlt * tAlt * (3 - 2 * tAlt);
      if (s.mag + (1.0 - smoothAlt) * atmoExtPick > magLimit + 0.2) continue;

      const ddx = rx - s.dir.x, ddy = ry - s.dir.y, ddz = rz - s.dir.z;
      const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
      if (distSq <= maxDistSq) {
        const score = (1.0 - Math.sqrt(distSq / maxDistSq)) - (s.mag * 0.035);
        if (score > bestScore) {
          bestScore = score;
          best = s;
        }
      }
    }
  }
  return best;
}
