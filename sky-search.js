/* =========================================================================
   sky-search.js — תפריט חיפוש וניווט לכל גרמי השמיים במצב אופק + באנר "מתחת לאופק"
   ========================================================================= */

let skySearchActiveCat = "all";
let skySearchInitialized = false;
let belowHorizonBannerState = null; // { entry, nextRiseUtcDate }
let lastBelowHorizonCheckMs = 0;

// התאמת מיקום וגובה/רוחב מקסימלי חכמה לתפריטים הנפתחים כלפי מעלה:
// • אנכית: נצמדים תמיד 8px מעל כפתור הקיפול (#btnToggleBottomHud) ולא נחתכים תחת הסרגל העליון
// • אופקית: כשפס הזום (#horizonZoomRail) גלוי במבט האופק, זזים דינמית ימינה מפס הזום (כולל מסכי טאבלט ומובייל לרוחב)
function fitUpwardPopupPanel(panelEl, triggerEl) {
  if (!panelEl || !triggerEl) return;
  // במובייל לאורך הפאנלים מוצגים כ-Bottom Sheet מלא מעל פס הזום דרך CSS ללא היסט שולחני
  if (window.innerWidth <= 640) {
    panelEl.style.bottom = "";
    panelEl.style.maxHeight = "";
    panelEl.style.marginBottom = "";
    panelEl.style.left = "";
    panelEl.style.right = "";
    panelEl.style.maxWidth = "";
    return;
  }
  const mainEl = document.querySelector("main");
  const mainRect = mainEl ? mainEl.getBoundingClientRect() : { top: 64, bottom: window.innerHeight };
  const triggerRect = triggerEl.getBoundingClientRect();
  const wrapperEl = triggerEl.parentElement || triggerEl;
  const wrapperRect = wrapperEl.getBoundingClientRect();

  // 1. חישוב אנכי: קו הגג המדויק של הסרגל התחתון + כפתור הקיפול
  let anchorTopY = triggerRect.top;

  const horizonBar = document.getElementById("horizonOverlayControls");
  const solarBar = document.getElementById("solarOverlayControls");
  const activeBar = (horizonBar && !horizonBar.classList.contains("hidden"))
    ? horizonBar
    : ((solarBar && !solarBar.classList.contains("hidden")) ? solarBar : null);

  if (activeBar) {
    anchorTopY = Math.min(anchorTopY, activeBar.getBoundingClientRect().top);
  }

  const toggleBtn = document.getElementById("btnToggleBottomHud");
  if (toggleBtn && !toggleBtn.classList.contains("hidden")) {
    const barH = activeBar ? activeBar.offsetHeight : 40;
    const toggleBottomPx = Math.max(58, barH + 24);
    const toggleH = toggleBtn.offsetHeight || 26;
    const targetToggleTopY = mainRect.bottom - (toggleBottomPx + toggleH);
    anchorTopY = Math.min(anchorTopY, targetToggleTopY);
  }

  const desiredBottomY = anchorTopY - 8;
  const bottomOffsetPx = Math.max(Math.ceil(triggerRect.height + 8), Math.ceil(wrapperRect.bottom - desiredBottomY));
  panelEl.style.bottom = `${bottomOffsetPx}px`;
  panelEl.style.marginBottom = "0px";

  const availPx = Math.max(150, Math.floor(desiredBottomY - mainRect.top - 12));
  panelEl.style.maxHeight = `${availPx}px`;

  // 2. חישוב אופקי דינמי: מפנה מקום מימין לפס הזום (#horizonZoomRail) כשהוא גלוי ומונע גלישה ימינה
  const zoomRail = document.getElementById("horizonZoomRail");
  const railVisible = Boolean(zoomRail && !zoomRail.classList.contains("hidden") && zoomRail.offsetWidth > 0);
  const railRight = railVisible ? Math.ceil(zoomRail.getBoundingClientRect().right) : 0;
  const minLeftViewport = railVisible ? (railRight + 10) : 12;
  const maxAvailW = Math.max(220, Math.floor(window.innerWidth - minLeftViewport - 12));
  panelEl.style.maxWidth = `${maxAvailW}px`;

  const panelW = Math.min(panelEl.offsetWidth || 320, maxAvailW);
  const desiredLeftViewport = Math.max(
    minLeftViewport,
    Math.min(wrapperRect.left, window.innerWidth - panelW - 12)
  );
  panelEl.style.left = `${Math.round(desiredLeftViewport - wrapperRect.left)}px`;
  panelEl.style.right = "auto";
}

function refitOpenBottomPopups() {
  const pairs = [
    ["orbitMenuPanel", "btnOrbitMenu"],
    ["skySearchPanel", "btnSkySearch"],
    ["obsToolsPanel", "btnCapObsTools"]
  ];
  pairs.forEach(([pId, bId]) => {
    const p = document.getElementById(pId);
    const b = document.getElementById(bId);
    if (p && b && !p.classList.contains("hidden") && !p.classList.contains("orbit-menu-hidden")) {
      fitUpwardPopupPanel(p, b);
    }
  });
}

