/* =========================================================================
   eclipses-engine.js — מנוע ליקויי חמה ולבנה דינמי לכל שנה + רצועת מסלול על הגלובוס 3D
   • חיפוש דינמי של כל ליקויי החמה והלבנה לכל שנה (1600–2400) דרך astronomy-engine
   • חישוב מקומי מדויק לעיר הפעילה: אחוז כיסוי, זמני מגע C1–C4 / P1–P4 וגובה השמש/הירח
   • חישוב וציור רצועת הצל המלא/הטבעתי על גלובוס כדור הארץ (שכבה עצמאית שאינה משנה את הצל החי)
   ========================================================================= */

const eclipsesYearCache = new Map();
const eclipseLocalCache = new Map();
const eclipsePathCache = new Map();

let eclipseActiveYear = new Date().getFullYear();
let eclipseFilterMode = "all"; // "all" | "solar" | "lunar"
let selectedEclipseEntry = null;
let showEclipsePath3D = true;
let eclipsePath3DGroup = null;
let activeEclipsePathId = null;
let lastEclipseCitySig = "";
let eclipsesUiInitialized = false;

const ECLIPSE_MONTHS_HEB = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"
];

function getSolarKindHeb(kind) {
  if (kind === "total") return "מלא";
  if (kind === "annular") return "טבעתי";
  if (kind === "hybrid") return "היברידי (מלא-טבעתי)";
  return "חלקי";
}

function getLunarKindHeb(kind) {
  if (kind === "total") return "מלא";
  if (kind === "partial") return "חלקי";
  return "חצי-צל";
}

function fmtEclipseDateGreg(d) {
  return `${d.getDate()} ב${ECLIPSE_MONTHS_HEB[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtEclipseDateHeb(d) {
  if (window.hebcal && window.hebcal.HDate) {
    try {
      return new window.hebcal.HDate(d).renderGematriya(true);
    } catch (e) {}
  }
  return "";
}

function fmtEclipseDurationMinSec(totalSec) {
  if (!totalSec || totalSec <= 0 || isNaN(totalSec)) return "—";
  const s = Math.round(totalSec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem} שנ׳`;
  return `${m} דק׳ ${String(rem).padStart(2, "0")} שנ׳`;
}

// =========================================================================
// 1. חיפוש דינמי של כל ליקויי החמה והלבנה לשנה לועזית נתונה
// =========================================================================
function getEclipsesForYear(year) {
  const y = Math.max(1600, Math.min(2400, Math.round(year)));
  const hit = eclipsesYearCache.get(y);
  if (hit) return hit;

  if (typeof Astronomy === "undefined") return [];

  const startUtc = new Date(Date.UTC(y, 0, 1, 0, 0, 0));
  const endMs = Date.UTC(y + 1, 0, 1, 0, 0, 0);
  const list = [];

  // א. ליקויי חמה גלובליים
  try {
    let ec = Astronomy.SearchGlobalSolarEclipse(startUtc);
    let guard = 0;
    while (ec && ec.peak && ec.peak.date && ec.peak.date.getTime() < endMs && guard < 10) {
      const peakMs = ec.peak.date.getTime();
      list.push({
        id: `solar_${Math.round(peakMs / 60000)}`,
        type: "solar",
        kind: ec.kind || "partial",
        peakUtcMs: peakMs,
        obscuration: typeof ec.obscuration === "number" ? ec.obscuration : null,
        distanceKm: typeof ec.distance === "number" ? ec.distance : null,
        lat: typeof ec.latitude === "number" && !isNaN(ec.latitude) ? ec.latitude : null,
        lon: typeof ec.longitude === "number" && !isNaN(ec.longitude) ? ec.longitude : null
      });
      ec = Astronomy.NextGlobalSolarEclipse(ec.peak);
      guard++;
    }
  } catch (e) {}

  // ב. ליקויי לבנה
  try {
    let le = Astronomy.SearchLunarEclipse(startUtc);
    let guard = 0;
    while (le && le.peak && le.peak.date && le.peak.date.getTime() < endMs && guard < 10) {
      const peakMs = le.peak.date.getTime();
      list.push({
        id: `lunar_${Math.round(peakMs / 60000)}`,
        type: "lunar",
        kind: le.kind || "penumbral",
        peakUtcMs: peakMs,
        obscuration: typeof le.obscuration === "number" ? le.obscuration : 0,
        sdPenum: typeof le.sd_penum === "number" ? le.sd_penum : 0,
        sdPartial: typeof le.sd_partial === "number" ? le.sd_partial : 0,
        sdTotal: typeof le.sd_total === "number" ? le.sd_total : 0
      });
      le = Astronomy.NextLunarEclipse(le.peak);
      guard++;
    }
  } catch (e) {}

  list.sort((a, b) => a.peakUtcMs - b.peakUtcMs);
  if (eclipsesYearCache.size > 80) eclipsesYearCache.clear();
  eclipsesYearCache.set(y, list);
  return list;
}

