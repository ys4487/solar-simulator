/* =========================================================================
   astro-panel.js — פאנל נתונים אסטרונומיים בזמן אמת (בסגנון סטלריום)
   ========================================================================= */

let isAstroInfoPanelOpen = false;
let lastAstroPanelRenderMs = 0;
let lastAstroPanelTargetKey = "";
const astroRiseSetCache = {};

const ZODIAC_SIGN_NAMES = [
  "♈ טלה", "♉ שור", "♊ תאומים", "♋ סרטן", "♌ אריה", "♍ בתולה",
  "♎ מאזניים", "♏ עקרב", "♐ קשת", "♑ גדי", "♒ דלי", "♓ דגים"
];

function toggleAstroInfoPanel(force) {
  isAstroInfoPanelOpen = typeof force === "boolean" ? force : !isAstroInfoPanelOpen;
  const panel = document.getElementById("astroInfoPanel");
  const btnHor = document.getElementById("btnToggleAstroInfo");
  const btnSpc = document.getElementById("btnToggleAstroInfoSpace");
  if (panel) panel.classList.toggle("astro-panel-hidden", !isAstroInfoPanelOpen);
  if (btnHor) btnHor.classList.toggle("active-nav-btn", isAstroInfoPanelOpen);
  if (btnSpc) btnSpc.classList.toggle("active-nav-btn", isAstroInfoPanelOpen);
  if (isAstroInfoPanelOpen) {
    lastAstroPanelRenderMs = 0;
    if (isGroundMode) updateGroundHorizonCamera();
    else updateAstroInfoPanel(true);
  }
}

function fmtAstroHMS(hours) {
  let hNorm = ((hours % 24) + 24) % 24;
  let totalSec = hNorm * 3600;
  let h = Math.floor(totalSec / 3600) % 24;
  let m = Math.floor((totalSec % 3600) / 60);
  let s = totalSec % 60;
  if (s >= 59.95) { s = 0; m++; if (m >= 60) { m = 0; h = (h + 1) % 24; } }
  return `${h}h${String(m).padStart(2, "0")}m${s.toFixed(1).padStart(4, "0")}s`;
}

function fmtAstroDMS(deg, showPlus = true) {
  const sign = deg < 0 ? "-" : (showPlus ? "+" : "");
  const abs = Math.abs(deg);
  let d = Math.floor(abs);
  let remM = (abs - d) * 60;
  let m = Math.floor(remM);
  let s = (remM - m) * 60;
  if (s >= 59.95) { s = 0; m++; if (m >= 60) { m = 0; d++; } }
  return `${sign}${d}°${String(m).padStart(2, "0")}'${s.toFixed(1).padStart(4, "0")}"`;
}

function fmtAstroClockH(hours) {
  const hNorm = ((hours % 24) + 24) % 24;
  const totalMin = Math.round(hNorm * 60) % 1440;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function fmtAstroUtcToLocalHM(utcDate, tzHours) {
  if (!utcDate) return "--:--";
  const local = new Date(utcDate.getTime() + tzHours * 3600000);
  return `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
}

function galacticToSupergalactic(lDeg, bDeg) {
  const lp = 47.37 * DEG_TO_RAD;
  const bp = 6.32 * DEG_TO_RAD;
  const l = lDeg * DEG_TO_RAD;
  const b = bDeg * DEG_TO_RAD;
  const sinB = Math.sin(b) * Math.sin(bp) + Math.cos(b) * Math.cos(bp) * Math.cos(l - lp);
  const sgb = Math.asin(Math.max(-1, Math.min(1, sinB))) * RAD_TO_DEG;
  const y = Math.sin(b) * Math.cos(bp) - Math.cos(b) * Math.sin(bp) * Math.cos(l - lp);
  const x = Math.cos(b) * Math.sin(l - lp);
  const sgl = ((Math.atan2(y, x) * RAD_TO_DEG) % 360 + 360) % 360;
  return { lon: sgl, lat: sgb };
}

function eqToEclipticSph(vec, epsDeg) {
  const eps = epsDeg * DEG_TO_RAD;
  const x = vec.x;
  const y = vec.y * Math.cos(eps) + vec.z * Math.sin(eps);
  const z = -vec.y * Math.sin(eps) + vec.z * Math.cos(eps);
  const r = Math.max(1e-12, Math.hypot(x, y, z));
  const lon = ((Math.atan2(y, x) * RAD_TO_DEG) % 360 + 360) % 360;
  const lat = Math.asin(Math.max(-1, Math.min(1, z / r))) * RAD_TO_DEG;
  return { lon, lat };
}

function fmtZodiacPosition(eclLonDeg) {
  const norm = ((eclLonDeg % 360) + 360) % 360;
  const idx = Math.floor(norm / 30) % 12;
  const inSign = norm - idx * 30;
  const d = Math.floor(inSign);
  const m = Math.floor((inSign - d) * 60);
  return `${ZODIAC_SIGN_NAMES[idx]} ${d}°${String(m).padStart(2, "0")}'`;
}

function bvToTempAndClass(bv) {
  if (typeof bv !== "number" || isNaN(bv)) return null;
  const tempK = Math.round(4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)));
  let cls = "כוכב לבן-צהבהב";
  if (bv < -0.15) cls = "כוכב כחול לוהט (O/B)";
  else if (bv < 0.05) cls = "כוכב כחול-לבן (B/A)";
  else if (bv < 0.35) cls = "כוכב לבן (A/F)";
  else if (bv < 0.65) cls = "כוכב צהוב-לבן (F/G)";
  else if (bv < 1.05) cls = "כוכב צהוב-כתום (G/K)";
  else if (bv < 1.45) cls = "כוכב כתום (K)";
  else cls = "כוכב אדום-כתום (M)";
  return { tempK, cls };
}

function getCachedBodyRiseTransitSet(bodyName, observer, locKey, activeDateObj, tzHours) {
  const y = activeDateObj.getFullYear();
  const mo = activeDateObj.getMonth() + 1;
  const d = activeDateObj.getDate();
  const cacheKey = `${bodyName}_${locKey}_${y}-${mo}-${d}`;
  if (astroRiseSetCache[cacheKey]) return astroRiseSetCache[cacheKey];

  const utcMidnight = new Date(Date.UTC(y, mo - 1, d, 0, 0, 0) - tzHours * 3600000);
  let riseStr = "—", transitStr = "—", setStr = "—";
  try {
    const r = Astronomy.SearchRiseSet(bodyName, observer, +1, utcMidnight, 1.05);
    if (r && r.date) riseStr = fmtAstroUtcToLocalHM(r.date, tzHours);
    const tr = Astronomy.SearchHourAngle(bodyName, observer, 0, utcMidnight, +1);
    if (tr && tr.time && tr.time.date) transitStr = fmtAstroUtcToLocalHM(tr.time.date, tzHours);
    const s = Astronomy.SearchRiseSet(bodyName, observer, -1, utcMidnight, 1.05);
    if (s && s.date) setStr = fmtAstroUtcToLocalHM(s.date, tzHours);
  } catch (e) {}

  const res = { rise: riseStr, transit: transitStr, set: setStr };
  astroRiseSetCache[cacheKey] = res;
  return res;
}

function resolveSpaceFocusedInfoTarget() {
  if (!focusedTarget) return { selStar: null, tracked: null, isEarth: false };
  if (focusedTarget === threeEarthMesh) return { selStar: null, tracked: null, isEarth: true };
  if (focusedTarget === threeSunMesh || focusedTarget === threeMoonMesh) {
    return { selStar: null, tracked: focusedTarget, isEarth: false };
  }
  const pObj = threePlanets.find(p => p.mesh === focusedTarget);
  if (pObj) {
    if (pObj.data.isEarth) return { selStar: null, tracked: null, isEarth: true };
    return { selStar: null, tracked: focusedTarget, isEarth: false };
  }
  if (typeof minorBodiesList !== "undefined" && minorBodiesList.length) {
    for (let i = 0; i < minorBodiesList.length; i++) {
      const it = minorBodiesList[i];
      if (it.mesh === focusedTarget) return { selStar: it.pickObj, tracked: null, isEarth: false };
      if (it.charonObj && it.charonObj.mesh === focusedTarget) return { selStar: it.charonObj.pickObj, tracked: null, isEarth: false };
    }
  }
  if (typeof spacecraftList !== "undefined" && spacecraftList.length) {
    const scItem = spacecraftList.find(it => it.hitSphere === focusedTarget);
    if (scItem && scItem.pickObj) return { selStar: scItem.pickObj, tracked: null, isEarth: false };
  }
  if (typeof saturnMoonsList !== "undefined" && saturnMoonsList.length) {
    const sm = saturnMoonsList.find(m => m.mesh === focusedTarget);
    if (sm && sm.pickObj) return { selStar: sm.pickObj, tracked: null, isEarth: false };
  }
  return { selStar: null, tracked: focusedTarget, isEarth: false };
}