function getCardinalDirHebrew(azDeg) {
  const dirs = ["צפון", "צפון-מזרח", "מזרח", "דרום-מזרח", "דרום", "דרום-מערב", "מערב", "צפון-מערב"];
  return dirs[Math.round((((azDeg % 360) + 360) % 360) / 45) % 8];
}

function getSkyEntryWorldDir(entry) {
  if (!entry || typeof lastHorizonBasis === "undefined" || !lastHorizonBasis.valid) return null;
  const obsPos = lastHorizonBasis.observerWorldPos;

  if (entry.mesh) {
    const tPos = new THREE.Vector3();
    entry.mesh.getWorldPosition(tPos);
    const dir = tPos.sub(obsPos).normalize();
    if (typeof unrefractWorldDir === "function") {
      unrefractWorldDir(dir, lastHorizonBasis.worldUp, dir);
    }
    return dir;
  }
  if (entry.localDir && threeZodiacGroup) {
    const dir = entry.localDir.clone().applyQuaternion(threeZodiacGroup.quaternion).normalize();
    if (entry.pickObj && entry.pickObj.isSatellite && typeof unrefractWorldDir === "function") {
      unrefractWorldDir(dir, lastHorizonBasis.worldUp, dir);
    }
    return dir;
  }
  return null;
}

function evaluateSkyEntryAltAz(entry) {
  // לוויינים: חישוב SGP4 חי ומדויק במקום קריאת dir קפוא (פותר הצגת מיקום וגובה זהים ללוויינים מתחת לאופק!)
  if (entry && entry.isSatellite && entry.pickObj) {
    if (typeof ensureSatelliteLiveState === "function") {
      ensureSatelliteLiveState(entry.pickObj);
    }
    const pk = entry.pickObj;
    const trueAltDeg = typeof pk.elDeg === "number" ? pk.elDeg : -90;
    const appAltDeg = typeof pk.appElDeg === "number" ? pk.appElDeg : trueAltDeg;
    const azDeg = typeof pk.azDeg === "number" ? pk.azDeg : 0;
    const dir = (pk.worldDir && pk.worldDir.lengthSq() > 0.5) ? pk.worldDir.clone() : getSkyEntryWorldDir(entry);
    return { dir, trueAltDeg, altDeg: appAltDeg, azDeg };
  }

  const dir = getSkyEntryWorldDir(entry);
  if (!dir || typeof lastHorizonBasis === "undefined" || !lastHorizonBasis.valid) return null;

  const { worldUp, worldNorth, worldEast } = lastHorizonBasis;
  const trueAltDeg = Math.asin(Math.max(-1, Math.min(1, dir.dot(worldUp)))) * RAD_TO_DEG;
  const refrDeg = typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(trueAltDeg) : 0;
  const appAltDeg = trueAltDeg + refrDeg;
  const azDeg = ((Math.atan2(dir.dot(worldEast), dir.dot(worldNorth)) * RAD_TO_DEG) % 360 + 360) % 360;
  return { dir, trueAltDeg, altDeg: appAltDeg, azDeg };
}

function computeNextRiseUtcForEntry(entry) {
  if (typeof Astronomy === "undefined") return { status: "unknown" };
  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const utcNow = new Date((jd - 2440587.5) * 86400000.0);
  const observer = new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0));

  // 0. לוויינים (חיפוש מעבר קרוב באמצעות מנוע SGP4)
  if (entry.isSatellite && entry.satNorad && typeof findNextSatellitePass === "function") {
    const pass = findNextSatellitePass(entry.satNorad);
    if (pass && pass.peakUtcMs) {
      return { status: "rises", date: new Date(pass.peakUtcMs), isSatPeak: true };
    }
    return { status: "unknown" };
  }

  // 1. השמש, הירח וכוכבי הלכת (חיפוש מדויק דרך Astronomy.SearchRiseSet)
  if (entry.astroBody) {
    try {
      const r = Astronomy.SearchRiseSet(entry.astroBody, observer, +1, utcNow, 2.0);
      if (r && r.date) return { status: "rises", date: r.date };
      return { status: "never" };
    } catch (e) {
      return { status: "unknown" };
    }
  }

  // 2. כוכבים, ירחים, גופים קטנים, DSO ורדיאנטים — חישוב אנליטי לפי RA/Dec
  const dir = getSkyEntryWorldDir(entry);
  if (!dir) return { status: "unknown" };

  let raDateH = null, decDateD = null;
  try {
    const tAstro = Astronomy.MakeTime(utcNow);
    const eps = 23.4392911 * DEG_TO_RAD;
    const vx = dir.x, vy = -dir.z, vz = dir.y;
    const vEqj = new Astronomy.Vector(
      vx,
      vy * Math.cos(eps) - vz * Math.sin(eps),
      vy * Math.sin(eps) + vz * Math.cos(eps),
      tAstro
    );
    const vEqd = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(tAstro), vEqj);
    const sp = Astronomy.SphereFromVector(vEqd);
    raDateH = sp.lon / 15.0;
    decDateD = sp.lat;

    const latR = loc.lat * DEG_TO_RAD;
    const decR = decDateD * DEG_TO_RAD;
    const cosH0 = (Math.sin(-0.5667 * DEG_TO_RAD) - Math.sin(latR) * Math.sin(decR))
      / Math.max(1e-6, Math.cos(latR) * Math.cos(decR));

    if (cosH0 > 1.0) return { status: "never" };
    if (cosH0 < -1.0) return { status: "circumpolar" };

    const halfArcH = (Math.acos(cosH0) * RAD_TO_DEG) / 15.0;
    const lstNowH = ((Astronomy.SiderealTime(tAstro) + loc.lon / 15.0) % 24 + 24) % 24;
    const riseLstH = ((raDateH - halfArcH) % 24 + 24) % 24;
    let deltaSidH = ((riseLstH - lstNowH) % 24 + 24) % 24;
    if (deltaSidH < 0.02) deltaSidH += 24.0;
    const deltaSolarMs = deltaSidH * 0.99726957 * 3600000.0;
    return { status: "rises", date: new Date(utcNow.getTime() + deltaSolarMs) };
  } catch (e) {
    return { status: "unknown" };
  }
}