// =========================================================================
// 2. חישוב תנאים מקומיים מדויקים לעיר הפעילה (C1–C4 / P1–P4 ואחוז כיסוי)
// =========================================================================
function getLocalEclipseCircumstances(ec, locKey) {
  const loc = LOCATIONS[locKey];
  if (!ec || !loc || typeof Astronomy === "undefined") return null;

  const elev = Math.max(0, Number(loc.elevation) || 0);
  const cacheKey = `${ec.id}_${locKey}_${loc.lat.toFixed(4)}_${loc.lon.toFixed(4)}_${elev}`;
  const hit = eclipseLocalCache.get(cacheKey);
  if (hit) return hit;

  const observer = new Astronomy.Observer(loc.lat, loc.lon, elev);
  let res = null;

  if (ec.type === "solar") {
    try {
      // חיפוש ליקוי מקומי החל מ-28 שעות לפני השיא העולמי
      const searchStart = new Date(ec.peakUtcMs - 28 * 3600000);
      const localEc = Astronomy.SearchLocalSolarEclipse(searchStart, observer);
      const isMatch = Boolean(
        localEc && localEc.peak && localEc.peak.time && localEc.peak.time.date &&
        Math.abs(localEc.peak.time.date.getTime() - ec.peakUtcMs) < 20 * 3600000
      );

      if (isMatch) {
        const contacts = [];
        const pushC = (code, label, evObj) => {
          if (!evObj || !evObj.time || !evObj.time.date) return;
          contacts.push({
            code,
            label,
            utcMs: evObj.time.date.getTime(),
            altDeg: typeof evObj.altitude === "number" ? evObj.altitude : null
          });
        };

        pushC("C1", "תחילת ליקוי חלקי", localEc.partial_begin);
        if (localEc.total_begin && localEc.total_begin.time) {
          pushC("C2", localEc.kind === "annular" ? "תחילת שיא טבעתי" : "תחילת ליקוי מלא", localEc.total_begin);
        }
        pushC("MAX", "שיא הליקוי בעירך", localEc.peak);
        if (localEc.total_end && localEc.total_end.time) {
          pushC("C3", localEc.kind === "annular" ? "סיום שיא טבעתי" : "סיום ליקוי מלא", localEc.total_end);
        }
        pushC("C4", "סיום ליקוי חלקי", localEc.partial_end);

        const anyAbove = contacts.some(c => c.altDeg !== null && c.altDeg > -0.85);
        const totDurSec = (localEc.total_begin && localEc.total_end && localEc.total_begin.time && localEc.total_end.time)
          ? (localEc.total_end.time.date.getTime() - localEc.total_begin.time.date.getTime()) / 1000
          : 0;
        const partDurSec = (localEc.partial_begin && localEc.partial_end && localEc.partial_begin.time && localEc.partial_end.time)
          ? (localEc.partial_end.time.date.getTime() - localEc.partial_begin.time.date.getTime()) / 1000
          : 0;

        res = {
          visible: anyAbove,
          localKind: localEc.kind || "partial",
          obscurationPct: typeof localEc.obscuration === "number" ? (localEc.obscuration * 100) : null,
          peakUtcMs: localEc.peak.time.date.getTime(),
          peakAltDeg: localEc.peak.altitude,
          totDurSec,
          partDurSec,
          contacts
        };
      } else {
        res = { visible: false, contacts: [] };
      }
    } catch (e) {
      res = { visible: false, contacts: [] };
    }
  } else {
    // ליקוי לבנה: חישוב זמני מגע P1, U1, U2, MAX, U3, U4, P4 ובדיקת גובה הירח בכל שלב
    const moonAltAt = (utcMs) => {
      try {
        const t = Astronomy.MakeTime(new Date(utcMs));
        const eq = Astronomy.Equator("Moon", t, observer, true, true);
        const hor = Astronomy.Horizon(t, observer, eq.ra, eq.dec, "normal");
        return hor.altitude;
      } catch (e) {
        return -90;
      }
    };

    const contacts = [];
    const addLC = (code, label, offsetMin) => {
      const utcMs = ec.peakUtcMs + offsetMin * 60000;
      contacts.push({ code, label, utcMs, altDeg: moonAltAt(utcMs) });
    };

    if (ec.sdPenum > 0) addLC("P1", "כניסה לחצי-צל", -ec.sdPenum);
    if (ec.sdPartial > 0) addLC("U1", "תחילת ליקוי חלקי", -ec.sdPartial);
    if (ec.sdTotal > 0) addLC("U2", "תחילת ליקוי מלא", -ec.sdTotal);
    addLC("MAX", "שיא הליקוי", 0);
    if (ec.sdTotal > 0) addLC("U3", "סיום ליקוי מלא", ec.sdTotal);
    if (ec.sdPartial > 0) addLC("U4", "סיום ליקוי חלקי", ec.sdPartial);
    if (ec.sdPenum > 0) addLC("P4", "יציאה מחצי-צל", ec.sdPenum);

    const peakContact = contacts.find(c => c.code === "MAX");
    const peakAltDeg = peakContact ? peakContact.altDeg : -90;
    const anyAbove = contacts.some(c => c.altDeg > -0.5);
    const umbralAbove = contacts.some(c => ["U1", "U2", "MAX", "U3", "U4"].includes(c.code) && c.altDeg > -0.5);
    const totalAbove = ec.sdTotal > 0 && contacts.some(c => ["U2", "MAX", "U3"].includes(c.code) && c.altDeg > -0.5);

    let bestViewUtcMs = ec.peakUtcMs;
    if (peakAltDeg <= 0 && anyAbove) {
      const bestC = contacts.reduce((best, c) => (c.altDeg > best.altDeg ? c : best), contacts[0]);
      bestViewUtcMs = bestC.utcMs;
    }

    res = {
      visible: anyAbove,
      localKind: totalAbove ? "total" : (umbralAbove && ec.sdPartial > 0 ? "partial" : "penumbral"),
      obscurationPct: typeof ec.obscuration === "number" ? (ec.obscuration * 100) : 0,
      peakUtcMs: bestViewUtcMs,
      peakAltDeg,
      totDurSec: ec.sdTotal > 0 ? ec.sdTotal * 120 : 0,
      partDurSec: ec.sdPartial > 0 ? ec.sdPartial * 120 : 0,
      contacts
    };
  }

  if (eclipseLocalCache.size > 250) eclipseLocalCache.clear();
  eclipseLocalCache.set(cacheKey, res);
  return res;
}