function updateAstroInfoPanel(force = false) {
  if (!isAstroInfoPanelOpen || (activeView !== "horizon" && activeView !== "solar")) return;
  const panel = document.getElementById("astroInfoPanel");
  const titleEl = document.getElementById("astroInfoTitle");
  const subEl = document.getElementById("astroInfoSubtitle");
  const bodyEl = document.getElementById("astroInfoBody");
  if (!panel || !titleEl || !subEl || !bodyEl) return;

  // כרטיס אסטרופיזיקה ייעודי למצב מרחב בין-כוכבי 3D (שנות אור)
  if (!isGroundMode && typeof isInterstellarMode !== "undefined" && isInterstellarMode) {
    const iStar = (typeof interstellarSelectedStar !== "undefined" && interstellarSelectedStar)
      ? interstellarSelectedStar
      : (typeof getInterstellarSunRecord === "function" ? getInterstellarSunRecord() : null);
    const iKey = iStar ? `interstellar_${iStar.idx}` : "interstellar_none";
    const nowI = performance.now();
    if (!force && iKey === lastAstroPanelTargetKey && (nowI - lastAstroPanelRenderMs) < 160) return;
    lastAstroPanelRenderMs = nowI;
    lastAstroPanelTargetKey = iKey;
    hideAstroAltChart();
    if (!iStar) return;

    const rowI = (label, val, ltr = false, highlight = false) => `
      <div class="flex items-baseline justify-between gap-2 py-0.5 border-b border-slate-800/50 last:border-b-0">
        <span class="text-slate-400 shrink-0">${label}:</span>
        <span ${ltr ? 'dir="ltr"' : ""} class="tabular-nums text-left font-medium ${highlight ? "text-amber-300" : "text-slate-100"}">${val}</span>
      </div>
    `;

    const camDistLy = threeCamera
      ? Math.hypot(threeCamera.position.x - iStar.x, threeCamera.position.y - iStar.y, threeCamera.position.z - iStar.z)
      : 0;
    const fmtLum = (L) => {
      if (L >= 1000) return `${Math.round(L).toLocaleString()} × השמש`;
      if (L >= 10) return `${L.toFixed(1)} × השמש`;
      if (L >= 0.1) return `${L.toFixed(2)} × השמש`;
      return `${L.toFixed(4)} × השמש`;
    };

    titleEl.textContent = iStar.isSunOrigin ? "☀️ השמש (Sun)" : `⭐ ${iStar.name}`;
    const subParts = [];
    if (iStar.desig) subParts.push(iStar.desig);
    if (iStar.hip) subParts.push(`HIP ${iStar.hip}`);
    if (iStar.con) subParts.push(`IAU ${iStar.con}`);
    subEl.textContent = subParts.join(" • ") || "כוכב במרחב התלת-ממדי";

    let htmlI = "";
    htmlI += rowI("סוג", iStar.isSunOrigin ? "כוכב מערכת השמש (G2V)" : "כוכב בשכונה הגלקטית", false, true);
    if (iStar.isSunOrigin) {
      htmlI += rowI("מיקום במערכת הייחוס", "מרכז הקואורדינטות (0 שנות אור)", false, true);
      htmlI += rowI("מרחק מהמצלמה כרגע", `${camDistLy < 10 ? camDistLy.toFixed(2) : camDistLy.toFixed(1)} שנות אור`, false);
      htmlI += rowI("בהירות מוחלטת (M_V)", "+4.83", true);
      htmlI += rowI("עוצמת הארה", "1.00 × השמש (ייחוס)", false);
      htmlI += rowI("טמפרטורת פני שטח", "~5,772 K", true);
      htmlI += rowI("השכן הקרוב ביותר", "פרוקסימה קנטאורי (4.25 שנות אור)", false, true);
    } else {
      const distStr = iStar.distLy < 10 ? iStar.distLy.toFixed(2) : (iStar.distLy < 100 ? iStar.distLy.toFixed(1) : Math.round(iStar.distLy).toLocaleString());
      const auVal = Math.round(iStar.distLy * 63241.077);
      htmlI += rowI("מרחק מהשמש", `${distStr} שנות אור (${iStar.distPc.toFixed(1)} פארסק)`, false, true);
      htmlI += rowI("מרחק ביחידות AU", `${auVal.toLocaleString()} AU`, true);
      htmlI += rowI("זמן הגעת האור לכדוה״א", `${distStr} שנים`, false);
      htmlI += rowI("מרחק מהמצלמה כרגע", `${camDistLy < 10 ? camDistLy.toFixed(2) : camDistLy.toFixed(1)} שנות אור`, false);
      htmlI += rowI("פרלקסה (Parallax)", `${iStar.plxMas.toFixed(2)} mas`, true);

      htmlI += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">💡 בהירות, עוצמה וספקטרום</div>`;
      htmlI += rowI("בהירות נראית (מכדוה״א)", `${iStar.appMag.toFixed(2)} mag`, true);
      htmlI += rowI("בהירות מוחלטת (M_V)", `${iStar.absMag >= 0 ? "+" : ""}${iStar.absMag.toFixed(2)} mag`, true, true);
      htmlI += rowI("עוצמת הארה אמיתית", fmtLum(iStar.luminositySolar), false, true);
      const infoBvI = bvToTempAndClass(iStar.bv);
      htmlI += rowI("אינדקס צבע (B-V)", iStar.bv.toFixed(2), true);
      if (infoBvI) {
        htmlI += rowI("טמפ׳ פני שטח (משוער)", `~${infoBvI.tempK.toLocaleString()} K`, true);
        htmlI += rowI("סיווג ספקטרלי", infoBvI.cls, false);
      }
      if (Math.abs(iStar.rvKmS) > 0.05) {
        const dirLbl = iStar.rvKmS < 0 ? "מתקרב לשמש" : "מתרחק מהשמש";
        htmlI += rowI("מהירות רדיאלית (RV)", `${iStar.rvKmS > 0 ? "+" : ""}${iStar.rvKmS.toFixed(1)} ק״מ/שנ׳ (${dirLbl})`, false);
      }

      htmlI += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">📐 מיקום במרחב השמיים</div>`;
      htmlI += rowI("עלייה ישרה/נטייה (J2000)", `${fmtAstroHMS(iStar.raDeg / 15)} / ${fmtAstroDMS(iStar.decDeg)}`, true);
      if (typeof Astronomy !== "undefined") {
        const raR = iStar.raDeg * DEG_TO_RAD, decR = iStar.decDeg * DEG_TO_RAD;
        const vE = new Astronomy.Vector(Math.cos(decR) * Math.cos(raR), Math.cos(decR) * Math.sin(raR), Math.sin(decR), Astronomy.MakeTime(new Date()));
        const spG = Astronomy.SphereFromVector(Astronomy.RotateVector(Astronomy.Rotation_EQJ_GAL(), vE));
        htmlI += rowI("אורך/רוחב גלקטי", `${fmtAstroDMS(spG.lon, true)} / ${fmtAstroDMS(spG.lat, true)}`, true);
      }
      htmlI += rowI("קואורדינטות 3D (ש״א)", `X ${iStar.x.toFixed(1)} • Y ${iStar.y.toFixed(1)} • Z ${iStar.z.toFixed(1)}`, true);
    }

    bodyEl.innerHTML = htmlI;
    return;
  }

  let activeSelStar = isGroundMode ? groundSelectedStar : null;
  let activeTracked = isGroundMode ? groundTrackedTarget : null;
  let isEarthSpace = false;
  if (!isGroundMode) {
    const resolved = resolveSpaceFocusedInfoTarget();
    activeSelStar = resolved.selStar;
    activeTracked = resolved.tracked;
    isEarthSpace = resolved.isEarth;
  }

  const targetKey = isEarthSpace
    ? "space_earth"
    : (activeSelStar
      ? `star_${activeSelStar.hipId || activeSelStar.name}_${isGroundMode ? 1 : 0}`
      : (activeTracked ? `obj_${activeTracked.uuid}_${isGroundMode ? 1 : 0}` : `none_${isGroundMode ? 1 : 0}`));

  const nowMs = performance.now();
  if (!force && targetKey === lastAstroPanelTargetKey && (nowMs - lastAstroPanelRenderMs) < 95) {
    return;
  }
  lastAstroPanelRenderMs = nowMs;
  lastAstroPanelTargetKey = targetKey;

  if (targetKey.startsWith("none_")) {
    hideAstroAltChart();
    titleEl.textContent = "פרטי גרם שמיים";
    subEl.textContent = isGroundMode ? "בחר כוכב או כוכב לכת בשמיים" : "לחץ על גרם שמיים במערכת השמש";
    bodyEl.innerHTML = isGroundMode
      ? `<div class="text-slate-400 py-6 text-center">לחץ על כוכב, כוכב לכת, השמש או הירח במבט האופק כדי להציג נתונים אסטרונומיים מלאים בזמן אמת.</div>`
      : `<div class="text-slate-400 py-6 text-center">לחץ על השמש, כדור הארץ, הירח, כוכב לכת, ירח או שביט במערכת השמש כדי להציג נתונים אסטרונומיים מלאים בזמן אמת.</div>`;
    return;
  }

  if (typeof Astronomy === "undefined") {
    hideAstroAltChart();
    bodyEl.innerHTML = `<div class="text-amber-300 py-4 text-center">מנוע astronomy-engine לא זמין במצב אופליין.</div>`;
    return;
  }

  const loc = LOCATIONS[activeLocationKey];
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd, daysFromJ2000 } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const utcDate = new Date((jd - 2440587.5) * 86400000.0);
  const tAstro = Astronomy.MakeTime(utcDate);
  const observer = new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0));

  const tilt = typeof Astronomy.e_tilt === "function" ? Astronomy.e_tilt(tAstro) : null;
  const toblDeg = tilt ? tilt.tobl : (23.439291 - 0.0130042 * (daysFromJ2000 / 36525));
  const gastHours = Astronomy.SiderealTime(tAstro);
  const lastAppHours = ((gastHours + loc.lon / 15) % 24 + 24) % 24;
  const eqEqHours = tilt ? ((tilt.dpsi / 3600) * Math.cos(toblDeg * DEG_TO_RAD)) / 15 : 0;
  const lastMeanHours = ((lastAppHours - eqEqHours) % 24 + 24) % 24;

  // מיקום השמש והירח (לתחתית הפאנל כמו בסטלריום — מגיב למתג האטמוספירה A)
  const horRefrArg = (typeof showAtmosphere === "undefined" || showAtmosphere) ? "normal" : undefined;
  const sunEq = Astronomy.Equator("Sun", tAstro, observer, true, true);
  const sunHor = Astronomy.Horizon(tAstro, observer, sunEq.ra, sunEq.dec, horRefrArg);
  const moonEq = Astronomy.Equator("Moon", tAstro, observer, true, true);
  const moonHor = Astronomy.Horizon(tAstro, observer, moonEq.ra, moonEq.dec, horRefrArg);

  let title = "", subtitle = "", typeLabel = "";
  let raJ2000H = 0, decJ2000D = 0, raDateH = 0, decDateD = 0;
  let azDeg = 0, altDeg = 0;
  let vEqj = null, vEqd = null;
  let magVal = null;
  let extraRows = [];
  let riseStr = "—", transitStr = "—", setStr = "—";
  let conLabel = "";
  let chartSpec = null;

  // כרטיס ייעודי לכדור הארץ במבט החלל / כדור הארץ והירח
  if (isEarthSpace) {
    const row = (label, val, ltr = false, highlight = false) => `
      <div class="flex items-baseline justify-between gap-2 py-0.5 border-b border-slate-800/50 last:border-b-0">
        <span class="text-slate-400 shrink-0">${label}:</span>
        <span ${ltr ? 'dir="ltr"' : ""} class="tabular-nums text-left font-medium ${highlight ? "text-amber-300" : "text-slate-100"}">${val}</span>
      </div>
    `;
    const earthHelio = Astronomy.HelioVector("Earth", tAstro);
    const rSunAU = Math.hypot(earthHelio.x, earthHelio.y, earthHelio.z);
    const rSunKm = rSunAU * 149597870.7;
    const lightSec = rSunAU * 499.004784;
    const moonDistKm = moonEq.dist * 149597870.7;
    const moonIllum = Astronomy.Illumination("Moon", tAstro);
    const eSunEcl = eqToEclipticSph(sunEq.vec, toblDeg);

    titleEl.textContent = "🌍 כדור הארץ (Earth)";
    subEl.textContent = "כוכב הלכת השלישי מהשמש";
    let html = "";
    html += row("סוג", "כוכב לכת ארצי", false, true);
    html += row("רדיוס משווני / ממוצע", "6,378 ק״מ / 6,371 ק״מ", false);
    html += row("מרחק מהשמש", `${rSunAU.toFixed(5)} AU (${(rSunKm / 1e6).toFixed(2)}M ק״מ)`, true, true);
    html += row("זמן הגעת אור השמש", `${Math.floor(lightSec / 60)} דק׳ ${(lightSec % 60).toFixed(1)} שנ׳`, false);
    html += row("נטיית ציר הסיבוב (בתאריך)", fmtAstroDMS(toblDeg, false), true);
    html += row("מהירות מסלולית ממוצעת", "29.78 ק״מ לשנייה", false);
    html += row("מזל השמש הנראה מכדוה״א", fmtZodiacPosition(eSunEcl.lon), false, true);

    html += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">📍 נקודת התצפית הפעילה</div>`;
    html += row("מיקום נבחר", loc.name, false, true);
    html += row("קואורדינטות (רוחב / אורך)", `${loc.lat.toFixed(4)}° / ${loc.lon.toFixed(4)}°`, true);
    html += row("גובה מעל פני הים", `${Math.max(0, Number(loc.elevation) || 0).toLocaleString()} מטר`, false);
    html += row("זמן כוכבים ממוצע / נדמה", `${fmtAstroHMS(lastMeanHours)} / ${fmtAstroHMS(lastAppHours)}`, true);

    html += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">☀️🌙 השמש והירח מהמיקום כרגע</div>`;
    html += row("אזימוט/גובה שמשי", `${fmtAstroDMS(sunHor.azimuth, true)} / ${fmtAstroDMS(sunHor.altitude, true)}`, true);
    html += row("אזימוט/גובה ירחי", `${fmtAstroDMS(moonHor.azimuth, true)} / ${fmtAstroDMS(moonHor.altitude, true)}`, true);
    html += row("מרחק הירח / אחוז הארה", `${Math.round(moonDistKm).toLocaleString()} ק״מ • ${(moonIllum.phase_fraction * 100).toFixed(1)}%`, false);
    bodyEl.innerHTML = html;
    updateAstroAltChart({
      kind: "earth_sun_moon",
      id: "earth_sun_moon",
      label: "שמש וירח",
      observer,
      activeTz,
      horRefrArg
    });
    return;
  }

  if (activeSelStar) {
    const s = activeSelStar;
    title = s.name;
    if (s.isPlanetMoon && s.mesh && threeEarthMesh) {
      const md = s.moonData;
      subtitle = `${md.eng} • ירח של ${s.parentPlanetName}`;
      typeLabel = `ירח טבעי (${s.parentShortName || "שבתאי"})`;
      magVal = md.mag;

      const obsPos = new THREE.Vector3();
      const tPos = new THREE.Vector3();
      threeEarthMesh.getWorldPosition(obsPos);
      s.mesh.getWorldPosition(tPos);
      const dirEcl = tPos.sub(obsPos).normalize();
      if (typeof unrefractWorldDir === "function" && typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid) {
        unrefractWorldDir(dirEcl, lastHorizonBasis.worldUp, dirEcl);
      }
      const eps = 23.4392911 * DEG_TO_RAD;
      const vx = dirEcl.x, vy = -dirEcl.z, vz = dirEcl.y;
      const spJ = Astronomy.SphereFromVector(new Astronomy.Vector(
        vx,
        vy * Math.cos(eps) - vz * Math.sin(eps),
        vy * Math.sin(eps) + vz * Math.cos(eps),
        tAstro
      ));
      s.raDeg = spJ.lon;
      s.decDeg = spJ.lat;

      extraRows.push(["כוכב לכת אם", s.parentPlanetName, false]);
      extraRows.push(["קוטר משוער", `${Math.round(md.radiusKm * 2).toLocaleString()} ק״מ`, false]);
      extraRows.push([`מרחק מ${s.parentShortName || "שבתאי"}`, `${Math.round(md.distR * (s.parentRadiusKm || 58232)).toLocaleString()} ק״מ`, false]);
      extraRows.push(["זמן הקפה", `${md.period.toFixed(2)} ימים${md.inc > 90 ? " (הפוך)" : ""}`, false]);
      if (md.note) extraRows.push(["מאפיין", md.note, false]);
    } else if (s.isMinorBody && s.minorData && s.mesh && threeEarthMesh) {
      const md = s.minorData;
      subtitle = md.eng;
      typeLabel = md.typeLabel;
      magVal = s.mag;

      const obsPos = new THREE.Vector3();
      const tPos = new THREE.Vector3();
      threeEarthMesh.getWorldPosition(obsPos);
      s.mesh.getWorldPosition(tPos);
      const dirEcl = tPos.sub(obsPos).normalize();
      if (typeof unrefractWorldDir === "function" && typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid) {
        unrefractWorldDir(dirEcl, lastHorizonBasis.worldUp, dirEcl);
      }
      const eps = 23.4392911 * DEG_TO_RAD;
      const vx = dirEcl.x, vy = -dirEcl.z, vz = dirEcl.y;
      const spJ = Astronomy.SphereFromVector(new Astronomy.Vector(
        vx,
        vy * Math.cos(eps) - vz * Math.sin(eps),
        vy * Math.sin(eps) + vz * Math.cos(eps),
        tAstro
      ));
      s.raDeg = spJ.lon;
      s.decDeg = spJ.lat;

      const distKm = s.deltaAU * 149597870.7;
      const lightSec = s.deltaAU * 499.004784;
      const lightStr = lightSec < 60
        ? `${lightSec.toFixed(1)} שניות`
        : (lightSec < 3600
          ? `${Math.floor(lightSec / 60)} דק׳ ${(lightSec % 60).toFixed(0)} שנ׳`
          : `${Math.floor(lightSec / 3600)} ש׳ ${Math.floor((lightSec % 3600) / 60)} דק׳`);

      const liveOsc = s.liveOsc || null;
      const pYrs = liveOsc
        ? liveOsc.periodYears
        : (typeof getMinorBodyOrbitPeriodYears === "function" ? getMinorBodyOrbitPeriodYears(md) : null);
      const effE = liveOsc ? liveOsc.e : md.e;
      const effInc = liveOsc ? liveOsc.incDeg : md.inc;

      if (s.deltaAU < 0.01) {
        const surfKm = typeof s.surfaceAltKm === "number" ? s.surfaceAltKm : Math.max(0, distKm - 6371.0);
        extraRows.push(["מרחק ממרכז כדור הארץ", `${Math.round(distKm).toLocaleString()} ק״מ (${s.deltaAU.toFixed(5)} AU)`, true]);
        extraRows.push(["גובה משוער מעל פני הקרקע", `${Math.round(surfKm).toLocaleString()} ק״מ`, false]);
        if (isGroundMode && typeof s.topoDistKm === "number" && Math.abs(s.topoDistKm - distKm) > 150) {
          extraRows.push(["מרחק אלכסוני מהצופה", `${Math.round(s.topoDistKm).toLocaleString()} ק״מ`, false]);
        }
      } else {
        extraRows.push(["מרחק מכדור הארץ", s.deltaAU < 0.05 ? `${Math.round(distKm).toLocaleString()} ק״מ (${s.deltaAU.toFixed(5)} AU)` : `${s.deltaAU.toFixed(4)} AU (${Math.round(distKm / 1e6).toLocaleString()}M ק״מ)`, true]);
      }
      extraRows.push(["מרחק מהשמש", `${s.rAU.toFixed(4)} AU`, true]);
      extraRows.push(["זמן הגעת האור", lightStr, false]);
      extraRows.push(["אילונגציה / זווית פאזה", `${s.elongDeg.toFixed(1)}° / ${s.phaseDeg.toFixed(1)}°`, true]);
      extraRows.push(["קוטר משוער", md.radiusKm < 1 ? `${Math.round(md.radiusKm * 2000).toLocaleString()} מטר` : `${Math.round(md.radiusKm * 2).toLocaleString()} ק״מ`, false]);
      extraRows.push(["זמן הקפה סביב השמש", pYrs ? `${pYrs.toFixed(2)} שנים (${Math.round(pYrs * 365.25).toLocaleString()} ימים)` : "מסלול פתוח / אלפי שנים", false]);
      extraRows.push(["אקסצנטריות / נטייה", `e=${effE.toFixed(4)} • i=${effInc.toFixed(2)}°`, true]);
      extraRows.push([
        "מודל חישוב מסלול",
        md.useAstroPluto
          ? "JPL DE405 (כבידה מלאה)"
          : (s.isNBody ? "N-Body חי (שמש + 8 כוכבי לכת + ירח)" : "קפלרי (מחוץ לחלון ה-N-Body)"),
        false
      ]);
      if (md.discovery) extraRows.push(["גילוי", md.discovery, false]);
      if (md.note) extraRows.push(["מאפיין", md.note, false]);
    } else if (s.isSpacecraft && s.scData) {
      const sc = s.scData;
      subtitle = `${sc.eng} • ${sc.agency}`;
      typeLabel = "חללית מחקר בין-פלנטרית";
      magVal = null;
      const distSunKm = s.rAU * 149597870.7;
      const distEarthKm = s.deltaAU * 149597870.7;
      const oneWaySec = s.deltaAU * 499.004784;
      const fmtLight = (sec) => sec < 60
        ? `${sec.toFixed(1)} שנ׳`
        : (sec < 3600 ? `${Math.floor(sec / 60)} דק׳ ${Math.round(sec % 60)} שנ׳` : `${Math.floor(sec / 3600)} ש׳ ${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")} דק׳`);

      extraRows.push(["שלב משימה נוכחי", s.phaseHeb || "פעילה", false]);
      extraRows.push(["מרחק מהשמש", s.rAU < 0.25 ? `${(distSunKm / 1e6).toFixed(2)}M ק״מ (${s.rAU.toFixed(4)} AU)` : `${s.rAU.toFixed(2)} AU (${(distSunKm / 1e9).toFixed(2)}B ק״מ)`, true]);
      extraRows.push(["מרחק מכדור הארץ", s.deltaAU < 0.05 ? `${Math.round(distEarthKm).toLocaleString()} ק״מ` : `${s.deltaAU.toFixed(2)} AU (${(distEarthKm / 1e9).toFixed(2)}B ק״מ)`, true]);
      extraRows.push(["זמן אות רדיו (כיוון אחד / הלוך-ושוב)", `${fmtLight(oneWaySec)} / ${fmtLight(oneWaySec * 2)}`, false]);
      extraRows.push(["מהירות הליוצנטרית", `${s.speedKmS.toFixed(2)} ק״מ/שנ׳ (~${Math.round(s.speedKmS * 3600).toLocaleString()} קמ״ש)`, false]);
      extraRows.push(["תאריך שיגור", sc.launchHeb, false]);
      extraRows.push(["ציוני דרך", sc.milestones, false]);
      extraRows.push(["אודות המשימה", sc.note, false]);
    } else if (s.isSatellite && s.satData) {
      if (typeof ensureSatelliteLiveState === "function") ensureSatelliteLiveState(s, true);
      const sd = s.satData;
      subtitle = `${sd.eng} (NORAD #${sd.norad})`;
      typeLabel = typeof getSatOrbitRegimeLabel === "function" ? getSatOrbitRegimeLabel(s.altKm) : "לוויין מלאכותי (LEO)";
      magVal = s.mag;
      const grpLbl = (typeof SATELLITE_GROUPS_META !== "undefined" && SATELLITE_GROUPS_META[sd.group]) ? SATELLITE_GROUPS_META[sd.group].label : "";
      if (grpLbl) extraRows.push(["קטגוריית לוויין", grpLbl, false]);
      if (typeof getSatelliteModelTypeLabel === "function") {
        extraRows.push(["סוג מבנה (דגם 3D בזום)", getSatelliteModelTypeLabel(sd.modelType), false]);
      }
      extraRows.push(["גובה מעל פני הקרקע", `${Math.round(s.altKm).toLocaleString()} ק״מ`, false]);
      extraRows.push(["מרחק אלכסוני מהצופה", `${Math.round(s.rangeKm).toLocaleString()} ק״מ`, false]);
      if (sd.spanM && s.rangeKm > 50) {
        const angArcsec = (2 * Math.atan((sd.spanM * 0.5) / (s.rangeKm * 1000)) * RAD_TO_DEG) * 3600;
        extraRows.push(["גודל זוויתי אמיתי", angArcsec >= 1 ? `${angArcsec.toFixed(1)}"` : `${angArcsec.toFixed(2)}"`, true]);
      }
      extraRows.push(["מהירות מסלולית", `${s.speedKmS.toFixed(2)} ק״מ לשנייה (~${Math.round(s.speedKmS * 3600).toLocaleString()} קמ״ש)`, false]);
      extraRows.push(["נקודה קרקעית כרגע", `${s.latDeg.toFixed(2)}°, ${s.lonDeg.toFixed(2)}°`, true]);
      extraRows.push(["מצב הארה", s.isSunlit ? "☀️ מואר באור שמש (גלוי)" : "🌑 בצל כדור הארץ (מוחשך)", false]);
      extraRows.push(["מקור נתוני TLE", s.tleSource || "אפמריס מובנה", false]);
    } else if (s.isDSO && s.dsoData) {
      subtitle = `${s.dsoData.id} • ${s.dsoData.eng}`;
      typeLabel = s.dsoData.typeLabel;
      conLabel = s.dsoData.con || "";
      magVal = s.mag;
      extraRows.push(["גודל זוויתי", `${s.dsoData.majArcmin.toFixed(1)}' × ${s.dsoData.minArcmin.toFixed(1)}'`, true]);
      if (s.dsoData.dist) extraRows.push(["מרחק מכדור הארץ", s.dsoData.dist, false]);
    } else if (s.isChazalSky && s.chazalData) {
      const cd = s.chazalData;
      subtitle = cd.subtitle;
      typeLabel = "שמיים במסורת ישראל וחז״ל";
      conLabel = cd.con || "";
      magVal = null;
      extraRows.push(["מקרא ופסוקים", cd.verse, false]);
      extraRows.push(["דברי חז״ל ופרשנים", cd.chazal, false]);
      extraRows.push(["זיהוי אסטרונומי", cd.astroDesc, false]);
      extraRows.push(["עונת צפייה מיטבית", cd.bestSeason, false]);
    } else if (s.isMeteorRadiant && s.meteorData) {
      const md = s.meteorData;
      const ev = s.evalInfo;
      subtitle = `${md.eng} (${md.id}${md.iau ? " • IAU #" + md.iau : ""})`;
      typeLabel = "מוקד הקרנה למטר מטאורים (Radiant)";
      magVal = null;
      extraRows.push(["תקופת פעילות", ev ? ev.datesHeb : (md.dates || ""), false]);
      if (ev && ev.currentZhr > 0) extraRows.push(["קצב צפוי היום (ZHR)", `~${ev.currentZhr} מטאורים בשעה`, false]);
      extraRows.push(["קצב שיא (ZHR)", `${ev ? ev.zhrLabel : "~" + md.zhr} מטאורים בשעה`, false]);
      extraRows.push(["מהירות כניסה לאטמוספירה", `${md.speed} ק״מ לשנייה`, false]);
      if (md.dRa || md.dDec) extraRows.push(["תנועת רדיאנט יומית", `ΔRA ${md.dRa >= 0 ? "+" : ""}${md.dRa.toFixed(2)}° • ΔDec ${md.dDec >= 0 ? "+" : ""}${md.dDec.toFixed(2)}°`, true]);
      extraRows.push(["גוף מקור", md.parent, false]);
    } else {
      const subParts = [];
      if (s.desig) subParts.push(s.desig);
      if (s.hipId) subParts.push(`HIP ${s.hipId}`);
      subtitle = subParts.join(" • ") || "כוכב שבת";
      typeLabel = "כוכב";
      conLabel = s.con || "";
      magVal = s.mag;
    }

    raJ2000H = ((s.raDeg / 15) % 24 + 24) % 24;
    decJ2000D = s.decDeg;
    const raRad = s.raDeg * DEG_TO_RAD;
    const decRad = s.decDeg * DEG_TO_RAD;
    vEqj = new Astronomy.Vector(
      Math.cos(decRad) * Math.cos(raRad),
      Math.cos(decRad) * Math.sin(raRad),
      Math.sin(decRad),
      tAstro
    );
    const rotEqd = Astronomy.Rotation_EQJ_EQD(tAstro);
    vEqd = Astronomy.RotateVector(rotEqd, vEqj);
    const spEqd = Astronomy.SphereFromVector(vEqd);
    raDateH = spEqd.lon / 15;
    decDateD = spEqd.lat;

    const hor = Astronomy.Horizon(tAstro, observer, raDateH, decDateD, horRefrArg);
    if (s.isSatellite && typeof s.azDeg === "number" && typeof s.elDeg === "number") {
      azDeg = s.azDeg;
      altDeg = horRefrArg && typeof s.appElDeg === "number" ? s.appElDeg : s.elDeg;
    } else {
      azDeg = hor.azimuth;
      altDeg = hor.altitude;
    }

    if (typeof s.bv === "number") {
      const infoBv = bvToTempAndClass(s.bv);
      extraRows.push(["אינדקס צבע (B-V)", `${s.bv.toFixed(2)}`, true]);
      if (infoBv) {
        extraRows.push(["טמפ׳ פני שטח (משוער)", `~${infoBv.tempK.toLocaleString()} K`, true]);
        extraRows.push(["סוג צבע/ספקטרום", infoBv.cls, false]);
      }
    }

    // זריחה, מעבר (שיא גובה) ושקיעה מדויקים לכוכב באותו יום מקומי
    const utcMidnight = new Date(Date.UTC(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate(), 0, 0, 0) - activeTz * 3600000);
    const lst0 = ((Astronomy.SiderealTime(Astronomy.MakeTime(utcMidnight)) + loc.lon / 15) % 24 + 24) % 24;
    const transitH = (((raDateH - lst0) % 24 + 24) % 24) * 0.99726957;
    transitStr = fmtAstroClockH(transitH);

    const latR = loc.lat * DEG_TO_RAD;
    const decR = decDateD * DEG_TO_RAD;
    const cosH0 = (Math.sin(-0.5667 * DEG_TO_RAD) - Math.sin(latR) * Math.sin(decR)) / Math.max(1e-6, Math.cos(latR) * Math.cos(decR));
    if (cosH0 < -1) {
      riseStr = "לא שוקע (סביב-קוטבי)";
      setStr = "לא שוקע (סביב-קוטבי)";
    } else if (cosH0 > 1) {
      riseStr = "לא זורח (מתחת לאופק)";
      setStr = "לא זורח (מתחת לאופק)";
    } else {
      const halfDaySolarH = (Math.acos(cosH0) * RAD_TO_DEG / 15) * 0.99726957;
      riseStr = fmtAstroClockH(transitH - halfDaySolarH);
      setStr = fmtAstroClockH(transitH + halfDaySolarH);
    }
  } else if (activeTracked) {
    let bodyName = null;
    let radiusKm = 0;

    if (activeTracked === threeSunMesh) {
      bodyName = "Sun";
      title = "☀️ השמש (Sun)";
      subtitle = "כוכב מערכת השמש (G2V)";
      typeLabel = "כוכב (שמש)";
      radiusKm = 696340;
    } else if (activeTracked === threeMoonMesh) {
      bodyName = "Moon";
      title = "🌙 הירח (Moon)";
      subtitle = "לוויין טבעי של כדור הארץ";
      typeLabel = "ירח";
      radiusKm = 1737.4;
    } else {
      const pObj = threePlanets.find(p => p.mesh === activeTracked);
      if (pObj) {
        bodyName = ASTRO_BODY_MAP[pObj.data.id] || null;
        title = `🪐 ${pObj.data.name} (${bodyName || pObj.data.id})`;
        subtitle = "כוכב לכת במערכת השמש";
        typeLabel = "כוכב לכת";
        radiusKm = pObj.data.radiusKm || 3000;
      } else {
        title = activeTracked.userData?.name || "גרם שמיים";
        subtitle = "ירח טבעי במערכת השמש";
        typeLabel = "ירח";
      }
    }

    if (bodyName) {
      const eqJ = Astronomy.Equator(bodyName, tAstro, observer, false, true);
      const eqD = Astronomy.Equator(bodyName, tAstro, observer, true, true);
      const hor = Astronomy.Horizon(tAstro, observer, eqD.ra, eqD.dec, horRefrArg);

      raJ2000H = eqJ.ra;
      decJ2000D = eqJ.dec;
      vEqj = eqJ.vec;
      raDateH = eqD.ra;
      decDateD = eqD.dec;
      vEqd = eqD.vec;
      azDeg = hor.azimuth;
      altDeg = hor.altitude;

      const distAU = eqD.dist;
      const distKm = distAU * 149597870.7;
      const lightSec = distAU * 499.004784;
      const lightStr = lightSec < 60
        ? `${lightSec.toFixed(2)} שניות`
        : (lightSec < 3600
          ? `${Math.floor(lightSec / 60)} דק׳ ${(lightSec % 60).toFixed(1)} שנ׳`
          : `${Math.floor(lightSec / 3600)} ש׳ ${Math.floor((lightSec % 3600) / 60)} דק׳`);

      const angDiamDeg = 2 * Math.asin(Math.min(1, radiusKm / Math.max(1, distKm))) * RAD_TO_DEG;
      const angDiamStr = angDiamDeg >= 0.05
        ? fmtAstroDMS(angDiamDeg, false)
        : `${(angDiamDeg * 3600).toFixed(2)}"`;

      if (bodyName === "Sun") {
        magVal = -26.74;
      } else {
        const illum = Astronomy.Illumination(bodyName, tAstro);
        magVal = illum.mag;
        const elong = Astronomy.Elongation(bodyName, tAstro);
        extraRows.push(["אחוז הארה / זווית פאזה", `${(illum.phase_fraction * 100).toFixed(1)}% (${illum.phase_angle.toFixed(1)}°)`, true]);
        extraRows.push(["אילונגציה מהשמש", `${elong.elongation.toFixed(2)}°`, true]);
      }

      extraRows.push(["מרחק מכדור הארץ", bodyName === "Moon" ? `${Math.round(distKm).toLocaleString()} ק״מ (${distAU.toFixed(5)} AU)` : `${distAU.toFixed(5)} AU (${Math.round(distKm / 1e6).toLocaleString()}M ק״מ)`, true]);
      extraRows.push(["זמן הגעת האור", lightStr, false]);
      extraRows.push(["גודל זוויתי נראה", angDiamStr, true]);
      if (bodyName === "Jupiter" && typeof getJupiterSystemIIInfo === "function") {
        const jInfo = getJupiterSystemIIInfo(jd, lightSec / 86400.0);
        extraRows.push(["קו אורך מרכזי (CM II)", `${jInfo.cm2Deg.toFixed(1)}°`, true]);
        extraRows.push(["הכתם האדום הגדול (GRS)", jInfo.statusHeb, false]);
      }

      const rts = getCachedBodyRiseTransitSet(bodyName, observer, activeLocationKey, activeDate, activeTz);
      riseStr = rts.rise;
      transitStr = rts.transit;
      setStr = rts.set;
    } else {
      // ירח גליליאני של צדק (חישוב מהמיקום התלת-ממדי שלו)
      const obsPos = new THREE.Vector3();
      const tPos = new THREE.Vector3();
      threeEarthMesh.getWorldPosition(obsPos);
      activeTracked.getWorldPosition(tPos);
      const dirEcl = tPos.sub(obsPos).normalize();
      if (typeof unrefractWorldDir === "function" && typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid) {
        unrefractWorldDir(dirEcl, lastHorizonBasis.worldUp, dirEcl);
      }
      const eps = 23.4392911 * DEG_TO_RAD;
      const vx = dirEcl.x, vy = -dirEcl.z, vz = dirEcl.y;
      vEqj = new Astronomy.Vector(vx, vy * Math.cos(eps) - vz * Math.sin(eps), vy * Math.sin(eps) + vz * Math.cos(eps), tAstro);
      const spJ = Astronomy.SphereFromVector(vEqj);
      raJ2000H = spJ.lon / 15;
      decJ2000D = spJ.lat;
      vEqd = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(tAstro), vEqj);
      const spD = Astronomy.SphereFromVector(vEqd);
      raDateH = spD.lon / 15;
      decDateD = spD.lat;
      const hor = Astronomy.Horizon(tAstro, observer, raDateH, decDateD, horRefrArg);
      azDeg = hor.azimuth;
      altDeg = hor.altitude;
    }
  }

  const haHours = ((lastAppHours - raDateH) % 24 + 24) % 24;
  const vGal = Astronomy.RotateVector(Astronomy.Rotation_EQJ_GAL(), vEqj);
  const spGal = Astronomy.SphereFromVector(vGal);
  const sGal = galacticToSupergalactic(spGal.lon, spGal.lat);

  const vEclJ = Astronomy.RotateVector(Astronomy.Rotation_EQJ_ECL(), vEqj);
  const spEclJ = Astronomy.SphereFromVector(vEclJ);
  const spEclD = eqToEclipticSph(vEqd, toblDeg);

  // חישוב מסת אוויר (Kasten-Young) והפחתת בהירות אטמוספרית
  let magText = "—";
  if (typeof magVal === "number" && !isNaN(magVal)) {
    if (altDeg > 0.2) {
      const airmass = 1 / (Math.sin(altDeg * DEG_TO_RAD) + 0.50572 * Math.pow(altDeg + 6.07995, -1.6364));
      const reducedMag = magVal + 0.13 * airmass;
      magText = `${magVal.toFixed(2)} (מופחתת ל-${reducedMag.toFixed(2)} ע״י ${airmass.toFixed(2)} מסות אוויר)`;
    } else {
      magText = `${magVal.toFixed(2)} (מתחת לאופק)`;
    }
  }

  const row = (label, val, ltr = false, highlight = false) => `
    <div class="flex items-baseline justify-between gap-2 py-0.5 border-b border-slate-800/50 last:border-b-0">
      <span class="text-slate-400 shrink-0">${label}:</span>
      <span ${ltr ? 'dir="ltr"' : ""} class="tabular-nums text-left font-medium ${highlight ? "text-amber-300" : "text-slate-100"}">${val}</span>
    </div>
  `;

  titleEl.textContent = title;
  subEl.textContent = subtitle;

  let html = "";
  html += row("סוג", typeLabel, false, true);
  if (magVal !== null) html += row("עוצמה", magText, false);
  extraRows.forEach(([l, v, isLtr]) => { html += row(l, v, isLtr); });
  if (conLabel) html += row("IAU Constellation", conLabel, true);
  html += row("גלגל המזלות", fmtZodiacPosition(spEclD.lon), false, true);

  html += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">📐 קואורדינטות שמימיות ואופקיות</div>`;
  html += row("עלייה ישרה/נטייה (J2000)", `${fmtAstroHMS(raJ2000H)} / ${fmtAstroDMS(decJ2000D)}`, true);
  html += row("עלייה ישרה/נטייה (בתאריך)", `${fmtAstroHMS(raDateH)} / ${fmtAstroDMS(decDateD)}`, true);
  html += row("זווית השעה/נטייה (apparent)", `${fmtAstroHMS(haHours)} / ${fmtAstroDMS(decDateD)}`, true);
  html += row(horRefrArg ? "אזימוט/גובה (apparent)" : "אזימוט/גובה (geometric)", `${fmtAstroDMS(azDeg, true)} / ${fmtAstroDMS(altDeg, true)}`, true, true);

  html += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">🌌 קואורדינטות גלקטיות ואקליפטיות</div>`;
  html += row("אורך/רוחב גלקטי", `${fmtAstroDMS(spGal.lon, true)} / ${fmtAstroDMS(spGal.lat, true)}`, true);
  html += row("אורך/רוחב סופר-גלקטי", `${fmtAstroDMS(sGal.lon, true)} / ${fmtAstroDMS(sGal.lat, true)}`, true);
  html += row("אורך/רוחב אקליפטי (J2000)", `${fmtAstroDMS(spEclJ.lon, true)} / ${fmtAstroDMS(spEclJ.lat, true)}`, true);
  html += row("אורך/רוחב אקליפטי (בתאריך)", `${fmtAstroDMS(spEclD.lon, true)} / ${fmtAstroDMS(spEclD.lat, true)}`, true);
  html += row("נטיית המלקה (בתאריך)", fmtAstroDMS(toblDeg, true), true);

  html += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">⏱️ זמנים וכוכבים</div>`;
  html += row("זמן כוכבים ממוצע", fmtAstroHMS(lastMeanHours), true);
  html += row("זמן כוכבים נדמה", fmtAstroHMS(lastAppHours), true);
  html += row("זריחה / מעבר / שקיעה", `${riseStr} • ${transitStr} • ${setStr}`, false, true);

  html += `<div class="pt-1.5 pb-0.5 text-[10px] font-bold text-sky-400">☀️🌙 מצב השמש והירח כרגע</div>`;
  html += row("אזימוט/גובה שמשי", `${fmtAstroDMS(sunHor.azimuth, true)} / ${fmtAstroDMS(sunHor.altitude, true)}`, true);
  html += row("אזימוט/גובה ירחי", `${fmtAstroDMS(moonHor.azimuth, true)} / ${fmtAstroDMS(moonHor.altitude, true)}`, true);

  bodyEl.innerHTML = html;

  // בניית מפרט גרף גובה מול זמן עבור העצם הנבחר
  if (activeSelStar) {
    if (activeSelStar.isSatellite && activeSelStar.satData) {
      chartSpec = {
        kind: "satellite",
        id: `sat_${activeSelStar.satData.norad || activeSelStar.satData.id}`,
        label: activeSelStar.satData.shortHeb || activeSelStar.satData.heb,
        satId: activeSelStar.satData.id,
        satNorad: activeSelStar.satData.norad,
        observer,
        activeTz,
        horRefrArg
      };
    } else if (activeSelStar.isMinorBody && activeSelStar.minorData) {
      chartSpec = {
        kind: activeSelStar.minorData.useAstroPluto ? "body" : "minor",
        id: `minor_${activeSelStar.minorData.id}`,
        label: activeSelStar.minorData.heb,
        bodyName: activeSelStar.minorData.useAstroPluto ? "Pluto" : null,
        minorData: activeSelStar.minorData,
        observer,
        activeTz,
        horRefrArg
      };
    } else {
      chartSpec = {
        kind: "fixed",
        id: `fixed_${activeSelStar.hipId || activeSelStar.name}_${raDateH.toFixed(3)}_${decDateD.toFixed(2)}`,
        label: activeSelStar.shortLabel || activeSelStar.hebName || activeSelStar.name,
        raDateH,
        decDateD,
        observer,
        activeTz,
        horRefrArg
      };
    }
  } else if (activeTracked) {
    let bName = null;
    let bLabel = title;
    if (activeTracked === threeSunMesh) { bName = "Sun"; bLabel = "שמש"; }
    else if (activeTracked === threeMoonMesh) { bName = "Moon"; bLabel = "ירח"; }
    else {
      const pObj = threePlanets.find(p => p.mesh === activeTracked);
      if (pObj && ASTRO_BODY_MAP[pObj.data.id]) {
        bName = ASTRO_BODY_MAP[pObj.data.id];
        bLabel = pObj.data.name;
      }
    }
    if (bName) {
      chartSpec = {
        kind: "body",
        id: `body_${bName}`,
        label: bLabel,
        bodyName: bName,
        observer,
        activeTz,
        horRefrArg
      };
    } else {
      chartSpec = {
        kind: "fixed",
        id: `tracked_${activeTracked.uuid}_${raDateH.toFixed(3)}_${decDateD.toFixed(2)}`,
        label: bLabel,
        raDateH,
        decDateD,
        observer,
        activeTz,
        horRefrArg
      };
    }
  }

  if (chartSpec) {
    updateAstroAltChart(chartSpec);
  } else {
    hideAstroAltChart();
  }
}