function collectSkySearchCatalog(queryRaw, catFilter) {
  const q = (queryRaw || "").trim().toLowerCase();
  const hasQuery = q.length > 0;
  const results = [];

  const matches = (searchStr) => !hasQuery || searchStr.includes(q);

  // 1. שמש, ירח וכוכבי לכת
  if (catFilter === "all" || catFilter === "planets") {
    const planetEntries = [];
    if (threeSunMesh) {
      planetEntries.push({
        id: "body_sun", cat: "planets", icon: "☀️",
        title: "השמש", sub: "Sun",
        search: "השמש שמש חמה sun",
        kind: "tracked", mesh: threeSunMesh, astroBody: "Sun", order: 1
      });
    }
    if (threeMoonMesh) {
      planetEntries.push({
        id: "body_moon", cat: "planets", icon: "🌙",
        title: "הירח", sub: "Moon",
        search: "הירח ירח לבנה סהר moon",
        kind: "tracked", mesh: threeMoonMesh, astroBody: "Moon", order: 2
      });
    }
    const engMap = {
      mercury: "Mercury", venus: "Venus", mars: "Mars",
      jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune"
    };
    const extraAliases = {
      mercury: "חמה כוכב חמה מרקורי",
      venus: "נוגה ונוס",
      mars: "מאדים מארס",
      jupiter: "צדק יופיטר",
      saturn: "שבתאי סאטורן",
      uranus: "אורנוס אורון",
      neptune: "נפטון רהב"
    };
    threePlanets.forEach((pObj, idx) => {
      if (pObj.data.isEarth) return;
      const eng = engMap[pObj.data.id] || pObj.data.id;
      planetEntries.push({
        id: `body_${pObj.data.id}`, cat: "planets", icon: "🪐",
        title: pObj.data.name, sub: eng,
        search: `${pObj.data.name} ${eng} ${extraAliases[pObj.data.id] || ""}`.toLowerCase(),
        kind: "tracked", mesh: pObj.mesh, astroBody: eng, order: 3 + idx
      });
    });
    planetEntries.forEach(e => { if (matches(e.search)) results.push(e); });
  }

  // 1ב. לוויינים ותחנות חלל (סריקה מלאה של כל הקטלוג הפעיל מ-satellites-engine.js)
  if ((catFilter === "all" || catFilter === "satellites") && typeof satellitesRuntime !== "undefined" && satellitesRuntime.length) {
    const satHits = [];
    for (let idx = 0; idx < satellitesRuntime.length; idx++) {
      const st = satellitesRuntime[idx];
      const sd = st.data;
      if (!hasQuery && catFilter === "all" && !sd.isStation && (!st.visibleInHorizon || st.skyVisibility <= 0.15)) continue;
      if (!hasQuery && catFilter === "satellites" && !sd.isStation && !st.visibleInHorizon && satHits.length >= 90) continue;

      const grpName = (typeof SATELLITE_GROUPS_META !== "undefined" && SATELLITE_GROUPS_META[sd.group]) ? SATELLITE_GROUPS_META[sd.group].label : "";
      const searchStr = `לוויין לוויינים תחנת החלל ${sd.heb} ${sd.shortHeb} ${sd.eng} ${sd.norad} ${sd.group} ${grpName}`.toLowerCase();
      if (matches(searchStr)) {
        const exactNorad = hasQuery && sd.norad === q;
        const prio = exactNorad
          ? 0.5
          : (sd.isStation ? 12 : (st.visibleInHorizon ? (st.pickObj.isSunlit ? 22 : 42) : 115) + Math.min(20, sd.mag || 5));
        satHits.push({ st, sd, searchStr, prio });
        if (hasQuery && satHits.length >= 160 && exactNorad) break;
      }
    }
    satHits.sort((a, b) => a.prio - b.prio);
    const satLimit = catFilter === "satellites" ? 60 : (hasQuery ? 35 : 18);
    for (let k = 0; k < Math.min(satHits.length, satLimit); k++) {
      const { st, sd, searchStr, prio } = satHits[k];
      const altVal = Math.round(st.pickObj.altKm || 550);
      const altLabel = altVal >= 1000 ? `${altVal.toLocaleString()} ק״מ` : `${altVal} ק״מ`;
      results.push({
        id: `sat_${sd.norad}`, cat: "satellites", icon: "🛰️",
        title: sd.heb, sub: `NORAD ${sd.norad} • גובה ${altLabel}`,
        search: searchStr,
        kind: "selected", pickObj: st.pickObj, localDir: st.pickObj.dir,
        isSatellite: true, satNorad: sd.norad,
        order: prio + k * 0.001
      });
    }
  }

  // 2. כוכבי לכת ננסיים, אסטרואידים ושביטים
  if ((catFilter === "all" || catFilter === "minor") && typeof minorBodiesList !== "undefined" && minorBodiesList.length) {
    minorBodiesList.forEach((item, idx) => {
      const b = item.data;
      const icon = b.category === "comet" ? "☄️" : (b.category === "dwarf" ? "🪐" : "🪨");
      const searchStr = `${b.heb} ${b.eng} ${b.id} ${b.typeLabel || ""}`.toLowerCase();
      if (matches(searchStr)) {
        results.push({
          id: `minor_${b.id}`, cat: "minor", icon,
          title: b.heb, sub: b.eng,
          search: searchStr,
          kind: "selected", pickObj: item.pickObj, mesh: item.mesh,
          minorCat: b.category, astroBody: b.useAstroPluto ? "Pluto" : null,
          order: 20 + idx
        });
      }
      if (item.charonObj && (catFilter === "all" || catFilter === "moons")) {
        const chStr = "כארון charon פלוטו pluto ירח".toLowerCase();
        if (matches(chStr)) {
          results.push({
            id: "moon_charon", cat: "moons", icon: "🌑",
            title: "כארון", sub: "Charon • ירח של פלוטו",
            search: chStr,
            kind: "selected", pickObj: item.charonObj.pickObj, mesh: item.charonObj.mesh,
            minorCat: "dwarf", order: 65
          });
        }
      }
    });
  }

  // 3. ירחי כוכבי הלכת (צדק, שבתאי, מאדים, אורנוס, נפטון)
  if ((catFilter === "all" || catFilter === "moons") && typeof saturnMoonsList !== "undefined" && saturnMoonsList.length) {
    saturnMoonsList.forEach((sm, idx) => {
      const m = sm.data;
      const parentHeb = sm.pickObj.parentShortName || "";
      const searchStr = `${m.heb} ${m.eng} ${m.id} ${parentHeb} ${sm.planetId}`.toLowerCase();
      if (!hasQuery && catFilter === "all" && m.mag > 12.5) return; // במצב "הכל" ללא חיפוש — מציג את הירחים הבולטים
      if (matches(searchStr)) {
        results.push({
          id: `moon_${sm.planetId}_${m.id}`, cat: "moons", icon: "🌕",
          title: m.heb, sub: `${m.eng} • ירח של ${parentHeb}`,
          search: searchStr,
          kind: "selected", pickObj: sm.pickObj, mesh: sm.mesh,
          order: 40 + (m.mag || 12) + idx * 0.01
        });
      }
    });
  }

  // 4. כוכבי שבת (קטלוג Hipparcos — בעברית, באנגלית, באייר ו-HIP)
  if ((catFilter === "all" || catFilter === "stars") && typeof realStarCatalogList !== "undefined" && realStarCatalogList.length) {
    let starHits = 0;
    const maxStarScan = hasQuery ? realStarCatalogList.length : Math.min(realStarCatalogList.length, 450);
    const maxStarResults = hasQuery ? 45 : (catFilter === "stars" ? 60 : 28);

    for (let i = 0; i < maxStarScan && starHits < maxStarResults; i++) {
      const s = realStarCatalogList[i];
      const hasProperName = Boolean(s.hebName || (s.engName && !s.engName.startsWith("HIP ") && !s.engName.match(/^\d/)));
      if (!hasQuery && !hasProperName && s.mag > 2.2) continue;

      const searchStr = `${s.hebName || ""} ${s.engName || ""} ${s.desig || ""} hip ${s.hipId || ""} ${s.con || ""}`.toLowerCase();
      if (!matches(searchStr)) continue;

      const title = s.hebName ? s.hebName : (s.engName || `HIP ${s.hipId}`);
      const subParts = [];
      if (s.hebName && s.engName) subParts.push(s.engName);
      if (s.desig && s.desig !== title && s.desig !== s.engName) subParts.push(s.desig);
      subParts.push(`בהירות ${s.mag.toFixed(1)}`);

      results.push({
        id: `star_${s.hipId || i}`, cat: "stars", icon: "⭐",
        title, sub: subParts.join(" • "),
        search: searchStr,
        kind: "selected", pickObj: s, localDir: s.dir,
        order: (s.hebName ? 80 : 120) + s.mag
      });
      starHits++;
    }
  }

  // 5. גרמי שמיים עמוקים (ערפיליות, גלקסיות וצבירים) + מטרות מטאורים
  if ((catFilter === "all" || catFilter === "dso") && typeof dsoObjectsList !== "undefined" && dsoObjectsList.length) {
    let dsoHits = 0;
    const maxDsoResults = hasQuery ? 40 : (catFilter === "dso" ? 45 : 16);

    for (let i = 0; i < dsoObjectsList.length && dsoHits < maxDsoResults; i++) {
      const dso = dsoObjectsList[i];
      const dd = dso.dsoData;
      if (!hasQuery && !dso.isFeatured && !dd.heb) continue;

      const searchStr = `${dd.heb || ""} ${dd.eng || ""} ${dd.id || ""} ${dd.typeLabel || ""} ${dd.con || ""}`.toLowerCase();
      if (!matches(searchStr)) continue;

      const ico = dd.type === "galaxy" ? "🌀" : (dd.type === "globular" || dd.type === "open" ? "✨" : "🌫️");
      results.push({
        id: `dso_${dd.id}_${i}`, cat: "dso", icon: ico,
        title: dd.heb ? `${dd.heb} (${dd.id})` : dd.id,
        sub: `${dd.eng} • ${dd.typeLabel}`,
        search: searchStr,
        kind: "selected", pickObj: dso, localDir: dso.dir,
        isDso: true,
        order: (dso.isFeatured ? 150 : 190) + (dso.mag || 8)
      });
      dsoHits++;
    }
  }

  if ((catFilter === "all" || catFilter === "dso") && typeof meteorRadiantObjects !== "undefined" && meteorRadiantObjects.length) {
    meteorRadiantObjects.forEach((m, idx) => {
      if (!hasQuery && !m.isActiveNow) return;
      const md = m.meteorData;
      const searchStr = `מטאור מטר ${md.heb} ${md.eng} ${md.id}`.toLowerCase();
      if (!matches(searchStr)) return;
      results.push({
        id: `meteor_${md.id}_${idx}`, cat: "dso", icon: "🌠",
        title: `מטר ${md.heb}`,
        sub: `${md.eng}${m.isActiveNow ? " • פעיל כעת!" : ""}`,
        search: searchStr,
        kind: "selected", pickObj: m, localDir: m.dir,
        isMeteor: true,
        order: m.isActiveNow ? 145 : 230
      });
    });
  }

  // אם יש טקסט חיפוש — תעדוף התאמות שמתחילות בטקסט החיפוש
  if (hasQuery) {
    results.sort((a, b) => {
      const aStart = a.title.toLowerCase().startsWith(q) || a.sub.toLowerCase().startsWith(q) ? 0 : 1;
      const bStart = b.title.toLowerCase().startsWith(q) || b.sub.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return a.order - b.order;
    });
  } else {
    results.sort((a, b) => a.order - b.order);
  }

  return results.slice(0, 65);
}