// =========================================================================
// 3. חישוב רצועת הצל המלא/הטבעתי (חיתוך ציר הצל עם אליפסואיד כדור הארץ)
// =========================================================================
function computeSolarEclipsePathLatLon(ec) {
  if (!ec || ec.type !== "solar" || typeof Astronomy === "undefined") return null;
  const hit = eclipsePathCache.get(ec.id);
  if (hit) return hit;

  const AU_KM = 149597870.7;
  const EARTH_A = 6378.137;
  const EARTH_B = 6356.7523142;
  const F_SCALE = EARTH_A / EARTH_B;
  const R_SUN_KM = 695700.0;
  const R_MOON_KM = 1737.4;

  const points = [];
  let hasTotalPt = false;
  let hasAnnularPt = false;
  let maxWidthKm = 0;

  // דגימה כל 1.5 דקות בטווח ±3.25 שעות סביב שיא הליקוי
  const stepMin = 1.5;
  for (let dtMin = -195; dtMin <= 195; dtMin += stepMin) {
    const utcMs = ec.peakUtcMs + dtMin * 60000;
    const tAstro = Astronomy.MakeTime(new Date(utcMs));
    const rotEqd = Astronomy.Rotation_EQJ_EQD(tAstro);
    const sEqd = Astronomy.RotateVector(rotEqd, Astronomy.GeoVector("Sun", tAstro, true));
    const mEqd = Astronomy.RotateVector(rotEqd, Astronomy.GeoVector("Moon", tAstro, true));

    const sx = sEqd.x * AU_KM, sy = sEqd.y * AU_KM, sz = sEqd.z * AU_KM;
    const mx = mEqd.x * AU_KM, my = mEqd.y * AU_KM, mz = mEqd.z * AU_KM;

    const dx = mx - sx, dy = my - sy, dz = mz - sz;
    const dSm = Math.hypot(dx, dy, dz);
    if (dSm < 1e5) continue;
    const ux = dx / dSm, uy = dy / dSm, uz = dz / dSm;

    // חיתוך הקרן P(s) = M + s*u עם אליפסואיד WGS84
    const mzS = mz * F_SCALE, uzS = uz * F_SCALE;
    const A = ux * ux + uy * uy + uzS * uzS;
    const B = 2.0 * (mx * ux + my * uy + mzS * uzS);
    const C = mx * mx + my * my + mzS * mzS - EARTH_A * EARTH_A;
    const disc = B * B - 4.0 * A * C;
    if (disc < 0) continue;

    const s = (-B - Math.sqrt(disc)) / (2.0 * A);
    if (s <= 0) continue;

    const px = mx + s * ux;
    const py = my + s * uy;
    const pz = mz + s * uz;

    const gastDeg = Astronomy.SiderealTime(tAstro) * 15.0;
    const raDeg = Math.atan2(py, px) * RAD_TO_DEG;
    const lonDeg = ((raDeg - gastDeg + 540.0) % 360.0) - 180.0;
    const latDeg = Math.atan2(pz * F_SCALE * F_SCALE, Math.hypot(px, py)) * RAD_TO_DEG;

    const tanF2 = (R_SUN_KM - R_MOON_KM) / dSm;
    const rUmbraKm = R_MOON_KM - s * tanF2; // חיובי = צל מלא (טוטאלי), שלילי = טבעתי (אנולארי)
    if (rUmbraKm > 0) hasTotalPt = true;
    else hasAnnularPt = true;
    const widthKm = Math.abs(rUmbraKm) * 2.0;
    if (widthKm > maxWidthKm) maxWidthKm = widthKm;

    points.push({
      utcMs,
      lat: latDeg,
      lon: lonDeg,
      rUmbraKm,
      isTotal: rUmbraKm > 0
    });
  }

  let effectiveKind = ec.kind;
  if (hasTotalPt && hasAnnularPt) effectiveKind = "hybrid";
  else if (hasTotalPt) effectiveKind = "total";
  else if (hasAnnularPt) effectiveKind = "annular";

  const result = {
    points,
    effectiveKind,
    maxWidthKm: Math.round(maxWidthKm),
    hasCentralPath: points.length >= 2
  };
  if (eclipsePathCache.size > 40) eclipsePathCache.clear();
  eclipsePathCache.set(ec.id, result);
  return result;
}

// =========================================================================
// 4. ציור והסרת רצועת המסלול על גלובוס כדור הארץ ב-3D (ללא שום נגיעה בצל החי!)
// =========================================================================
function clearEclipsePathOnGlobe3D() {
  if (eclipsePath3DGroup && threeEarthMesh) {
    threeEarthMesh.remove(eclipsePath3DGroup);
    eclipsePath3DGroup.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    eclipsePath3DGroup = null;
  }
  activeEclipsePathId = null;
  const clearBtn = document.getElementById("btnClearEclipsePath3D");
  if (clearBtn) clearBtn.classList.add("hidden");
}

