/* =========================================================================
   app-ui.js — טבלת זמני היום, מעבר תצוגות, שעון 60fps, חיפוש ערים ואירועי ממשק
   ========================================================================= */

/* =========================================================================
   6. HALACHIC TABLE & DRAWER SYNC
   ========================================================================= */
let lastZmanimTableKey = "";

function updateHalachicTable() {
  const zmanim = getHalachicTimes();
  const elevLabelEl = document.getElementById("labelElevationToggle");
  if (elevLabelEl) elevLabelEl.textContent = `גובה (${zmanim.elevationMeters} מ')`;

  const tableKey = `${activeLocationKey}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${useElevationForSunriseSunset}_${zmanim.elevationMeters}`;

  if (tableKey !== lastZmanimTableKey) {
    lastZmanimTableKey = tableKey;
    const tbody = document.getElementById("tableZmanimBody");
    tbody.innerHTML = "";

  const eT = zmanim.elevTimes;
  const rows = [
    { name: "עלות השחר (מעלות)", method: "16.1° מתחת לאופק (עיתים לבינה)", time: zmanim.alot16, hl: false },
    { name: "עלות השחר (דקות)", method: "72 דקות שוות לפני הנץ", time: zmanim.alot72min, elevTime: eT?.alot72min, hl: false },
    { name: "זמן משיכיר", method: "11.5° (ציצית ותפילין בברכה)", time: zmanim.misheyakir11_5, hl: true },
    { name: "הנץ החמה", method: (useElevationForSunriseSunset && zmanim.elevationMeters > 0) ? `גובה אסטרונומי (${zmanim.elevationMeters} מ')` : "מישורי / גיאומטרי (0.833°-)", time: zmanim.displaySunrise, hl: true },
    { name: "סוף זמן ק\"ש (מג\"א)", method: "3 שעות זמניות (מעלות השחר)", time: zmanim.shemaMga, elevTime: eT?.shemaMga, hl: false },
    { name: "סוף זמן ק\"ש (גר\"א)", method: "3 שעות זמניות (מהנץ החמה)", time: zmanim.shemaGra, elevTime: eT?.shemaGra, hl: true },
    { name: "סוף זמן תפילה (גר\"א)", method: "4 שעות זמניות (מהנץ החמה)", time: zmanim.tefillahGra, elevTime: eT?.tefillahGra, hl: false },
    { name: "חצות היום והלילה", method: "שיא גובה השמש (דרום בדיוק)", time: zmanim.chatzot, hl: true },
    { name: "מנחה גדולה", method: "חצי שעה זמנית אחר חצות", time: zmanim.minchaGedola, elevTime: eT?.minchaGedola, hl: false },
    { name: "מנחה קטנה", method: "9.5 שעות זמניות מהנץ", time: zmanim.minchaKetana, elevTime: eT?.minchaKetana, hl: false },
    { name: "פלג המנחה", method: "10.75 שעות זמניות מהנץ", time: zmanim.plagHaMincha, elevTime: eT?.plagHaMincha, hl: false },
    { name: "שקיעת החמה", method: (useElevationForSunriseSunset && zmanim.elevationMeters > 0) ? `גובה אסטרונומי (${zmanim.elevationMeters} מ')` : "מישורית / 0.833° מתחת לאופק", time: zmanim.displaySunset, hl: true },
    { name: "בין השמשות", method: "משקיעה עד 8.5° מתחת לאופק", time: zmanim.sunset, isRange: true, end: zmanim.tzait8_5 },
    { name: "צאת הכוכבים (גאונים)", method: "8.5° (עיתים לבינה / 3 כוכבים)", time: zmanim.tzait8_5, hl: true },
    { name: "צאת הכוכבים (ר\"ת)", method: "72 דקות רגילות אחר שקיעה", time: zmanim.tzaitRT, elevTime: eT?.tzaitRT, hl: false }
  ];

  rows.forEach(r => {
    const targetMin = r.isRange
      ? (r.time !== null && r.end !== null ? (r.time + r.end) / 2 : null)
      : r.time;
    const isClickable = targetMin !== null && !isNaN(targetMin);

    const tr = document.createElement("tr");
    const baseClass = r.hl
      ? "bg-sky-950/30 hover:bg-sky-900/50 text-slate-100"
      : "hover:bg-slate-800/70 text-slate-300";
    tr.className = `${baseClass} ${isClickable ? "cursor-pointer transition" : ""}`;

    if (isClickable) {
      tr.title = "לחץ לקפיצה לשעה זו";
      tr.addEventListener("click", () => {
        const normalizedMin = ((targetMin % 1440) + 1440) % 1440;
        activeMinuteOfDay = normalizedMin;
        sliderTime.value = Math.floor(normalizedMin);
        textClock.textContent = formatTime(normalizedMin, isRealTimeClock);

        toggleDrawer(false);
        refreshActiveView();
        updateHalachicTable();
      });
    }

    const tdName = document.createElement("td");
    tdName.className = "p-2 font-semibold";
    tdName.textContent = r.name;

    const tdMethod = document.createElement("td");
    tdMethod.className = "p-2 text-slate-400 text-[10px]";
    tdMethod.textContent = r.method;

    const tdTime = document.createElement("td");
    tdTime.className = "p-2 text-left font-sci-fi font-bold text-amber-300";
    if (r.isRange) {
      tdTime.textContent = `${formatTime(r.time)} - ${formatTime(r.end)}`;
    } else if (r.elevTime !== null && r.elevTime !== undefined) {
      tdTime.innerHTML = `<span class="text-cyan-300 text-[10px] font-normal ml-1.5" title="חישוב אסטרונומי לפי גובה">(${formatTime(r.elevTime)})</span><span>${formatTime(r.time)}</span>`;
    } else {
      tdTime.textContent = formatTime(r.time);
    }

    tr.appendChild(tdName);
    tr.appendChild(tdMethod);
    tr.appendChild(tdTime);
    tbody.appendChild(tr);
  });
  }

  d3.select("#statDeclination").text(`${zmanim.dec >= 0 ? '+' : ''}${zmanim.dec.toFixed(1)}°`);
  d3.select("#statEoT").text(`${zmanim.eot >= 0 ? '+' : ''}${zmanim.eot.toFixed(1)} דק'`);
  const dH = Math.floor(zmanim.dayGra / 60);
  const dM = Math.floor(zmanim.dayGra % 60);
  d3.select("#statDayLength").text(`${dH}:${String(dM).padStart(2, '0')} ש'`);
  d3.select("#statMaxAlt").text(`${zmanim.maxAlt.toFixed(1)}°`);
  d3.select("#statShaaGra").text(`${zmanim.shaaGra.toFixed(1)} דק'`);
  d3.select("#statShaaMga").text(`${zmanim.shaaMga.toFixed(1)} דק'`);
  d3.select("#statMoonPhase").text(`${Math.round(zmanim.moonFraction * 100)}% (${zmanim.moonPhaseLabel})`);
  d3.select("#statMoonAge").text(`${zmanim.moonAge.toFixed(1)} ימים`);

  const locName = LOCATIONS[activeLocationKey].name;
  updateHeaderCityBadge();
  d3.select("#badgeCurrentCityTable").text(locName);

  let badgeLabel = "לילה";
  let badgeClass = "bg-indigo-950 text-indigo-300 border-indigo-700";
  if (activeMinuteOfDay >= zmanim.alot16 && activeMinuteOfDay < zmanim.misheyakir11_5) {
    badgeLabel = "עלות השחר (16.1°-)";
    badgeClass = "bg-amber-950 text-amber-300 border-amber-600";
  } else if (activeMinuteOfDay >= zmanim.misheyakir11_5 && activeMinuteOfDay < zmanim.sunrise) {
    badgeLabel = "משיכיר (ציצית ותפילין)";
    badgeClass = "bg-cyan-950 text-cyan-300 border-cyan-600";
  } else if (activeMinuteOfDay >= zmanim.sunrise && activeMinuteOfDay < zmanim.sunset) {
    badgeLabel = "יום (מעל האופק)";
    badgeClass = "bg-emerald-950 text-emerald-300 border-emerald-600";
  } else if (activeMinuteOfDay >= zmanim.sunset && activeMinuteOfDay < zmanim.tzait8_5) {
    badgeLabel = "בין השמשות";
    badgeClass = "bg-rose-950 text-rose-300 border-rose-600";
  }

  const badge = document.getElementById("badgeCurrentState");
  badge.textContent = badgeLabel;
  badge.className = `inline-block min-w-[165px] text-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badgeClass}`;

  const isAfterSunset = Boolean(zmanim.sunset !== null && activeMinuteOfDay >= zmanim.sunset);
  if (typeof updateHebrewDateUI === "function") updateHebrewDateUI(isAfterSunset);
}

/* =========================================================================
   7. VIEW NAVIGATION & EVENT LISTENERS
   ========================================================================= */
