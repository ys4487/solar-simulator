/* =========================================================================
   gaia-stars.js — הזרמה דינמית של כוכבי עומק אמיתיים מקטלוג Gaia DR3
   (CDS VizieR TAP תומך CORS + השהיה שקטה בעת ניתוק/חסימה) בזום טלסקופי במבט האופק
   ========================================================================= */

let showGaiaDeepStars = true;
let gaiaStarsGroup3D = null;
let gaiaPatches = [];           // אריחי שמיים שנטענו (FIFO עד 36 אריחים)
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

const GAIA_MAX_PATCHES = 36;
const GAIA_MAX_CONCURRENT = 2;
const GAIA_SKY_RADIUS = 393; // זהה לרדיוס של קטלוג Hipparcos (zodiacRadius + 8)
const GAIA_EPS_J2000 = 23.4392911 * DEG_TO_RAD;
const _gaiaXAxis = new THREE.Vector3(1, 0, 0);
const _gaiaCamFwdW = new THREE.Vector3();
const _gaiaLocalFwd = new THREE.Vector3();
const _gaiaEqVec = new THREE.Vector3();

function setGaiaDeepStarsVisible(v) {
  showGaiaDeepStars = Boolean(v);
  if (showGaiaDeepStars) {
    gaiaConsecutiveFails = 0;
    gaiaBackoffUntilMs = 0;
  }
  if (gaiaStarsGroup3D) gaiaStarsGroup3D.visible = showGaiaDeepStars && isGroundMode;
}

function resetGaiaStarsForSpaceMode() {
  if (gaiaStarsGroup3D) gaiaStarsGroup3D.visible = false;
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

function fetchGaiaTapRows(raDeg, decDeg, radiusDeg, magCap, rowLimit) {
  const raS = raDeg.toFixed(5);
  const decS = decDeg.toFixed(5);
  const radS = radiusDeg.toFixed(4);
  const magS = magCap.toFixed(2);

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return Promise.reject(new Error("Offline"));
  }

  const vizierAdql =
    `SELECT TOP ${rowLimit} Source, RA_ICRS, DE_ICRS, Gmag, "BP-RP" ` +
    `FROM "I/355/gaiadr3" ` +
    `WHERE 1=CONTAINS(POINT('ICRS', RA_ICRS, DE_ICRS), CIRCLE('ICRS', ${raS}, ${decS}, ${radS})) ` +
    `AND Gmag > 7.6 AND Gmag <= ${magS} ORDER BY Gmag ASC`;

  const url = `https://tapvizier.cds.unistra.fr/TAPVizieR/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=json&QUERY=${encodeURIComponent(vizierAdql)}`;
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const tid = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
  return fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
    .then(res => {
      if (tid) clearTimeout(tid);
      if (!res.ok) throw new Error(`TAP HTTP ${res.status}`);
      return res.json();
    })
    .then(json => {
      if (!json || !Array.isArray(json.data)) throw new Error("Invalid TAP JSON");
      return json.data;
    })
    .catch(err => {
      if (tid) clearTimeout(tid);
      throw err;
    });
}

function addGaiaPatchToScene(rows, centerDir, radiusDeg, tier) {
  const grp = ensureGaiaGroup3D();
  if (!grp || !realStarsMat || !Array.isArray(rows) || !rows.length) return;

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
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const mags = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const st = keptStars[i];
    positions[i * 3] = st.dir.x * GAIA_SKY_RADIUS;
    positions[i * 3 + 1] = st.dir.y * GAIA_SKY_RADIUS;
    positions[i * 3 + 2] = st.dir.z * GAIA_SKY_RADIUS;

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

  // פינוי אריח ישן אם עוברים את תקרת הזיכרון (36 אריחים)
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

  grp.visible = active && fovNow < 22.0;
  if (!active || fovNow >= 15.0) return;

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

  // המתנה קצרה (240ms) אחרי שהמשתמש עצר גרירה/זום לפני שליפה
  if (nowMs - gaiaLastMoveMs < 240) return;
  if (gaiaActiveFetches >= GAIA_MAX_CONCURRENT) return;
  if (nowMs < gaiaBackoffUntilMs) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  // קביעת שכבת העומק ורדיוס הקונוס לפי הזום הנוכחי
  let tier, radiusDeg, magCap, rowLimit;
  if (fovNow >= 3.2) {
    tier = 1;
    radiusDeg = Math.min(7.5, Math.max(2.6, fovNow * 0.92));
    magCap = Math.min(12.2, Math.max(10.8, magLimitNow + 0.8));
    rowLimit = 1600;
  } else if (fovNow >= 0.7) {
    tier = 2;
    radiusDeg = Math.min(3.2, Math.max(0.85, fovNow * 1.15));
    magCap = Math.min(14.2, Math.max(12.4, magLimitNow + 0.8));
    rowLimit = 1800;
  } else {
    tier = 3;
    radiusDeg = Math.min(0.95, Math.max(0.10, fovNow * 1.35));
    magCap = Math.min(16.0, Math.max(14.0, magLimitNow + 0.9));
    rowLimit = 1800;
  }

  if (isSkyPatchAlreadyCovered(_gaiaLocalFwd, tier)) return;

  const { raDeg, decDeg } = gaiaLocalDirToRaDec(_gaiaLocalFwd);
  const inflightToken = {
    centerDir: _gaiaLocalFwd.clone(),
    cosCover: Math.cos(Math.max(0.05, radiusDeg * 0.48) * DEG_TO_RAD),
    tier
  };
  gaiaInFlightPatches.push(inflightToken);
  gaiaActiveFetches++;

  fetchGaiaTapRows(raDeg, decDeg, radiusDeg, magCap, rowLimit)
    .then(rows => {
      gaiaConsecutiveFails = 0;
      gaiaBackoffUntilMs = 0;
      addGaiaPatchToScene(rows, inflightToken.centerDir, radiusDeg, tier);
    })
    .catch(() => {
      // השהיה שקטה הדרגתית (15ש׳ ← 60ש׳ ← 5דק׳) במקרה של ניתוק או חסימה כדי למנוע הצפת הקונסול
      gaiaConsecutiveFails++;
      const waitMs = gaiaConsecutiveFails === 1 ? 15000 : (gaiaConsecutiveFails === 2 ? 60000 : 300000);
      gaiaBackoffUntilMs = performance.now() + waitMs;
      gaiaPatches.push({
        centerDir: inflightToken.centerDir.clone(),
        radiusDeg,
        cosCover: inflightToken.cosCover,
        cosBound: inflightToken.cosCover,
        tier,
        mesh: null,
        stars: []
      });
    })
    .finally(() => {
      gaiaActiveFetches = Math.max(0, gaiaActiveFetches - 1);
      const idx = gaiaInFlightPatches.indexOf(inflightToken);
      if (idx >= 0) gaiaInFlightPatches.splice(idx, 1);
    });
}

function findNearestGaiaStar(localRayDir, minDot, localUp, magLimit) {
  if (!showGaiaDeepStars || !gaiaStarsGroup3D || !gaiaStarsGroup3D.visible || !gaiaPatches.length) {
    return null;
  }
  const dotSpan = Math.max(1e-10, 1.0 - minDot);
  const gndMaskPick = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  const atmoExtPick = (typeof showAtmosphere === "undefined" || showAtmosphere) ? 0.85 : 0.0;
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

      const dot = localRayDir.dot(s.dir);
      if (dot >= minDot) {
        const score = ((dot - minDot) / dotSpan) - (s.mag * 0.035);
        if (score > bestScore) {
          bestScore = score;
          best = s;
        }
      }
    }
  }
  return best;
}