/* =========================================================================
   גרף גובה מול זמן (24 שעות / חלון מסלול לוויין) אינטראקטיבי בתוך פאנל פרטי עצם
   ========================================================================= */
const astroAltDayRefCache = new Map();
const astroAltSeriesCache = new Map();
let astroAltChartCollapsed = false;
let astroAltChartEventsBound = false;
let astroAltCurrentChartState = null; // { mode, minStart, minEnd, points, sunRef, moonRef, spec, pad }
let astroAltHoverMin = null;
let astroAltIsScrubbing = false;

function hideAstroAltChart() {
  const box = document.getElementById("astroAltChartBox");
  if (box) box.classList.add("hidden");
  astroAltCurrentChartState = null;
  astroAltHoverMin = null;
}

function getCachedDaySunMoonAltSeries(observer, locKey, dateObj, tzHours, horRefrArg) {
  const y = dateObj.getFullYear(), m = dateObj.getMonth() + 1, d = dateObj.getDate();
  const key = `${locKey}_${observer.latitude.toFixed(3)}_${observer.longitude.toFixed(3)}_${y}-${m}-${d}_${tzHours}_${horRefrArg ? 1 : 0}`;
  const hit = astroAltDayRefCache.get(key);
  if (hit) return hit;
  if (astroAltDayRefCache.size > 60) astroAltDayRefCache.clear();

  const localMidnightUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - tzHours * 3600000;
  const pts = [];
  for (let step = 0; step <= 96; step++) {
    const min = step * 15;
    const tS = Astronomy.MakeTime(new Date(localMidnightUtcMs + min * 60000));
    const sEq = Astronomy.Equator("Sun", tS, observer, true, true);
    const sHor = Astronomy.Horizon(tS, observer, sEq.ra, sEq.dec, horRefrArg);
    const mEq = Astronomy.Equator("Moon", tS, observer, true, true);
    const mHor = Astronomy.Horizon(tS, observer, mEq.ra, mEq.dec, horRefrArg);
    pts.push({ min, sunAlt: sHor.altitude, moonAlt: mHor.altitude });
  }
  astroAltDayRefCache.set(key, pts);
  return pts;
}