function updateHeaderCityBadge() {
  const loc = LOCATIONS[activeLocationKey];
  const el = document.getElementById("headerCityName");
  if (!el || !loc) return;
  const latStr = typeof loc.lat === "number" ? loc.lat.toFixed(2) : "0.00";
  const lonStr = typeof loc.lon === "number" ? loc.lon.toFixed(2) : "0.00";
  el.innerHTML = `<span>📍 ${loc.name}</span><span dir="ltr" class="text-slate-400 font-sci-fi text-[10px]">(${latStr}°, ${lonStr}°)</span>`;
}

function switchView(viewName) {
  activeView = viewName;

  const views = {
    solar: document.getElementById("containerSolar"),
    globe: document.getElementById("containerGlobe"),
    horizon: document.getElementById("containerHorizon"),
    azimuth: document.getElementById("containerAzimuth")
  };

  const buttons = {
    solar: document.getElementById("btnViewSolar"),
    globe: document.getElementById("btnViewGlobe"),
    horizon: document.getElementById("btnViewHorizon"),
    azimuth: document.getElementById("btnViewAzimuth")
  };

  const solarControls = document.getElementById("solarOverlayControls");
  const horizonControls = document.getElementById("horizonOverlayControls");

  Object.keys(views).forEach(k => {
    buttons[k].classList.toggle("active-nav-btn", k === viewName);
    // גם 'solar' וגם 'horizon' מציגים את הקנבס התלת-ממדי של containerSolar
    if (k === "solar") {
      views[k].classList.toggle("hidden", viewName !== "solar" && viewName !== "horizon");
    } else if (k === "horizon") {
      views[k].classList.add("hidden");
    } else {
      views[k].classList.toggle("hidden", k !== viewName);
    }
  });

  const orbitMenuWrapperEl = document.getElementById("orbitMenuWrapper");
  const solarBtnRow = document.getElementById("solarBtnRow");
  const horizonBtnRow = document.getElementById("horizonBtnRow");
  const toggleHudBtn = document.getElementById("btnToggleBottomHud");
  document.getElementById("orbitMenuPanel")?.classList.add("hidden");
  document.getElementById("skySearchPanel")?.classList.add("hidden");
  document.getElementById("obsToolsPanel")?.classList.add("hidden");

  if (viewName === "solar") {
    exitGroundHorizonMode();
    if (orbitMenuWrapperEl && solarBtnRow) {
      solarBtnRow.appendChild(orbitMenuWrapperEl);
    }
    solarControls.classList.remove("hidden");
    if (horizonControls) horizonControls.classList.add("hidden");
    if (toggleHudBtn) toggleHudBtn.classList.remove("hidden");
    initSolarSystem3D();
    if (typeof applySharedLayerPrefsForMode === "function") applySharedLayerPrefsForMode("space");
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
  } else if (viewName === "horizon") {
    if (orbitMenuWrapperEl && horizonBtnRow) {
      horizonBtnRow.appendChild(orbitMenuWrapperEl);
    }
    solarControls.classList.add("hidden");
    if (horizonControls) horizonControls.classList.remove("hidden");
    if (toggleHudBtn) toggleHudBtn.classList.remove("hidden");
    enterGroundHorizonMode();
    if (typeof applySharedLayerPrefsForMode === "function") applySharedLayerPrefsForMode("horizon");
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
  } else {
    exitGroundHorizonMode();
    if (typeof toggleAstroInfoPanel === "function") toggleAstroInfoPanel(false);
    solarControls.classList.add("hidden");
    if (horizonControls) horizonControls.classList.add("hidden");
    if (toggleHudBtn) toggleHudBtn.classList.add("hidden");
  }

  if (typeof updateBottomHudTogglePosition === "function") {
    requestAnimationFrame(updateBottomHudTogglePosition);
  }

  if (viewName === "azimuth") initAzimuthViewD3();
}

document.getElementById("btnViewSolar").addEventListener("click", () => {
  switchView("solar");
  resetCameraToOverview();
});
document.getElementById("btnViewGlobe").addEventListener("click", () => {
  switchView("solar");
  if (threeEarthMesh) {
    focusOnObject(threeEarthMesh);
  }
  document.getElementById("btnViewSolar").classList.remove("active-nav-btn");
  document.getElementById("btnViewGlobe").classList.add("active-nav-btn");
});
document.getElementById("btnViewHorizon").addEventListener("click", () => switchView("horizon"));
document.getElementById("btnViewAzimuth").addEventListener("click", () => switchView("azimuth"));

const btnToggleDrawer = document.getElementById("btnToggleDrawer");
const btnCloseDrawer = document.getElementById("btnCloseDrawer");
const infoDrawer = document.getElementById("infoDrawer");
const btnDrawerLabel = document.getElementById("btnDrawerLabel");
let isDrawerOpen = false;

function toggleDrawer(force) {
  isDrawerOpen = typeof force === "boolean" ? force : !isDrawerOpen;
  if (isDrawerOpen) {
    infoDrawer.classList.remove("drawer-hidden");
    const scrollArea = infoDrawer.querySelector(".overflow-y-auto");
    if (scrollArea) scrollArea.scrollTop = 0;
    btnDrawerLabel.textContent = "סגור לוח";
  } else {
    infoDrawer.classList.add("drawer-hidden");
    btnDrawerLabel.textContent = "לוחות בקרה, זמנים והלכה";
  }
}

btnToggleDrawer.addEventListener("click", () => toggleDrawer());
btnCloseDrawer.addEventListener("click", () => toggleDrawer(false));

const sliderTime = document.getElementById("sliderTime");
const timeRulerTicks = document.getElementById("timeRulerTicks");
if (timeRulerTicks) {
  for (let h = 0; h <= 24; h++) {
    const isMajor = h % 3 === 0;
    const tick = document.createElement("div");
    tick.className = "flex flex-col items-center w-0";
    tick.innerHTML = `
      <span class="${isMajor ? "h-2 w-px bg-slate-400" : "h-1 w-px bg-slate-600"}"></span>
      ${isMajor ? `<span class="text-[9px] text-slate-400 font-sci-fi leading-none mt-0.5">${String(h).padStart(2, "0")}</span>` : ""}
    `;
    timeRulerTicks.appendChild(tick);
  }
}
const textClock = document.getElementById("textClock");
const textDateDisplay = document.getElementById("textDateDisplay");
const chkAutoDayProgression = document.getElementById("chkAutoDayProgression");
const btnPlayTime = document.getElementById("btnPlayTime");
const btnTimeRewind = document.getElementById("btnTimeRewind");
const btnTimeForward = document.getElementById("btnTimeForward");
const badgeTimeSpeed = document.getElementById("badgeTimeSpeed");

// מדרגות מהירות סימטריות בסגנון סטלריום (דקות סימולציה לשנייה אמיתית):
// 0 = מושהה | ±1 = זמן אמת (×1) | ±2 = 1 דק׳/שנ׳ | ±3 = 15 דק׳/שנ׳ | ±4 = 2 ש׳/שנ׳ | ±5 = 12 ש׳/שנ׳ | ±6 = 3 ימים/שנ׳ | ±7 = 15 ימים/שנ׳
const TIME_SPEED_STEPS = [
  { minPerSec: 0,      label: "מושהה",      realTime: true  },
  { minPerSec: 1 / 60, label: "×1",          realTime: true  },
  { minPerSec: 1,      label: "1 דק׳/שנ׳",   realTime: false },
  { minPerSec: 15,     label: "15 דק׳/שנ׳",  realTime: false },
  { minPerSec: 120,    label: "2 ש׳/שנ׳",    realTime: false },
  { minPerSec: 720,    label: "12 ש׳/שנ׳",   realTime: false },
  { minPerSec: 4320,   label: "3 ימים/שנ׳",  realTime: false },
  { minPerSec: 21600,  label: "15 ימים/שנ׳", realTime: false }
];
const MAX_TIME_SPEED_LEVEL = TIME_SPEED_STEPS.length - 1;
let timeSpeedLevel = 1; // -7..+7 (ברירת מחדל: +1 זמן אמת קדימה)

chkAutoDayProgression.addEventListener("change", (e) => {
  autoDayProgression = e.target.checked;
});