function showBelowHorizonBanner(entry, altAz) {
  const banner = document.getElementById("belowHorizonBanner");
  const msgEl = document.getElementById("belowHorizonBannerText");
  const btnJump = document.getElementById("btnJumpToRise");
  if (!banner || !msgEl) return;

  const dirName = getCardinalDirHebrew(altAz.azDeg);
  const riseInfo = computeNextRiseUtcForEntry(entry);
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);

  let riseSuffix = "";
  let jumpDate = null;
  if (riseInfo.status === "rises" && riseInfo.date) {
    const localMs = riseInfo.date.getTime() + activeTz * 3600000;
    const ld = new Date(localMs);
    const hm = `${String(ld.getUTCHours()).padStart(2, "0")}:${String(ld.getUTCMinutes()).padStart(2, "0")}`;
    riseSuffix = ` • זריחה משוערת: ${hm}`;
    jumpDate = riseInfo.date;
  } else if (riseInfo.status === "never") {
    riseSuffix = " • לא זורח מקו רוחב זה";
  }

  msgEl.textContent = `${entry.icon} ${entry.title} נמצא כרגע מתחת לאופק (גובה ${altAz.altDeg.toFixed(1)}° • כיוון ${dirName} ${Math.round(altAz.azDeg)}°)${riseSuffix}`;

  belowHorizonBannerState = { entry, nextRiseUtcDate: jumpDate, isSatPeak: Boolean(riseInfo.isSatPeak) };
  if (btnJump) {
    btnJump.classList.toggle("hidden", !jumpDate);
  }
  banner.classList.remove("hidden");
}