function renderEclipsePathOnGlobe3D(ec) {
  if (!threeEarthMesh || typeof latLonToEarthLocal !== "function") return;
  clearEclipsePathOnGlobe3D();
  if (!ec || ec.type !== "solar" || !showEclipsePath3D) return;

  const pathData = computeSolarEclipsePathLatLon(ec);
  if (!pathData) return;

  const group = new THREE.Group();
  const R_RIBBON = 3.210;
  const R_LINE = 3.213;
  const R_MARKER = 3.217;

  const isAnnularOnly = pathData.effectiveKind === "annular";
  const ribbonColor = isAnnularOnly ? 0xfb923c : 0xf59e0b;
  const lineColor = isAnnularOnly ? 0xfdba74 : 0xfef08a;

  if (pathData.hasCentralPath) {
    const pts = pathData.points;
    const unitVecs = pts.map(p => latLonToEarthLocal(p.lat, p.lon, 1.0).normalize());

    // 1. בניית רצועת הצל המלא/הטבעתי (רצועת משולשים חלקה על הכדור)
    const positions = [];
    const centerLinePts = [];
    const leftPts = [];
    const rightPts = [];

    for (let i = 0; i < pts.length; i++) {
      const n = unitVecs[i];
      centerLinePts.push(n.clone().multiplyScalar(R_LINE));

      const prev = unitVecs[Math.max(0, i - 1)];
      const next = unitVecs[Math.min(pts.length - 1, i + 1)];
      const tangent = next.clone().sub(prev);
      if (tangent.lengthSq() < 1e-10) {
        leftPts.push(n.clone().multiplyScalar(R_RIBBON));
        rightPts.push(n.clone().multiplyScalar(R_RIBBON));
        continue;
      }
      tangent.normalize();
      const side = n.clone().cross(tangent).normalize();

      // רוחב אמיתי עם רצפה עדינה כדי שהרצועה תישאר ברורה וקריאה ממרחק
      const physHalfRad = Math.abs(pts[i].rUmbraKm) / 6371.0;
      const halfAngleRad = Math.max(0.011, Math.min(0.055, physHalfRad * 1.25));
      const cA = Math.cos(halfAngleRad);
      const sA = Math.sin(halfAngleRad);

      leftPts.push(n.clone().multiplyScalar(cA).addScaledVector(side, sA).normalize().multiplyScalar(R_RIBBON));
      rightPts.push(n.clone().multiplyScalar(cA).addScaledVector(side, -sA).normalize().multiplyScalar(R_RIBBON));
    }

    for (let i = 0; i < pts.length - 1; i++) {
      if (unitVecs[i].dot(unitVecs[i + 1]) < 0.94) continue; // דילוג על קפיצה חריגה אם קיימת
      const l0 = leftPts[i], r0 = rightPts[i];
      const l1 = leftPts[i + 1], r1 = rightPts[i + 1];
      positions.push(
        l0.x, l0.y, l0.z, r0.x, r0.y, r0.z, l1.x, l1.y, l1.z,
        r0.x, r0.y, r0.z, r1.x, r1.y, r1.z, l1.x, l1.y, l1.z
      );
    }

    if (positions.length > 0) {
      const ribGeo = new THREE.BufferGeometry();
      ribGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const ribMat = new THREE.MeshBasicMaterial({
        color: ribbonColor,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ribMesh = new THREE.Mesh(ribGeo, ribMat);
      ribMesh.renderOrder = 3;
      group.add(ribMesh);
    }

    // 2. קו מרכז המסלול (Centerline)
    const lineGeo = new THREE.BufferGeometry().setFromPoints(centerLinePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: lineColor,
      transparent: true,
      opacity: 0.92
    });
    const centerLine = new THREE.Line(lineGeo, lineMat);
    centerLine.renderOrder = 4;
    group.add(centerLine);
  }

  // 3. סמן נקודת השיא העולמית על הגלובוס
  if (ec.lat !== null && ec.lon !== null) {
    const peakLocal = latLonToEarthLocal(ec.lat, ec.lon, R_MARKER);
    const dotGeo = new THREE.SphereGeometry(0.042, 16, 16);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const dotMesh = new THREE.Mesh(dotGeo, dotMat);
    dotMesh.position.copy(peakLocal);
    dotMesh.renderOrder = 5;
    group.add(dotMesh);

    // טבעת סימון עדינה סביב נקודת השיא
    const ringPts = [];
    const nPeak = peakLocal.clone().normalize();
    const tmpRef = Math.abs(nPeak.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const e1 = nPeak.clone().cross(tmpRef).normalize();
    const e2 = nPeak.clone().cross(e1).normalize();
    const ringAng = pathData.hasCentralPath ? 0.032 : 0.065;
    for (let k = 0; k <= 48; k++) {
      const th = (k / 48) * Math.PI * 2;
      const v = nPeak.clone().multiplyScalar(Math.cos(ringAng))
        .addScaledVector(e1, Math.sin(ringAng) * Math.cos(th))
        .addScaledVector(e2, Math.sin(ringAng) * Math.sin(th))
        .normalize().multiplyScalar(R_MARKER);
      ringPts.push(v);
    }
    const ringLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ringPts),
      new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.85 })
    );
    ringLine.renderOrder = 5;
    group.add(ringLine);
  }

  threeEarthMesh.add(group);
  eclipsePath3DGroup = group;
  activeEclipsePathId = ec.id;

  const clearBtn = document.getElementById("btnClearEclipsePath3D");
  if (clearBtn) clearBtn.classList.remove("hidden");
}

// =========================================================================
// 5. פעולות קפיצה (לרגע מדויק, לגלובוס 3D, למבט אופק או לנקודת השיא)
// =========================================================================
function setSimulatorToUtcMs(utcMs) {
  const locDt = utcMsToLocationDateAndMin(utcMs, activeLocationKey);
  activeDate = new Date(locDt.date.getTime());
  activeMinuteOfDay = locDt.minuteOfDay;
  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();
}

function aimCameraAtEarthPoint(latDeg, lonDeg) {
  if (!threeEarthMesh || !threeCamera || !threeControls || isGroundMode) return;
  threeEarthMesh.updateWorldMatrix(true, false);
  const earthCenter = new THREE.Vector3();
  threeEarthMesh.getWorldPosition(earthCenter);

  let outDir;
  if (typeof latDeg === "number" && typeof lonDeg === "number" && typeof latLonToEarthLocal === "function") {
    const localPt = latLonToEarthLocal(latDeg, lonDeg, 3.2);
    const worldPt = localPt.clone().applyMatrix4(threeEarthMesh.matrixWorld);
    outDir = worldPt.sub(earthCenter).normalize();
  } else {
    // צד השמש של כדור הארץ
    outDir = earthCenter.clone().negate().normalize();
  }

  const dist = isRealScaleSpace ? (6371 * SPACE_UNITS_PER_KM * 4.5) : 14.5;
  threeControls.target.copy(earthCenter);
  threeCamera.position.copy(earthCenter).addScaledVector(outDir, dist);
  threeControls.update();
  isZoomingToTarget = false;
}