function syncTimeTransportUI() {
  const absLvl = Math.abs(timeSpeedLevel);
  const cfg = TIME_SPEED_STEPS[absLvl] || TIME_SPEED_STEPS[1];

  if (btnPlayTime) {
    if (timeSpeedLevel === 0) {
      btnPlayTime.textContent = "▶";
      btnPlayTime.title = "הפעל זמן רגיל ×1 (קיצור: K)";
      btnPlayTime.className = "w-8 h-6 rounded-md bg-sky-600 hover:bg-sky-500 text-white border border-sky-400/60 text-xs font-bold flex items-center justify-center transition shadow cursor-pointer";
    } else if (timeSpeedLevel === 1) {
      btnPlayTime.textContent = "⏸";
      btnPlayTime.title = "השהה זמן (קיצור: K)";
      btnPlayTime.className = "w-8 h-6 rounded-md bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/60 text-xs font-bold flex items-center justify-center transition shadow cursor-pointer";
    } else {
      btnPlayTime.textContent = "▶";
      btnPlayTime.title = "חזור לקצב זמן רגיל ×1 (קיצור: K)";
      btnPlayTime.className = "w-8 h-6 rounded-md bg-amber-600 hover:bg-amber-500 text-white border border-amber-400/70 text-xs font-bold flex items-center justify-center transition shadow cursor-pointer";
    }
  }

  if (btnTimeForward) {
    const fwdFast = timeSpeedLevel > 1;
    btnTimeForward.classList.toggle("bg-amber-950/80", fwdFast);
    btnTimeForward.classList.toggle("text-amber-300", fwdFast);
    btnTimeForward.classList.toggle("border-amber-400/70", fwdFast);
    btnTimeForward.classList.toggle("bg-slate-900", !fwdFast);
    btnTimeForward.classList.toggle("text-sky-300", !fwdFast);
    btnTimeForward.classList.toggle("border-slate-700/90", !fwdFast);
  }

  if (btnTimeRewind) {
    const revOn = timeSpeedLevel < 0;
    btnTimeRewind.classList.toggle("bg-cyan-950/80", revOn);
    btnTimeRewind.classList.toggle("text-cyan-300", revOn);
    btnTimeRewind.classList.toggle("border-cyan-400/70", revOn);
    btnTimeRewind.classList.toggle("bg-slate-900", !revOn);
    btnTimeRewind.classList.toggle("text-sky-300", !revOn);
    btnTimeRewind.classList.toggle("border-slate-700/90", !revOn);
  }

  if (badgeTimeSpeed) {
    if (timeSpeedLevel === 0) {
      badgeTimeSpeed.textContent = "מושהה";
      badgeTimeSpeed.className = "inline-block min-w-[78px] text-center px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-700/80 text-[10px] font-semibold tabular-nums whitespace-nowrap";
    } else if (timeSpeedLevel === 1) {
      badgeTimeSpeed.textContent = "×1";
      badgeTimeSpeed.className = "inline-block min-w-[78px] text-center px-1.5 py-0.5 rounded bg-slate-900 text-sky-300 border border-slate-700/80 text-[10px] font-semibold tabular-nums whitespace-nowrap";
    } else if (timeSpeedLevel > 1) {
      badgeTimeSpeed.textContent = `⏩ ${cfg.label}`;
      badgeTimeSpeed.className = "inline-block min-w-[78px] text-center px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-500/45 text-[10px] font-semibold tabular-nums whitespace-nowrap";
    } else {
      badgeTimeSpeed.textContent = `⏪ ${cfg.label}`;
      badgeTimeSpeed.className = "inline-block min-w-[78px] text-center px-1.5 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-500/45 text-[10px] font-semibold tabular-nums whitespace-nowrap";
    }
  }
}

function setTimeSpeedLevel(newLevel) {
  const clamped = Math.max(-MAX_TIME_SPEED_LEVEL, Math.min(MAX_TIME_SPEED_LEVEL, Math.round(newLevel)));
  timeSpeedLevel = clamped;
  const absLvl = Math.abs(timeSpeedLevel);
  const cfg = TIME_SPEED_STEPS[absLvl];
  isRealTimeClock = Boolean(cfg.realTime);
  simSpeedMultiplier = timeSpeedLevel;

  if (timeSpeedLevel === 0) {
    isPlaying = false;
    stopPlayTimer();
  } else {
    isPlaying = true;
    startPlayTimer();
  }
  syncTimeTransportUI();
  if (textClock) textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
}

// פעולות סטלריום: J (אחורה / האטה), K (חזרה לרגיל ×1 או השהיה), L (קדימה / האצה)
function stepTimeForward() {
  if (timeSpeedLevel === 0) setTimeSpeedLevel(1);
  else if (timeSpeedLevel === -1) setTimeSpeedLevel(1);
  else if (timeSpeedLevel < -1) setTimeSpeedLevel(timeSpeedLevel + 1);
  else setTimeSpeedLevel(Math.min(MAX_TIME_SPEED_LEVEL, timeSpeedLevel + 1));
}

function stepTimeRewind() {
  if (timeSpeedLevel === 0) setTimeSpeedLevel(-1);
  else if (timeSpeedLevel === 1) setTimeSpeedLevel(-1);
  else if (timeSpeedLevel > 1) setTimeSpeedLevel(timeSpeedLevel - 1);
  else setTimeSpeedLevel(Math.max(-MAX_TIME_SPEED_LEVEL, timeSpeedLevel - 1));
}

function togglePlayOrNormalRate() {
  if (timeSpeedLevel === 1) setTimeSpeedLevel(0);      // כבר בזמן אמת ×1 -> השהה
  else setTimeSpeedLevel(1);                           // מושהה או מואץ/אחורה -> חזור לזמן אמת ×1
}

function updateDateDisplay() {
  const y = activeDate.getFullYear();
  const m = String(activeDate.getMonth() + 1).padStart(2, '0');
  const d = String(activeDate.getDate()).padStart(2, '0');
  textDateDisplay.textContent = `${d}/${m}/${y}`;
  if (inputDate && y >= 1 && y <= 9999) {
    inputDate.value = `${String(y).padStart(4, '0')}-${m}-${d}`;
  }
  const dayEl = document.getElementById("textDayOfWeek");
  if (dayEl) {
    const dowNames = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "יום שישי", "שבת"];
    dayEl.textContent = dowNames[activeDate.getDay()];
  }
}

sliderTime.addEventListener("input", (e) => {
  activeMinuteOfDay = parseFloat(e.target.value);
  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  refreshActiveView();
  updateHalachicTable();
});

function stopPlayTimer() {
  if (playTimer) {
    cancelAnimationFrame(playTimer);
    playTimer = null;
  }
}

function startPlayTimer() {
  stopPlayTimer();
  let lastTick = performance.now();
  let lastUiSec = -1;
  let lastAzimuthMs = 0;

  function tick(now) {
    if (!isPlaying || timeSpeedLevel === 0) return;
    const dtSec = Math.min(0.1, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;

    const absLvl = Math.abs(timeSpeedLevel);
    const dirSign = timeSpeedLevel < 0 ? -1 : 1;
    const step = dirSign * TIME_SPEED_STEPS[absLvl].minPerSec * dtSec;

    const nextMinute = activeMinuteOfDay + step;
    if (nextMinute >= 1440 || nextMinute < 0) {
      const dayDelta = Math.floor(nextMinute / 1440);
      if (autoDayProgression && dayDelta !== 0) {
        activeDate.setDate(activeDate.getDate() + dayDelta);
        updateDateDisplay();
      }
      activeMinuteOfDay = ((nextMinute % 1440) + 1440) % 1440;
    } else {
      activeMinuteOfDay = nextMinute;
    }

    if (activeView === "azimuth" && (now - lastAzimuthMs) >= 60) {
      lastAzimuthMs = now;
      initAzimuthViewD3();
    }

    const curSec = Math.floor(activeMinuteOfDay * 60);
    if (!isRealTimeClock || curSec !== lastUiSec) {
      lastUiSec = curSec;
      sliderTime.value = Math.floor(activeMinuteOfDay);
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
      updateHalachicTable();
    }

    playTimer = requestAnimationFrame(tick);
  }

  playTimer = requestAnimationFrame(tick);
}

btnPlayTime?.addEventListener("click", togglePlayOrNormalRate);
btnTimeForward?.addEventListener("click", stepTimeForward);
btnTimeRewind?.addEventListener("click", stepTimeRewind);

// קיצורי מקלדת אוניברסליים בסגנון סטלריום: J (אחורה), K (רגיל ×1 / השהה), L (קדימה)
document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const gModal = document.getElementById("guideModal");
  const hModal = document.getElementById("infoHelpModal");
  if ((gModal && !gModal.classList.contains("hidden")) || (hModal && !hModal.classList.contains("hidden"))) return;

  const k = e.key.toLowerCase();
  if (k === "j" || e.code === "KeyJ") { e.preventDefault(); stepTimeRewind(); }
  else if (k === "k" || e.code === "KeyK") { e.preventDefault(); togglePlayOrNormalRate(); }
  else if (k === "l" || e.code === "KeyL") { e.preventDefault(); stepTimeForward(); }
});

const inputDate = document.getElementById("inputDate");
const today = new Date();
inputDate.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
updateDateDisplay();

inputDate.addEventListener("change", (e) => {
  const parts = e.target.value.split("-");
  if (parts.length === 3) {
    activeDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    updateDateDisplay();
    refreshActiveView();
    updateHalachicTable();
  }
});

document.getElementById("selectLocation").addEventListener("change", (e) => {
  if (typeof changeActiveLocation === "function") {
    changeActiveLocation(e.target.value);
  } else {
    activeLocationKey = e.target.value;
  }

  sliderTime.value = Math.floor(activeMinuteOfDay);
  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  updateDateDisplay();

  if (typeof refreshSelectedCityVisuals === "function") {
    refreshSelectedCityVisuals();
  }
  updateHeaderCityBadge();
  refreshActiveView();
  updateHalachicTable();
});