function computeAstroAltSeries(spec, dateObj) {
  const { observer, activeTz, horRefrArg } = spec;
  const y = dateObj.getFullYear(), m = dateObj.getMonth() + 1, d = dateObj.getDate();
  const localMidnightUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - activeTz * 3600000;

  // חלון ממוקד ±90 דקות ללוויינים במסלול נמוך (הקפה כל ~92 דקות)
  if (spec.kind === "satellite" && typeof satellitesRuntime !== "undefined" && typeof satellite !== "undefined") {
    const satItem = (spec.satNorad && typeof satellitesByNorad !== "undefined" && satellitesByNorad.get(spec.satNorad))
      || satellitesRuntime.find(it => it.data && it.data.id === spec.satId);
    if (!satItem || !satItem.satrec) return null;
    const centerMin = Math.round(activeMinuteOfDay / 10) * 10;
    const minStart = centerMin - 90;
    const minEnd = centerMin + 90;
    const tleVer = typeof satellitesTleVersion !== "undefined" ? satellitesTleVersion : 1;
    const cacheKey = `${spec.id}_${activeLocationKey}_${y}-${m}-${d}_${centerMin}_${tleVer}`;
    const hit = astroAltSeriesCache.get(cacheKey);
    if (hit) return hit;

    const obsGd = {
      latitude: observer.latitude * DEG_TO_RAD,
      longitude: observer.longitude * DEG_TO_RAD,
      height: Math.max(0, observer.height || 0) / 1000.0
    };
    const pts = [];
    for (let min = minStart; min <= minEnd; min += 1) {
      const utcMsPt = localMidnightUtcMs + min * 60000;
      const utcD = new Date(utcMsPt);
      const pv = (typeof propagateSatExact === "function") ? propagateSatExact(satItem.satrec, utcMsPt) : satellite.propagate(satItem.satrec, utcD);
      let alt = -90;
      if (pv && pv.position && typeof pv.position !== "boolean") {
        const gmstPt = (typeof getSatGstimeExact === "function") ? getSatGstimeExact(utcMsPt) : satellite.gstime(utcD);
        const look = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(pv.position, gmstPt));
        alt = look.elevation * RAD_TO_DEG;
      }
      const tS = Astronomy.MakeTime(utcD);
      const sEq = Astronomy.Equator("Sun", tS, observer, true, true);
      const sHor = Astronomy.Horizon(tS, observer, sEq.ra, sEq.dec, horRefrArg);
      const mEq = Astronomy.Equator("Moon", tS, observer, true, true);
      const mHor = Astronomy.Horizon(tS, observer, mEq.ra, mEq.dec, horRefrArg);
      pts.push({ min, alt, sunAlt: sHor.altitude, moonAlt: mHor.altitude });
    }
    const res = { mode: "satellite", minStart, minEnd, pts };
    if (astroAltSeriesCache.size > 100) astroAltSeriesCache.clear();
    astroAltSeriesCache.set(cacheKey, res);
    return res;
  }

  const refDay = getCachedDaySunMoonAltSeries(observer, activeLocationKey, dateObj, activeTz, horRefrArg);
  if (spec.kind === "earth_sun_moon") {
    return {
      mode: "24h",
      minStart: 0,
      minEnd: 1440,
      pts: refDay.map(r => ({ min: r.min, alt: r.sunAlt, sunAlt: r.sunAlt, moonAlt: r.moonAlt }))
    };
  }

  const cacheKey = `${spec.id}_${activeLocationKey}_${observer.latitude.toFixed(3)}_${observer.longitude.toFixed(3)}_${y}-${m}-${d}_${activeTz}_${horRefrArg ? 1 : 0}`;
  const hit = astroAltSeriesCache.get(cacheKey);
  if (hit) return hit;

  const pts = new Array(refDay.length);
  const epsJ = 23.4392911 * DEG_TO_RAD;
  const cEps = Math.cos(epsJ), sEps = Math.sin(epsJ);

  for (let i = 0; i < refDay.length; i++) {
    const r = refDay[i];
    const min = r.min;
    const utcMs = localMidnightUtcMs + min * 60000;
    let alt = r.sunAlt;

    if (spec.kind === "body") {
      if (spec.bodyName === "Sun") {
        alt = r.sunAlt;
      } else if (spec.bodyName === "Moon") {
        alt = r.moonAlt;
      } else {
        const tS = Astronomy.MakeTime(new Date(utcMs));
        const eq = Astronomy.Equator(spec.bodyName, tS, observer, true, true);
        const hor = Astronomy.Horizon(tS, observer, eq.ra, eq.dec, horRefrArg);
        alt = hor.altitude;
      }
    } else if (spec.kind === "minor" && spec.minorData && typeof solveMinorBodyHelioPosVel === "function") {
      const jdS = (utcMs / 86400000.0) + 2440587.5;
      const utcDateS = new Date(utcMs);
      const tS = Astronomy.MakeTime(utcDateS);
      const sol = solveMinorBodyHelioPosVel(spec.minorData, jdS);
      const eH = astroEqjToThreeEcliptic(Astronomy.HelioVector("Earth", tS));
      const geo = sol.pos.clone().sub(eH).normalize();
      const vx = geo.x, vy = -geo.z, vz = geo.y;
      const vEqjS = new Astronomy.Vector(vx, vy * cEps - vz * sEps, vy * sEps + vz * cEps, tS);
      const vEqdS = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(tS), vEqjS);
      const spD = Astronomy.SphereFromVector(vEqdS);
      const hor = Astronomy.Horizon(tS, observer, spD.lon / 15.0, spD.lat, horRefrArg);
      alt = hor.altitude;
    } else {
      const tS = Astronomy.MakeTime(new Date(utcMs));
      const hor = Astronomy.Horizon(tS, observer, spec.raDateH, spec.decDateD, horRefrArg);
      alt = hor.altitude;
    }
    pts[i] = { min, alt, sunAlt: r.sunAlt, moonAlt: r.moonAlt };
  }

  const res = { mode: "24h", minStart: 0, minEnd: 1440, pts };
  if (astroAltSeriesCache.size > 100) astroAltSeriesCache.clear();
  astroAltSeriesCache.set(cacheKey, res);
  return res;
}