function jumpToEclipseOnGlobe(ec, targetUtcMs = null) {
  if (!ec) return;
  const jumpMs = targetUtcMs !== null ? targetUtcMs : ec.peakUtcMs;
  setSimulatorToUtcMs(jumpMs);

  if (typeof switchView === "function" && activeView !== "solar") {
    switchView("solar");
  }
  if (typeof refreshActiveView === "function") refreshActiveView();

  if (ec.type === "solar") {
    if (showEclipsePath3D) renderEclipsePathOnGlobe3D(ec);
    if (threeEarthMesh) {
      focusOnObject(threeEarthMesh);
      document.getElementById("btnViewSolar")?.classList.remove("active-nav-btn");
      document.getElementById("btnViewGlobe")?.classList.add("active-nav-btn");
      aimCameraAtEarthPoint(ec.lat, ec.lon);
    }
  } else {
    clearEclipsePathOnGlobe3D();
    if (threeMoonMesh) {
      focusOnObject(threeMoonMesh);
    } else if (threeEarthMesh) {
      focusOnObject(threeEarthMesh);
    }
  }

  if (typeof toggleDrawer === "function") toggleDrawer(false);
  if (typeof updateHalachicTable === "function") updateHalachicTable();
}

function jumpToEclipseInHorizon(ec, targetUtcMs) {
  if (!ec) return;
  const jumpMs = targetUtcMs !== null ? targetUtcMs : ec.peakUtcMs;
  setSimulatorToUtcMs(jumpMs);

  if (typeof toggleDrawer === "function") toggleDrawer(false);
  if (typeof switchView === "function") switchView("horizon");
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  if (isGroundMode) {
    const targetMesh = ec.type === "solar" ? threeSunMesh : threeMoonMesh;
    if (targetMesh) {
      groundTrackedTarget = targetMesh;
      groundSelectedStar = null;
      groundTargetDir = null;
      isGroundLockActive = true;
      if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    }
  }
}

function jumpToGreatestEclipseLocation(ec) {
  if (!ec || ec.type !== "solar" || ec.lat === null || ec.lon === null) return;
  const pinLat = Number(ec.lat.toFixed(3));
  const pinLon = Number(ec.lon.toFixed(3));

  LOCATIONS.eclipse_peak = {
    name: `נקודת שיא הליקוי (${pinLat}°, ${pinLon}°)`,
    lat: pinLat,
    lon: pinLon,
    tz: Math.round(pinLon / 15),
    elevation: 0
  };
  if (typeof selectCityAndDive === "function") {
    selectCityAndDive({ id: "eclipse_peak", name: "שיא הליקוי", country: `${pinLat}°, ${pinLon}°`, lat: pinLat, lon: pinLon }, false);
  }
  jumpToEclipseInHorizon(ec, ec.peakUtcMs);
}