function hideBelowHorizonBanner() {
  belowHorizonBannerState = null;
  const banner = document.getElementById("belowHorizonBanner");
  if (banner) banner.classList.add("hidden");
}

function updateBelowHorizonBannerLive() {
  if (!belowHorizonBannerState || !isGroundMode) return;
  const nowMs = performance.now();
  if (nowMs - lastBelowHorizonCheckMs < 400) return;
  lastBelowHorizonCheckMs = nowMs;

  const altAz = evaluateSkyEntryAltAz(belowHorizonBannerState.entry);
  if (!altAz) return;

  if (altAz.altDeg >= 0.0) {
    // הגוף עלה מעל האופק (למשל כשהמשתמש הזיז את סרגל הזמן) — מסתיר את הבאנר
    hideBelowHorizonBanner();
  } else {
    const msgEl = document.getElementById("belowHorizonBannerText");
    if (msgEl) {
      const e = belowHorizonBannerState.entry;
      const dirName = getCardinalDirHebrew(altAz.azDeg);
      const activeTz = getLocationTimezone(activeLocationKey, activeDate);
      let riseSuffix = "";
      if (belowHorizonBannerState.nextRiseUtcDate) {
        const ld = new Date(belowHorizonBannerState.nextRiseUtcDate.getTime() + activeTz * 3600000);
        riseSuffix = ` • זריחה משוערת: ${String(ld.getUTCHours()).padStart(2, "0")}:${String(ld.getUTCMinutes()).padStart(2, "0")}`;
      }
      msgEl.textContent = `${e.icon} ${e.title} נמצא כרגע מתחת לאופק (גובה ${altAz.altDeg.toFixed(1)}° • כיוון ${dirName} ${Math.round(altAz.azDeg)}°)${riseSuffix}`;
    }
  }
}