function sampleAltSeriesAtMin(pts, minVal) {
  if (!pts || !pts.length) return null;
  if (minVal <= pts[0].min) return pts[0];
  const last = pts[pts.length - 1];
  if (minVal >= last.min) return last;

  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].min <= minVal) lo = mid;
    else hi = mid;
  }
  const a = pts[lo], b = pts[hi];
  const f = (minVal - a.min) / Math.max(1e-6, b.min - a.min);
  return {
    min: minVal,
    alt: a.alt + (b.alt - a.alt) * f,
    sunAlt: a.sunAlt + (b.sunAlt - a.sunAlt) * f,
    moonAlt: a.moonAlt + (b.moonAlt - a.moonAlt) * f
  };
}

function drawAstroAltChart() {
  const state = astroAltCurrentChartState;
  const canvas = document.getElementById("astroAltChartCanvas");
  if (!state || !canvas || astroAltChartCollapsed) return;

  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(220, Math.round(rect.width || 340));
  const cssH = Math.max(100, Math.round(rect.height || 128));
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const padL = 28, padR = 8, padT = 10, padB = 18;
  const plotW = Math.max(40, cssW - padL - padR);
  const plotH = Math.max(40, cssH - padT - padB);
  state.pad = { padL, padR, padT, padB, plotW, plotH, cssW, cssH };

  const minY = -24, maxY = 90;
  const minSpan = Math.max(1, state.minEnd - state.minStart);
  const xOf = (m) => padL + ((m - state.minStart) / minSpan) * plotW;
  const yOf = (alt) => padT + ((maxY - Math.max(minY, Math.min(maxY, alt))) / (maxY - minY)) * plotH;
  const yHor = yOf(0);

  // 1. רקע לילה בסיסי + רצועות הארה ודמדומים לפי גובה השמש
  ctx.fillStyle = "#040918";
  ctx.fillRect(padL, padT, plotW, plotH);

  const pts = state.pts;
  for (let i = 0; i < pts.length - 1; i++) {
    const x0 = xOf(pts[i].min);
    const x1 = xOf(pts[i + 1].min);
    const sAlt = 0.5 * (pts[i].sunAlt + pts[i + 1].sunAlt);
    let bandColor = null;
    if (sAlt >= 0) bandColor = "rgba(56, 189, 248, 0.14)";
    else if (sAlt >= -8.5) bandColor = "rgba(245, 158, 11, 0.14)";
    else if (sAlt >= -16.1) bandColor = "rgba(99, 102, 241, 0.11)";
    if (bandColor) {
      ctx.fillStyle = bandColor;
      ctx.fillRect(x0, padT, Math.max(1, x1 - x0 + 0.5), yHor - padT);
    }
  }

  // אזור מתחת לאופק (מוחשך קלות)
  ctx.fillStyle = "rgba(2, 6, 23, 0.62)";
  ctx.fillRect(padL, yHor, plotW, padT + plotH - yHor);

  // 2. קווי רשת אופקיים (0°, 30°, 60°, 90°) ותוויות ציר Y
  ctx.font = "600 9.5px 'Assistant', sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  [0, 30, 60, 90].forEach(deg => {
    const y = yOf(deg);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.strokeStyle = deg === 0 ? "rgba(56, 189, 248, 0.65)" : "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = deg === 0 ? 1.1 : 0.7;
    ctx.stroke();

    ctx.fillStyle = deg === 0 ? "#7dd3fc" : "#64748b";
    ctx.fillText(`${deg}°`, padL - 4, y);
  });

  // 3. קווי רשת אנכיים ותוויות שעות בציר X
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  if (state.mode === "24h") {
    for (let h = 0; h <= 24; h += 3) {
      const x = xOf(h * 60);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.13)";
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(String(h).padStart(2, "0"), x, padT + plotH + 4);
    }
  } else {
    for (let m = state.minStart; m <= state.minEnd; m += 30) {
      const x = xOf(m);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      const normM = ((m % 1440) + 1440) % 1440;
      ctx.fillText(formatTime(normM, false), x, padT + plotH + 4);
    }
  }

  // קליפינג לאזור הגרף
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, plotH);
  ctx.clip();

  const isTargetSun = state.spec.bodyName === "Sun" || state.spec.kind === "earth_sun_moon";
  const isTargetMoon = state.spec.bodyName === "Moon";

  // 4. עקומת ייחוס שמש (מקווקוות בזהוב)
  if (!isTargetSun) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = xOf(pts[i].min), y = yOf(pts[i].sunAlt);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "rgba(251, 191, 36, 0.52)";
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 5. עקומת ייחוס ירח (מנוקדת בסגול-כסוף)
  if (!isTargetMoon) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = xOf(pts[i].min), y = yOf(pts[i].moonAlt);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "rgba(165, 180, 252, 0.58)";
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 6. העקומה הראשית של העצם הנבחר (מילוי רך מעל האופק + קו ברור)
  const mainStroke = isTargetSun ? "#fbbf24" : (isTargetMoon ? "#e2e8f0" : "#38bdf8");
  const mainFillTop = isTargetSun ? "rgba(251, 191, 36, 0.28)" : (isTargetMoon ? "rgba(226, 232, 240, 0.24)" : "rgba(56, 189, 248, 0.28)");
  const mainFillBot = isTargetSun ? "rgba(251, 191, 36, 0.02)" : (isTargetMoon ? "rgba(226, 232, 240, 0.02)" : "rgba(56, 189, 248, 0.02)");

  // מילוי מעל קו האופק בלבד
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, yHor - padT);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(xOf(pts[0].min), yHor);
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(xOf(pts[i].min), yOf(pts[i].alt));
  }
  ctx.lineTo(xOf(pts[pts.length - 1].min), yHor);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, padT, 0, yHor);
  grad.addColorStop(0, mainFillTop);
  grad.addColorStop(1, mainFillBot);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // קו העקומה הראשי
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = xOf(pts[i].min), y = yOf(pts[i].alt);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = mainStroke;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // 7. נקודת שיא הגובה (Transit)
  if (state.peakPt && state.peakPt.alt > 0) {
    const px = xOf(state.peakPt.min);
    const py = yOf(state.peakPt.alt);
    ctx.beginPath();
    ctx.arc(px, py, 3.0, 0, Math.PI * 2);
    ctx.fillStyle = "#34d399";
    ctx.fill();
  }

  // 8. סמן השעה הנוכחית בסימולציה
  const curMin = activeMinuteOfDay;
  if (curMin >= state.minStart && curMin <= state.minEnd) {
    const cx = xOf(curMin);
    const curS = sampleAltSeriesAtMin(pts, curMin);
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, padT + plotH);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    if (curS) {
      const cy = yOf(curS.alt);
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = mainStroke;
      ctx.fill();
    }
  }

  // 9. קו מנחה בריחוף עכבר
  if (astroAltHoverMin !== null && astroAltHoverMin >= state.minStart && astroAltHoverMin <= state.minEnd) {
    const hx = xOf(astroAltHoverMin);
    const hS = sampleAltSeriesAtMin(pts, astroAltHoverMin);
    ctx.beginPath();
    ctx.moveTo(hx, padT);
    ctx.lineTo(hx, padT + plotH);
    ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (hS) {
      ctx.beginPath();
      ctx.arc(hx, yOf(hS.alt), 3.4, 0, Math.PI * 2);
      ctx.fillStyle = "#fbbf24";
      ctx.fill();
    }
  }

  ctx.restore();
}