// =========================================================================
// 6. ממשק משתמש דינמי בתוך אקורדיון "ליקויי חמה ולבנה"
// =========================================================================
function renderEclipseDetailsPanel(ec) {
  const box = document.getElementById("eclipseDetailBox");
  if (!box) return;
  if (!ec) {
    box.classList.add("hidden");
    return;
  }

  const loc = LOCATIONS[activeLocationKey];
  const locName = loc ? loc.name : "העיר הנבחרת";
  const localInfo = getLocalEclipseCircumstances(ec, activeLocationKey);
  const peakLocal = utcMsToLocationDateAndMin(ec.peakUtcMs, activeLocationKey);
  const dateGregStr = fmtEclipseDateGreg(peakLocal.date);
  const dateHebStr = fmtEclipseDateHeb(peakLocal.date);

  const pathData = ec.type === "solar" ? computeSolarEclipsePathLatLon(ec) : null;
  const effKind = (ec.type === "solar" && pathData) ? pathData.effectiveKind : ec.kind;
  const titleStr = ec.type === "solar"
    ? `🌑 ליקוי חמה ${getSolarKindHeb(effKind)}`
    : `🌕 ליקוי לבנה ${getLunarKindHeb(ec.kind)}`;

  // כותרת ונתונים עולמיים
  const globalMetaParts = [
    `${dateGregStr}${dateHebStr ? ` (${dateHebStr})` : ""}`,
    `שיא עולמי: ${formatTime(peakLocal.minuteOfDay, true)}`
  ];
  if (ec.type === "solar" && pathData && pathData.hasCentralPath && pathData.maxWidthKm > 0) {
    globalMetaParts.push(`רוחב מסלול ~${pathData.maxWidthKm} ק״מ`);
  }
  if (ec.type === "solar" && ec.lat !== null && ec.lon !== null) {
    globalMetaParts.push(`שיא ב-${ec.lat.toFixed(1)}°, ${ec.lon.toFixed(1)}°`);
  }

  // באנר נראות בעיר הפעילה
  let localBannerHtml = "";
  if (localInfo && localInfo.visible) {
    const covText = ec.type === "solar"
      ? `כיסוי מקסימלי: <strong class="font-sci-fi text-amber-300">${localInfo.obscurationPct !== null ? localInfo.obscurationPct.toFixed(1) + "%" : "חלקי"}</strong> (${getSolarKindHeb(localInfo.localKind)})`
      : `סוג בעירך: <strong class="text-rose-200">${getLunarKindHeb(localInfo.localKind)}</strong>${localInfo.obscurationPct > 0 ? ` • כיסוי צל <strong class="font-sci-fi text-amber-300">${localInfo.obscurationPct.toFixed(0)}%</strong>` : ""}`;
    const durText = localInfo.totDurSec > 0
      ? ` • משך שיא: <strong class="text-emerald-300">${fmtEclipseDurationMinSec(localInfo.totDurSec)}</strong>`
      : (localInfo.partDurSec > 0 ? ` • משך כולל: <strong class="text-slate-200">${fmtEclipseDurationMinSec(localInfo.partDurSec)}</strong>` : "");
    localBannerHtml = `
      <div class="px-2.5 py-1.5 rounded-lg bg-emerald-950/45 border border-emerald-500/35 text-[10px] text-emerald-200 leading-relaxed">
        ✓ <strong>נראה מ${locName}:</strong> ${covText}${durText}
      </div>`;
  } else {
    localBannerHtml = `
      <div class="px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 text-[10px] text-slate-400 leading-relaxed">
        ✗ הליקוי אינו נראה ישירות מ<strong class="text-slate-200">${locName}</strong> — ניתן לצפות בשיא העולמי על הגלובוס ב-3D${ec.type === "solar" && ec.lat !== null ? " או לקפוץ לנקודת השיא העולמית" : ""}.
      </div>`;
  }

  // טבלת זמני מגע C1–C4 / P1–P4 (לחיצים לקפיצה לשנייה המדויקת!)
  let contactsHtml = "";
  if (localInfo && localInfo.contacts && localInfo.contacts.length > 0 && (localInfo.visible || ec.type === "lunar")) {
    const rowsHtml = localInfo.contacts.map((c, idx) => {
      const cLoc = utcMsToLocationDateAndMin(c.utcMs, activeLocationKey);
      const isPeak = c.code === "MAX";
      const altText = c.altDeg !== null
        ? (c.altDeg >= 0 ? `גובה ${c.altDeg.toFixed(0)}°` : "מתחת לאופק")
        : "";
      const altCls = c.altDeg !== null && c.altDeg >= 0 ? "text-sky-300" : "text-slate-500";
      return `
        <button type="button" class="eclipse-contact-row w-full flex items-center justify-between gap-2 px-2 py-1 text-[10px] rounded ${isPeak ? "bg-amber-950/45 text-amber-200 font-bold" : "hover:bg-slate-800/80 text-slate-300"} transition cursor-pointer" data-cidx="${idx}" title="לחץ לקפיצה לשלב זה">
          <span class="flex items-center gap-1.5 min-w-0">
            <span dir="ltr" class="font-sci-fi text-[9px] px-1 py-0.5 rounded bg-slate-900 border border-slate-700/80 text-sky-300 shrink-0">${c.code}</span>
            <span class="truncate">${c.label}</span>
          </span>
          <span class="flex items-center gap-2 shrink-0">
            <span class="${altCls} text-[9px]">${altText}</span>
            <span dir="ltr" class="font-sci-fi tabular-nums ${isPeak ? "text-amber-300" : "text-slate-100"}">${formatTime(cLoc.minuteOfDay, true)}</span>
          </span>
        </button>`;
    }).join("");

    contactsHtml = `
      <div class="space-y-0.5 bg-slate-950/80 p-1.5 rounded-lg border border-slate-800/90">
        <div class="flex items-center justify-between px-1 pb-1 mb-0.5 border-b border-slate-800/80 text-[10px] text-slate-400">
          <span>זמני מגע בשעון ${locName}:</span>
          <span class="text-[9px] text-slate-500">לחץ על שלב לקפיצה</span>
        </div>
        ${rowsHtml}
      </div>`;
  }

  // כפתורי פעולה + מתג הצגת רצועת הצל המלא
  const canHorizonLocal = Boolean(localInfo && localInfo.visible);
  const canJumpPeakPin = Boolean(ec.type === "solar" && ec.lat !== null && ec.lon !== null);

  let pathControlsHtml = "";
  if (ec.type === "solar") {
    if (pathData && pathData.hasCentralPath) {
      pathControlsHtml = `
        <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-[10px]">
          <label class="flex items-center gap-1.5 cursor-pointer text-amber-200">
            <input id="chkShowEclipsePath3D" type="checkbox" ${showEclipsePath3D ? "checked" : ""} class="accent-amber-400 cursor-pointer">
            <span>🗺️ הצג רצועת צל מלא על הגלובוס 3D</span>
          </label>
          <button id="btnClearEclipsePath3D" type="button" class="${activeEclipsePathId ? "" : "hidden"} px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-950/80 text-slate-300 hover:text-rose-200 border border-slate-700 text-[9px] transition cursor-pointer">✕ נקה מסלול</button>
        </div>`;
    } else {
      pathControlsHtml = `<div class="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">ליקוי חלקי בלבד — ציר הצל המלא אינו פוגע בפני כדור הארץ (סומן אזור השיא על הגלובוס).</div>`;
    }
  }

  box.innerHTML = `
    <div class="space-y-2 p-2.5 rounded-xl bg-slate-950/85 border ${ec.type === "solar" ? "border-amber-500/40" : "border-rose-500/40"}">
      <div class="flex items-start justify-between gap-2">
        <div>
          <div class="text-xs font-bold ${ec.type === "solar" ? "text-amber-300" : "text-rose-300"}">${titleStr}</div>
          <div class="text-[10px] text-slate-400 leading-snug mt-0.5">${globalMetaParts.join(" • ")}</div>
        </div>
        <button id="btnCloseEclipseDetail" type="button" class="text-slate-400 hover:text-white text-xs px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 cursor-pointer" title="סגור פרטים">✕</button>
      </div>
      ${localBannerHtml}
      ${contactsHtml}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
        <button id="btnEclipseGoGlobe" type="button" class="px-2.5 py-1.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 border border-sky-500/40 text-sky-200 hover:text-white text-[10px] font-bold transition cursor-pointer">
          ${ec.type === "solar" ? "🌍 צפה בשיא העולמי (גלובוס 3D)" : "🌕 צפה בירח בשיא הליקוי (3D)"}
        </button>
        ${canHorizonLocal ? `
          <button id="btnEclipseGoHorizon" type="button" class="px-2.5 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-200 hover:text-white text-[10px] font-bold transition cursor-pointer">
            🌅 צפה מ${locName} (מבט אופק)
          </button>` : ""}
        ${canJumpPeakPin ? `
          <button id="btnEclipseGoPeakPin" type="button" class="${canHorizonLocal ? "sm:col-span-2" : ""} px-2.5 py-1.5 rounded-lg bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/40 text-amber-200 hover:text-white text-[10px] font-bold transition cursor-pointer">
            📍 קפוץ למרכז רצועת השיא העולמית (מבט אופק)
          </button>` : ""}
      </div>
      ${pathControlsHtml}
    </div>`;

  box.classList.remove("hidden");

  // חיבור אירועים בתוך כרטיס הפרטים
  document.getElementById("btnCloseEclipseDetail")?.addEventListener("click", () => {
    selectedEclipseEntry = null;
    box.classList.add("hidden");
    renderEclipseListForYear(eclipseActiveYear);
  });

  document.getElementById("btnEclipseGoGlobe")?.addEventListener("click", () => {
    jumpToEclipseOnGlobe(ec, ec.peakUtcMs);
  });

  document.getElementById("btnEclipseGoHorizon")?.addEventListener("click", () => {
    const targetMs = localInfo && localInfo.peakUtcMs ? localInfo.peakUtcMs : ec.peakUtcMs;
    jumpToEclipseInHorizon(ec, targetMs);
  });

  document.getElementById("btnEclipseGoPeakPin")?.addEventListener("click", () => {
    jumpToGreatestEclipseLocation(ec);
  });

  document.getElementById("chkShowEclipsePath3D")?.addEventListener("change", (e) => {
    showEclipsePath3D = Boolean(e.target.checked);
    if (showEclipsePath3D) renderEclipsePathOnGlobe3D(ec);
    else clearEclipsePathOnGlobe3D();
  });

  document.getElementById("btnClearEclipsePath3D")?.addEventListener("click", () => {
    clearEclipsePathOnGlobe3D();
    const cb = document.getElementById("chkShowEclipsePath3D");
    if (cb) cb.checked = false;
    showEclipsePath3D = false;
  });

  box.querySelectorAll(".eclipse-contact-row").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.cidx, 10);
      const c = localInfo && localInfo.contacts && localInfo.contacts[idx];
      if (!c) return;
      if (isGroundMode) {
        jumpToEclipseInHorizon(ec, c.utcMs);
      } else {
        jumpToEclipseOnGlobe(ec, c.utcMs);
      }
    });
  });
}

