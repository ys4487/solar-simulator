/* =========================================================================
   star-tiles.js — טוען אריחי כוכבים בינאריים מקומיים ("שביל החלב" — עד mag 12.0)
   • קורא אינדקס ./stars/tiles/index.json ומושך בזום רק את 2–6 האריחים שבשדה הראייה
   • פורמט בינארי דחוס של 8 בתים לכוכב (<HHHh) + מטמון LRU חכם (עד 28 אריחים)
   • משתמש באותו שיידר realStarsMat (נצנוץ, שבירה אטמוספרית, Bortle וגדילת זום)
   ========================================================================= */

let starTilesGroup3D = null;
let starTilesRadius = 393;
let starTilesReady = false;
let starTilesInitPromise = null;
let starTilesMeta = null;         // Array of tile descriptors from index.json
let starTilesGridN = 8;
let starTilesMaxMag = 12.0;

const starTilesLoadedMap = new Map();   // key -> { meta, mesh, positions, mags, bvs, count, lastUsedMs }
const starTilesInFlightSet = new Set(); // keys currently being fetched
let starTilesActiveFetches = 0;

const STAR_TILES_MAX_LOADED = 28;
const STAR_TILES_MAX_CONCURRENT = 4;
const STAR_TILES_EPS_J2000 = 23.4392911 * DEG_TO_RAD;
const STAR_TILES_COS_EPS = Math.cos(STAR_TILES_EPS_J2000);
const STAR_TILES_SIN_EPS = Math.sin(STAR_TILES_EPS_J2000);

const _stCamFwdW = new THREE.Vector3();
const _stLocalFwd = new THREE.Vector3();
const _stLocalUp = new THREE.Vector3();
const _stInvZQuat = new THREE.Quaternion();

function hasLocalStarTilesActive() {
  return starTilesReady;
}

function getLocalStarTilesMaxMag() {
  return starTilesReady ? starTilesMaxMag : 8.0;
}

function ensureStarTilesGroup3D(parentGroup) {
  if (starTilesGroup3D) return starTilesGroup3D;
  const host = parentGroup || (typeof threeZodiacGroup !== "undefined" ? threeZodiacGroup : null);
  if (!host) return null;
  starTilesGroup3D = new THREE.Group();
  starTilesGroup3D.visible = false;
  host.add(starTilesGroup3D);
  return starTilesGroup3D;
}

function resetStarTilesForSpaceMode() {
  if (starTilesGroup3D) starTilesGroup3D.visible = false;
}

function initStarTiles3D(parentGroup, radius) {
  if (typeof radius === "number" && radius > 0) starTilesRadius = radius;
  ensureStarTilesGroup3D(parentGroup);
  if (starTilesInitPromise) return starTilesInitPromise;

  starTilesInitPromise = fetch("./stars/tiles/index.json")
    .then(res => {
      if (!res.ok) throw new Error(`No local star tiles (${res.status})`);
      return res.json();
    })
    .then(idx => {
      if (!idx || !Array.isArray(idx.tiles) || !idx.tiles.length) {
        throw new Error("Invalid star tiles index");
      }
      starTilesGridN = Number(idx.gridN) || 8;
      starTilesMaxMag = Number(idx.maxMag) || 12.0;
      starTilesMeta = idx.tiles
        .filter(t => t && t[7] > 0)
        .map(t => ({
          key: `f${t[0]}_${t[1]}_${t[2]}`,
          face: t[0],
          iu: t[1],
          iv: t[2],
          cx: t[3],
          cy: t[4],
          cz: t[5],
          boundRad: t[6],
          sinBound: Math.sin(t[6]),
          count: t[7]
        }));
      starTilesReady = starTilesMeta.length > 0;
      return starTilesReady;
    })
    .catch(() => {
      starTilesReady = false;
      return false;
    });

  return starTilesInitPromise;
}

function formatStarTileDesignation(raDeg, decDeg) {
  const raH = (((raDeg % 360) + 360) % 360) / 15.0;
  const hh = Math.floor(raH);
  const mm = ((raH - hh) * 60.0).toFixed(1).padStart(4, "0");
  const sign = decDeg >= 0 ? "+" : "-";
  const absDec = Math.abs(decDeg);
  const dd = Math.floor(absDec);
  const dm = Math.floor((absDec - dd) * 60.0);
  return `Star J${String(hh).padStart(2, "0")}${mm}${sign}${String(dd).padStart(2, "0")}${String(dm).padStart(2, "0")}`;
}