document.querySelectorAll(".season-pill").forEach(pill => {
  pill.addEventListener("click", () => {
    const m = parseInt(pill.dataset.m) - 1;
    const d = parseInt(pill.dataset.d);

    let targetYear = activeDate.getFullYear();
    if (window.hebcal && window.hebcal.HDate) {
      const hYear = new window.hebcal.HDate(activeDate).getFullYear();
      // תקופות תשרי (9) וטבת (12) שייכות לתחילת השנה העברית, וניסן (3) ותמוז (6) לשנה הלועזית שאחריה
      targetYear = (m >= 8) ? (hYear - 3761) : (hYear - 3760);
    }

    activeDate = new Date(targetYear, m, d);
    updateDateDisplay();
    toggleDrawer(false);
    refreshActiveView();
    updateHalachicTable();
  });
});

document.querySelectorAll(".eclipse-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const y = parseInt(btn.dataset.y);
    const m = parseInt(btn.dataset.m) - 1;
    const d = parseInt(btn.dataset.d);
    const utcMin = parseInt(btn.dataset.utc);
    const cityId = btn.dataset.city;

    // 1. מעבר אוטומטי לעיר הצפייה של הליקוי
    if (cityId && typeof selectCityAndDive === "function") {
      selectCityAndDive(cityId, false);
    }

    // 2. המרת שעת השיא מ-UTC לשעה המקומית של העיר שנבחרה
    activeDate = new Date(y, m, d);
    const tz = getLocationTimezone(activeLocationKey, activeDate);
    let localMin = utcMin + (tz * 60);

    while (localMin < 0) {
      localMin += 1440;
      activeDate.setDate(activeDate.getDate() - 1);
    }
    while (localMin >= 1440) {
      localMin -= 1440;
      activeDate.setDate(activeDate.getDate() + 1);
    }

    activeMinuteOfDay = localMin;
    sliderTime.value = Math.floor(localMin);
    textClock.textContent = formatTime(localMin, isRealTimeClock);
    updateDateDisplay();

    if (threeEarthMesh) {
      focusOnObject(threeEarthMesh);
    }

    toggleDrawer(false);
    refreshActiveView();
    updateHalachicTable();
  });
});

function adjustActiveDate(deltaDays, deltaMonths = 0, deltaYears = 0) {
  if (deltaYears !== 0) activeDate.setFullYear(activeDate.getFullYear() + deltaYears);
  if (deltaMonths !== 0) activeDate.setMonth(activeDate.getMonth() + deltaMonths);
  if (deltaDays !== 0) activeDate.setDate(activeDate.getDate() + deltaDays);
  updateDateDisplay();
  refreshActiveView();
  updateHalachicTable();
}

document.getElementById("btnStepPrevDay")?.addEventListener("click", () => adjustActiveDate(-1));
document.getElementById("btnStepNextDay")?.addEventListener("click", () => adjustActiveDate(1));
document.getElementById("btnStepPrevMonth")?.addEventListener("click", () => adjustActiveDate(0, -1));
document.getElementById("btnStepNextMonth")?.addEventListener("click", () => adjustActiveDate(0, 1));
document.getElementById("btnStepPrevYear")?.addEventListener("click", () => adjustActiveDate(0, 0, -1));
document.getElementById("btnStepNextYear")?.addEventListener("click", () => adjustActiveDate(0, 0, 1));
document.getElementById("btnStepToday")?.addEventListener("click", () => {
  activeDate = new Date();
  activeMinuteOfDay = (activeDate.getHours() * 60) + activeDate.getMinutes() + (activeDate.getSeconds() / 60);
  sliderTime.value = Math.floor(activeMinuteOfDay);

  setTimeSpeedLevel(1);

  updateDateDisplay();
  refreshActiveView();
  updateHalachicTable();
});

const btnResetCam = document.getElementById("btnResetCamera");
if (btnResetCam) {
  btnResetCam.addEventListener("click", () => {
    resetCameraToOverview();
  });
}

function refreshActiveView() {
  if (activeView === "solar" || activeView === "horizon") {
    updatePlanetaryPositions3D();
    if (isGroundMode && typeof updateGroundHorizonCamera === "function") {
      updateGroundHorizonCamera();
    }
  }
  if (activeView === "azimuth") initAzimuthViewD3();
}

window.addEventListener("resize", () => {
  initStars();
  onWindowResize3D();
  refreshActiveView();
});

window.onload = () => {
  initStars();
  drawStars();
  initSolarSystem3D();

  const loadedFromShare = applySharedUrlState();
  updateHalachicTable();

  sliderTime.value = Math.floor(activeMinuteOfDay);
  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);

  if (loadedFromShare) {
    setTimeSpeedLevel(0);
  } else {
    setTimeSpeedLevel(1);
  }

  dismissSplashScreen(false);
};


// --- חלון מדריך שימוש (Modal) ---
const guideModal = document.getElementById("guideModal");
const btnOpenGuide = document.getElementById("btnOpenGuide");
const btnCloseGuideX = document.getElementById("btnCloseGuideX");
const btnStartExplore = document.getElementById("btnStartExplore");

function openGuideModal() {
  if (!guideModal) return;
  guideModal.classList.remove("hidden");
  guideModal.classList.add("flex");
}

function closeGuideModal() {
  if (!guideModal) return;
  guideModal.classList.add("hidden");
  guideModal.classList.remove("flex");
  try {
    localStorage.setItem("solarSimGuideSeen", "1");
  } catch (e) {}
}

if (btnOpenGuide) btnOpenGuide.addEventListener("click", openGuideModal);
if (btnCloseGuideX) btnCloseGuideX.addEventListener("click", closeGuideModal);
if (btnStartExplore) btnStartExplore.addEventListener("click", closeGuideModal);

// סגירה בלחיצה על הרקע הכהה או על Esc
if (guideModal) {
  guideModal.addEventListener("click", (e) => {
    if (e.target === guideModal) closeGuideModal();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && guideModal && !guideModal.classList.contains("hidden")) {
    closeGuideModal();
  }
});

// --- מסך פתיחה (Splash Screen) ותזמון נקי לפני חלון המדריך בכניסה הראשונה ---
const splashScreenEl = document.getElementById("splashScreen");
const splashStartMs = performance.now();
let splashDismissed = false;

function maybeOpenFirstVisitGuide() {
  try {
    if (!localStorage.getItem("solarSimGuideSeen")) {
      openGuideModal();
    }
  } catch (e) {}
}

function dismissSplashScreen(immediate = false) {
  if (splashDismissed) return;
  splashDismissed = true;
  if (!splashScreenEl) {
    maybeOpenFirstVisitGuide();
    return;
  }
  const finish = () => {
    splashScreenEl.classList.add("splash-fade-out");
    setTimeout(() => {
      splashScreenEl.classList.add("hidden");
      maybeOpenFirstVisitGuide();
    }, immediate ? 260 : 660);
  };
  if (immediate) {
    finish();
  } else {
    const elapsed = performance.now() - splashStartMs;
    const minDisplayMs = 4000;
    const waitMs = Math.max(0, minDisplayMs - elapsed);
    setTimeout(finish, waitMs);
  }
}

if (splashScreenEl) {
  splashScreenEl.addEventListener("click", () => dismissSplashScreen(true));
  document.addEventListener("keydown", (e) => {
    if (!splashDismissed && (e.key === "Escape" || e.key === "Enter" || e.code === "Space")) {
      dismissSplashScreen(true);
    }
  });
  // רשת ביטחון למקרה של טעינת רשת איטית במיוחד (מקסימום 4.5 שניות)
  setTimeout(() => dismissSplashScreen(false), 6500);
} else {
  maybeOpenFirstVisitGuide();
}

// --- תפריט פעולות (מותאם למסך הפעיל + מצב עצמאי לכל מסך עבור השכבות המשותפות) ---
const VIEW_LAYER_PREFS = {
  space: {
    zodiacGrid: false,
    otherConstellations: false,
    milkyWay: true,
    satellites: true,
    satelliteOrbits: false,
    minorDwarf: true,
    minorAsteroid: true,
    minorComet: true
  },
  horizon: {
    zodiacGrid: false,
    otherConstellations: false,
    milkyWay: true,
    satellites: true,
    satelliteOrbits: false,
    minorDwarf: true,
    minorAsteroid: true,
    minorComet: true
  }
};

const SHARED_LAYER_CHECKBOX_MAP = {
  space: {
    zodiacGrid: "chkSpaceZodiacGrid",
    otherConstellations: "chkSpaceOtherConstellations",
    milkyWay: "chkSpaceMilkyWay",
    satellites: "chkSpaceSatellites",
    satelliteOrbits: "chkSpaceSatelliteOrbits",
    minorDwarf: "chkSpaceMinorDwarfs",
    minorAsteroid: "chkSpaceMinorAsteroids",
    minorComet: "chkSpaceMinorComets"
  },
  horizon: {
    zodiacGrid: "chkHorizonZodiacGrid",
    otherConstellations: "chkHorizonOtherConstellations",
    milkyWay: "chkHorizonMilkyWay",
    satellites: "chkHorizonSatellites",
    satelliteOrbits: "chkHorizonSatelliteOrbits",
    minorDwarf: "chkHorizonMinorDwarfs",
    minorAsteroid: "chkHorizonMinorAsteroids",
    minorComet: "chkHorizonMinorComets"
  }
};