function selectEclipseEntry(ec) {
  selectedEclipseEntry = ec;
  if (ec && ec.type === "solar" && showEclipsePath3D) {
    renderEclipsePathOnGlobe3D(ec);
  } else if (ec && ec.type === "lunar") {
    clearEclipsePathOnGlobe3D();
  }
  renderEclipseListForYear(eclipseActiveYear);
  renderEclipseDetailsPanel(ec);
}

function renderEclipseListForYear(year) {
  const container = document.getElementById("eclipseListContainer");
  const yearInput = document.getElementById("inputEclipseYear");
  const countBadge = document.getElementById("eclipseYearCountBadge");
  if (!container) return;

  eclipseActiveYear = Math.max(1600, Math.min(2400, Math.round(year)));
  if (yearInput && document.activeElement !== yearInput) {
    yearInput.value = String(eclipseActiveYear);
  }

  if (typeof Astronomy === "undefined") {
    container.innerHTML = `<div class="text-[11px] text-amber-300 text-center py-3">מנוע החישוב האסטרונומי אינו זמין במצב אופליין.</div>`;
    return;
  }

  const allInYear = getEclipsesForYear(eclipseActiveYear);
  const filtered = allInYear.filter(ec => eclipseFilterMode === "all" || ec.type === eclipseFilterMode);

  if (countBadge) {
    countBadge.textContent = `${filtered.length} ב-${eclipseActiveYear}`;
  }

  if (!filtered.length) {
    container.innerHTML = `<div class="text-[11px] text-slate-400 text-center py-3">לא נמצאו ליקויים תואמים בשנת ${eclipseActiveYear}.</div>`;
    return;
  }

  container.innerHTML = "";
  const frag = document.createDocumentFragment();

  filtered.forEach(ec => {
    const localInfo = getLocalEclipseCircumstances(ec, activeLocationKey);
    const peakLocal = utcMsToLocationDateAndMin(ec.peakUtcMs, activeLocationKey);
    const dateGregStr = fmtEclipseDateGreg(peakLocal.date);
    const dateHebStr = fmtEclipseDateHeb(peakLocal.date);
    const isSel = Boolean(selectedEclipseEntry && selectedEclipseEntry.id === ec.id);

    let visBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] bg-slate-900 text-slate-500 border border-slate-800 whitespace-nowrap">לא נראה בעירך</span>`;
    if (localInfo && localInfo.visible) {
      if (ec.type === "solar") {
        const pct = localInfo.obscurationPct !== null ? `${Math.round(localInfo.obscurationPct)}%` : "חלקי";
        const cls = localInfo.localKind === "total" || localInfo.localKind === "annular"
          ? "bg-emerald-950 text-emerald-300 border-emerald-500/50"
          : "bg-amber-950/90 text-amber-200 border-amber-500/40";
        visBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold border ${cls} whitespace-nowrap">✓ נראה בעירך (${pct})</span>`;
      } else {
        visBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold border bg-rose-950/90 text-rose-200 border-rose-500/45 whitespace-nowrap">✓ נראה בעירך (${getLunarKindHeb(localInfo.localKind)})</span>`;
      }
    }

    const isSolar = ec.type === "solar";
    const kindStr = isSolar ? `ליקוי חמה ${getSolarKindHeb(ec.kind)}` : `ליקוי לבנה ${getLunarKindHeb(ec.kind)}`;
    const icon = isSolar ? "🌑" : "🌕";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `w-full text-right px-2.5 py-2 rounded-lg border transition cursor-pointer flex items-center justify-between gap-2 ${
      isSel
        ? (isSolar ? "bg-amber-950/65 border-amber-400/75" : "bg-rose-950/65 border-rose-400/75")
        : "bg-slate-950/75 hover:bg-slate-800/80 border-slate-800"
    }`;

    btn.innerHTML = `
      <div class="min-w-0">
        <div class="text-[11px] font-bold ${isSolar ? "text-amber-200" : "text-rose-200"} truncate">${icon} ${kindStr} — ${dateGregStr}</div>
        <div class="text-[10px] text-slate-400 truncate mt-0.5">
          ${dateHebStr ? `${dateHebStr} • ` : ""}שיא: <span dir="ltr" class="font-sci-fi text-slate-300">${formatTime(peakLocal.minuteOfDay, false)}</span>
        </div>
      </div>
      ${visBadge}
    `;

    btn.addEventListener("click", () => selectEclipseEntry(ec));
    frag.appendChild(btn);
  });

  container.appendChild(frag);
}