function jumpToBannerObjectRise() {
  if (!belowHorizonBannerState || !belowHorizonBannerState.nextRiseUtcDate) return;
  const targetEntry = belowHorizonBannerState.entry;
  // לוויין קופץ ישירות לשיא המעבר (0 דק׳ הסטה); כוכב/כוכב לכת קופץ 22 דקות אחרי הזריחה (~4°-5°)
  const offsetMin = belowHorizonBannerState.isSatPeak ? 0 : 22;
  const targetUtc = new Date(belowHorizonBannerState.nextRiseUtcDate.getTime() + offsetMin * 60000);

  // חישוב זמן מקומי ע״פ אזור הזמן של העיר הפעילה
  let tz = getLocationTimezone(activeLocationKey, targetUtc);
  let localDt = new Date(targetUtc.getTime() + tz * 3600000);
  // אימות שני במקרה של מעבר שעון קיץ/חורף
  const tzCheck = getLocationTimezone(activeLocationKey, new Date(localDt.getUTCFullYear(), localDt.getUTCMonth(), localDt.getUTCDate()));
  if (tzCheck !== tz) {
    tz = tzCheck;
    localDt = new Date(targetUtc.getTime() + tz * 3600000);
  }

  activeDate = new Date(localDt.getUTCFullYear(), localDt.getUTCMonth(), localDt.getUTCDate());
  activeMinuteOfDay = localDt.getUTCHours() * 60 + localDt.getUTCMinutes() + localDt.getUTCSeconds() / 60;

  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  hideBelowHorizonBanner();
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  // מוודא שהמצלמה ננעלת מיד על הגוף שזרח
  if (isGroundMode) {
    if (targetEntry.kind === "tracked" && targetEntry.mesh) {
      groundTrackedTarget = targetEntry.mesh;
      groundSelectedStar = null;
    } else if (targetEntry.pickObj) {
      groundSelectedStar = targetEntry.pickObj;
      groundTrackedTarget = null;
    }
    groundTargetDir = null;
    isGroundLockActive = true;
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
  }
}

