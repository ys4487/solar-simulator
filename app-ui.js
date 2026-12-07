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
  d3.select("#headerCityName").text(locName);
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
  const earthZoomStatusEl = document.getElementById("earthZoomStatus");

  if (viewName === "solar") {
    exitGroundHorizonMode();
    if (orbitMenuWrapperEl && solarBtnRow) {
      solarBtnRow.insertBefore(orbitMenuWrapperEl, earthZoomStatusEl || null);
    }
    solarControls.classList.remove("hidden");
    if (horizonControls) horizonControls.classList.add("hidden");
    initSolarSystem3D();
  } else if (viewName === "horizon") {
    if (orbitMenuWrapperEl && horizonBtnRow) {
      horizonBtnRow.appendChild(orbitMenuWrapperEl);
    }
    solarControls.classList.add("hidden");
    if (horizonControls) horizonControls.classList.remove("hidden");
    enterGroundHorizonMode();
  } else {
    exitGroundHorizonMode();
    solarControls.classList.add("hidden");
    if (horizonControls) horizonControls.classList.add("hidden");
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
const selectSimSpeed = document.getElementById("selectSimSpeed");

chkAutoDayProgression.addEventListener("change", (e) => {
  autoDayProgression = e.target.checked;
});

selectSimSpeed.addEventListener("change", (e) => {
  if (e.target.value === "realtime") {
    isRealTimeClock = true;
    simSpeedMultiplier = 1;
  } else if (e.target.value === "slow_minutes") {
    isRealTimeClock = false;
    simSpeedMultiplier = 0.5;
  } else {
    isRealTimeClock = false;
    simSpeedMultiplier = parseInt(e.target.value);
  }
  if (isPlaying) {
    stopPlayTimer();
    startPlayTimer();
  }
});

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

const btnPlayTime = document.getElementById("btnPlayTime");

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
    if (!isPlaying) return;
    const dtSec = Math.min(0.1, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;

    let step;
    if (isRealTimeClock) {
      step = dtSec / 60; // תנועה רציפה ב-60fps בלי מדרגות של 50ms
    } else if (simSpeedMultiplier === 0.5) {
      step = dtSec;      // שנייה אמיתית = דקה בסימולציה
    } else {
      step = simSpeedMultiplier * 40 * dtSec;
    }

    const nextMinute = activeMinuteOfDay + step;
    if (nextMinute >= 1440) {
      if (autoDayProgression) {
        const daysToAdd = Math.floor(nextMinute / 1440);
        activeDate.setDate(activeDate.getDate() + daysToAdd);
        updateDateDisplay();
      }
      activeMinuteOfDay = nextMinute % 1440;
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

btnPlayTime.addEventListener("click", () => {
  isPlaying = !isPlaying;
  if (isPlaying) {
    btnPlayTime.innerHTML = "<span>⏸</span><span>השהה</span>";
    btnPlayTime.classList.replace("bg-sky-600", "bg-rose-600");
    startPlayTimer();
  } else {
    btnPlayTime.innerHTML = "<span>▶</span><span>הפעל זמן</span>";
    btnPlayTime.classList.replace("bg-rose-600", "bg-sky-600");
    stopPlayTimer();
  }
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
  const loc = LOCATIONS[activeLocationKey];
  const statusEl = document.getElementById("earthZoomStatus");
  if (statusEl && loc) {
    statusEl.textContent = `📍 נבחר: ${loc.name} (${loc.lat.toFixed(2)}°, ${loc.lon.toFixed(2)}°)`;
  }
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

  isRealTimeClock = true;
  simSpeedMultiplier = 1;
  if (selectSimSpeed) {
    selectSimSpeed.value = "realtime";
  }

  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);

  if (isPlaying) {
    stopPlayTimer();
  }
  isPlaying = true;
  btnPlayTime.innerHTML = "<span>⏸</span><span>השהה</span>";
  btnPlayTime.classList.replace("bg-sky-600", "bg-rose-600");
  startPlayTimer();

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
    isPlaying = false;
    btnPlayTime.innerHTML = "<span>▶</span><span>הפעל זמן</span>";
    btnPlayTime.classList.replace("bg-rose-600", "bg-sky-600");
  } else {
    btnPlayTime.innerHTML = "<span>⏸</span><span>השהה</span>";
    btnPlayTime.classList.replace("bg-sky-600", "bg-rose-600");
    startPlayTimer();
  }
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

// פתיחה אוטומטית בכניסה הראשונה בלבד
try {
  if (!localStorage.getItem("solarSimGuideSeen")) {
    openGuideModal();
  }
} catch (e) {}

// --- תפריט שליטה במסלולים וקווים ---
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
    if (orbitMenuWrapper && !orbitMenuWrapper.contains(e.target)) {
      orbitMenuPanel.classList.add("hidden");
    }
  });
}