function findAndSelectNextUpcomingEclipse() {
  if (typeof Astronomy === "undefined") return;
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const startDate = new Date((jd - 2440587.5) * 86400000.0);

  let nextSolar = null;
  let nextLunar = null;
  try {
    if (eclipseFilterMode === "all" || eclipseFilterMode === "solar") {
      const s = Astronomy.SearchGlobalSolarEclipse(startDate);
      if (s && s.peak && s.peak.date) nextSolar = s.peak.date.getTime();
    }
    if (eclipseFilterMode === "all" || eclipseFilterMode === "lunar") {
      const l = Astronomy.SearchLunarEclipse(startDate);
      if (l && l.peak && l.peak.date) nextLunar = l.peak.date.getTime();
    }
  } catch (e) {}

  let targetMs = null;
  if (nextSolar && nextLunar) targetMs = Math.min(nextSolar, nextLunar);
  else targetMs = nextSolar || nextLunar;
  if (!targetMs) return;

  const targetYear = new Date(targetMs).getUTCFullYear();
  const list = getEclipsesForYear(targetYear);
  const match = list.find(e => Math.abs(e.peakUtcMs - targetMs) < 3600000) || list[0];
  eclipseActiveYear = targetYear;
  if (match) {
    selectEclipseEntry(match);
  } else {
    renderEclipseListForYear(targetYear);
  }
}

function resetEclipseYearToDate(dateObj) {
  const targetYear = (dateObj instanceof Date && !isNaN(dateObj.getTime()))
    ? dateObj.getFullYear()
    : new Date().getFullYear();
  selectedEclipseEntry = null;
  document.getElementById("eclipseDetailBox")?.classList.add("hidden");
  clearEclipsePathOnGlobe3D();
  eclipseActiveYear = targetYear;
  const yearInput = document.getElementById("inputEclipseYear");
  if (yearInput) yearInput.value = String(eclipseActiveYear);
  if (eclipsesUiInitialized) {
    renderEclipseListForYear(eclipseActiveYear);
  }
}

function refreshSelectedEclipseForActiveCity() {
  const loc = LOCATIONS[activeLocationKey];
  if (!loc) return;
  const sig = `${activeLocationKey}_${loc.lat.toFixed(4)}_${loc.lon.toFixed(4)}`;
  if (sig === lastEclipseCitySig) return;
  lastEclipseCitySig = sig;
  if (!eclipsesUiInitialized) return;

  renderEclipseListForYear(eclipseActiveYear);
  if (selectedEclipseEntry) {
    renderEclipseDetailsPanel(selectedEclipseEntry);
  }
}

function initEclipsesUI() {
  if (eclipsesUiInitialized) return;
  const container = document.getElementById("eclipseListContainer");
  if (!container) return;
  eclipsesUiInitialized = true;

  eclipseActiveYear = activeDate ? activeDate.getFullYear() : new Date().getFullYear();

  const yearInput = document.getElementById("inputEclipseYear");
  const btnPrev = document.getElementById("btnEclipsePrevYear");
  const btnNext = document.getElementById("btnEclipseNextYear");
  const btnUpcoming = document.getElementById("btnEclipseNextUpcoming");

  if (yearInput) {
    yearInput.value = String(eclipseActiveYear);
    yearInput.addEventListener("change", () => {
      const v = parseInt(yearInput.value, 10);
      if (!isNaN(v)) {
        selectedEclipseEntry = null;
        document.getElementById("eclipseDetailBox")?.classList.add("hidden");
        renderEclipseListForYear(v);
      }
    });
    yearInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        yearInput.dispatchEvent(new Event("change"));
      }
    });
  }

  btnPrev?.addEventListener("click", () => {
    selectedEclipseEntry = null;
    document.getElementById("eclipseDetailBox")?.classList.add("hidden");
    renderEclipseListForYear(eclipseActiveYear - 1);
  });

  btnNext?.addEventListener("click", () => {
    selectedEclipseEntry = null;
    document.getElementById("eclipseDetailBox")?.classList.add("hidden");
    renderEclipseListForYear(eclipseActiveYear + 1);
  });

  btnUpcoming?.addEventListener("click", findAndSelectNextUpcomingEclipse);

  document.querySelectorAll(".eclipse-filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      eclipseFilterMode = btn.dataset.filter || "all";
      document.querySelectorAll(".eclipse-filter-btn").forEach(b => {
        const on = (b === btn);
        b.classList.toggle("bg-sky-600", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("font-bold", on);
        b.classList.toggle("text-slate-300", !on);
        b.classList.toggle("font-semibold", !on);
      });
      renderEclipseListForYear(eclipseActiveYear);
    });
  });

  // טעינה ראשונית עם פתיחת האקורדיון (או מיד)
  renderEclipseListForYear(eclipseActiveYear);
}
