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
  if (panel) panel.classList.toggle("hidden", !isAstroInfoPanelOpen);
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
    titleEl.textContent = "פרטי גרם שמיים";
    subEl.textContent = isGroundMode ? "בחר כוכב או כוכב לכת בשמיים" : "לחץ על גרם שמיים במערכת השמש";
    bodyEl.innerHTML = isGroundMode
      ? `<div class="text-slate-400 py-6 text-center">לחץ על כוכב, כוכב לכת, השמש או הירח במבט האופק כדי להציג נתונים אסטרונומיים מלאים בזמן אמת.</div>`
      : `<div class="text-slate-400 py-6 text-center">לחץ על השמש, כדור הארץ, הירח, כוכב לכת, ירח או שביט במערכת השמש כדי להציג נתונים אסטרונומיים מלאים בזמן אמת.</div>`;
    return;
  }

  if (typeof Astronomy === "undefined") {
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
    } else if (s.isSatellite && s.satData) {
      subtitle = `${s.satData.eng} (NORAD #${s.satData.norad})`;
      typeLabel = "לוויין מלאכותי במסלול נמוך (LEO)";
      magVal = s.mag;
      extraRows.push(["גובה מעל פני הקרקע", `${Math.round(s.altKm).toLocaleString()} ק״מ`, false]);
      extraRows.push(["מרחק אלכסוני מהצופה", `${Math.round(s.rangeKm).toLocaleString()} ק״מ`, false]);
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
    azDeg = hor.azimuth;
    altDeg = hor.altitude;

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
}