function applySingleSharedLayerToEngine(layerKey, val) {
  const on = Boolean(val);
  if (layerKey === "zodiacGrid" && typeof setOrbitLayerVisible === "function") setOrbitLayerVisible("zodiacGrid", on);
  else if (layerKey === "otherConstellations" && typeof setOtherConstellationsVisible === "function") setOtherConstellationsVisible(on);
  else if (layerKey === "milkyWay" && typeof setMilkyWayVisible === "function") setMilkyWayVisible(on);
  else if (layerKey === "satellites" && typeof setSatellitesVisible === "function") setSatellitesVisible(on);
  else if (layerKey === "satelliteOrbits" && typeof setSatelliteOrbitsVisible === "function") setSatelliteOrbitsVisible(on);
  else if (layerKey === "minorDwarf" && typeof setMinorBodyCategoryVisible === "function") setMinorBodyCategoryVisible("dwarf", on);
  else if (layerKey === "minorAsteroid" && typeof setMinorBodyCategoryVisible === "function") setMinorBodyCategoryVisible("asteroid", on);
  else if (layerKey === "minorComet" && typeof setMinorBodyCategoryVisible === "function") setMinorBodyCategoryVisible("comet", on);
}

function setSharedLayerForCurrentMode(layerKey, val) {
  const mode = isGroundMode ? "horizon" : "space";
  if (!(layerKey in VIEW_LAYER_PREFS[mode])) return;
  VIEW_LAYER_PREFS[mode][layerKey] = Boolean(val);
  const cbId = SHARED_LAYER_CHECKBOX_MAP[mode][layerKey];
  const cb = cbId ? document.getElementById(cbId) : null;
  if (cb) cb.checked = Boolean(val);
  applySingleSharedLayerToEngine(layerKey, val);
}

function applySharedLayerPrefsForMode(mode) {
  const isHor = (mode === "horizon");
  const spaceBox = document.getElementById("orbitMenuSpaceView");
  const horBox = document.getElementById("orbitMenuHorizonView");
  const titleEl = document.getElementById("orbitMenuTitle");
  if (spaceBox) spaceBox.classList.toggle("hidden", isHor);
  if (horBox) horBox.classList.toggle("hidden", !isHor);
  if (titleEl) titleEl.textContent = isHor ? "☰ תפריט פעולות — מבט אופק" : "☰ תפריט פעולות — מערכת השמש";

  const prefs = VIEW_LAYER_PREFS[isHor ? "horizon" : "space"];
  const cbMap = SHARED_LAYER_CHECKBOX_MAP[isHor ? "horizon" : "space"];
  Object.keys(prefs).forEach(k => {
    const cb = document.getElementById(cbMap[k]);
    if (cb) cb.checked = Boolean(prefs[k]);
    applySingleSharedLayerToEngine(k, prefs[k]);
  });
}

function syncSpaceAllOrbitsState(checked) {
  const on = Boolean(checked);
  VIEW_LAYER_PREFS.space.zodiacGrid = on;
  VIEW_LAYER_PREFS.space.satelliteOrbits = on;
  const cbZ = document.getElementById("chkSpaceZodiacGrid");
  if (cbZ) cbZ.checked = on;
  const cbSat = document.getElementById("chkSpaceSatelliteOrbits");
  if (cbSat) cbSat.checked = on;
  ["chkMinorOrbitDwarfs", "chkMinorOrbitAsteroids", "chkMinorOrbitComets"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.checked = on;
  });
}

const btnOrbitMenu = document.getElementById("btnOrbitMenu");
const orbitMenuPanel = document.getElementById("orbitMenuPanel");
const orbitMenuWrapper = document.getElementById("orbitMenuWrapper");
const chkToggleAllOrbits = document.getElementById("chkToggleAllOrbits");
const orbitItemCheckboxes = document.querySelectorAll(".chk-orbit-item");

if (btnOrbitMenu && orbitMenuPanel) {
  btnOrbitMenu.addEventListener("click", (e) => {
    e.stopPropagation();
    const skySearchP = document.getElementById("skySearchPanel");
    if (skySearchP) skySearchP.classList.add("hidden");
    const obsToolsP = document.getElementById("obsToolsPanel");
    if (obsToolsP) obsToolsP.classList.add("hidden");
    const opening = orbitMenuPanel.classList.contains("hidden");
    orbitMenuPanel.classList.toggle("hidden", !opening);
    if (opening && typeof fitUpwardPopupPanel === "function") {
      fitUpwardPopupPanel(orbitMenuPanel, btnOrbitMenu);
    }
  });

  document.addEventListener("click", (e) => {
    const helpModal = document.getElementById("infoHelpModal");
    if (helpModal && !helpModal.classList.contains("hidden") && helpModal.contains(e.target)) return;
    if (orbitMenuWrapper && !orbitMenuWrapper.contains(e.target)) {
      orbitMenuPanel.classList.add("hidden");
    }
  });
}

if (chkToggleAllOrbits) {
  chkToggleAllOrbits.addEventListener("change", (e) => {
    const checked = e.target.checked;
    orbitItemCheckboxes.forEach(cb => { cb.checked = checked; });
    if (typeof setAllOrbitLayersVisible === "function") {
      setAllOrbitLayersVisible(checked);
    }
  });
}

orbitItemCheckboxes.forEach(cb => {
  cb.addEventListener("change", () => {
    if (typeof setOrbitLayerVisible === "function") {
      setOrbitLayerVisible(cb.dataset.layer, cb.checked);
    }
    if (chkToggleAllOrbits) {
      const allChecked = Array.from(orbitItemCheckboxes).every(c => c.checked);
      chkToggleAllOrbits.checked = allChecked;
    }
  });
});

// חיבור 8 השכבות המשותפות — בנפרד לחלל ובנפרד לאופק
["space", "horizon"].forEach(mode => {
  const cbMap = SHARED_LAYER_CHECKBOX_MAP[mode];
  Object.keys(cbMap).forEach(layerKey => {
    const el = document.getElementById(cbMap[layerKey]);
    if (!el) return;
    el.addEventListener("change", (e) => {
      VIEW_LAYER_PREFS[mode][layerKey] = Boolean(e.target.checked);
      const isCurrent = (mode === "horizon") === Boolean(isGroundMode);
      if (isCurrent) {
        applySingleSharedLayerToEngine(layerKey, e.target.checked);
      }
    });
  });
});

// --- קיפול ופתיחה חלקה של הסרגל התחתון (חלל + אופק) עם הצמדה חכמה ללא התנגשות ---
const btnToggleBottomHud = document.getElementById("btnToggleBottomHud");
const solarHudBar = document.getElementById("solarOverlayControls");
const horizonHudBar = document.getElementById("horizonOverlayControls");
const iconToggleBottomHud = document.getElementById("iconToggleBottomHud");
const labelToggleBottomHud = document.getElementById("labelToggleBottomHud");
let isBottomHudCollapsed = false;

function updateBottomHudTogglePosition() {
  if (!btnToggleBottomHud || btnToggleBottomHud.classList.contains("hidden")) return;
  if (isBottomHudCollapsed) {
    btnToggleBottomHud.style.bottom = "8px";
    return;
  }
  const activeBar = (horizonHudBar && !horizonHudBar.classList.contains("hidden"))
    ? horizonHudBar
    : ((solarHudBar && !solarHudBar.classList.contains("hidden")) ? solarHudBar : null);
  const barH = activeBar ? activeBar.offsetHeight : 40;
  // הסרגל ממוקם ב-bottom-4 (16px) — הכפתור נצמד בדיוק 8px מעליו
  btnToggleBottomHud.style.bottom = `${Math.max(58, barH + 24)}px`;
  if (typeof refitOpenBottomPopups === "function") refitOpenBottomPopups();
}

if (typeof ResizeObserver !== "undefined") {
  const hudResizeObs = new ResizeObserver(() => updateBottomHudTogglePosition());
  if (solarHudBar) hudResizeObs.observe(solarHudBar);
  if (horizonHudBar) hudResizeObs.observe(horizonHudBar);
}
window.addEventListener("resize", updateBottomHudTogglePosition);

if (btnToggleBottomHud) {
  btnToggleBottomHud.addEventListener("click", () => {
    isBottomHudCollapsed = !isBottomHudCollapsed;
    if (solarHudBar) solarHudBar.classList.toggle("bottom-hud-collapsed", isBottomHudCollapsed);
    if (horizonHudBar) horizonHudBar.classList.toggle("bottom-hud-collapsed", isBottomHudCollapsed);
    if (iconToggleBottomHud) iconToggleBottomHud.textContent = isBottomHudCollapsed ? "▴" : "▾";
    if (labelToggleBottomHud) labelToggleBottomHud.classList.toggle("hidden", !isBottomHudCollapsed);
    if (isBottomHudCollapsed) {
      document.getElementById("orbitMenuPanel")?.classList.add("hidden");
      document.getElementById("skySearchPanel")?.classList.add("hidden");
      document.getElementById("obsToolsPanel")?.classList.add("hidden");
    }
    updateBottomHudTogglePosition();
  });
  requestAnimationFrame(updateBottomHudTogglePosition);
}