if (chkToggleAllOrbits) {
  chkToggleAllOrbits.addEventListener("change", (e) => {
    const checked = e.target.checked;
    orbitItemCheckboxes.forEach(cb => { cb.checked = checked; });
    const chkMinorOrbitsEl = document.getElementById("chkMinorOrbits");
    if (chkMinorOrbitsEl) chkMinorOrbitsEl.checked = checked;
    const chkSatOrbitsEl = document.getElementById("chkSatelliteOrbits");
    if (chkSatOrbitsEl) chkSatOrbitsEl.checked = checked;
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

// --- קיפול ופתיחה חלקה של הסרגל התחתון (מערכת השמש + מבט אופק) ---
const btnToggleBottomHud = document.getElementById("btnToggleBottomHud");
const solarHudBar = document.getElementById("solarOverlayControls");
const horizonHudBar = document.getElementById("horizonOverlayControls");
const iconToggleBottomHud = document.getElementById("iconToggleBottomHud");
const labelToggleBottomHud = document.getElementById("labelToggleBottomHud");
let isBottomHudCollapsed = false;

if (btnToggleBottomHud) {
  btnToggleBottomHud.addEventListener("click", () => {
    isBottomHudCollapsed = !isBottomHudCollapsed;
    if (solarHudBar) solarHudBar.classList.toggle("bottom-hud-collapsed", isBottomHudCollapsed);
    if (horizonHudBar) horizonHudBar.classList.toggle("bottom-hud-collapsed", isBottomHudCollapsed);
    if (iconToggleBottomHud) iconToggleBottomHud.textContent = isBottomHudCollapsed ? "▴" : "▾";
    if (labelToggleBottomHud) labelToggleBottomHud.classList.toggle("hidden", !isBottomHudCollapsed);

    btnToggleBottomHud.classList.toggle("bottom-24", !isBottomHudCollapsed);
    btnToggleBottomHud.classList.toggle("bottom-2", isBottomHudCollapsed);
  });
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
document.getElementById("chkOtherConstellations")?.addEventListener("change", (e) => {
  if (typeof setOtherConstellationsVisible === "function") {
    setOtherConstellationsVisible(e.target.checked);
  }
});
document.getElementById("chkMilkyWay")?.addEventListener("change", (e) => {
  if (typeof setMilkyWayVisible === "function") setMilkyWayVisible(e.target.checked);
});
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
document.getElementById("chkMinorDwarfs")?.addEventListener("change", (e) => {
  if (typeof setMinorBodyCategoryVisible === "function") setMinorBodyCategoryVisible("dwarf", e.target.checked);
});
document.getElementById("chkMinorAsteroids")?.addEventListener("change", (e) => {
  if (typeof setMinorBodyCategoryVisible === "function") setMinorBodyCategoryVisible("asteroid", e.target.checked);
});
document.getElementById("chkMinorComets")?.addEventListener("change", (e) => {
  if (typeof setMinorBodyCategoryVisible === "function") setMinorBodyCategoryVisible("comet", e.target.checked);
});
document.getElementById("chkMinorOrbits")?.addEventListener("change", (e) => {
  if (typeof setMinorOrbitsVisible === "function") setMinorOrbitsVisible(e.target.checked);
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

// הפעלה בטוחה במקרה שמודול hebcal סיים להיטען לפני app-ui.js
if (window.hebcal && typeof window.initHebrewCalendarUI === "function") {
  window.initHebrewCalendarUI();
}