function goToSkyObjectInHorizon(entry) {
  if (!entry || !isGroundMode) return;

  // הדלקה אוטומטית של שכבה אם המשתמש חיפש במפורש עצם שהשכבה שלו כבויה
  if (entry.minorCat && typeof setMinorBodyCategoryVisible === "function") {
    if (typeof setSharedLayerForCurrentMode === "function") {
      const kMap = { dwarf: "minorDwarf", asteroid: "minorAsteroid", comet: "minorComet" };
      setSharedLayerForCurrentMode(kMap[entry.minorCat], true);
    } else {
      setMinorBodyCategoryVisible(entry.minorCat, true);
    }
  }
  if (entry.isDso && typeof setDeepSkyVisible === "function" && !showDeepSkyLayer) {
    setDeepSkyVisible(true);
    const cb = document.getElementById("chkDeepSkyObjects");
    if (cb) cb.checked = true;
  }
  if (entry.isMeteor && typeof setMeteorShowersVisible === "function" && !showMeteorShowersLayer) {
    setMeteorShowersVisible(true);
    const cb = document.getElementById("chkMeteorShowers");
    if (cb) cb.checked = true;
  }

  // סגירת התפריט
  const panel = document.getElementById("skySearchPanel");
  if (panel) panel.classList.add("hidden");

  const altAz = evaluateSkyEntryAltAz(entry);

  // בחירת העצם (כדי שגם פאנל הנתונים האסטרונומיים יעבוד עליו מיד)
  if (entry.kind === "tracked" && entry.mesh) {
    groundTrackedTarget = entry.mesh;
    groundSelectedStar = null;
  } else if (entry.pickObj) {
    groundSelectedStar = entry.pickObj;
    groundTrackedTarget = null;
  }

  if (altAz && altAz.altDeg < -0.5) {
    // מתחת לאופק: לא צוללים מתחת לאדמה — מפנים בעדינות את המצלמה לכיוון האזימוט על האופק ומציגים באנר
    isGroundLockActive = false;
    const { worldUp, worldNorth, worldEast } = lastHorizonBasis;
    const azRad = altAz.azDeg * DEG_TO_RAD;
    const elRad = 6.0 * DEG_TO_RAD;
    const horiz = worldNorth.clone().multiplyScalar(Math.cos(azRad))
      .addScaledVector(worldEast, Math.sin(azRad));
    groundTargetDir = horiz.multiplyScalar(Math.cos(elRad))
      .addScaledVector(worldUp, Math.sin(elRad)).normalize();

    if (groundTargetFov < 25) { isAutoZoomTransition = true; groundTargetFov = (typeof getDefaultHorizonFov === "function") ? getDefaultHorizonFov() : 48; }
    showBelowHorizonBanner(entry, altAz);
  } else {
    // מעל האופק: סיבוב חלק ונעילה ישירה על העצם!
    hideBelowHorizonBanner();
    groundTargetDir = null;
    isGroundLockActive = true;
    // אם מדובר בירח של כוכב לכת, אם כרגע ב-FOV רחב מדי — מבצעים התקרבות נעימה כדי שיופיע
    if (entry.cat === "moons" && groundTargetFov > 2.5) {
      isAutoZoomTransition = true;
      groundTargetFov = 1.8;
    }
  }

  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
}