function jumpToChartMinute(targetMin) {
  let m = targetMin;
  let dayDelta = 0;
  while (m < 0) { m += 1440; dayDelta -= 1; }
  while (m >= 1440) { m -= 1440; dayDelta += 1; }

  if (dayDelta !== 0) {
    activeDate.setDate(activeDate.getDate() + dayDelta);
    if (typeof updateDateDisplay === "function") updateDateDisplay();
  }
  activeMinuteOfDay = m;
  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(m);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(m, isRealTimeClock);
  }
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();
}

function bindAstroAltChartEvents() {
  if (astroAltChartEventsBound) return;
  const canvas = document.getElementById("astroAltChartCanvas");
  const tooltip = document.getElementById("astroAltChartTooltip");
  const btnToggle = document.getElementById("btnToggleAltChart");
  if (!canvas) return;
  astroAltChartEventsBound = true;

  if (btnToggle) {
    btnToggle.addEventListener("click", () => {
      astroAltChartCollapsed = !astroAltChartCollapsed;
      const body = document.getElementById("astroAltChartBody");
      const ico = document.getElementById("iconToggleAltChart");
      if (body) body.classList.toggle("hidden", astroAltChartCollapsed);
      if (ico) ico.textContent = astroAltChartCollapsed ? "▴" : "▾";
      if (!astroAltChartCollapsed) requestAnimationFrame(drawAstroAltChart);
    });
  }

  const clientXToMin = (clientX) => {
    const st = astroAltCurrentChartState;
    if (!st || !st.pad) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const frac = Math.max(0, Math.min(1, (x - st.pad.padL) / Math.max(1, st.pad.plotW)));
    return st.minStart + frac * (st.minEnd - st.minStart);
  };

  const updateHoverUi = (clientX) => {
    const st = astroAltCurrentChartState;
    if (!st || !st.pts) return;
    const minVal = clientXToMin(clientX);
    if (minVal === null) return;
    astroAltHoverMin = minVal;
    const sample = sampleAltSeriesAtMin(st.pts, minVal);
    if (tooltip && sample) {
      const normM = ((minVal % 1440) + 1440) % 1440;
      const altStr = `${sample.alt >= 0 ? "+" : ""}${sample.alt.toFixed(1)}°`;
      const altClr = sample.alt >= 0 ? "text-sky-300" : "text-slate-400";
      const sunStr = `${sample.sunAlt >= 0 ? "+" : ""}${sample.sunAlt.toFixed(0)}°`;
      const moonStr = `${sample.moonAlt >= 0 ? "+" : ""}${sample.moonAlt.toFixed(0)}°`;
      const refLine = st.spec.bodyName === "Sun" || st.spec.kind === "earth_sun_moon"
        ? `🌙 ${moonStr}`
        : (st.spec.bodyName === "Moon" ? `☀️ ${sunStr}` : `☀️ ${sunStr} • 🌙 ${moonStr}`);
      tooltip.innerHTML = `<span dir="ltr" class="font-sci-fi text-amber-300 font-bold">${formatTime(normM, false)}</span> • <span dir="ltr" class="font-sci-fi ${altClr} font-bold">${altStr}</span> <span class="text-slate-400">(${refLine})</span>`;
      tooltip.classList.remove("hidden");
    }
    drawAstroAltChart();
  };

  canvas.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    const minVal = clientXToMin(e.clientX);
    if (minVal === null) return;
    astroAltIsScrubbing = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    updateHoverUi(e.clientX);
    jumpToChartMinute(minVal);
  });

  canvas.addEventListener("pointermove", (e) => {
    e.stopPropagation();
    updateHoverUi(e.clientX);
    if (astroAltIsScrubbing) {
      const minVal = clientXToMin(e.clientX);
      if (minVal !== null) jumpToChartMinute(minVal);
    }
  });

  const endScrub = (e) => {
    if (astroAltIsScrubbing) {
      astroAltIsScrubbing = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    }
  };
  canvas.addEventListener("pointerup", endScrub);
  canvas.addEventListener("pointercancel", endScrub);

  canvas.addEventListener("pointerleave", () => {
    if (!astroAltIsScrubbing) {
      astroAltHoverMin = null;
      if (tooltip) tooltip.classList.add("hidden");
      drawAstroAltChart();
    }
  });
}