// --- מתגי קו התאריך ההלכתי (3D) ---
document.getElementById("chkDateLineChazonIsh")?.addEventListener("change", (e) => {
  if (typeof setHalachicDateLineVisible === "function") {
    setHalachicDateLineVisible("chazon_ish", e.target.checked);
  }
});
document.getElementById("chkDateLineTukachinsky")?.addEventListener("change", (e) => {
  if (typeof setHalachicDateLineVisible === "function") {
    setHalachicDateLineVisible("tukachinsky", e.target.checked);
  }
});

// --- שכבות אופק ייעודיות ---
document.getElementById("chkDeepSkyObjects")?.addEventListener("change", (e) => {
  if (typeof setDeepSkyVisible === "function") setDeepSkyVisible(e.target.checked);
});
document.getElementById("chkMeteorShowers")?.addEventListener("change", (e) => {
  if (typeof setMeteorShowersVisible === "function") setMeteorShowersVisible(e.target.checked);
});
document.getElementById("chkDsoLabels")?.addEventListener("change", (e) => {
  if (typeof setDsoLabelsVisible === "function") setDsoLabelsVisible(e.target.checked);
});
document.getElementById("chkGaiaDeepStars")?.addEventListener("change", (e) => {
  if (typeof setGaiaDeepStarsVisible === "function") setGaiaDeepStarsVisible(e.target.checked);
});

// --- 3 מתגי מסלול נפרדים לגופים הקטנים (חלל בלבד) ---
document.getElementById("chkMinorOrbitDwarfs")?.addEventListener("change", (e) => {
  if (typeof setMinorOrbitCategoryVisible === "function") setMinorOrbitCategoryVisible("dwarf", e.target.checked);
});
document.getElementById("chkMinorOrbitAsteroids")?.addEventListener("change", (e) => {
  if (typeof setMinorOrbitCategoryVisible === "function") setMinorOrbitCategoryVisible("asteroid", e.target.checked);
});
document.getElementById("chkMinorOrbitComets")?.addEventListener("change", (e) => {
  if (typeof setMinorOrbitCategoryVisible === "function") setMinorOrbitCategoryVisible("comet", e.target.checked);
});

// --- מילון הסברים לבאנר העזרה (?) בתפריט הפעולות ---
const MENU_HELP_TOPICS = {
  moonNodes: {
    icon: "☊",
    title: "מסלול הירח וצמתי התלי (ראש וזנב התלי)",
    body: "מסלול הירח נטוי בכ-5.14° ביחס למישור המילקה של השמש. שתי הנקודות האדומות הן נקודות החיתוך (ראש התלי וזנב התלי) — רק כשהירח חולף קרוב אליהן במולד או במילוא מתרחשים ליקויי חמה ולבנה.",
    tip: "שימושי במיוחד להבנת תזמון ליקויים ומחזור הדראקוני של הירח."
  },
  minorDwarfs: {
    icon: "🪐",
    title: "כוכבי לכת ננסיים",
    body: "גופים כדוריים המקיפים את השמש (פלוטו והירח שלו כארון, קרס, אריס, האומיה ומאקה-מאקה), בעלי מסלולים אליפטיים ונטויים במיוחד — רובם בחגורת קויפר מעבר לנפטון.",
    tip: "במבט אופק ניתן לחפש את פלוטו ולעשות עליו זום עמוק כדי לראות את הירח כארון מסתובב סביבו."
  },
  minorAsteroids: {
    icon: "🪨",
    title: "אסטרואידים ראשיים וקרובי-ארץ",
    body: "מציג את האסטרואידים הגדולים וסטה, פאלאס ויונו שבחגורת האסטרואידים, וכן את האסטרואיד קרוב-הארץ אפופיס שיחלוף קרוב במיוחד לכדור הארץ באפריל 2029.",
    tip: "אפשר לקפוץ ישירות למעבר אפופיס 2029 מתוך לוח הבקרה."
  },
  minorComets: {
    icon: "☄️",
    title: "שביטים וזנבות יונים ואבק",
    body: "מציג שביטים היסטוריים ופעילים (האלי, אנקה, 67P, הייל-בופ, ניאווייז וצוצ׳ינשאן-אטלס) עם קומה זוהרת, זנב יונים כחול המצביע הרחק מהשמש וזנב אבק מעוקל שמתעצמים בהתקרבותם לשמש.",
    tip: "קפיצה לשנים כמו 1986, 1997, 2020 או 2024 תציג את השביטים בשיא בהירותם."
  },
  zodiacGrid: {
    icon: "♈",
    title: "קווי 12 המזלות ומישור המילקה",
    body: "מציג את קו המילקה (מסלולה השנתי של השמש בשמיים), רצועת המזלות ברוחב ±22° המחולקת ל-12 משבצות של 30°, וקווי 12 קבוצות המזלות האמיתיות.",
    tip: "מאפשר לראות במבט אחד באיזה מזל נמצאים כרגע השמש, הירח וכוכבי הלכת."
  },
  otherConstellations: {
    icon: "✨",
    title: "76 קבוצות הכוכבים הנוספות",
    body: "מציג את קווי הדמויות של שאר 76 קבוצות הכוכבים הרשמיות (כגון הדובה הגדולה, אוריון, קסיופאה וברבור), שמשלימות יחד עם 12 המזלות את כל 88 קבוצות השמיים.",
    tip: "מצוין לזיהוי מהיר של כוכבים ומציאת כוכב הצפון דרך הדובה הגדולה."
  },
  constBounds: {
    icon: "🗺️",
    title: "גבולות קבוצות כוכבים (IAU)",
    body: "מציג את קווי הגבול הרשמיים של האיגוד האסטרונומי הבינלאומי (IAU) המחלקים את כל כיפת השמיים ל-88 אזורים מדויקים — כך שכל כוכב או גלקסיה שייכים לקבוצה מוגדרת.",
    tip: "קיצור מקלדת מהיר במבט אופק: B."
  },
  constArt: {
    icon: "🎨",
    title: "איורי קבוצות כוכבים",
    body: "מקרין על שמי הלילה את האיורים הקלאסיים של 88 קבוצות הכוכבים (בסגנון סטלריום), מיושרים במדויק על כוכבי העוגן האמיתיים של כל קבוצה.",
    tip: "קיצור מקלדת מהיר במבט אופק: R."
  },
  milkyWay: {
    icon: "🌌",
    title: "שביל החלב (מישור הגלקסיה)",
    body: "מציג את רצועת הכוכבים וענני האבק של הגלקסיה שלנו לפי הקואורדינטות הגלקטיות האמיתיות, כולל הבליטה המרכזית בכיוון קבוצת קשת ובקע האבק הגדול.",
    tip: "נראות שביל החלב מושפעת אוטומטית מסולם זיהום האור (Bortle) ומאור הירח."
  },
  dso: {
    icon: "🌀",
    title: "גרמי שמיים עמוקים (DSO)",
    body: "Deep Sky Objects — שכבה הכוללת מאות גלקסיות, ערפיליות וצבירי כוכבים (כגון גלקסיית אנדרומדה, ערפילית אוריון וכימה) עם צילומי אסטרו-צילום אמיתיים שנטענים בחדות גבוהה כשמגדילים אליהם.",
    tip: "הדלק גם את תוויות ה-DSO או השתמש בחיפוש הכוכבים כדי לקפוץ לכל ערפילית."
  },
  meteorShowers: {
    icon: "🌠",
    title: "מטרות מטאורים ומוקדי הקרנה (Radiants)",
    body: "מציג את מוקדי ההקרנה של 44 מטרות המטאורים הפעילים בתאריך הנבחר (כגון הפרסאידים באוגוסט והג׳מינידים בדצמבר) ומייצר מטאורים חיים הבוקעים מהם.",
    tip: "לחיצה על אייקון המוקד בשמיים מציגה ב„פרטי עצם” את קצב השיא (ZHR) וגוף המקור."
  },
  gaia: {
    icon: "🔭",
    title: "כוכבי עומק בזום (Gaia DR3)",
    body: "בזום טלסקופי עמוק, המערכת שולפת בזמן אמת כוכבים חלשים במיוחד (עד בהירות 16) ממאגר לוויין החלל האירופי Gaia DR3 עבור האזור שאליו אתה מביט.",
    tip: "דורש חיבור אינטרנט פעיל וממלא את שדה הראייה בטלסקופ במאות כוכבים אמיתיים."
  },
  satellites: {
    icon: "🛰️",
    title: "תחנת החלל הבינלאומית (ISS) ולוויינים",
    body: "עוקב בזמן אמת (חישוב SGP4) אחר תחנת החלל הבינלאומית, טלסקופ החלל האבל ותחנת טיאנגונג — כולל האם הלוויין מואר כרגע באור שמש או נסתר בצל כדור הארץ.",
    tip: "בלחצן 🌠 (הלילה) תוכל לקפוץ בלחיצה אחת למעבר הקרוב של ה-ISS מעל עירך."
  },
  dateLineChazonIsh: {
    icon: "🌐",
    title: "קו התאריך — שיטת החזון איש / בעל המאור",
    body: "מציג על גלובוס כדור הארץ את קו האורך 90° מזרחית לירושלים (125.23°E), שבו לפי שיטת בעל המאור והחזון איש מתחיל היום ההלכתי (השבת ומועדים) בחלקי מזרח אסיה ואוסטרליה.",
    tip: "כדי לראות את הקו בבירור, עבור למסך „כדור הארץ והירח” וסובב את הגלובוס למזרח אסיה."
  },
  dateLineTukachinsky: {
    icon: "🌐",
    title: "קו התאריך — שיטת הרב טוקצ׳ינסקי",
    body: "מציג על הגלובוס את קו האורך הנגדי ב-180° מירושלים (144.77°W באוקיינוס השקט), שבו לפי שיטת הרב יחיאל מיכל טוקצ׳ינסקי עובר קו התאריך ההלכתי.",
    tip: "ניתן להדליק את שתי השיטות במקביל כדי להשוות את האזור השנוי במחלוקת."
  },
  bortle: {
    icon: "🌃",
    title: "סולם זיהום אור (Bortle 1–9)",
    body: "מדד אסטרונומי בין 1 (שמי מדבר חשוכים לחלוטין) ל-9 (מרכז עיר מואר). משפיע באופן פיזיקלי על זוהר האופק, על ניגודיות שביל החלב ועל מספר הכוכבים הנראים בעין.",
    tip: "לצפייה מיטבית בשביל החלב ובערפיליות, הורד את הסליידר לכיוון 1–2."
  },
  eqGrid: {
    icon: "🧭",
    title: "רשת משוונית (RA / Dec)",
    body: "רשת קואורדינטות הצמודה לכיפת השמיים ומסתובבת איתה סביב הקוטב השמיימי (כוכב הצפון). משמשת אסטרונומים לאיתור קבוע של כוכבים, גלקסיות וערפיליות לפי עלייה ישרה (RA) ונטייה (Dec).",
    tip: "קיצור מקלדת במבט אופק: E."
  },
  azGrid: {
    icon: "📐",
    title: "רשת אזימוטלית (אזימוט / גובה)",
    body: "רשת קואורדינטות הקבועה לקרקע ולאופק של הצופה: קווים אנכיים לאזימוט (0° צפון, 90° מזרח, 180° דרום, 270° מערב) ומעגלים אופקיים לגובה במעלות מעל האופק (0° עד 90° בזניט).",
    tip: "קיצור מקלדת במבט אופק: Z. שימושי מאוד למדידת גובה השמש והירח מעל האופק."
  },
  meridian: {
    icon: "🟡",
    title: "קו המרידיאן המקומי",
    body: "הקשת העוברת בדיוק מצפון דרך הזניט (מרכז השמיים מעל הראש) ועד לדרום. ברגע שגרם שמיים חוצה את קו המרידיאן הוא מגיע לשיא גובהו היומי (חצות היום עבור השמש).",
    tip: "קיצור מקלדת במבט אופק: ; (נקודה-פסיק)."
  },
  celEquator: {
    icon: "🔵",
    title: "קו המשווה השמיימי (Dec = 0°)",
    body: "השלכה של קו המשווה של כדור הארץ על כיפת השמיים. בימי שוויון האביב והסתיו השמש חוצה את הקו הזה, והוא מפריד בין חצי כיפת השמיים הצפונית לדרומית.",
    tip: "קיצור מקלדת במבט אופק: . (נקודה)."
  },
  oculars: {
    icon: "🔭",
    title: "סימולטור עינית טלסקופ ומצלמה (Oculars)",
    body: "מצייר במרכז המסך מסגרת מדויקת של שדה הראייה שתראה דרך משקפת (10×50), טלסקופ 8 אינץ׳ עם עיניות שונות או מצלמת Full-Frame עם עדשת 200mm — כדי לתכנן תצפית או צילום מראש.",
    tip: "בצע זום פנימה על הירח, שבתאי או אנדרומדה כדי לראות איך הם ממלאים את העינית."
  },
  angleRuler: {
    icon: "📐",
    title: "מד מרחק זוויתי בשמיים",
    body: "מאפשר ללחוץ ולגרור בין כל שתי נקודות או כוכבים בשמיים כדי למדוד את המרחק הזוויתי המדויק ביניהם במעלות, דקות ושניות קשת.",
    tip: "לסיום המדידה לחץ Esc או כבה את הכפתור בתפריט."
  },
  motionTrails: {
    icon: "➰",
    title: "שובל תנועה ונסיגה (Trails)",
    body: "מצייר על רקע הכוכבים את מסלול התנועה של העצם הנבחר (או של מאדים כברירת מחדל) לאורך חודשים קדימה ואחורה — ומדגים בצורה מרהיבה את תופעת לולאת הנסיגה (Retrograde) של כוכבי הלכת.",
    tip: "קיצור מקלדת במבט אופק: T. בחר כוכב לכת או את הירח כדי לראות את מסלולו."
  },
  analemma: {
    icon: "♾️",
    title: "עקומת אנלמה שנתית לשמש",
    body: "מציגה את צורת הספרה 8 שהשמש מציירת בשמיים אם מצלמים אותה בדיוק באותה שעה בכל יום לאורך השנה — תוצאה של נטיית ציר כדור הארץ (23.44°) ומסלולו האליפטי (משוואת הזמן).",
    tip: "הנקודות מסמנות את מיקום השמש ב-1 לכל חודש באותה שעה."
  },
  gyroCompass: {
    icon: "🧭",
    title: "מצפן חי בנייד (Gyroscope)",
    body: "משתמש בחיישני המצפן והג׳ירוסקופ של הטלפון הנייד כדי להזיז את מפת השמיים בזמן אמת בהתאם לכיוון שאליו אתה מכוון את המכשיר.",
    tip: "פועל במכשירים ניידים (באייפון נדרשת גישה מאובטחת ב-HTTPS ואישור חיישנים)."
  }
};