function renderSkySearchList() {
  const listEl = document.getElementById("skySearchResults");
  const inputEl = document.getElementById("inputSkySearch");
  if (!listEl) return;

  const query = inputEl ? inputEl.value : "";
  const items = collectSkySearchCatalog(query, skySearchActiveCat);

  listEl.innerHTML = "";
  const frag = document.createDocumentFragment();

  // שליפה חיה של כל מספר NORAD (4–6 ספרות) מ-CelesTrak אם אינו טעון עדיין בקבוצות הפעילות!
  const cleanQ = String(query || "").trim();
  const noradQuery = /^\d{4,6}$/.test(cleanQ) ? cleanQ : null;
  const noradLoaded = Boolean(noradQuery && typeof satellitesByNorad !== "undefined" && satellitesByNorad.has(noradQuery) && !satellitesByNorad.get(noradQuery).isFallback);
  if (noradQuery && !noradLoaded && typeof fetchSatelliteByNorad === "function") {
    const fetchBtn = document.createElement("button");
    fetchBtn.type = "button";
    fetchBtn.className = "w-full text-right px-2.5 py-2 bg-cyan-950/55 hover:bg-cyan-900/75 border-b border-cyan-500/35 transition flex items-center justify-between gap-2 cursor-pointer";
    fetchBtn.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-sm shrink-0">🌐</span>
        <div class="min-w-0 flex flex-col">
          <span class="text-xs font-bold text-cyan-200 truncate">שלוף לוויין NORAD #${noradQuery} מ-CelesTrak</span>
          <span class="text-[10px] text-slate-300 truncate">מוריד נתוני מסלול חיים (כולל OneWeb / Iridium / Starlink)</span>
        </div>
      </div>
      <span class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-600/35 border border-cyan-400/50 text-cyan-100 whitespace-nowrap">שלוף</span>
    `;
    fetchBtn.addEventListener("click", async () => {
      fetchBtn.disabled = true;
      fetchBtn.querySelector("span.text-cyan-200").textContent = `⏳ שולף NORAD #${noradQuery}...`;
      const rt = await fetchSatelliteByNorad(noradQuery);
      if (rt) {
        const altVal = Math.round(rt.pickObj.altKm || 550);
        goToSkyObjectInHorizon({
          id: `sat_${rt.data.norad}`, cat: "satellites", icon: "🛰️",
          title: rt.data.heb, sub: `NORAD ${rt.data.norad} • גובה ${altVal.toLocaleString()} ק״מ`,
          kind: "selected", pickObj: rt.pickObj, localDir: rt.pickObj.dir,
          isSatellite: true, satNorad: rt.data.norad
        });
      } else {
        fetchBtn.querySelector("span.text-cyan-200").textContent = `⚠️ NORAD #${noradQuery} לא נמצא ב-CelesTrak`;
        fetchBtn.disabled = false;
      }
    });
    frag.appendChild(fetchBtn);
  }

  if (!items.length) {
    if (frag.childNodes.length) {
      listEl.appendChild(frag);
    } else {
      listEl.innerHTML = `<div class="py-5 text-center text-[11px] text-slate-400">לא נמצאו גרמי שמיים תואמים</div>`;
    }
    return;
  }

  items.forEach((entry, idx) => {
    const altAz = evaluateSkyEntryAltAz(entry);
    const isAbove = !altAz || altAz.altDeg >= -0.5;
    if (entry.isSatellite && entry.pickObj) {
      const liveAltKm = Math.round(entry.pickObj.altKm || 550);
      const litTag = isAbove ? (entry.pickObj.isSunlit ? " • ☀️ מואר" : " • 🌑 בצל") : "";
      entry.sub = `NORAD ${entry.satNorad} • גובה ${liveAltKm.toLocaleString()} ק״מ${litTag}`;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "w-full text-right px-2.5 py-2 hover:bg-sky-950/75 transition flex items-center justify-between gap-2 cursor-pointer";
    if (idx === 0) btn.dataset.firstMatch = "1";

    let badgeHtml = "";
    if (altAz) {
      if (isAbove) {
        badgeHtml = `<span class="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 whitespace-nowrap" title="מעל האופק כרגע">▲ ${Math.round(altAz.altDeg)}°</span>`;
      } else {
        badgeHtml = `<span class="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-500/30 text-rose-300/90 whitespace-nowrap" title="מתחת לאופק כרגע">▼ מתחת לאופק</span>`;
      }
    }

    btn.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-sm shrink-0">${entry.icon}</span>
        <div class="min-w-0 flex flex-col">
          <span class="text-xs font-bold ${isAbove ? "text-slate-100" : "text-slate-400"} truncate">${entry.title}</span>
          <span class="text-[10px] text-slate-400 truncate">${entry.sub}</span>
        </div>
      </div>
      ${badgeHtml}
    `;

    btn.addEventListener("click", () => goToSkyObjectInHorizon(entry));
    frag.appendChild(btn);
  });

  listEl.appendChild(frag);
}

function initSkySearchUI() {
  if (skySearchInitialized) return;
  const wrapper = document.getElementById("skySearchWrapper");
  const btn = document.getElementById("btnSkySearch");
  const panel = document.getElementById("skySearchPanel");
  const input = document.getElementById("inputSkySearch");
  const btnClear = document.getElementById("btnClearSkySearch");
  const catBtns = document.querySelectorAll(".sky-search-cat-btn");

  if (!wrapper || !btn || !panel) return;
  skySearchInitialized = true;

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);
    const obsPanel = document.getElementById("obsToolsPanel");
    if (obsPanel) obsPanel.classList.add("hidden");

    const opening = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !opening);
    if (opening) {
      fitUpwardPopupPanel(panel, btn);
      renderSkySearchList();
      if (input) setTimeout(() => input.focus(), 30);
    }
  });

  document.addEventListener("click", (e) => {
    if (!wrapper.contains(e.target)) {
      panel.classList.add("hidden");
    }
  });

  if (input) {
    input.addEventListener("input", () => {
      if (btnClear) btnClear.classList.toggle("hidden", !input.value.trim());
      renderSkySearchList();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const firstBtn = document.querySelector('#skySearchResults button[data-first-match="1"]');
        if (firstBtn) firstBtn.click();
      } else if (e.key === "Escape") {
        panel.classList.add("hidden");
      }
    });
  }

  if (btnClear && input) {
    btnClear.addEventListener("click", () => {
      input.value = "";
      btnClear.classList.add("hidden");
      renderSkySearchList();
      input.focus();
    });
  }

  catBtns.forEach(cb => {
    cb.addEventListener("click", () => {
      skySearchActiveCat = cb.dataset.cat || "all";
      catBtns.forEach(b => {
        const active = b === cb;
        b.classList.toggle("bg-sky-600", active);
        b.classList.toggle("text-white", active);
        b.classList.toggle("border-sky-400", active);
        b.classList.toggle("bg-slate-900/90", !active);
        b.classList.toggle("text-slate-300", !active);
        b.classList.toggle("border-slate-700", !active);
      });
      renderSkySearchList();
    });
  });

  document.getElementById("btnCloseBelowHorizon")?.addEventListener("click", hideBelowHorizonBanner);
  document.getElementById("btnJumpToRise")?.addEventListener("click", jumpToBannerObjectRise);

  window.addEventListener("resize", () => {
    if (!panel.classList.contains("hidden")) fitUpwardPopupPanel(panel, btn);
    const orbitPanel = document.getElementById("orbitMenuPanel");
    const orbitBtn = document.getElementById("btnOrbitMenu");
    if (orbitPanel && orbitBtn && !orbitPanel.classList.contains("hidden") && !orbitPanel.classList.contains("orbit-menu-hidden")) {
      fitUpwardPopupPanel(orbitPanel, orbitBtn);
    }
  });
}