function updateAstroAltChart(spec) {
  const box = document.getElementById("astroAltChartBox");
  if (!box || !spec || typeof Astronomy === "undefined") return;
  bindAstroAltChartEvents();

  const series = computeAstroAltSeries(spec, activeDate);
  if (!series || !series.pts || !series.pts.length) {
    hideAstroAltChart();
    return;
  }

  box.classList.remove("hidden");

  // איתור נקודת השיא (גובה מקסימלי) להצגה בכותרת הגרף
  let peakPt = series.pts[0];
  for (let i = 1; i < series.pts.length; i++) {
    if (series.pts[i].alt > peakPt.alt) peakPt = series.pts[i];
  }

  const titleEl = document.getElementById("astroAltChartTitle");
  const peakEl = document.getElementById("astroAltChartPeakBadge");
  const legSun = document.getElementById("altLegendSun");
  const legMoon = document.getElementById("altLegendMoon");
  const legTargetText = document.getElementById("altLegendTargetText");
  const legTargetSwatch = document.getElementById("altLegendTargetSwatch");

  const isTargetSun = spec.bodyName === "Sun" || spec.kind === "earth_sun_moon";
  const isTargetMoon = spec.bodyName === "Moon";

  if (titleEl) {
    titleEl.textContent = series.mode === "satellite"
      ? "גובה מסלול הלוויין (±90 דק׳)"
      : (spec.kind === "earth_sun_moon" ? "שמש וירח מעל העיר (24 שעות)" : "גובה מול זמן (24 שעות)");
  }
  if (peakEl) {
    if (peakPt.alt > 0) {
      const peakNormM = ((peakPt.min % 1440) + 1440) % 1440;
      peakEl.textContent = `שיא ${peakPt.alt.toFixed(0)}° ב-${formatTime(peakNormM, false)}`;
      peakEl.className = "text-[10px] text-emerald-300 font-semibold tabular-nums truncate";
    } else {
      peakEl.textContent = series.mode === "satellite" ? "אין מעבר מעל האופק בחלון" : "מתחת לאופק היום";
      peakEl.className = "text-[10px] text-rose-300 font-semibold tabular-nums truncate";
    }
  }
  if (legSun) legSun.classList.toggle("hidden", isTargetSun);
  if (legMoon) legMoon.classList.toggle("hidden", isTargetMoon);
  if (legTargetText) legTargetText.textContent = isTargetSun ? "שמש" : (isTargetMoon ? "ירח" : "עצם נבחר");
  if (legTargetSwatch) {
    legTargetSwatch.className = `w-2.5 h-0.5 inline-block ${isTargetSun ? "bg-amber-400" : (isTargetMoon ? "bg-slate-200" : "bg-sky-400")}`;
  }

  astroAltCurrentChartState = {
    mode: series.mode,
    minStart: series.minStart,
    minEnd: series.minEnd,
    pts: series.pts,
    peakPt,
    spec
  };

  if (!astroAltChartCollapsed) {
    drawAstroAltChart();
  }
}