function decodeAndAddStarTile(meta, arrayBuffer) {
  const grp = ensureStarTilesGroup3D();
  if (!grp || !realStarsMat || !arrayBuffer || arrayBuffer.byteLength < 8) return;
  if (starTilesLoadedMap.has(meta.key)) return;

  const dv = new DataView(arrayBuffer);
  // אימות חתימת פורמט "STL1"
  if (dv.getUint8(0) !== 83 || dv.getUint8(1) !== 84 || dv.getUint8(2) !== 76 || dv.getUint8(3) !== 49) {
    return;
  }
  const count = dv.getUint32(4, true);
  if (!count || arrayBuffer.byteLength < 8 + count * 8) return;

  const cellSize = 2.0 / starTilesGridN;
  const u0 = -1.0 + meta.iu * cellSize;
  const v0 = -1.0 + meta.iv * cellSize;
  const uvScale = cellSize / 65535.0;
  const face = meta.face;
  const rSky = starTilesRadius;

  const positions = new Float32Array(count * 3);
  const posLow = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const mags = new Float32Array(count);
  const bvs = new Float32Array(count);

  let off = 8;
  for (let i = 0; i < count; i++, off += 8) {
    const qu = dv.getUint16(off, true);
    const qv = dv.getUint16(off + 2, true);
    const mag = dv.getUint16(off + 4, true) * 0.001 - 2.0;
    const bv = dv.getInt16(off + 6, true) * 0.001;

    const u = u0 + qu * uvScale;
    const v = v0 + qv * uvScale;
    let ex, ey, ez;
    if (face === 0)      { ex =  1.0; ey = u;    ez = v; }
    else if (face === 1) { ex = -1.0; ey = u;    ez = v; }
    else if (face === 2) { ex = u;    ey =  1.0; ez = v; }
    else if (face === 3) { ex = u;    ey = -1.0; ez = v; }
    else if (face === 4) { ex = u;    ey = v;    ez =  1.0; }
    else                 { ex = u;    ey = v;    ez = -1.0; }

    const invN = 1.0 / Math.sqrt(ex * ex + ey * ey + ez * ez);
    ex *= invN;
    ey *= invN;
    ez *= invN;

    // המרה ישירה ממערכת משוונית J2000 (ex,ey,ez) ל-Three.js אקליפטי (בדיוק כמו sky-stars.js)
    const tx = ex;
    const ty = ez * STAR_TILES_COS_EPS - ey * STAR_TILES_SIN_EPS;
    const tz = -ez * STAR_TILES_SIN_EPS - ey * STAR_TILES_COS_EPS;

    const p3 = i * 3;
    const vx = tx * rSky, vy = ty * rSky, vz = tz * rSky;
    const pxHi = Math.fround(vx), pyHi = Math.fround(vy), pzHi = Math.fround(vz);
    positions[p3]     = pxHi;
    positions[p3 + 1] = pyHi;
    positions[p3 + 2] = pzHi;
    posLow[p3]        = vx - pxHi;
    posLow[p3 + 1]    = vy - pyHi;
    posLow[p3 + 2]    = vz - pzHi;

    const [cr, cg, cb] = bvToRgbColor(bv);
    colors[p3]     = cr;
    colors[p3 + 1] = cg;
    colors[p3 + 2] = cb;

    sizes[i] = 1.5;
    alphas[i] = 0.28;
    mags[i] = mag;
    bvs[i] = bv;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aPosLow", new THREE.BufferAttribute(posLow, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geo.setAttribute("aMag", new THREE.BufferAttribute(mags, 1));

  const mesh = new THREE.Points(geo, realStarsMat);
  mesh.frustumCulled = false;
  grp.add(mesh);

  starTilesLoadedMap.set(meta.key, {
    meta,
    mesh,
    positions,
    posLow,
    mags,
    bvs,
    count,
    lastUsedMs: performance.now()
  });

  evictOldStarTilesIfNeeded();
}

function evictOldStarTilesIfNeeded() {
  if (starTilesLoadedMap.size <= STAR_TILES_MAX_LOADED || !starTilesGroup3D) return;
  const entries = Array.from(starTilesLoadedMap.values());
  entries.sort((a, b) => a.lastUsedMs - b.lastUsedMs);

  let idx = 0;
  while (starTilesLoadedMap.size > STAR_TILES_MAX_LOADED && idx < entries.length) {
    const old = entries[idx++];
    // לא מפנים אריח שמוצג כרגע במסך
    if (old.mesh && old.mesh.visible && entries.length - idx >= 6) continue;
    starTilesGroup3D.remove(old.mesh);
    if (old.mesh.geometry) old.mesh.geometry.dispose();
    starTilesLoadedMap.delete(old.meta.key);
  }
}

function requestStarTile(meta) {
  if (starTilesLoadedMap.has(meta.key) || starTilesInFlightSet.has(meta.key)) return;
  starTilesInFlightSet.add(meta.key);
  starTilesActiveFetches++;

  fetch(`./stars/tiles/${meta.key}.bin`)
    .then(res => {
      if (!res.ok) throw new Error(`Tile HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then(buf => {
      decodeAndAddStarTile(meta, buf);
    })
    .catch(() => {})
    .finally(() => {
      starTilesActiveFetches = Math.max(0, starTilesActiveFetches - 1);
      starTilesInFlightSet.delete(meta.key);
    });
}

function updateStarTiles3D(effectiveDaylight, fovNow, worldUp, magLimitNow) {
  if (!starTilesReady || !starTilesMeta || !threeCamera || !threeZodiacGroup) return;
  const grp = ensureStarTilesGroup3D();
  if (!grp) return;

  const nightFactor = Math.max(0, Math.min(1, 1.0 - effectiveDaylight * 1.45));
  const active = Boolean(
    isGroundMode &&
    activeView === "horizon" &&
    groundDiveProgress >= 0.90 &&
    nightFactor > 0.08
  );

  // בשדה רחב (ללא זום) stars.8.json כבר מכסה הכול — מדליקים אריחים כשהבהירות עולה מעל ~7.2 או FOV < 22°
  const needTiles = active && (fovNow < 22.0 || magLimitNow > 7.25);
  grp.visible = needTiles;
  if (!needTiles) return;

  threeCamera.getWorldDirection(_stCamFwdW);
  _stInvZQuat.copy(threeZodiacGroup.quaternion).invert();
  _stLocalFwd.copy(_stCamFwdW).applyQuaternion(_stInvZQuat).normalize();
  _stLocalUp.copy(worldUp).applyQuaternion(_stInvZQuat).normalize();

  const gndMask = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  const aspect = Math.max(0.5, Math.min(3.0, threeCamera.aspect || 1.6));
  const halfVRad = (Math.max(0.001, fovNow) * 0.5) * DEG_TO_RAD;
  const halfDiagRad = Math.atan(Math.tan(halfVRad) * Math.sqrt(1.0 + aspect * aspect));
  const nowMs = performance.now();

  const toFetch = [];

  for (let i = 0; i < starTilesMeta.length; i++) {
    const m = starTilesMeta[i];
    const dotCam = _stLocalFwd.x * m.cx + _stLocalFwd.y * m.cy + _stLocalFwd.z * m.cz;
    const minDot = Math.cos(Math.min(Math.PI, halfDiagRad + m.boundRad));
    const inView = dotCam >= minDot;

    let aboveHor = true;
    if (gndMask) {
      const dotUp = _stLocalUp.x * m.cx + _stLocalUp.y * m.cy + _stLocalUp.z * m.cz;
      if (dotUp < -m.sinBound - 0.03) aboveHor = false;
    }

    const loaded = starTilesLoadedMap.get(m.key);
    if (loaded) {
      const visNow = inView && aboveHor;
      loaded.mesh.visible = visNow;
      if (visNow) loaded.lastUsedMs = nowMs;
    } else if (inView && aboveHor && (fovNow < 19.0 || magLimitNow > 7.45)) {
      if (!starTilesInFlightSet.has(m.key)) {
        toFetch.push({ meta: m, dotCam });
      }
    }
  }

  if (toFetch.length && starTilesActiveFetches < STAR_TILES_MAX_CONCURRENT) {
    // טוען קודם את האריח הקרוב ביותר למרכז המצלמה
    toFetch.sort((a, b) => b.dotCam - a.dotCam);
    const budget = STAR_TILES_MAX_CONCURRENT - starTilesActiveFetches;
    for (let i = 0; i < Math.min(budget, toFetch.length); i++) {
      requestStarTile(toFetch[i].meta);
    }
  }
}

function findNearestTileStar(localRayDir, maxDistSq, localUp, magLimit) {
  if (!starTilesReady || !starTilesGroup3D || !starTilesGroup3D.visible || !starTilesLoadedMap.size) {
    return null;
  }

  const gndMaskPick = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  const atmoExtPick = (typeof showAtmosphere === "undefined" || showAtmosphere) ? 0.85 : 0.0;
  const minSinAlt = (typeof isSkyRefractionActive === "function" && isSkyRefractionActive()) ? -0.0100 : 0.0;
  const invR = 1.0 / starTilesRadius;

  const rx = localRayDir.x, ry = localRayDir.y, rz = localRayDir.z;
  const ux = localUp.x, uy = localUp.y, uz = localUp.z;

  let bestTile = null;
  let bestIdx = -1;
  let bestScore = -Infinity;

  starTilesLoadedMap.forEach(tile => {
    if (!tile.mesh || !tile.mesh.visible || !tile.count) return;
    const m = tile.meta;
    const dotTile = rx * m.cx + ry * m.cy + rz * m.cz;
    if (dotTile < Math.cos(Math.min(Math.PI, m.boundRad + 0.04))) return;

    const pos = tile.positions;
    const pLo = tile.posLow;
    const mags = tile.mags;
    const n = tile.count;
    for (let i = 0; i < n; i++) {
      const mag = mags[i];
      if (mag > magLimit + 0.20) break; // ממוין לפי בהירות עולה!

      const p3 = i * 3;
      const dx = (pos[p3] + pLo[p3]) * invR;
      const dy = (pos[p3 + 1] + pLo[p3 + 1]) * invR;
      const dz = (pos[p3 + 2] + pLo[p3 + 2]) * invR;

      const sinAlt = dx * ux + dy * uy + dz * uz;
      if (gndMaskPick && sinAlt < minSinAlt) continue;
      const tAlt = Math.max(0, Math.min(1, Math.max(0, sinAlt) / 0.26));
      const smoothAlt = tAlt * tAlt * (3 - 2 * tAlt);
      if (mag + (1.0 - smoothAlt) * atmoExtPick > magLimit + 0.18) continue;

      const ddx = rx - dx, ddy = ry - dy, ddz = rz - dz;
      const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
      if (distSq <= maxDistSq) {
        const score = (1.0 - Math.sqrt(distSq / maxDistSq)) - (mag * 0.035);
        if (score > bestScore) {
          bestScore = score;
          bestTile = tile;
          bestIdx = i;
        }
      }
    }
  });

  if (!bestTile || bestIdx < 0) return null;

  const p3 = bestIdx * 3;
  const tx = (bestTile.positions[p3] + bestTile.posLow[p3]) * invR;
  const ty = (bestTile.positions[p3 + 1] + bestTile.posLow[p3 + 1]) * invR;
  const tz = (bestTile.positions[p3 + 2] + bestTile.posLow[p3 + 2]) * invR;
  const mag = bestTile.mags[bestIdx];
  const bv = bestTile.bvs[bestIdx];

  // שחזור קואורדינטות משווניות J2000 (RA/Dec) עבור פאנל פרטי עצם
  const eqZ = ty * STAR_TILES_COS_EPS - tz * STAR_TILES_SIN_EPS;
  const eqY = -(ty * STAR_TILES_SIN_EPS + tz * STAR_TILES_COS_EPS);
  const eqX = tx;
  const decDeg = Math.asin(Math.max(-1, Math.min(1, eqZ))) * RAD_TO_DEG;
  const raDeg = ((Math.atan2(eqY, eqX) * RAD_TO_DEG) % 360 + 360) % 360;
  const label = formatStarTileDesignation(raDeg, decDeg);

  return {
    dir: new THREE.Vector3(tx, ty, tz).normalize(),
    mag,
    bv,
    raDeg,
    decDeg,
    name: label,
    engName: label,
    hebName: null,
    hipId: "",
    desig: "קטלוג כוכבי עומק (Stellarium / Gaia DR3)",
    con: "",
    isTileStar: true
  };
}