function openMenuHelpModal(topicKey) {
  const modal = document.getElementById("infoHelpModal");
  const info = MENU_HELP_TOPICS[topicKey];
  if (!modal || !info) return;
  const icoEl = document.getElementById("infoHelpIcon");
  const ttlEl = document.getElementById("infoHelpTitle");
  const bodyEl = document.getElementById("infoHelpBody");
  const tipEl = document.getElementById("infoHelpTip");
  if (icoEl) icoEl.textContent = info.icon || "ℹ️";
  if (ttlEl) ttlEl.textContent = info.title || "הסבר";
  if (bodyEl) bodyEl.textContent = info.body || "";
  if (tipEl) {
    if (info.tip) {
      tipEl.textContent = `💡 ${info.tip}`;
      tipEl.classList.remove("hidden");
    } else {
      tipEl.classList.add("hidden");
    }
  }
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closeMenuHelpModal() {
  const modal = document.getElementById("infoHelpModal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

document.querySelectorAll(".help-info-btn").forEach(btn => {
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openMenuHelpModal(btn.dataset.help);
  });
});
document.getElementById("btnCloseInfoHelpX")?.addEventListener("click", closeMenuHelpModal);
document.getElementById("btnCloseInfoHelpOk")?.addEventListener("click", closeMenuHelpModal);
document.getElementById("infoHelpModal")?.addEventListener("click", (e) => {
  if (e.target && e.target.id === "infoHelpModal") closeMenuHelpModal();
});
document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("infoHelpModal");
  if (e.key === "Escape" && modal && !modal.classList.contains("hidden")) {
    closeMenuHelpModal();
  }
});
document.querySelectorAll(".minor-event-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (typeof jumpToMinorBodyEvent === "function") jumpToMinorBodyEvent(btn.dataset.event);
  });
});

// --- קיפול ופתיחה חלקה של סרגל הזמן העליון ---
const btnToggleRibbon = document.getElementById("btnToggleRibbon");
const iconToggleRibbon = document.getElementById("iconToggleRibbon");
const timeRibbonBar = document.getElementById("timeRibbonBar");

if (btnToggleRibbon && timeRibbonBar) {
  btnToggleRibbon.addEventListener("click", () => {
    const isCollapsed = timeRibbonBar.classList.toggle("ribbon-collapsed");
    if (iconToggleRibbon) {
      iconToggleRibbon.textContent = isCollapsed ? "▾" : "▴";
    }
  });

  timeRibbonBar.addEventListener("transitionend", (e) => {
    if (e.propertyName === "max-height") {
      onWindowResize3D();
      refreshActiveView();
      if (typeof refitOpenBottomPopups === "function") refitOpenBottomPopups();
    }
  });
}

// --- מתג התחשבות בגובה מעל פני הים (הנץ ושקיעה בלבד) ---
const chkUseElevation = document.getElementById("chkUseElevation");
if (chkUseElevation) {
  chkUseElevation.addEventListener("change", (e) => {
    useElevationForSunriseSunset = e.target.checked;
    if (typeof fetchElevationForLocation === "function") {
      fetchElevationForLocation(activeLocationKey);
    }
    updateHalachicTable();
  });
}

// --- כפתור איתור מיקום נוכחי (GPS) ---
const btnMyLocation = document.getElementById("btnMyLocation");
const labelMyLocation = document.getElementById("labelMyLocation");
if (btnMyLocation) {
  btnMyLocation.addEventListener("click", () => {
    if (!navigator.geolocation) {
      if (labelMyLocation) labelMyLocation.textContent = "לא נתמך";
      return;
    }

    if (labelMyLocation) labelMyLocation.textContent = "מאתר...";
    btnMyLocation.disabled = true;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));

        // עדכון המיקום ואיפוס הגובה כדי שיישלף מחדש מ-Open-Meteo
        LOCATIONS.my_gps = {
          name: "המיקום שלי (GPS)",
          lat,
          lon,
          tz: Math.round(lon / 15)
        };

        if (typeof selectCityAndDive === "function") {
          selectCityAndDive({ id: "my_gps", name: "המיקום שלי", country: "GPS", lat, lon }, false);
        }

        if (labelMyLocation) labelMyLocation.textContent = "המיקום שלי";
        btnMyLocation.disabled = false;
      },
      () => {
        if (labelMyLocation) labelMyLocation.textContent = "אין גישה";
        setTimeout(() => {
          if (labelMyLocation) labelMyLocation.textContent = "המיקום שלי";
          btnMyLocation.disabled = false;
        }, 2500);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

// --- חיפוש חופשי של כל עיר בעולם (Open-Meteo Geocoding) ---
const inputCitySearch = document.getElementById("inputCitySearch");
const citySearchResults = document.getElementById("citySearchResults");
let citySearchTimer = null;

if (inputCitySearch && citySearchResults) {
  const hideSearchResults = () => {
    citySearchResults.classList.add("hidden");
  };

  inputCitySearch.addEventListener("input", () => {
    const query = inputCitySearch.value.trim();
    clearTimeout(citySearchTimer);

    if (query.length < 2) {
      hideSearchResults();
      return;
    }

    citySearchResults.innerHTML = `<div class="px-3 py-2 text-[11px] text-slate-400">מחפש...</div>`;
    citySearchResults.classList.remove("hidden");

    citySearchTimer = setTimeout(() => {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=he&format=json`;
      fetch(url)
        .then(res => res.json())
        .then(data => {
          const list = data && Array.isArray(data.results) ? data.results : [];
          if (list.length === 0) {
            citySearchResults.innerHTML = `<div class="px-3 py-2 text-[11px] text-slate-400">לא נמצאו תוצאות</div>`;
            return;
          }

          citySearchResults.innerHTML = "";
          list.forEach(item => {
            const cityKey = `search_${item.id}`;
            const countryLabel = item.country || item.country_code || "";
            const subLabel = [item.admin1, countryLabel].filter(Boolean).join(", ");
            const elevText = typeof item.elevation === "number" ? ` • ${Math.round(item.elevation)} מ׳` : "";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "w-full text-right px-3 py-2 hover:bg-sky-950/70 transition flex items-center justify-between gap-2 cursor-pointer";
            btn.innerHTML = `
              <div class="flex flex-col">
                <span class="text-xs font-bold text-sky-300">${item.name}</span>
                <span class="text-[10px] text-slate-400">${subLabel}${elevText}</span>
              </div>
              <span class="text-[10px] font-sci-fi text-slate-500 whitespace-nowrap">${item.latitude.toFixed(2)}°, ${item.longitude.toFixed(2)}°</span>
            `;

            btn.addEventListener("click", () => {
              LOCATIONS[cityKey] = {
                name: countryLabel ? `${item.name} (${countryLabel})` : item.name,
                lat: Number(item.latitude.toFixed(4)),
                lon: Number(item.longitude.toFixed(4)),
                tz: Math.round(item.longitude / 15),
                elevation: typeof item.elevation === "number" ? Math.max(0, Math.round(item.elevation)) : undefined
              };

              if (typeof selectCityAndDive === "function") {
                selectCityAndDive({
                  id: cityKey,
                  name: item.name,
                  country: countryLabel,
                  lat: LOCATIONS[cityKey].lat,
                  lon: LOCATIONS[cityKey].lon
                }, false);
              }

              inputCitySearch.value = "";
              hideSearchResults();
            });

            citySearchResults.appendChild(btn);
          });
        })
        .catch(() => {
          citySearchResults.innerHTML = `<div class="px-3 py-2 text-[11px] text-rose-400">שגיאה בחיפוש (בדוק חיבור אינטרנט)</div>`;
        });
    }, 320);
  });

  document.addEventListener("click", (e) => {
    if (!inputCitySearch.contains(e.target) && !citySearchResults.contains(e.target)) {
      hideSearchResults();
    }
  });
}

// --- כפתור "שתף רגע זה" (URL State) ---
const btnShareMoment = document.getElementById("btnShareMoment");
const labelShareMoment = document.getElementById("labelShareMoment");

if (btnShareMoment) {
  btnShareMoment.addEventListener("click", () => {
    const params = new URLSearchParams();
    const y = activeDate.getFullYear();
    const m = String(activeDate.getMonth() + 1).padStart(2, "0");
    const d = String(activeDate.getDate()).padStart(2, "0");

    params.set("d", `${y}-${m}-${d}`);
    params.set("m", String(Math.round(activeMinuteOfDay)));
    params.set("v", activeView);
    params.set("loc", activeLocationKey);

    const loc = LOCATIONS[activeLocationKey];
    if (loc) {
      params.set("lat", loc.lat.toFixed(4));
      params.set("lon", loc.lon.toFixed(4));
      params.set("name", loc.name);
      if (typeof loc.elevation === "number") params.set("elev", String(loc.elevation));
    }

    if (activeView === "horizon" && typeof groundAzimuthDeg === "number") {
      params.set("az", String(Math.round(groundAzimuthDeg)));
      params.set("el", String(Math.round(groundElevationDeg)));
    }

    const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;

    const showCopiedFeedback = () => {
      if (labelShareMoment) labelShareMoment.textContent = "הועתק!";
      setTimeout(() => {
        if (labelShareMoment) labelShareMoment.textContent = "שתף";
      }, 2200);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(showCopiedFeedback).catch(() => {
        window.prompt("העתק את הקישור לשיתוף:", shareUrl);
      });
    } else {
      window.prompt("העתק את הקישור לשיתוף:", shareUrl);
    }
  });
}

function applySharedUrlState() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("d") && !params.has("loc")) return false;

  // 1. מיקום (כולל ערים מותאמות אישית / חיפוש / GPS)
  const locKey = params.get("loc");
  const lat = parseFloat(params.get("lat"));
  const lon = parseFloat(params.get("lon"));
  const name = params.get("name");
  const elev = parseFloat(params.get("elev"));

  if (locKey) {
    if (!LOCATIONS[locKey] && !isNaN(lat) && !isNaN(lon)) {
      LOCATIONS[locKey] = {
        name: name || "מיקום משותף",
        lat,
        lon,
        tz: Math.round(lon / 15),
        elevation: !isNaN(elev) ? Math.max(0, Math.round(elev)) : undefined
      };
    }
    if (LOCATIONS[locKey]) {
      activeLocationKey = locKey;
      const locSelect = document.getElementById("selectLocation");
      if (locSelect) {
        let opt = Array.from(locSelect.options).find(o => o.value === locKey);
        if (!opt) {
          opt = document.createElement("option");
          opt.value = locKey;
          opt.textContent = LOCATIONS[locKey].name;
          locSelect.appendChild(opt);
        }
        locSelect.value = locKey;
      }
      if (typeof fetchElevationForLocation === "function") {
        fetchElevationForLocation(locKey);
      }
    }
  }

  // 2. תאריך ושעה
  const dStr = params.get("d");
  if (dStr) {
    const parts = dStr.split("-");
    if (parts.length === 3) {
      activeDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
  }
  const mStr = params.get("m");
  if (mStr !== null && !isNaN(parseFloat(mStr))) {
    activeMinuteOfDay = ((parseFloat(mStr) % 1440) + 1440) % 1440;
  }

  sliderTime.value = Math.floor(activeMinuteOfDay);
  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  updateDateDisplay();

  // 3. מצב תצוגה וזווית מבט
  const view = params.get("v");
  if (view && ["solar", "horizon", "azimuth"].includes(view)) {
    switchView(view);
    if (view === "horizon" && typeof setGroundLookDirection === "function") {
      const az = parseFloat(params.get("az"));
      const el = parseFloat(params.get("el"));
      if (!isNaN(az)) setGroundLookDirection(az, !isNaN(el) ? el : 18);
    }
  }

  refreshActiveView();
  updateHalachicTable();
  return true;
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// הפעלת תפריט חיפוש הכוכבים במבט האופק
if (typeof initSkySearchUI === "function") {
  initSkySearchUI();
}
if (typeof initStellariumToolsUI === "function") {
  initStellariumToolsUI();
}
if (typeof initHorizonLandscapesUI === "function") {
  initHorizonLandscapesUI();
}
if (typeof initSkyAdvancedUI === "function") {
  initSkyAdvancedUI();
}

updateHeaderCityBadge();

// הפעלה בטוחה במקרה שמודול hebcal סיים להיטען לפני app-ui.js
if (window.hebcal && typeof window.initHebrewCalendarUI === "function") {
  window.initHebrewCalendarUI();
}


