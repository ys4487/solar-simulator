/* =========================================================================
   app-ui.js — טבלת זמני היום, מעבר תצוגות, שעון 60fps, חיפוש ערים ואירועי ממשק
   ========================================================================= */

/* =========================================================================
   6. HALACHIC TABLE & DRAWER SYNC
   ========================================================================= */
let lastZmanimTableKey = "";
let activeZmanimProfile = "gra"; // "combined" | "gra" | "mga" | "baalHatanya"
let activeMgaCalcMode = "deg";   // "deg" (מעלות) | "min" (דקות שוות) | "both" (שניהם)
try {
  const savedProf = localStorage.getItem("solarSimZmanimProfile");
  if (savedProf === "combined" || savedProf === "gra" || savedProf === "mga" || savedProf === "baalHatanya") {
    activeZmanimProfile = savedProf;
  } else if (savedProf) {
    // תאימות לאחור למשתמשים ששמרו מזהה פרופיל קודם
    activeZmanimProfile = "gra";
    localStorage.setItem("solarSimZmanimProfile", "gra");
  }
  const savedMgaMode = localStorage.getItem("solarSimMgaCalcMode");
  if (savedMgaMode === "deg" || savedMgaMode === "min" || savedMgaMode === "both") {
    activeMgaCalcMode = savedMgaMode;
  }
} catch (e) {}

const ZMANIM_PROFILES_META = {
  combined: {
    heading: "לוח זמני היום (לוח משולב — מעלות השמש)",
    sub: "17 הזמנים היומיים במעלות — גר״א, מג״א (16.1° / 19.8°), גאונים, חזו״א ור״ת"
  },
  gra: {
    heading: "לוח זמני היום (שיטת הגר״א)",
    sub: "שעות זמניות לגר״א (הנץ–שקיעה) ומעלות 16.1° / 11.5° / 8.5° / חזו״א 9.28°"
  },
  mga: {
    heading: "לוח זמני היום (שיטת מג״א)",
    sub: "שעות זמניות מעלות השחר עד צאת הכוכבים (מעלות 16.1°/19.8° או דקות שוות 72/90)"
  },
  baalHatanya: {
    heading: "לוח זמני היום (שיטת בעל התניא — שו״ע הרב)",
    sub: "הנץ ושקיעה אמיתיים (1.583°-), עלות 16.9°-, משיכיר 10.2°-, צאת 6°-"
  }
};

const OMER_SEFIROT_7 = ["חסד", "גבורה", "תפארת", "נצח", "הוד", "יסוד", "מלכות"];
const OMER_SEFIROT_IN = ["שבחסד", "שבגבורה", "שבתפארת", "שבנצח", "שבהוד", "שביסוד", "שבמלכות"];

function getOmerDayForHebDate(hMonth, hDay) {
  if (hMonth === 1 && hDay >= 16 && hDay <= 30) return hDay - 15;       // ט״ז–ל׳ ניסן (1–15)
  if (hMonth === 2 && hDay >= 1 && hDay <= 29)  return 15 + hDay;       // א׳–כ״ט אייר (16–44)
  if (hMonth === 3 && hDay >= 1 && hDay <= 5)   return 44 + hDay;       // א׳–ה׳ סיוון (45–49)
  return 0;
}

function formatOmerHebrewText(n) {
  if (n < 1 || n > 49) return "";
  const onesDays = ["", "יום אחד", "שני ימים", "שלושה ימים", "ארבעה ימים", "חמישה ימים", "שישה ימים", "שבעה ימים", "שמונה ימים", "תשעה ימים", "עשרה ימים"];
  const teens = ["", "אחד עשר", "שנים עשר", "שלושה עשר", "ארבעה עשר", "חמישה עשר", "שישה עשר", "שבעה עשר", "שמונה עשר", "תשעה עשר"];
  const onesM = ["", "אחד", "שנים", "שלושה", "ארבעה", "חמישה", "שישה", "שבעה", "שמונה", "תשעה"];
  const tensM = ["", "", "עשרים", "שלושים", "ארבעים"];
  const weeksStr = ["", "שבוע אחד", "שני שבועות", "שלושה שבועות", "ארבעה שבועות", "חמישה שבועות", "שישה שבועות", "שבעה שבועות"];
  const remStr = ["", "ויום אחד", "ושני ימים", "ושלושה ימים", "וארבעה ימים", "וחמישה ימים", "ושישה ימים"];

  let dayPart;
  if (n <= 10) dayPart = onesDays[n];
  else if (n <= 19) dayPart = `${teens[n - 10]} יום`;
  else {
    const t = Math.floor(n / 10), o = n % 10;
    dayPart = o === 0 ? `${tensM[t]} יום` : `${onesM[o]} ו${tensM[t]} יום`;
  }

  if (n < 7) return `היום ${dayPart} לעומר`;
  const w = Math.floor(n / 7), r = n % 7;
  if (r === 0) return `היום ${dayPart}, שהם ${weeksStr[w]} לעומר`;
  return `היום ${dayPart}, שהם ${weeksStr[w]} ${remStr[r]} לעומר`;
}

function getOmerSefirahLabel(n) {
  if (n < 1 || n > 49) return "";
  const inner = OMER_SEFIROT_7[(n - 1) % 7];
  const outer = OMER_SEFIROT_IN[Math.floor((n - 1) / 7)];
  return `${inner} ${outer}`;
}

function getSeasonalHalachaInfo(dateObj, zmanim) {
  if (!window.hebcal || !window.hebcal.HDate) return null;
  try {
    const { HDate } = window.hebcal;
    const hdDay = new HDate(dateObj);
    const hdNight = hdDay.next();
    const dM = hdDay.getMonth(), dD = hdDay.getDate();
    const nM = hdNight.getMonth(), nD = hdNight.getDate();

    const isErevBedikatChametz = (dM === 1 && dD === 13);
    const isErevPesach = (dM === 1 && dD === 14);
    const omerDay = getOmerDayForHebDate(dM, dD);
    const omerNight = getOmerDayForHebDate(nM, nD);
    const tzaitForSeason = activeZmanimProfile === "baalHatanya"
      ? (zmanim.tzait6_0 ?? zmanim.tzait8_5)
      : zmanim.tzait8_5;
    const isAfterTzait = tzaitForSeason !== null && activeMinuteOfDay >= tzaitForSeason;

    return {
      hdDay, hdNight,
      isErevBedikatChametz,
      isErevPesach,
      isErevPesachOnShabbat: isErevPesach && dateObj.getDay() === 6,
      omerDay,
      omerNight,
      tzaitForSeason,
      isAfterTzait
    };
  } catch (e) {
    return null;
  }
}

function jumpToTableMinute(targetMin) {
  if (targetMin === null || isNaN(targetMin)) return;
  const normalizedMin = ((targetMin % 1440) + 1440) % 1440;
  activeMinuteOfDay = normalizedMin;
  sliderTime.value = Math.floor(normalizedMin);
  textClock.textContent = formatTime(normalizedMin, isRealTimeClock);
  toggleDrawer(false);
  refreshActiveView();
  updateHalachicTable();
}

function syncZmanimProfileButtonsUI() {
  document.querySelectorAll(".zmanim-profile-btn").forEach(btn => {
    const on = (btn.dataset.profile === activeZmanimProfile);
    btn.classList.toggle("bg-amber-600", on);
    btn.classList.toggle("text-white", on);
    btn.classList.toggle("font-bold", on);
    btn.classList.toggle("text-slate-300", !on);
    btn.classList.toggle("font-semibold", !on);
  });
  const mgaBar = document.getElementById("mgaCalcModeBar");
  if (mgaBar) {
    mgaBar.classList.toggle("hidden", activeZmanimProfile !== "mga");
  }
  document.querySelectorAll(".mga-mode-btn").forEach(btn => {
    const on = (btn.dataset.mgaMode === activeMgaCalcMode);
    btn.classList.toggle("bg-sky-600", on);
    btn.classList.toggle("text-white", on);
    btn.classList.toggle("font-bold", on);
    btn.classList.toggle("text-slate-300", !on);
    btn.classList.toggle("font-semibold", !on);
  });
}

function updateHalachicTable() {
  const zmanim = getHalachicTimes();
  const optElevEl = document.getElementById("optHorizonElev");
  if (optElevEl) optElevEl.textContent = `גובה אסטרונומי (${zmanim.elevationMeters} מ׳)`;

  if (horizonCalcMode === "topo" && zmanim.topoStatus === "missing" && typeof fetchTopographicHorizonProfile === "function") {
    fetchTopographicHorizonProfile(activeLocationKey, activeDate);
  }

  const customBoxEl = document.getElementById("customHorizonInputsBox");
  if (customBoxEl) {
    customBoxEl.classList.toggle("hidden", horizonCalcMode !== "custom");
    if (horizonCalcMode === "custom" && typeof getCustomHorizonForLoc === "function") {
      const ch = getCustomHorizonForLoc(activeLocationKey);
      const inE = document.getElementById("inputCustomEastDeg");
      const inW = document.getElementById("inputCustomWestDeg");
      if (inE && document.activeElement !== inE) inE.value = ch.eastDeg.toFixed(2);
      if (inW && document.activeElement !== inW) inW.value = ch.westDeg.toFixed(2);
    }
  }
  syncHorizonCalibUI();

  const topoBarEl = document.getElementById("topoHorizonStatusBar");
  const topoChartWrap = document.getElementById("topoProfileChartWrap");
  if (topoBarEl) {
    if (horizonCalcMode === "topo") {
      topoBarEl.classList.remove("hidden");
      if (zmanim.topoProfile) {
        const tp = zmanim.topoProfile;
        const fmtSide = (side, dirLabel, azDeg) => {
          if (!side) return "";
          const angStr = `${side.maxAppDeg >= 0 ? "+" : ""}${side.maxAppDeg.toFixed(2)}°`;
          const desc = side.isOpenSea
            ? `אופק פתוח / ים (${side.blockingDistKm} ק״מ)`
            : `רכס ב-${side.blockingDistKm} ק״מ (${side.blockingElevM} מ׳)`;
          return `${dirLabel} (${Math.round(azDeg)}°): <span dir="ltr" class="font-sci-fi text-amber-300">${angStr}</span> • ${desc}`;
        };
        const obsHNote = observerHeightAboveGroundM > 0 ? ` + ${observerHeightAboveGroundM} מ׳ גובה צופה` : "";
        topoBarEl.innerHTML = `⛰️ <strong class="text-emerald-300">פרופיל הרים אמיתי (39 נק׳/כיוון)</strong> (קרקע ${tp.obsElevDem} מ׳${obsHNote}) — ${fmtSide(tp.rise, "מזרח", tp.azRise)} &nbsp;|&nbsp; ${fmtSide(tp.set, "מערב", tp.azSet)} <span class="text-slate-400 text-[9px]">(<a href="https://open-meteo.com/" target="_blank" rel="noopener" class="underline hover:text-sky-300">Open-Meteo</a>)</span>`;
        if (topoChartWrap) {
          topoChartWrap.classList.remove("hidden");
          requestAnimationFrame(() => drawTopoProfileChart(tp, null));
        }
      } else if (zmanim.topoStatus === "error") {
        topoBarEl.innerHTML = `⚠️ לא ניתן לטעון פרופיל הרים (אין חיבור רשת) — מוצג גיבוי לפי גובה אסטרונומי (${zmanim.elevationMeters} מ׳).`;
        if (topoChartWrap) topoChartWrap.classList.add("hidden");
      } else {
        topoBarEl.innerHTML = `⛰️ מודד פרופיל הרים צפוף (50 מ׳–165 ק״מ) לאורך אזימוט הזריחה והשקיעה...`;
        if (topoChartWrap) topoChartWrap.classList.add("hidden");
      }
    } else if (horizonCalcMode === "custom" && zmanim.customHorizonAngles) {
      const ch = zmanim.customHorizonAngles;
      const fmtA = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}°`;
      topoBarEl.classList.remove("hidden");
      topoBarEl.innerHTML = `📐 <strong class="text-indigo-300">אופק מותאם אישית</strong> — מזרח (הנץ): <span dir="ltr" class="font-sci-fi text-amber-300">${fmtA(ch.eastDeg)}</span> &nbsp;|&nbsp; מערב (שקיעה): <span dir="ltr" class="font-sci-fi text-orange-300">${fmtA(ch.westDeg)}</span> <span class="text-slate-400">(משולב גם בלוח החודשי PDF/CSV)</span>`;
      if (topoChartWrap) {
        topoChartWrap.classList.remove("hidden");
        requestAnimationFrame(() => drawTopoProfileChart(zmanim.topoRefProfile || null, ch));
      }
    } else {
      topoBarEl.classList.add("hidden");
      if (topoChartWrap) topoChartWrap.classList.add("hidden");
    }
  }

  const seasonal = getSeasonalHalachaInfo(activeDate, zmanim);
  const fmtZ = (v) => (typeof formatZmanTime === "function" ? formatZmanTime(v) : formatTime(v, true));

  // באנר עונתי: ערב פסח (בדיקת חמץ + אכילה וביעור) וספירת העומר
  const seasonalEl = document.getElementById("seasonalHalachaBanner");
  if (seasonalEl) {
    if (!seasonal || (!seasonal.isErevBedikatChametz && !seasonal.isErevPesach && !seasonal.omerDay && !seasonal.omerNight)) {
      seasonalEl.classList.add("hidden");
    } else if (seasonal.isErevBedikatChametz) {
      seasonalEl.className = "px-3 py-2 border-b border-amber-500/35 bg-amber-950/30 text-[11px] leading-relaxed space-y-1";
      const tzMin = seasonal.tzaitForSeason;
      seasonalEl.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <strong class="text-amber-300">🕯️ אור לי״ד בניסן — ליל בדיקת חמץ!</strong>
          <button type="button" id="btnSeasonalJump1" class="px-2 py-0.5 rounded bg-amber-600/80 hover:bg-amber-500 text-slate-950 text-[10px] font-bold transition cursor-pointer">קפוץ לצאת הכוכבים (${fmtZ(tzMin)})</button>
        </div>
        <div class="text-[10px] text-slate-300">בדיקת חמץ מתחילה מיד בצאת הכוכבים. <button type="button" id="btnSeasonalNextErevPesach" class="text-sky-300 hover:text-white underline cursor-pointer">עבור ליום י״ד ניסן לזמני אכילת וביעור חמץ ↵</button></div>
      `;
      seasonalEl.querySelector("#btnSeasonalJump1")?.addEventListener("click", () => jumpToTableMinute(tzMin));
      seasonalEl.querySelector("#btnSeasonalNextErevPesach")?.addEventListener("click", () => adjustActiveDate(1));
    } else if (seasonal.isErevPesach) {
      seasonalEl.className = "px-3 py-2 border-b border-orange-500/40 bg-orange-950/30 text-[11px] leading-relaxed space-y-1";
      const isMgaDeg = (activeZmanimProfile === "mga" && activeMgaCalcMode === "deg");
      const eatTime = activeZmanimProfile === "baalHatanya"
        ? zmanim.achilatChametzBht
        : (activeZmanimProfile === "mga"
          ? (isMgaDeg ? zmanim.achilatChametzMga16 : zmanim.achilatChametzMga)
          : zmanim.achilatChametzGra);
      const burnTime = activeZmanimProfile === "baalHatanya"
        ? zmanim.biurChametzBht
        : (activeZmanimProfile === "mga"
          ? (isMgaDeg ? zmanim.biurChametzMga16 : zmanim.biurChametzMga)
          : zmanim.biurChametzGra);
      const profTag = activeZmanimProfile === "baalHatanya"
        ? "בעל התניא"
        : (activeZmanimProfile === "mga"
          ? (isMgaDeg ? "מג״א 16.1°" : "מג״א 72 דק׳")
          : (activeZmanimProfile === "combined" ? "משולב — גר״א ומג״א" : "גר״א"));
      const secondaryNote = activeZmanimProfile === "gra"
        ? `<span class="text-slate-400">(מג״א: אכילה <span dir="ltr" class="font-sci-fi">${fmtZ(zmanim.achilatChametzMga)}</span> • ביעור <span dir="ltr" class="font-sci-fi">${fmtZ(zmanim.biurChametzMga)}</span>)</span>`
        : (activeZmanimProfile === "combined"
          ? `<span class="text-slate-400">(מג״א 16.1°: אכילה <span dir="ltr" class="font-sci-fi">${fmtZ(zmanim.achilatChametzMga16)}</span> • ביעור <span dir="ltr" class="font-sci-fi">${fmtZ(zmanim.biurChametzMga16)}</span>)</span>`
          : "");
      const shabNote = seasonal.isErevPesachOnShabbat
        ? `<div class="text-[10px] text-amber-200 font-semibold">⚠️ ערב פסח שחל בשבת — ביעור החמץ מוקדם ליום שישי י״ג ניסן; סוף זמן אכילה וביטול בשבת בבוקר.</div>`
        : "";
      seasonalEl.innerHTML = `
        <div class="font-bold text-orange-300">🍞 ערב פסח (י״ד בניסן) — זמני חמץ (${profTag})</div>
        <div class="text-[10px] text-slate-200 flex flex-wrap gap-x-3 gap-y-0.5">
          <span>סוף אכילת חמץ: <strong dir="ltr" class="font-sci-fi text-amber-300">${fmtZ(eatTime)}</strong></span>
          <span>סוף ביעור חמץ: <strong dir="ltr" class="font-sci-fi text-orange-300">${fmtZ(burnTime)}</strong></span>
          ${secondaryNote}
        </div>
        ${shabNote}
      `;
    } else {
      // עונת ספירת העומר (ט״ו ניסן בערב עד ה׳ סיוון)
      seasonalEl.className = "px-3 py-2 border-b border-emerald-500/35 bg-emerald-950/25 text-[11px] leading-relaxed space-y-1.5";
      const activeOmerNum = (seasonal.isAfterTzait && seasonal.omerNight > 0)
        ? seasonal.omerNight
        : (seasonal.omerDay > 0 ? seasonal.omerDay : seasonal.omerNight);
      const pct = Math.min(100, Math.round((activeOmerNum / 49) * 100));
      const specialTag = activeOmerNum === 33
        ? ` <span class="px-1.5 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-500/40 text-[9px] font-bold">🔥 ל״ג בעומר</span>`
        : (activeOmerNum === 29 ? ` <span class="px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-500/40 text-[9px] font-bold">פסח שני</span>` : "");

      let mainLine = "";
      let subLine = "";
      if (seasonal.isAfterTzait && seasonal.omerNight > 0) {
        mainLine = `🌾 <strong class="text-emerald-300">ספירת העומר הלילה (יום ${seasonal.omerNight} מתוך 49):</strong>${specialTag}<div class="text-white font-bold mt-0.5">„${formatOmerHebrewText(seasonal.omerNight)}”</div>`;
        subLine = `<div class="text-[10px] text-emerald-200/85">ספירת היום: <strong>${getOmerSefirahLabel(seasonal.omerNight)}</strong></div>`;
      } else if (seasonal.omerDay > 0) {
        mainLine = `🌾 <strong class="text-emerald-300">ספירת העומר (יום ${seasonal.omerDay} מתוך 49):</strong>${specialTag}<div class="text-slate-100 font-semibold mt-0.5">„${formatOmerHebrewText(seasonal.omerDay)}” <span class="text-[10px] text-slate-400">(${getOmerSefirahLabel(seasonal.omerDay)})</span></div>`;
        if (seasonal.omerNight > 0) {
          subLine = `<div class="flex flex-wrap items-center justify-between gap-1 text-[10px] text-sky-200 pt-0.5">
            <span>הערב בצאת הכוכבים (<span dir="ltr" class="font-sci-fi text-amber-300">${fmtZ(seasonal.tzaitForSeason)}</span>): <strong>יום ${seasonal.omerNight}</strong> — ${formatOmerHebrewText(seasonal.omerNight)}</span>
            <button type="button" id="btnJumpOmerTzait" class="px-2 py-0.5 rounded bg-emerald-700/80 hover:bg-emerald-600 text-white text-[9px] font-bold transition cursor-pointer shrink-0">קפוץ לצאת ↵</button>
          </div>`;
        } else {
          subLine = `<div class="text-[10px] text-amber-300">🎉 הערב חג השבועות — סיום מניין 49 ימי העומר!</div>`;
        }
      } else {
        // יום ט״ו בניסן לפני צאת הכוכבים — הערב מתחילה ספירת העומר!
        mainLine = `🌾 <strong class="text-emerald-300">הערב מתחילה ספירת העומר! (ליל ט״ז בניסן — יום 1 מתוך 49)</strong>`;
        subLine = `<div class="flex flex-wrap items-center justify-between gap-1 text-[10px] text-sky-200">
          <span>בצאת הכוכבים (<span dir="ltr" class="font-sci-fi text-amber-300">${fmtZ(seasonal.tzaitForSeason)}</span>): <strong>„${formatOmerHebrewText(1)}”</strong> (${getOmerSefirahLabel(1)})</span>
          <button type="button" id="btnJumpOmerTzait" class="px-2 py-0.5 rounded bg-emerald-700/80 hover:bg-emerald-600 text-white text-[9px] font-bold transition cursor-pointer shrink-0">קפוץ לצאת ↵</button>
        </div>`;
      }

      seasonalEl.innerHTML = `
        ${mainLine}
        ${subLine}
        <div class="w-full h-1.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden mt-1">
          <div class="h-full rounded-full bg-gradient-to-l from-emerald-400 to-sky-400" style="width:${pct}%"></div>
        </div>
      `;
      seasonalEl.querySelector("#btnJumpOmerTzait")?.addEventListener("click", () => jumpToTableMinute(seasonal.tzaitForSeason));
    }
  }

  const chAng = zmanim.customHorizonAngles;
  const wxSig = (typeof zmanim.weatherRefrFactor === "number") ? zmanim.weatherRefrFactor.toFixed(4) : "1.0000";
  const topoSigKey = horizonCalcMode === "custom" && chAng
    ? `cust_${chAng.eastDeg.toFixed(2)}_${chAng.westDeg.toFixed(2)}`
    : (zmanim.topoProfile
      ? `${zmanim.topoProfile.hObsTotalM || zmanim.topoProfile.obsElevDem}_${zmanim.topoProfile.rise ? zmanim.topoProfile.rise.maxAppDeg.toFixed(2) : "x"}_${zmanim.topoProfile.set ? zmanim.topoProfile.set.maxAppDeg.toFixed(2) : "x"}`
      : zmanim.topoStatus);
  const seasonalKey = seasonal ? `${seasonal.isErevPesach ? 1 : 0}_${seasonal.omerNight}_${seasonal.isErevBedikatChametz ? 1 : 0}` : "0";
  const tableKey = `${activeLocationKey}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${horizonCalcMode}_${activeZmanimProfile}_${activeMgaCalcMode}_${seasonalKey}_${zmanim.elevationMeters}_${wxSig}_${topoSigKey}_${typeof Astronomy !== 'undefined' ? 1 : 0}`;

  if (tableKey !== lastZmanimTableKey) {
    lastZmanimTableKey = tableKey;
    const tbody = document.getElementById("tableZmanimBody");
    tbody.innerHTML = "";

    const eT = zmanim.elevTimes;
    const tp = zmanim.topoProfile;
    const wxSuffix = (typeof useCustomWeatherRefraction !== "undefined" && useCustomWeatherRefraction)
      ? ` • ${Math.round(weatherTempC)}°C/${Math.round(weatherPressureHpa)}hPa`
      : "";
    const riseMethodStr = (horizonCalcMode === "custom" && chAng)
      ? `אופק מותאם אישית (${chAng.eastDeg >= 0 ? "+" : ""}${chAng.eastDeg.toFixed(2)}°)${wxSuffix}`
      : ((horizonCalcMode === "topo" && tp && tp.rise)
        ? `נראה טופוגרפית (${tp.rise.maxAppDeg >= 0 ? "+" : ""}${tp.rise.maxAppDeg.toFixed(2)}° • ${tp.rise.isOpenSea ? "אופק פתוח" : tp.rise.blockingDistKm + " ק״מ"})${wxSuffix}`
        : ((horizonCalcMode !== "sea" && zmanim.elevationMeters > 0) ? `גובה אסטרונומי (${zmanim.elevationMeters} מ׳)${wxSuffix}` : `מישורי / גיאומטרי (0.833°-)${wxSuffix}`));
    const setMethodStr = (horizonCalcMode === "custom" && chAng)
      ? `אופק מותאם אישית (${chAng.westDeg >= 0 ? "+" : ""}${chAng.westDeg.toFixed(2)}°)${wxSuffix}`
      : ((horizonCalcMode === "topo" && tp && tp.set)
        ? `נראית טופוגרפית (${tp.set.maxAppDeg >= 0 ? "+" : ""}${tp.set.maxAppDeg.toFixed(2)}° • ${tp.set.isOpenSea ? "אופק פתוח" : tp.set.blockingDistKm + " ק״מ"})${wxSuffix}`
        : ((horizonCalcMode !== "sea" && zmanim.elevationMeters > 0) ? `גובה אסטרונומי (${zmanim.elevationMeters} מ׳)${wxSuffix}` : `מישורית / 0.833° מתחת לאופק${wxSuffix}`));
    const secTitle = (horizonCalcMode === "custom")
      ? "חישוב לפי אופק מותאם אישית"
      : ((horizonCalcMode === "topo" && tp) ? "חישוב לפי הנץ ושקיעה נראים טופוגרפית" : "חישוב אסטרונומי לפי גובה");
    const omerTzaitNote = (seasonal && seasonal.omerNight > 0) ? ` • 🌾 ספירת העומר (יום ${seasonal.omerNight})` : "";
    const bedikaNote = (seasonal && seasonal.isErevBedikatChametz) ? " • 🕯️ בדיקת חמץ" : "";

    let rows;
    if (activeZmanimProfile === "combined") {
      // לוח משולב — 17 הזמנים היומיים לפי מעלות השמש (גר״א, מג״א 16.1°/19.8°, גאונים, חזו״א ור״ת)
      rows = [
        { name: "עלות השחר א׳ (90 דק׳ במעלות)", method: "19.8° מתחת לאופק (לחומרא)", time: zmanim.alot19_8, hl: false },
        { name: "עלות השחר ב׳ (72 דק׳ במעלות)", method: "16.1° מתחת לאופק", time: zmanim.alot16, hl: false },
        { name: "זמן משיכיר (טלית ותפילין)", method: "11.5° מתחת לאופק (בברכה)", time: zmanim.misheyakir11_5, hl: true },
        { name: "הנץ החמה", method: riseMethodStr, time: zmanim.displaySunrise, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunrise !== zmanim.displaySunrise) ? zmanim.sunrise : null, hl: true },
        { name: "סוף זמן ק״ש לחומרא (19.8°)", method: "3 שעות זמניות (מ-19.8°- עד 19.8°-)", time: zmanim.shemaMga19_8, hl: false },
        { name: "סוף זמן ק״ש (מג״א 16.1°)", method: "3 שעות זמניות (מ-16.1°- עד 16.1°-)", time: zmanim.shemaMga16, hl: false },
        { name: "סוף זמן ק״ש (גר״א)", method: "3 שעות זמניות (מהנץ החמה)", time: zmanim.shemaGra, elevTime: eT?.shemaGra, hl: true },
        { name: "סוף זמן תפילה (מג״א 16.1°)", method: "4 שעות זמניות (מ-16.1°- עד 16.1°-)", time: zmanim.tefillahMga16, hl: false },
        { name: "סוף זמן תפילה (גר״א)", method: "4 שעות זמניות (מהנץ החמה)", time: zmanim.tefillahGra, elevTime: eT?.tefillahGra, hl: false },
        ...(seasonal && seasonal.isErevPesach ? [
          { name: "🍞 סוף אכילת חמץ (מג״א 16.1°)", method: "4 שעות זמניות (מעלות 16.1°)", time: zmanim.achilatChametzMga16, seasonalRow: true },
          { name: "🍞 סוף אכילת חמץ (גר״א)", method: "4 שעות זמניות (מהנץ החמה)", time: zmanim.achilatChametzGra, elevTime: eT?.achilatChametzGra, seasonalRow: true },
          { name: "🔥 סוף ביעור חמץ (מג״א 16.1°)", method: "5 שעות זמניות (מעלות 16.1°)", time: zmanim.biurChametzMga16, seasonalRow: true },
          { name: "🔥 סוף ביעור חמץ (גר״א)", method: "5 שעות זמניות (מהנץ החמה)", time: zmanim.biurChametzGra, elevTime: eT?.biurChametzGra, seasonalRow: true }
        ] : []),
        { name: "חצות היום והלילה", method: "שיא גובה השמש (דרום בדיוק)", time: zmanim.chatzot, hl: true },
        { name: "מנחה גדולה", method: "חצי שעה זמנית אחר חצות (גר״א)", time: zmanim.minchaGedola, elevTime: eT?.minchaGedola, hl: false },
        { name: "מנחה קטנה", method: "9.5 שעות זמניות מהנץ (גר״א)", time: zmanim.minchaKetana, elevTime: eT?.minchaKetana, hl: false },
        { name: "פלג המנחה", method: "10.75 שעות זמניות מהנץ (גר״א)", time: zmanim.plagHaMincha, elevTime: eT?.plagHaMincha, hl: false },
        { name: "שקיעת החמה", method: setMethodStr, time: zmanim.displaySunset, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunset !== zmanim.displaySunset) ? zmanim.sunset : null, hl: true },
        { name: "צאת הכוכבים (גאונים)", method: `8.5° מתחת לאופק (3 כוכבים בינוניים)${omerTzaitNote}${bedikaNote}`, time: zmanim.tzait8_5, hl: true },
        { name: "צאת הכוכבים (חזו״א)", method: "9.28° מתחת לאופק (~40 דק׳ בימי השוויון)", time: zmanim.tzait9_28, hl: false },
        { name: "צאת הכוכבים (ר״ת)", method: "72 דקות רגילות אחר שקיעה", time: zmanim.tzaitRT, elevTime: eT?.tzaitRT, hl: false }
      ];
    } else if (activeZmanimProfile === "mga") {
      const showDeg = (activeMgaCalcMode === "deg" || activeMgaCalcMode === "both");
      const showMin = (activeMgaCalcMode === "min" || activeMgaCalcMode === "both");
      rows = [
        ...(showDeg ? [
          { name: "עלות השחר (90 דק׳ במעלות)", method: "19.8° מתחת לאופק (לחומרא)", time: zmanim.alot19_8, hl: false }
        ] : []),
        ...(showMin ? [
          { name: "עלות השחר (90 דק׳ שוות)", method: "90 דקות שעון לפני הנץ (לחומרא)", time: zmanim.alot90min, hl: false },
          { name: "עלות השחר (מג״א 72 דק׳)", method: "72 דקות שעון לפני הנץ", time: zmanim.alot72min, elevTime: eT?.alot72min, hl: true }
        ] : []),
        ...(showDeg ? [
          { name: "עלות השחר (מג״א 16.1°)", method: "16.1° מתחת לאופק (72 דק׳ במעלות)", time: zmanim.alot16, hl: activeMgaCalcMode === "deg" }
        ] : []),
        { name: "זמן משיכיר (מג״א / משנ״ב)", method: "11.0° מתחת לאופק (טלית ותפילין)", time: zmanim.misheyakir11_0, hl: false },
        { name: "הנץ החמה", method: riseMethodStr, time: zmanim.displaySunrise, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunrise !== zmanim.displaySunrise) ? zmanim.sunrise : null, hl: true },
        ...(showDeg ? [
          { name: "סוף זמן ק״ש לחומרא (19.8°)", method: "3 שעות זמניות (מ-19.8°- עד 19.8°-)", time: zmanim.shemaMga19_8, hl: false }
        ] : []),
        ...(showMin ? [
          { name: "סוף זמן ק״ש (מג״א 72 דק׳)", method: "3 שעות זמניות (מעלות 72 עד צאת 72)", time: zmanim.shemaMga, elevTime: eT?.shemaMga, hl: true }
        ] : []),
        ...(showDeg ? [
          { name: "סוף זמן ק״ש (מג״א 16.1°)", method: "3 שעות זמניות (מ-16.1°- עד 16.1°-)", time: zmanim.shemaMga16, hl: activeMgaCalcMode === "deg" }
        ] : []),
        ...(showMin ? [
          { name: "סוף זמן תפילה (מג״א 72 דק׳)", method: "4 שעות זמניות (מעלות 72 עד צאת 72)", time: zmanim.tefillahMga, elevTime: eT?.tefillahMga, hl: true }
        ] : []),
        ...(showDeg ? [
          { name: "סוף זמן תפילה (מג״א 16.1°)", method: "4 שעות זמניות (מ-16.1°- עד 16.1°-)", time: zmanim.tefillahMga16, hl: activeMgaCalcMode === "deg" }
        ] : []),
        ...(seasonal && seasonal.isErevPesach ? [
          ...(showMin ? [
            { name: "🍞 סוף אכילת חמץ (מג״א 72 דק׳)", method: "4 שעות זמניות (מג״א 72 דק׳)", time: zmanim.achilatChametzMga, elevTime: eT?.achilatChametzMga, seasonalRow: true },
            { name: "🔥 סוף ביעור חמץ (מג״א 72 דק׳)", method: "5 שעות זמניות (מג״א 72 דק׳)", time: zmanim.biurChametzMga, elevTime: eT?.biurChametzMga, seasonalRow: true }
          ] : []),
          ...(showDeg ? [
            { name: "🍞 סוף אכילת חמץ (מג״א 16.1°)", method: "4 שעות זמניות (מעלות 16.1°)", time: zmanim.achilatChametzMga16, seasonalRow: true },
            { name: "🔥 סוף ביעור חמץ (מג״א 16.1°)", method: "5 שעות זמניות (מעלות 16.1°)", time: zmanim.biurChametzMga16, seasonalRow: true }
          ] : [])
        ] : []),
        { name: "חצות היום והלילה", method: "שיא גובה השמש (דרום בדיוק)", time: zmanim.chatzot, hl: true },
        ...(showMin ? [
          { name: "מנחה גדולה (מג״א 72 דק׳)", method: "6.5 שעות זמניות מעלות 72 (מינ׳ 30 דק׳)", time: zmanim.minchaGedolaMga, elevTime: eT?.minchaGedolaMga, hl: false },
          { name: "מנחה קטנה (מג״א 72 דק׳)", method: "9.5 שעות זמניות מעלות 72", time: zmanim.minchaKetanaMga, elevTime: eT?.minchaKetanaMga, hl: false },
          { name: "פלג המנחה (מג״א 72 דק׳)", method: "10.75 שעות זמניות מעלות 72", time: zmanim.plagHaMinchaMga, elevTime: eT?.plagHaMinchaMga, hl: false }
        ] : []),
        ...(showDeg ? [
          { name: "מנחה גדולה (מג״א 16.1°)", method: "6.5 שעות זמניות מ-16.1°- (מינ׳ 30 דק׳)", time: zmanim.minchaGedolaMga16, hl: false },
          { name: "מנחה קטנה (מג״א 16.1°)", method: "9.5 שעות זמניות מ-16.1°-", time: zmanim.minchaKetanaMga16, hl: false },
          { name: "פלג המנחה (מג״א 16.1°)", method: "10.75 שעות זמניות מ-16.1°-", time: zmanim.plagHaMinchaMga16, hl: false }
        ] : []),
        { name: "שקיעת החמה", method: setMethodStr, time: zmanim.displaySunset, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunset !== zmanim.displaySunset) ? zmanim.sunset : null, hl: true },
        { name: "צאת הכוכבים (3 כוכבים)", method: `8.5° מתחת לאופק${omerTzaitNote}${bedikaNote}`, time: zmanim.tzait8_5, hl: true },
        { name: "צאת הכוכבים (חזו״א)", method: "9.28° מתחת לאופק (~40 דק׳ בימי השוויון)", time: zmanim.tzait9_28, hl: false },
        ...(showMin ? [
          { name: "צאת הכוכבים (ר״ת / מג״א 72 דק׳)", method: "72 דקות רגילות אחר שקיעה", time: zmanim.tzaitRT, elevTime: eT?.tzaitRT, hl: true }
        ] : []),
        ...(showDeg ? [
          { name: "צאת הכוכבים (ר״ת / מג״א 16.1°)", method: "16.1° מתחת לאופק (72 דק׳ במעלות)", time: zmanim.tzait16_1, hl: activeMgaCalcMode === "deg" }
        ] : [])
      ];
    } else if (activeZmanimProfile === "baalHatanya") {
      rows = [
        { name: "עלות השחר (בעל התניא)", method: "16.9° מתחת לאופק (שו״ע הרב)", time: zmanim.alot16_9, hl: true },
        { name: "זמן משיכיר (טלית ותפילין)", method: "10.2° מתחת לאופק (בעל התניא)", time: zmanim.misheyakir10_2, hl: true },
        { name: "הנץ החמה האמיתי (ב״ה)", method: "1.583° מתחת לאופק (בסיס השעות)", time: zmanim.baalHatanyaSunrise, hl: true },
        { name: "הנץ החמה הנראה", method: riseMethodStr, time: zmanim.displaySunrise, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunrise !== zmanim.displaySunrise) ? zmanim.sunrise : null, hl: false },
        { name: "סוף זמן ק״ש (בעל התניא)", method: "3 שעות זמניות (מהנץ האמיתי)", time: zmanim.shemaBht, hl: true },
        { name: "סוף זמן תפילה (בעל התניא)", method: "4 שעות זמניות (מהנץ האמיתי)", time: zmanim.tefillahBht, hl: false },
        ...(seasonal && seasonal.isErevPesach ? [
          { name: "🍞 סוף אכילת חמץ (ב״ה)", method: "4 שעות זמניות (בעל התניא)", time: zmanim.achilatChametzBht, seasonalRow: true },
          { name: "🔥 סוף ביעור חמץ (ב״ה)", method: "5 שעות זמניות (בעל התניא)", time: zmanim.biurChametzBht, seasonalRow: true }
        ] : []),
        { name: "חצות היום והלילה", method: "שיא גובה השמש (דרום בדיוק)", time: zmanim.chatzot, hl: true },
        { name: "מנחה גדולה (בעל התניא)", method: "חצי שעה זמנית אחר חצות (מינ׳ 30 דק׳)", time: zmanim.minchaGedolaBht, hl: false },
        { name: "מנחה קטנה (בעל התניא)", method: "9.5 שעות זמניות מהנץ האמיתי", time: zmanim.minchaKetanaBht, hl: false },
        { name: "פלג המנחה (בעל התניא)", method: "10.75 שעות זמניות מהנץ האמיתי", time: zmanim.plagHaMinchaBht, hl: false },
        { name: "שקיעת החמה הנראית", method: setMethodStr, time: zmanim.displaySunset, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunset !== zmanim.displaySunset) ? zmanim.sunset : null, hl: false },
        { name: "שקיעה אמיתית (בעל התניא)", method: "1.583° מתחת לאופק (סוף היום)", time: zmanim.baalHatanyaSunset, hl: true },
        { name: "צאת הכוכבים (בעל התניא)", method: `6.0° מתחת לאופק (3 כוכבים בינוניים)${omerTzaitNote}${bedikaNote}`, time: zmanim.tzait6_0, hl: true },
        { name: "צאת השבת / כוכבים קטנים", method: "8.5° מתחת לאופק (לחומרא)", time: zmanim.tzait8_5, hl: false }
      ];
    } else {
      // שיטת הגר״א (+ הפניית מג״א לחומרא בק״ש וחמץ, וצאת חזו״א)
      rows = [
        { name: "עלות השחר (מעלות)", method: "16.1° מתחת לאופק (72 דק׳ במעלות)", time: zmanim.alot16, hl: false },
        { name: "עלות השחר (דקות)", method: "72 דקות שוות לפני הנץ", time: zmanim.alot72min, elevTime: eT?.alot72min, hl: false },
        { name: "זמן משיכיר", method: "11.5° (ציצית ותפילין בברכה)", time: zmanim.misheyakir11_5, hl: true },
        { name: "הנץ החמה", method: riseMethodStr, time: zmanim.displaySunrise, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunrise !== zmanim.displaySunrise) ? zmanim.sunrise : null, hl: true },
        { name: "סוף זמן ק\"ש (מג\"א)", method: "3 שעות זמניות (מעלות השחר)", time: zmanim.shemaMga, elevTime: eT?.shemaMga, hl: false },
        { name: "סוף זמן ק\"ש (גר\"א)", method: "3 שעות זמניות (מהנץ החמה)", time: zmanim.shemaGra, elevTime: eT?.shemaGra, hl: true },
        { name: "סוף זמן תפילה (גר\"א)", method: "4 שעות זמניות (מהנץ החמה)", time: zmanim.tefillahGra, elevTime: eT?.tefillahGra, hl: false },
        ...(seasonal && seasonal.isErevPesach ? [
          { name: "🍞 סוף אכילת חמץ (מג״א)", method: "4 שעות זמניות (מעלות 72 דק׳)", time: zmanim.achilatChametzMga, elevTime: eT?.achilatChametzMga, seasonalRow: true },
          { name: "🍞 סוף אכילת חמץ (גר״א)", method: "4 שעות זמניות (מהנץ החמה)", time: zmanim.achilatChametzGra, elevTime: eT?.achilatChametzGra, seasonalRow: true },
          { name: "🔥 סוף ביעור חמץ (מג״א)", method: "5 שעות זמניות (מעלות 72 דק׳)", time: zmanim.biurChametzMga, elevTime: eT?.biurChametzMga, seasonalRow: true },
          { name: "🔥 סוף ביעור חמץ (גר״א)", method: "5 שעות זמניות (מהנץ החמה)", time: zmanim.biurChametzGra, elevTime: eT?.biurChametzGra, seasonalRow: true }
        ] : []),
        { name: "חצות היום והלילה", method: "שיא גובה השמש (דרום בדיוק)", time: zmanim.chatzot, hl: true },
        { name: "מנחה גדולה", method: "חצי שעה זמנית אחר חצות", time: zmanim.minchaGedola, elevTime: eT?.minchaGedola, hl: false },
        { name: "מנחה קטנה", method: "9.5 שעות זמניות מהנץ", time: zmanim.minchaKetana, elevTime: eT?.minchaKetana, hl: false },
        { name: "פלג המנחה", method: "10.75 שעות זמניות מהנץ", time: zmanim.plagHaMincha, elevTime: eT?.plagHaMincha, hl: false },
        { name: "שקיעת החמה", method: setMethodStr, time: zmanim.displaySunset, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunset !== zmanim.displaySunset) ? zmanim.sunset : null, hl: true },
        { name: "בין השמשות", method: "משקיעה עד 8.5° מתחת לאופק", time: zmanim.sunset, isRange: true, end: zmanim.tzait8_5 },
        { name: "צאת הכוכבים (גאונים)", method: `8.5° מתחת לאופק (3 כוכבים בינוניים)${omerTzaitNote}${bedikaNote}`, time: zmanim.tzait8_5, hl: true },
        { name: "צאת הכוכבים (חזו״א)", method: "9.28° מתחת לאופק (~40 דק׳ בימי השוויון)", time: zmanim.tzait9_28, hl: false },
        { name: "צאת הכוכבים (ר\"ת)", method: "72 דקות רגילות אחר שקיעה", time: zmanim.tzaitRT, elevTime: eT?.tzaitRT, hl: false }
      ];
    }

    rows.forEach(r => {
      const targetMin = r.isRange
        ? (r.time !== null && r.end !== null ? (r.time + r.end) / 2 : null)
        : r.time;
      const isClickable = targetMin !== null && !isNaN(targetMin);

      const tr = document.createElement("tr");
      const baseClass = r.seasonalRow
        ? "bg-orange-950/40 hover:bg-orange-900/55 text-orange-100"
        : (r.hl
          ? "bg-sky-950/30 hover:bg-sky-900/50 text-slate-100"
          : "hover:bg-slate-800/70 text-slate-300");
      tr.className = `${baseClass} ${isClickable ? "cursor-pointer transition" : ""}`;

      if (isClickable) {
        tr.title = "לחץ לקפיצה לשעה זו";
        tr.addEventListener("click", () => jumpToTableMinute(targetMin));
      }

      const tdName = document.createElement("td");
      tdName.className = "p-2 font-semibold";
      tdName.textContent = r.name;

      const tdMethod = document.createElement("td");
      tdMethod.className = "p-2 text-slate-400 text-[10px]";
      tdMethod.textContent = r.method;

      const tdTime = document.createElement("td");
      tdTime.className = `p-2 text-left font-sci-fi font-bold ${r.seasonalRow ? "text-orange-300" : "text-amber-300"} whitespace-nowrap tabular-nums`;
      if (r.isRange) {
        tdTime.textContent = `${fmtZ(r.time)} - ${fmtZ(r.end)}`;
      } else if (r.seaRefTime !== null && r.seaRefTime !== undefined) {
        tdTime.innerHTML = `<span class="text-slate-400 text-[10px] font-normal ml-1.5" title="זמן מישורי (גובה הים)">(${fmtZ(r.seaRefTime)})</span><span class="${horizonCalcMode === "topo" && tp ? "text-emerald-300" : "text-amber-300"}">${fmtZ(r.time)}</span>`;
      } else if (r.elevTime !== null && r.elevTime !== undefined) {
        tdTime.innerHTML = `<span class="text-cyan-300 text-[10px] font-normal ml-1.5" title="${secTitle}">(${fmtZ(r.elevTime)})</span><span>${fmtZ(r.time)}</span>`;
      } else {
        tdTime.textContent = fmtZ(r.time);
      }

      tr.appendChild(tdName);
      tr.appendChild(tdMethod);
      tr.appendChild(tdTime);
      tbody.appendChild(tr);
    });
  }

  d3.select("#statDeclination").text(`${zmanim.dec >= 0 ? '+' : ''}${zmanim.dec.toFixed(1)}°`);
  d3.select("#statEoT").text(`${zmanim.eot >= 0 ? '+' : ''}${zmanim.eot.toFixed(1)} דק'`);
  if (zmanim.dayGra !== null && !isNaN(zmanim.dayGra)) {
    const dH = Math.floor(zmanim.dayGra / 60);
    const dM = Math.floor(zmanim.dayGra % 60);
    d3.select("#statDayLength").text(`${dH}:${String(dM).padStart(2, '0')} ש'`);
  } else {
    d3.select("#statDayLength").text("--:--");
  }
  d3.select("#statMaxAlt").text(`${zmanim.maxAlt.toFixed(1)}°`);
  d3.select("#statShaaGra").text(zmanim.shaaGra !== null ? `${zmanim.shaaGra.toFixed(2)} דק'` : "--");
  d3.select("#statShaaMga").text(zmanim.shaaMga !== null ? `${zmanim.shaaMga.toFixed(2)} דק'` : "--");
  d3.select("#statMoonPhase").text(`${Math.round(zmanim.moonFraction * 100)}% (${zmanim.moonPhaseLabel})`);
  d3.select("#statMoonAge").text(`${zmanim.moonAge.toFixed(1)} ימים`);

  syncMobileRibbonClock(activeMinuteOfDay);
  const locName = LOCATIONS[activeLocationKey].name;
  updateHeaderCityBadge();
  d3.select("#badgeCurrentCityTable").text(locName);

  let badgeLabel = "לילה";
  let badgeClass = "bg-indigo-950 text-indigo-300 border-indigo-700";
  if (zmanim.alot16 !== null && zmanim.misheyakir11_5 !== null && activeMinuteOfDay >= zmanim.alot16 && activeMinuteOfDay < zmanim.misheyakir11_5) {
    badgeLabel = "עלות השחר (16.1°-)";
    badgeClass = "bg-amber-950 text-amber-300 border-amber-600";
  } else if (zmanim.misheyakir11_5 !== null && zmanim.sunrise !== null && activeMinuteOfDay >= zmanim.misheyakir11_5 && activeMinuteOfDay < zmanim.sunrise) {
    badgeLabel = "משיכיר (ציצית ותפילין)";
    badgeClass = "bg-cyan-950 text-cyan-300 border-cyan-600";
  } else if (zmanim.sunrise !== null && zmanim.sunset !== null && activeMinuteOfDay >= zmanim.sunrise && activeMinuteOfDay < zmanim.sunset) {
    badgeLabel = "יום (מעל האופק)";
    badgeClass = "bg-emerald-950 text-emerald-300 border-emerald-600";
  } else if (zmanim.sunset !== null && zmanim.tzait8_5 !== null && activeMinuteOfDay >= zmanim.sunset && activeMinuteOfDay < zmanim.tzait8_5) {
    badgeLabel = "בין השמשות";
    badgeClass = "bg-rose-950 text-rose-300 border-rose-600";
  }

  const badge = document.getElementById("badgeCurrentState");
  badge.textContent = badgeLabel;
  badge.className = `inline-block min-w-[165px] text-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${badgeClass}`;

  const isAfterSunset = Boolean(zmanim.sunset !== null && activeMinuteOfDay >= zmanim.sunset);
  if (typeof updateHebrewDateUI === "function") updateHebrewDateUI(isAfterSunset);
  if (typeof updateTekufotPanel === "function") updateTekufotPanel();
  if (typeof refreshSelectedEclipseForActiveCity === "function") refreshSelectedEclipseForActiveCity();
  if (typeof renderPhenomenaList === "function") renderPhenomenaList(false);
  if (typeof updateChazalSkyDrawerList === "function") updateChazalSkyDrawerList(false);
  if (typeof syncGlobalCrescentMapOnDateOrCityChange === "function") syncGlobalCrescentMapOnDateOrCityChange();
  if (typeof renderRambamKhPanel === "function") renderRambamKhPanel(false);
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
  const zoomRailEl = document.getElementById("horizonZoomRail");
  if (typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);
  document.getElementById("skySearchPanel")?.classList.add("hidden");
  document.getElementById("obsToolsPanel")?.classList.add("hidden");
  if (viewName !== "solar") {
    if (typeof isInterstellarMode !== "undefined" && isInterstellarMode && typeof exitInterstellar3DMode === "function") {
      exitInterstellar3DMode(true);
    }
    if (typeof updateSpaceScaleBadgeUI === "function") updateSpaceScaleBadgeUI(null, 0);
  }

  if (viewName === "solar") {
    exitGroundHorizonMode();
    if (orbitMenuWrapperEl && solarBtnRow) {
      solarBtnRow.appendChild(orbitMenuWrapperEl);
    }
    solarControls.classList.remove("hidden");
    if (horizonControls) horizonControls.classList.add("hidden");
    if (zoomRailEl) zoomRailEl.classList.add("hidden");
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
    if (zoomRailEl) zoomRailEl.classList.remove("hidden");
    if (toggleHudBtn) toggleHudBtn.classList.remove("hidden");
    enterGroundHorizonMode();
    if (typeof applySharedLayerPrefsForMode === "function") applySharedLayerPrefsForMode("horizon");
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
  } else {
    exitGroundHorizonMode();
    if (typeof toggleAstroInfoPanel === "function") toggleAstroInfoPanel(false);
    solarControls.classList.add("hidden");
    if (horizonControls) horizonControls.classList.add("hidden");
    if (zoomRailEl) zoomRailEl.classList.add("hidden");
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
let drawerResetTimer = null;

function resetDrawerAccordions() {
  if (!infoDrawer) return;
  infoDrawer.querySelectorAll("details[open]").forEach(d => { d.open = false; });
  const scrollArea = infoDrawer.querySelector(".overflow-y-auto");
  if (scrollArea) scrollArea.scrollTop = 0;
}

function toggleDrawer(force) {
  const prevOpen = isDrawerOpen;
  isDrawerOpen = typeof force === "boolean" ? force : !isDrawerOpen;
  if (isDrawerOpen) {
    if (drawerResetTimer) {
      clearTimeout(drawerResetTimer);
      drawerResetTimer = null;
      resetDrawerAccordions();
    }
    infoDrawer.classList.remove("drawer-hidden");
    const scrollArea = infoDrawer.querySelector(".overflow-y-auto");
    if (scrollArea) scrollArea.scrollTop = 0;
    btnDrawerLabel.textContent = "סגור לוח";
  } else {
    infoDrawer.classList.add("drawer-hidden");
    btnDrawerLabel.textContent = "לוחות בקרה, זמנים והלכה";
    if (prevOpen || infoDrawer.querySelector("details[open]")) {
      if (drawerResetTimer) clearTimeout(drawerResetTimer);
      drawerResetTimer = setTimeout(() => {
        drawerResetTimer = null;
        if (!isDrawerOpen) resetDrawerAccordions();
      }, 950);
    }
  }
}

// --- ניהול 2 לשוניות לוח הבקרה (זמנים והלכה / אסטרונומיה ואירועים) ---
let activeDrawerTab = "halacha";
try {
  const savedDrawerTab = localStorage.getItem("solarSimDrawerTab");
  if (savedDrawerTab === "halacha" || savedDrawerTab === "astro") activeDrawerTab = savedDrawerTab;
} catch (e) {}

function setDrawerActiveTab(tabName) {
  const nextTab = (tabName === "astro") ? "astro" : "halacha";
  activeDrawerTab = nextTab;
  try { localStorage.setItem("solarSimDrawerTab", activeDrawerTab); } catch (e) {}

  document.querySelectorAll(".drawer-tab-btn").forEach(btn => {
    const on = (btn.dataset.drawerTab === activeDrawerTab);
    const activeBg = activeDrawerTab === "astro" ? "bg-sky-600" : "bg-amber-600";
    btn.classList.remove("bg-amber-600", "bg-sky-600", "text-white", "font-bold", "shadow", "text-slate-300", "font-semibold");
    if (on) {
      btn.classList.add(activeBg, "text-white", "font-bold", "shadow");
    } else {
      btn.classList.add("text-slate-300", "font-semibold");
    }
  });

  document.getElementById("drawerTabPanel_halacha")?.classList.toggle("hidden", activeDrawerTab !== "halacha");
  document.getElementById("drawerTabPanel_astro")?.classList.toggle("hidden", activeDrawerTab !== "astro");

  if (activeDrawerTab === "astro") {
    if (typeof renderPhenomenaList === "function") renderPhenomenaList(false);
    if (typeof updateChazalSkyDrawerList === "function") updateChazalSkyDrawerList(false);
  }
}

document.querySelectorAll(".drawer-tab-btn").forEach(btn => {
  btn.addEventListener("click", () => setDrawerActiveTab(btn.dataset.drawerTab));
});
setDrawerActiveTab(activeDrawerTab);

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
const mobileRibbonClockHint = document.getElementById("mobileRibbonClockHint");
function syncMobileRibbonClock(minVal) {
  if (mobileRibbonClockHint && typeof formatTime === "function") {
    mobileRibbonClockHint.textContent = formatTime(minVal, false);
  }
}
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
  if (gModal && !gModal.classList.contains("hidden")) return;
  if (typeof isFullGuideOpen !== "undefined" && isFullGuideOpen) return;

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

// --- ארבע התקופות המדויקות (אסטרונומית / שמואל / רב אדא) ומחזור ברכת החמה ---
let activeTekufahMethod = "astro"; // "astro" | "shmuel" | "ravAda"
let lastTekufotRenderKey = "";
let lastTekufotData = null;
let lastBirkatHaChamaData = null;

function updateTekufotPanel(force = false) {
  if (typeof getAllTekufotForHebrewYear !== "function" || typeof utcMsToLocationDateAndMin !== "function") return;

  let hYear = activeDate.getFullYear() + 3760;
  let hYearLabel = `${activeDate.getFullYear()}`;
  if (window.hebcal && window.hebcal.HDate) {
    const hd = new window.hebcal.HDate(activeDate);
    hYear = hd.getFullYear();
    hYearLabel = typeof window.hebcal.gematriya === "function" ? window.hebcal.gematriya(hYear) : `${hYear}`;
  } else if (activeDate.getMonth() >= 8) {
    hYear += 1;
  }

  const hasAstroSeasons = typeof Astronomy !== "undefined" && typeof Astronomy.Seasons === "function" ? 1 : 0;
  const hasHebcal = window.hebcal && window.hebcal.HDate ? 1 : 0;
  const renderKey = `${hYear}_${activeLocationKey}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${activeTekufahMethod}_${hasAstroSeasons}_${hasHebcal}`;
  if (!force && renderKey === lastTekufotRenderKey) return;
  lastTekufotRenderKey = renderKey;

  const data = getAllTekufotForHebrewYear(hYear);
  lastTekufotData = data;

  const yearBadge = document.getElementById("tekufotYearBadge");
  if (yearBadge) yearBadge.textContent = hYearLabel;

  const methodSet = data[activeTekufahMethod] || data.astro;
  const seasonKeys = ["nissan", "tammuz", "tishrei", "tevet"];
  const fmtDMY = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const dowShort = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "שבת"];

  seasonKeys.forEach(sk => {
    const item = methodSet[sk];
    if (!item) return;
    const locDt = utcMsToLocationDateAndMin(item.utcMs, activeLocationKey);
    const timeEl = document.getElementById(`tekufahTime_${sk}`);
    const hebEl = document.getElementById(`tekufahHeb_${sk}`);
    if (timeEl) {
      timeEl.textContent = `${fmtDMY(locDt.date)} • ${formatTime(locDt.minuteOfDay)}`;
      timeEl.title = item.jmtTime ? `שעת התקופה הממוצעת בירושלים (JMT): ${item.jmtTime}` : "זמן אסטרונומי מדויק בשעון העיר הפעילה";
    }
    if (hebEl) {
      let hStr = `יום ${dowShort[locDt.date.getDay()]}`;
      if (window.hebcal && window.hebcal.HDate) {
        const hd = new window.hebcal.HDate(locDt.date);
        hStr = `יום ${dowShort[locDt.date.getDay()]}, ${hd.renderGematriya(true)}`;
      }
      hebEl.textContent = hStr;
    }
  });

  // השוואה קומפקטית של תקופת ניסן בין שלוש השיטות (מדגימה את הפער ההיסטורי ביניהן)
  const cmpEl = document.getElementById("tekufotCompareBox");
  if (cmpEl) {
    const aN = utcMsToLocationDateAndMin(data.astro.nissan.utcMs, activeLocationKey);
    const rN = utcMsToLocationDateAndMin(data.ravAda.nissan.utcMs, activeLocationKey);
    const sN = utcMsToLocationDateAndMin(data.shmuel.nissan.utcMs, activeLocationKey);
    const diffRaDays = ((data.ravAda.nissan.utcMs - data.astro.nissan.utcMs) / 86400000).toFixed(1);
    const diffShDays = ((data.shmuel.nissan.utcMs - data.astro.nissan.utcMs) / 86400000).toFixed(1);
    const fmtShort = (ld) => `${String(ld.date.getDate()).padStart(2, "0")}/${String(ld.date.getMonth() + 1).padStart(2, "0")} ${formatTime(ld.minuteOfDay)}`;
    cmpEl.innerHTML =
      `<div class="font-bold text-slate-200 mb-0.5">השוואת תקופת ניסן (${hYearLabel}):</div>` +
      `☀️ אסטרונומית: <span dir="ltr" class="font-sci-fi text-emerald-300">${fmtShort(aN)}</span><br>` +
      `📐 רב אדא: <span dir="ltr" class="font-sci-fi text-sky-300">${fmtShort(rN)}</span> <span class="text-slate-400">(${Number(diffRaDays) >= 0 ? "+" : ""}${diffRaDays} ימים)</span><br>` +
      `📜 שמואל: <span dir="ltr" class="font-sci-fi text-amber-300">${fmtShort(sN)}</span> <span class="text-slate-400">(${Number(diffShDays) >= 0 ? "+" : ""}${diffShDays} ימים)</span>`;
  }

  // מחזור החמה (28 שנים) וברכת החמה
  const bhEl = document.getElementById("birkatHaChamaText");
  const bhBtnLbl = document.getElementById("labelJumpBirkatHaChama");
  if (bhEl && typeof getBirkatHaChamaInfo === "function") {
    const bh = getBirkatHaChamaInfo(activeDate, hYear, activeLocationKey);
    lastBirkatHaChamaData = bh;

    let nextHebStr = `${bh.nextHYear}`;
    if (window.hebcal && window.hebcal.HDate) {
      nextHebStr = new window.hebcal.HDate(bh.blessingDate).renderGematriya(true);
    }
    const gStr = fmtDMY(bh.blessingDate);
    let countdownStr;
    if (bh.isToday) {
      countdownStr = `<span class="text-emerald-300 font-bold">היום בבוקר! 🎉</span>`;
    } else if (bh.daysUntil > 0) {
      const yrs = Math.floor(bh.daysUntil / 365.2425);
      const remD = Math.max(0, Math.round(bh.daysUntil - yrs * 365.2425));
      countdownStr = yrs > 0
        ? `עוד <span class="font-sci-fi text-amber-300">${yrs}</span> שנים ו-<span class="font-sci-fi text-amber-300">${remD}</span> ימים (${bh.daysUntil.toLocaleString()} ימים)`
        : `עוד <span class="font-sci-fi text-amber-300">${bh.daysUntil}</span> ימים`;
    } else {
      countdownStr = `חלף לפני ${Math.abs(bh.daysUntil).toLocaleString()} ימים`;
    }

    bhEl.innerHTML =
      `<strong class="text-amber-300">☀️ מחזור החמה (שמואל):</strong> מחזור <span class="font-sci-fi">${bh.cycleNum}</span> • שנה <span class="font-sci-fi text-white font-bold">${bh.yearInCycle}</span> מתוך 28<br>` +
      `ברכת החמה הבאה: <strong class="text-white">יום ד׳, ${nextHebStr}</strong> (<span dir="ltr" class="font-sci-fi text-amber-300">${gStr}</span>) • ${countdownStr}`;

    if (bhBtnLbl) {
      bhBtnLbl.textContent = `☀️ קפוץ לבוקר ברכת החמה — ${nextHebStr} (${gStr})`;
    }
  }
}

document.querySelectorAll(".tekufah-method-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    activeTekufahMethod = btn.dataset.method || "astro";
    document.querySelectorAll(".tekufah-method-btn").forEach(b => {
      const on = (b === btn);
      b.classList.toggle("bg-sky-600", on);
      b.classList.toggle("text-white", on);
      b.classList.toggle("font-bold", on);
      b.classList.toggle("text-slate-300", !on);
      b.classList.toggle("font-semibold", !on);
    });
    updateTekufotPanel(true);
  });
});

document.querySelectorAll(".season-pill").forEach(pill => {
  pill.addEventListener("click", () => {
    const sk = pill.dataset.season;
    if (!sk) return;
    if (!lastTekufotData) updateTekufotPanel(true);
    const methodSet = lastTekufotData && (lastTekufotData[activeTekufahMethod] || lastTekufotData.astro);
    const entry = methodSet && methodSet[sk];
    if (!entry) return;

    const locDt = utcMsToLocationDateAndMin(entry.utcMs, activeLocationKey);
    activeDate = new Date(locDt.date.getTime());
    activeMinuteOfDay = locDt.minuteOfDay;
    sliderTime.value = Math.floor(activeMinuteOfDay);
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
    updateDateDisplay();
    toggleDrawer(false);
    refreshActiveView();
    updateHalachicTable();
  });
});

document.getElementById("btnJumpBirkatHaChama")?.addEventListener("click", () => {
  if (!lastBirkatHaChamaData) updateTekufotPanel(true);
  if (!lastBirkatHaChamaData) return;
  activeDate = new Date(lastBirkatHaChamaData.blessingDate.getTime());
  activeMinuteOfDay = lastBirkatHaChamaData.blessingSunriseMin;
  sliderTime.value = Math.floor(activeMinuteOfDay);
  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  updateDateDisplay();
  toggleDrawer(false);
  refreshActiveView();
  updateHalachicTable();
});

// מנוע הליקויים הדינמי מנוהל כעת ב-eclipses-engine.js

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
  if (typeof resetEclipseYearToDate === "function") {
    resetEclipseYearToDate(activeDate);
  }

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

if (btnOpenGuide) btnOpenGuide.addEventListener("click", () => openFullGuide(""));
if (btnCloseGuideX) btnCloseGuideX.addEventListener("click", closeGuideModal);
if (btnStartExplore) btnStartExplore.addEventListener("click", closeGuideModal);
document.getElementById("btnWelcomeOpenFullGuide")?.addEventListener("click", () => {
  closeGuideModal();
  openFullGuide("");
});
document.getElementById("btnWelcomeOpenCredits")?.addEventListener("click", () => {
  closeGuideModal();
  openFullGuide("credits");
});
document.getElementById("btnDrawerOpenCredits")?.addEventListener("click", () => {
  openFullGuide("credits");
});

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
  const cbScOrb = document.getElementById("chkSpaceSpacecraftOrbits");
  if (cbScOrb) cbScOrb.checked = on;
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
let orbitMenuOpenState = false;
let orbitMenuResetTimer = null;

function resetOrbitMenuAccordions() {
  if (!orbitMenuPanel) return;
  orbitMenuPanel.querySelectorAll("details[open]").forEach(d => { d.open = false; });
  orbitMenuPanel.scrollTop = 0;
}

function isOrbitMenuOpen() {
  return Boolean(orbitMenuPanel && !orbitMenuPanel.classList.contains("orbit-menu-hidden"));
}

function setOrbitMenuOpen(open) {
  if (!orbitMenuPanel) return;
  const shouldOpen = Boolean(open);
  const wasOpen = orbitMenuOpenState;
  orbitMenuOpenState = shouldOpen;
  if (shouldOpen) {
    if (orbitMenuResetTimer) {
      clearTimeout(orbitMenuResetTimer);
      orbitMenuResetTimer = null;
      resetOrbitMenuAccordions();
    }
    orbitMenuPanel.scrollTop = 0;
    if (btnOrbitMenu && typeof fitUpwardPopupPanel === "function") {
      fitUpwardPopupPanel(orbitMenuPanel, btnOrbitMenu);
    }
    orbitMenuPanel.classList.remove("orbit-menu-hidden");
  } else {
    orbitMenuPanel.classList.add("orbit-menu-hidden");
    if (wasOpen || orbitMenuPanel.querySelector("details[open]")) {
      if (orbitMenuResetTimer) clearTimeout(orbitMenuResetTimer);
      orbitMenuResetTimer = setTimeout(() => {
        orbitMenuResetTimer = null;
        if (!orbitMenuOpenState) resetOrbitMenuAccordions();
      }, 950);
    }
  }
}

if (btnOrbitMenu && orbitMenuPanel) {
  btnOrbitMenu.addEventListener("click", (e) => {
    e.stopPropagation();
    const skySearchP = document.getElementById("skySearchPanel");
    if (skySearchP) skySearchP.classList.add("hidden");
    const obsToolsP = document.getElementById("obsToolsPanel");
    if (obsToolsP) obsToolsP.classList.add("hidden");
    setOrbitMenuOpen(!isOrbitMenuOpen());
  });

  document.addEventListener("click", (e) => {
    if (orbitMenuWrapper && !orbitMenuWrapper.contains(e.target) && isOrbitMenuOpen()) {
      setOrbitMenuOpen(false);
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

let lastBottomHudTargetBottomPx = 110;

function updateHorizonZoomRailLayout() {
  const rail = document.getElementById("horizonZoomRail");
  if (!rail || rail.classList.contains("hidden")) return;
  const mainEl = document.querySelector("main");
  if (!mainEl) return;
  const mRect = mainEl.getBoundingClientRect();
  if (mRect.height <= 0) return;

  // מרווח עליון בטוח (כולל פינוי אוטומטי אם פס ה-AR רחב ונוגע בצד שמאל במסך צר)
  let topPad = 12;
  const arBar = document.getElementById("arHudBar");
  if (arBar && !arBar.classList.contains("hidden")) {
    const arRect = arBar.getBoundingClientRect();
    if (arRect.height > 0 && arRect.left < 92) {
      topPad = Math.max(topPad, Math.ceil((arRect.bottom - mRect.top) + 8));
    }
  }

  // מרווח תחתון דינמי ומדויק (מחושב ישירות מהיעד הסופי של כפתור "כלים" ללא השהיית אנימציה)
  const toggleH = (btnToggleBottomHud && btnToggleBottomHud.offsetHeight > 0) ? btnToggleBottomHud.offsetHeight : 26;
  const bottomPad = isBottomHudCollapsed
    ? Math.max(44, 8 + toggleH + 10)
    : Math.max(96, lastBottomHudTargetBottomPx + toggleH + 10);

  const availH = Math.max(124, Math.floor(mRect.height - topPad - bottomPad));
  const maxCap = Math.min(540, Math.floor(mRect.height * 0.86));
  const targetH = Math.max(124, Math.min(availH, maxCap));
  const targetTop = topPad + Math.max(0, Math.floor((availH - targetH) * 0.42));

  rail.style.top = `${targetTop}px`;
  rail.style.height = `${targetH}px`;
  rail.classList.toggle("zoom-rail-compact", targetH < 235);
  rail.classList.toggle("zoom-rail-ultra-compact", targetH < 175);
}

function updateInterstellarCardLayout() {
  const card = document.getElementById("interstellarHudCard");
  if (!card || card.classList.contains("hidden")) return;
  const mainEl = document.querySelector("main");
  if (!mainEl) return;
  const mRect = mainEl.getBoundingClientRect();
  if (mRect.height <= 0) return;

  const isMobileW = window.innerWidth <= 640;
  const topPad = isMobileW ? 8 : 12;
  const toggleH = (btnToggleBottomHud && btnToggleBottomHud.offsetHeight > 0) ? btnToggleBottomHud.offsetHeight : 26;
  const bottomPad = isBottomHudCollapsed
    ? Math.max(44, 8 + toggleH + 10)
    : Math.max(82, lastBottomHudTargetBottomPx + toggleH + 10);

  const availH = Math.max(120, Math.floor(mRect.height - topPad - bottomPad));
  card.style.top = `${topPad}px`;
  card.style.maxHeight = `${availH}px`;
}

function updateBottomHudTogglePosition() {
  if (!btnToggleBottomHud || btnToggleBottomHud.classList.contains("hidden")) {
    updateHorizonZoomRailLayout();
    updateInterstellarCardLayout();
    return;
  }
  if (isBottomHudCollapsed) {
    lastBottomHudTargetBottomPx = 8;
    btnToggleBottomHud.style.bottom = "calc(8px + env(safe-area-inset-bottom, 0px))";
    updateHorizonZoomRailLayout();
    updateInterstellarCardLayout();
    return;
  }
  const activeBar = (horizonHudBar && !horizonHudBar.classList.contains("hidden"))
    ? horizonHudBar
    : ((solarHudBar && !solarHudBar.classList.contains("hidden")) ? solarHudBar : null);
  const mainEl = document.querySelector("main");
  if (activeBar && mainEl) {
    // משתמש ב-offsetHeight (יציב גם בזמן אנימציית translateY של הסרגל התחתון)
    const barOffsetH = activeBar.offsetHeight;
    const isMobileW = window.innerWidth <= 640;
    const barBottomMargin = isMobileW ? 8 : 16;
    if (barOffsetH > 0) {
      const distFromMainBottom = Math.max(48, Math.ceil(barOffsetH + barBottomMargin + 8));
      lastBottomHudTargetBottomPx = distFromMainBottom;
      btnToggleBottomHud.style.bottom = `calc(${distFromMainBottom}px + env(safe-area-inset-bottom, 0px))`;
      if (typeof refitOpenBottomPopups === "function") refitOpenBottomPopups();
      updateHorizonZoomRailLayout();
      updateInterstellarCardLayout();
      return;
    }
  }
  const barH = activeBar ? activeBar.offsetHeight : 40;
  const basePx = Math.max(58, barH + 20);
  lastBottomHudTargetBottomPx = basePx;
  btnToggleBottomHud.style.bottom = `calc(${basePx}px + env(safe-area-inset-bottom, 0px))`;
  if (typeof refitOpenBottomPopups === "function") refitOpenBottomPopups();
  updateHorizonZoomRailLayout();
  updateInterstellarCardLayout();
}

if (typeof ResizeObserver !== "undefined") {
  const hudResizeObs = new ResizeObserver(() => updateBottomHudTogglePosition());
  if (solarHudBar) hudResizeObs.observe(solarHudBar);
  if (horizonHudBar) hudResizeObs.observe(horizonHudBar);
  const mainViewportEl = document.querySelector("main");
  if (mainViewportEl) hudResizeObs.observe(mainViewportEl);
  const arBarObsEl = document.getElementById("arHudBar");
  if (arBarObsEl) hudResizeObs.observe(arBarObsEl);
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
      setOrbitMenuOpen(false);
      document.getElementById("skySearchPanel")?.classList.add("hidden");
      document.getElementById("obsToolsPanel")?.classList.add("hidden");
    }
    updateBottomHudTogglePosition();
  });
  requestAnimationFrame(updateBottomHudTogglePosition);
}

// --- מתג שכבת עננים על כדור הארץ (3D) ---
const chkEarthCloudsEl = document.getElementById("chkEarthClouds");
if (chkEarthCloudsEl) {
  if (typeof showEarthClouds !== "undefined") chkEarthCloudsEl.checked = Boolean(showEarthClouds);
  chkEarthCloudsEl.addEventListener("change", (e) => {
    if (typeof setEarthCloudsVisible === "function") setEarthCloudsVisible(e.target.checked);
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

// --- פתיחת עמוד המדריך המלא (guide.html) בחלון פנימי חלק + אפשרות ללשונית נפרדת ---
let isFullGuideOpen = false;
let fullGuideIframeLoaded = false;
let fullGuidePendingSection = null;

function buildGuideUrl(sectionId = "") {
  const cleanId = String(sectionId || "").trim();
  return cleanId ? `guide.html#${encodeURIComponent(cleanId)}` : "guide.html";
}

function updateFullGuideNewTabLink(sectionId = "") {
  const linkEl = document.getElementById("btnFullGuideNewTab");
  if (linkEl) linkEl.setAttribute("href", buildGuideUrl(sectionId));
}

function openFullGuide(sectionId = "") {
  const cleanId = String(sectionId || "").trim();
  const modal = document.getElementById("fullGuideModal");
  const iframe = document.getElementById("fullGuideIframe");
  const url = buildGuideUrl(cleanId);

  if (!modal || !iframe) {
    window.open(url, "solarSimFullGuide");
    return;
  }

  updateFullGuideNewTabLink(cleanId);
  isFullGuideOpen = true;
  modal.classList.remove("full-guide-hidden");

  if (!fullGuideIframeLoaded) {
    fullGuidePendingSection = cleanId;
    iframe.setAttribute("src", url);
  } else {
    try {
      iframe.contentWindow.postMessage({ type: "jumpToSection", sectionId: cleanId }, "*");
    } catch (e) {
      iframe.setAttribute("src", url);
    }
  }
}

function closeFullGuide() {
  const modal = document.getElementById("fullGuideModal");
  isFullGuideOpen = false;
  if (modal) modal.classList.add("full-guide-hidden");
}

function openMenuHelpModal(topicKey) {
  openFullGuide(topicKey || "");
}

const fullGuideIframeEl = document.getElementById("fullGuideIframe");
if (fullGuideIframeEl) {
  fullGuideIframeEl.addEventListener("load", () => {
    fullGuideIframeLoaded = true;
    if (fullGuidePendingSection !== null) {
      const targetSec = fullGuidePendingSection;
      fullGuidePendingSection = null;
      try {
        fullGuideIframeEl.contentWindow.postMessage({ type: "jumpToSection", sectionId: targetSec }, "*");
      } catch (e) {}
    }
  });
}

document.getElementById("btnCloseFullGuide")?.addEventListener("click", closeFullGuide);
document.getElementById("btnFullGuideNewTab")?.addEventListener("click", () => {
  closeFullGuide();
});
document.getElementById("fullGuideModal")?.addEventListener("click", (e) => {
  if (e.target && e.target.id === "fullGuideModal") closeFullGuide();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && isFullGuideOpen) {
    e.preventDefault();
    closeFullGuide();
  }
});
window.addEventListener("message", (e) => {
  const data = e && e.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "closeFullGuide") {
    closeFullGuide();
  } else if (data.type === "guideSectionChanged") {
    updateFullGuideNewTabLink(data.sectionId || "");
  }
});

document.addEventListener("click", (e) => {
  const helpBtn = e.target && e.target.closest ? e.target.closest(".help-info-btn") : null;
  if (!helpBtn) return;
  e.preventDefault();
  e.stopPropagation();
  openFullGuide(helpBtn.dataset.help || "");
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
  if (window.innerWidth <= 640) {
    timeRibbonBar.classList.add("ribbon-collapsed");
    if (iconToggleRibbon) iconToggleRibbon.textContent = "▾";
  }

  btnToggleRibbon.addEventListener("click", () => {
    const isCollapsed = timeRibbonBar.classList.toggle("ribbon-collapsed");
    if (iconToggleRibbon) {
      iconToggleRibbon.textContent = isCollapsed ? "▾" : "▴";
    }
    requestAnimationFrame(() => {
      updateHorizonZoomRailLayout();
      updateInterstellarCardLayout();
    });
  });

  timeRibbonBar.addEventListener("transitionend", (e) => {
    if (e.propertyName === "max-height") {
      onWindowResize3D();
      refreshActiveView();
      if (typeof refitOpenBottomPopups === "function") refitOpenBottomPopups();
      if (typeof syncArBelowHorizonOffset === "function") syncArBelowHorizonOffset();
      updateHorizonZoomRailLayout();
      updateInterstellarCardLayout();
    }
  });
}

// --- תרשים חתך הרים ויזואלי (מזרח ומערב + קו ראייה ושמש עולה/שוקעת) ---
function drawTopoProfileChart(topoProfile, customAngles = null) {
  const canvas = document.getElementById("topoProfileChartCanvas");
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(260, Math.round(rect.width || 420));
  const cssH = Math.max(100, Math.round(rect.height || 118));
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const gap = 8;
  const panelW = Math.floor((cssW - gap) / 2);
  const panels = [
    {
      x0: panelW + gap,
      w: panelW,
      title: "🌅 מזרח — הנץ החמה",
      side: topoProfile && topoProfile.rise ? topoProfile.rise : null,
      azDeg: topoProfile ? topoProfile.azRise : null,
      customDeg: customAngles ? customAngles.eastDeg : null,
      skyTop: "#0a1736",
      skyBot: "#2a1f16",
      ridgeFillTop: "rgba(16, 185, 129, 0.42)",
      ridgeFillBot: "rgba(6, 78, 59, 0.85)",
      ridgeStroke: "#34d399",
      sunCol: "#fbbf24"
    },
    {
      x0: 0,
      w: panelW,
      title: "🌇 מערב — שקיעת החמה",
      side: topoProfile && topoProfile.set ? topoProfile.set : null,
      azDeg: topoProfile ? topoProfile.azSet : null,
      customDeg: customAngles ? customAngles.westDeg : null,
      skyTop: "#0c1433",
      skyBot: "#321818",
      ridgeFillTop: "rgba(249, 115, 22, 0.36)",
      ridgeFillBot: "rgba(124, 45, 18, 0.82)",
      ridgeStroke: "#fb923c",
      sunCol: "#f97316"
    }
  ];

  const minLogD = Math.log10(0.05);
  const maxLogD = Math.log10(165.0);

  panels.forEach(p => {
    const padL = 6, padR = 6, padT = 18, padB = 16;
    const plotX = p.x0 + padL;
    const plotY = padT;
    const plotW = Math.max(40, p.w - padL - padR);
    const plotH = Math.max(36, cssH - padT - padB);

    // רקע שמיים עדין
    const bgGrad = ctx.createLinearGradient(0, p.x0 * 0, 0, cssH);
    bgGrad.addColorStop(0, p.skyTop);
    bgGrad.addColorStop(1, p.skyBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(p.x0, 0, p.w, cssH);

    // קביעת טווח ציר Y דינמי
    let peakDeg = p.customDeg !== null ? p.customDeg : (p.side ? p.side.maxAppDeg : 0);
    let minDeg = -1.2;
    let maxDeg = Math.max(2.6, peakDeg + 1.5);
    if (p.side && Array.isArray(p.side.points)) {
      for (let i = 0; i < p.side.points.length; i++) {
        const a = p.side.points[i].appDeg;
        if (a < minDeg) minDeg = Math.max(-4.5, a - 0.5);
        if (a + 1.4 > maxDeg) maxDeg = a + 1.4;
      }
    }
    if (p.customDeg !== null) {
      if (p.customDeg < minDeg + 0.5) minDeg = p.customDeg - 1.0;
      if (p.customDeg + 1.4 > maxDeg) maxDeg = p.customDeg + 1.4;
    }

    const xOfKm = (km) => plotX + ((Math.log10(Math.max(0.05, km)) - minLogD) / (maxLogD - minLogD)) * plotW;
    const yOfDeg = (deg) => plotY + ((maxDeg - Math.max(minDeg, Math.min(maxDeg, deg))) / Math.max(0.5, maxDeg - minDeg)) * plotH;

    // קו אופק מישורי (0°)
    const yZero = yOfDeg(0);
    ctx.beginPath();
    ctx.moveTo(plotX, yZero);
    ctx.lineTo(plotX + plotW, yZero);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.setLineDash([]);

    // ציור חתך ההרים מה-DEM אם זמין
    if (p.side && Array.isArray(p.side.points) && p.side.points.length > 1) {
      const pts = p.side.points;
      ctx.beginPath();
      ctx.moveTo(xOfKm(pts[0].distKm), plotY + plotH);
      for (let i = 0; i < pts.length; i++) {
        ctx.lineTo(xOfKm(pts[i].distKm), yOfDeg(pts[i].appDeg));
      }
      ctx.lineTo(xOfKm(pts[pts.length - 1].distKm), plotY + plotH);
      ctx.closePath();
      const fillG = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
      fillG.addColorStop(0, p.ridgeFillTop);
      fillG.addColorStop(1, p.ridgeFillBot);
      ctx.fillStyle = fillG;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const px = xOfKm(pts[i].distKm);
        const py = yOfDeg(pts[i].appDeg);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = p.ridgeStroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // קו הראייה לרכס החוסם (או לזווית המותאמת אישית) + דיסקת השמש
    const activeDeg = p.customDeg !== null ? p.customDeg : (p.side ? p.side.maxAppDeg : 0);
    const yPeak = yOfDeg(activeDeg);
    const peakX = (p.customDeg === null && p.side && p.side.blockingDistKm > 0)
      ? xOfKm(p.side.blockingDistKm)
      : (plotX + plotW * 0.65);

    ctx.beginPath();
    ctx.moveTo(plotX, yPeak);
    ctx.lineTo(plotX + plotW, yPeak);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = p.customDeg !== null ? "rgba(165, 180, 252, 0.85)" : "rgba(251, 191, 36, 0.78)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([]);

    // שמש זוהרת מציצה מעל קו הרכס
    const sunX = Math.max(plotX + 16, Math.min(plotX + plotW - 14, peakX));
    const sunY = Math.max(plotY + 8, yPeak - 4.5);
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 1, sunX, sunY, 11);
    sunGlow.addColorStop(0, "rgba(255, 250, 210, 0.95)");
    sunGlow.addColorStop(0.45, p.sunCol);
    sunGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 11, 0, Math.PI * 2);
    ctx.fill();

    // נקודת הרכס החוסם
    if (p.customDeg === null && p.side) {
      ctx.beginPath();
      ctx.arc(peakX, yPeak, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = "#fde68a";
      ctx.fill();
    }

    // כותרת עליונה + ערך הזווית
    ctx.font = "bold 10px 'Assistant', sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(p.title, p.x0 + p.w - 6, 4);

    ctx.font = "bold 10px 'Assistant', sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = p.customDeg !== null ? "#c7d2fe" : "#fde68a";
    ctx.fillText(`${activeDeg >= 0 ? "+" : ""}${activeDeg.toFixed(2)}°`, p.x0 + 6, 4);

    // סקלת מרחקים בתחתית (0.1 / 1 / 10 / 100 ק״מ)
    ctx.font = "8.5px 'Assistant', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#94a3b8";
    [0.1, 1, 10, 100].forEach(km => {
      const tx = xOfKm(km);
      ctx.fillText(km < 1 ? `${Math.round(km * 1000)}מ׳` : `${km}ק״מ`, tx, cssH - 2);
    });
  });
}

function syncHorizonCalibUI() {
  const inH = document.getElementById("inputObsHeightM");
  const chkWx = document.getElementById("chkWeatherRefr");
  const inT = document.getElementById("inputWeatherTempC");
  const inP = document.getElementById("inputWeatherPressHpa");
  const lblF = document.getElementById("labelWeatherRefrFactor");
  const dot = document.getElementById("dotHorizonCalibActive");

  if (inH && document.activeElement !== inH && typeof observerHeightAboveGroundM === "number") {
    inH.value = String(Math.round(observerHeightAboveGroundM));
  }
  if (chkWx && typeof useCustomWeatherRefraction === "boolean") {
    chkWx.checked = useCustomWeatherRefraction;
  }
  if (inT && document.activeElement !== inT && typeof weatherTempC === "number") {
    inT.value = Number(weatherTempC).toFixed(1);
  }
  if (inP && document.activeElement !== inP && typeof weatherPressureHpa === "number") {
    inP.value = String(Math.round(weatherPressureHpa));
  }
  if (lblF && typeof getWeatherRefractionFactor === "function") {
    const f = getWeatherRefractionFactor();
    const arcmin = (34.0 * f).toFixed(1);
    if (typeof weatherFetchStatus !== "undefined" && weatherFetchStatus === "loading") {
      lblF.textContent = "מושך מזג אוויר...";
    } else if (typeof weatherFetchStatus !== "undefined" && weatherFetchStatus === "error") {
      lblF.textContent = "שגיאת רשת";
    } else {
      lblF.textContent = useCustomWeatherRefraction ? `×${f.toFixed(3)} (${arcmin}′)` : "תקני (×1.00)";
    }
  }
  if (dot) {
    const anyCustom = (typeof observerHeightAboveGroundM === "number" && observerHeightAboveGroundM > 0)
      || Boolean(typeof useCustomWeatherRefraction !== "undefined" && useCustomWeatherRefraction);
    dot.classList.toggle("hidden", !anyCustom);
  }
}

// --- בורר שיטת אופק להנץ ולשקיעה (מישורי / גובה אסטרונומי / פרופיל הרים / אופק מותאם אישית) ---
const selectHorizonCalcMode = document.getElementById("selectHorizonCalcMode");
if (selectHorizonCalcMode) {
  selectHorizonCalcMode.addEventListener("change", (e) => {
    horizonCalcMode = e.target.value || "sea";
    useElevationForSunriseSunset = (horizonCalcMode !== "sea");
    if (typeof fetchElevationForLocation === "function") {
      fetchElevationForLocation(activeLocationKey);
    }
    if ((horizonCalcMode === "topo" || horizonCalcMode === "custom") && typeof fetchTopographicHorizonProfile === "function") {
      fetchTopographicHorizonProfile(activeLocationKey, activeDate);
    }
    lastZmanimTableKey = "";
    updateHalachicTable();
  });
}

document.getElementById("btnToggleHorizonCalib")?.addEventListener("click", () => {
  const p = document.getElementById("horizonCalibPanel");
  if (p) p.classList.toggle("hidden");
  syncHorizonCalibUI();
});

document.getElementById("inputObsHeightM")?.addEventListener("input", (e) => {
  if (typeof setObserverHeightAboveGround === "function") {
    setObserverHeightAboveGround(parseFloat(e.target.value) || 0);
    lastZmanimTableKey = "";
    updateHalachicTable();
  }
});

const applyWeatherFromInputs = (forceEnable = null) => {
  const chk = document.getElementById("chkWeatherRefr");
  const inT = document.getElementById("inputWeatherTempC");
  const inP = document.getElementById("inputWeatherPressHpa");
  const enabled = forceEnable !== null ? forceEnable : Boolean(chk && chk.checked);
  if (chk && forceEnable !== null) chk.checked = enabled;
  if (typeof setWeatherRefractionSettings === "function") {
    setWeatherRefractionSettings(
      enabled,
      inT ? parseFloat(inT.value) : 15,
      inP ? parseFloat(inP.value) : 1013.25
    );
    lastZmanimTableKey = "";
    updateHalachicTable();
  }
};

document.getElementById("chkWeatherRefr")?.addEventListener("change", () => applyWeatherFromInputs(null));
document.getElementById("inputWeatherTempC")?.addEventListener("change", () => applyWeatherFromInputs(true));
document.getElementById("inputWeatherPressHpa")?.addEventListener("change", () => applyWeatherFromInputs(true));

document.getElementById("btnFetchLiveWeather")?.addEventListener("click", () => {
  if (typeof fetchLiveWeatherForLocation === "function") {
    syncHorizonCalibUI();
    fetchLiveWeatherForLocation(activeLocationKey).then(() => {
      lastZmanimTableKey = "";
      updateHalachicTable();
    }).catch(() => syncHorizonCalibUI());
  }
});

document.getElementById("btnResetWeatherStd")?.addEventListener("click", () => {
  weatherFetchStatus = "idle";
  if (typeof setWeatherRefractionSettings === "function") {
    setWeatherRefractionSettings(false, 15.0, 1013.25);
    lastZmanimTableKey = "";
    updateHalachicTable();
  }
});

const applyCustomHorizonInputs = () => {
  const inE = document.getElementById("inputCustomEastDeg");
  const inW = document.getElementById("inputCustomWestDeg");
  if (!inE || !inW || typeof setCustomHorizonForLoc !== "function") return;
  setCustomHorizonForLoc(activeLocationKey, parseFloat(inE.value) || 0, parseFloat(inW.value) || 0);
  lastZmanimTableKey = "";
  updateHalachicTable();
};

document.getElementById("inputCustomEastDeg")?.addEventListener("input", applyCustomHorizonInputs);
document.getElementById("inputCustomWestDeg")?.addEventListener("input", applyCustomHorizonInputs);

document.getElementById("btnCopyTopoToCustom")?.addEventListener("click", () => {
  const z = getHalachicTimes();
  const ref = z.topoProfile || z.topoRefProfile;
  if (ref && (ref.rise || ref.set)) {
    const eDeg = ref.rise ? Number(ref.rise.maxAppDeg.toFixed(2)) : 0;
    const wDeg = ref.set ? Number(ref.set.maxAppDeg.toFixed(2)) : 0;
    setCustomHorizonForLoc(activeLocationKey, eDeg, wDeg);
    const inE = document.getElementById("inputCustomEastDeg");
    const inW = document.getElementById("inputCustomWestDeg");
    if (inE) inE.value = eDeg.toFixed(2);
    if (inW) inW.value = wDeg.toFixed(2);
    lastZmanimTableKey = "";
    updateHalachicTable();
  } else if (typeof fetchTopographicHorizonProfile === "function") {
    fetchTopographicHorizonProfile(activeLocationKey, activeDate);
  }
});

// ציור מחדש של תרשים פרופיל ההרים כשפותחים את אקורדיון זמני היום
document.getElementById("zmanimTableAccordion")?.addEventListener("toggle", (e) => {
  if (e.target && e.target.open && (horizonCalcMode === "topo" || horizonCalcMode === "custom")) {
    const z = getHalachicTimes();
    requestAnimationFrame(() => {
      drawTopoProfileChart(z.topoProfile || z.topoRefProfile || null, z.customHorizonAngles || null);
    });
  }
});

// --- בורר פרופיל פוסקים (לוח משולב / הגר״א / מג״א / בעל התניא) + תת-בורר מג״א ---
document.querySelectorAll(".zmanim-profile-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const nextProf = btn.dataset.profile || "gra";
    activeZmanimProfile = nextProf;
    try { localStorage.setItem("solarSimZmanimProfile", activeZmanimProfile); } catch (e) {}
    syncZmanimProfileButtonsUI();
    lastZmanimTableKey = "";
    updateHalachicTable();
  });
});
document.querySelectorAll(".mga-mode-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const nextMode = btn.dataset.mgaMode || "deg";
    activeMgaCalcMode = nextMode;
    try { localStorage.setItem("solarSimMgaCalcMode", activeMgaCalcMode); } catch (e) {}
    syncZmanimProfileButtonsUI();
    lastZmanimTableKey = "";
    updateHalachicTable();
  });
});
syncZmanimProfileButtonsUI();

function jumpToNextHebrewDate(targetMonth, targetDay, targetHour = 9) {
  if (!window.hebcal || !window.hebcal.HDate) return;
  const { HDate } = window.hebcal;
  const curHd = new HDate(activeDate);
  let y = curHd.getFullYear();
  let cand = new HDate(targetDay, targetMonth, y);
  let g = cand.greg();
  const curMid = new Date(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate()).getTime();
  if (g.getTime() < curMid) {
    cand = new HDate(targetDay, targetMonth, y + 1);
    g = cand.greg();
  }
  activeDate = new Date(g.getFullYear(), g.getMonth(), g.getDate());
  activeMinuteOfDay = targetHour * 60;
  sliderTime.value = Math.floor(activeMinuteOfDay);
  textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  updateDateDisplay();
  refreshActiveView();
  updateHalachicTable();
}

document.getElementById("btnJumpErevPesach")?.addEventListener("click", () => {
  jumpToNextHebrewDate(1, 14, 9); // י״ד בניסן 09:00
});
document.getElementById("btnJumpOmerSeason")?.addEventListener("click", () => {
  if (!window.hebcal || !window.hebcal.HDate) return;
  const curHd = new window.hebcal.HDate(activeDate);
  const inOmer = getOmerDayForHebDate(curHd.getMonth(), curHd.getDate()) > 0;
  // אם כבר בעונת העומר — קופץ לל״ג בעומר (י״ח אייר); אחרת לליל א׳ של ספירת העומר (ט״ז ניסן / ערב ט״ו)
  if (inOmer) jumpToNextHebrewDate(2, 18, 20);
  else jumpToNextHebrewDate(1, 15, 20);
});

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

// --- חיפוש ערים היברידי: מיידי ממאגר 145 ערים מובנות (אופליין) + השלמה חיה מ-Open-Meteo ---
const inputCitySearch = document.getElementById("inputCitySearch");
const citySearchResults = document.getElementById("citySearchResults");
let citySearchTimer = null;
let citySearchReqSeq = 0;

if (inputCitySearch && citySearchResults) {
  const hideSearchResults = () => {
    citySearchResults.classList.add("hidden");
  };

  const renderCitySearchItems = (items, showLoadingFooter = false, offlineEmptyHint = false) => {
    citySearchResults.innerHTML = "";
    if (!items.length) {
      citySearchResults.innerHTML = showLoadingFooter
        ? `<div class="px-3 py-2 text-[11px] text-slate-400">מחפש ברשת...</div>`
        : `<div class="px-3 py-2 text-[11px] text-slate-400">${offlineEmptyHint ? "מצב אופליין — לא נמצאה עיר תואמת במאגר המובנה" : "לא נמצאו תוצאות"}</div>`;
      return;
    }

    items.forEach(item => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "w-full text-right px-3 py-2 hover:bg-sky-950/70 transition flex items-center justify-between gap-2 cursor-pointer";
      const elevText = typeof item.elev === "number" ? ` • ${Math.round(item.elev)} מ׳` : "";
      const tagBadge = item.isBuiltIn
        ? `<span class="px-1 py-0.2 rounded bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 text-[9px] font-semibold mr-1">⚡ מובנה</span>`
        : "";
      btn.innerHTML = `
        <div class="flex flex-col min-w-0">
          <span class="text-xs font-bold text-sky-300 truncate">${item.name}${tagBadge}</span>
          <span class="text-[10px] text-slate-400 truncate">${item.sub}${elevText}</span>
        </div>
        <span dir="ltr" class="text-[10px] font-sci-fi text-slate-500 whitespace-nowrap shrink-0">${item.lat.toFixed(2)}°, ${item.lon.toFixed(2)}°</span>
      `;

      btn.addEventListener("click", () => {
        LOCATIONS[item.key] = {
          name: item.country && item.country !== "ישראל" ? `${item.name} (${item.country})` : item.name,
          lat: Number(item.lat.toFixed(4)),
          lon: Number(item.lon.toFixed(4)),
          tz: typeof item.tz === "number" ? item.tz : Math.round(item.lon / 15),
          elevation: typeof item.elev === "number" ? Math.round(item.elev) : undefined
        };

        if (typeof selectCityAndDive === "function") {
          selectCityAndDive({
            id: item.key,
            name: item.name,
            country: item.country || "",
            lat: LOCATIONS[item.key].lat,
            lon: LOCATIONS[item.key].lon
          }, false);
        }

        inputCitySearch.value = "";
        hideSearchResults();
      });

      citySearchResults.appendChild(btn);
    });

    if (showLoadingFooter) {
      const foot = document.createElement("div");
      foot.className = "px-3 py-1.5 text-[10px] text-slate-500 text-center bg-slate-950/80";
      foot.textContent = "מחפש ערים נוספות בעולם...";
      citySearchResults.appendChild(foot);
    }
  };

  inputCitySearch.addEventListener("input", () => {
    const query = inputCitySearch.value.trim();
    clearTimeout(citySearchTimer);
    const reqId = ++citySearchReqSeq;

    if (query.length < 2) {
      hideSearchResults();
      return;
    }

    // 1. תוצאות מיידיות ממאגר הערים המובנה (עובד 100% אופליין ב-0ms!)
    const builtInRaw = (typeof searchOfflineCities === "function") ? searchOfflineCities(query, 6) : [];
    const builtInItems = builtInRaw.map(c => ({
      key: `builtin_${c.id}`,
      name: c.name,
      country: c.country,
      sub: `${c.en} • ${c.country}`,
      lat: c.lat,
      lon: c.lon,
      elev: c.elev,
      tz: c.tz,
      isBuiltIn: true
    }));

    const isOnline = navigator.onLine !== false;
    citySearchResults.classList.remove("hidden");
    renderCitySearchItems(builtInItems, isOnline, !isOnline);

    if (!isOnline) return;

    // 2. השלמה מקוונת מ-Open-Meteo לכל יישוב קטן בעולם (ממוזג בלי כפילויות)
    citySearchTimer = setTimeout(() => {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=he&format=json`;
      fetch(url)
        .then(res => res.json())
        .then(data => {
          if (reqId !== citySearchReqSeq) return;
          const remoteRaw = data && Array.isArray(data.results) ? data.results : [];
          const merged = builtInItems.slice();

          remoteRaw.forEach(item => {
            const lat = Number(item.latitude);
            const lon = Number(item.longitude);
            // סינון כפילות אם העיר כבר קיימת במאגר המובנה במרחק < 12 ק״מ
            const isDup = merged.some(m => Math.hypot((m.lat - lat) * 111, (m.lon - lon) * 95) < 12);
            if (isDup) return;
            const countryLabel = item.country || item.country_code || "";
            merged.push({
              key: `search_${item.id}`,
              name: item.name,
              country: countryLabel,
              sub: [item.admin1, countryLabel].filter(Boolean).join(", "),
              lat,
              lon,
              elev: typeof item.elevation === "number" ? Math.round(item.elevation) : undefined,
              tz: Math.round(lon / 15),
              isBuiltIn: false
            });
          });

          renderCitySearchItems(merged.slice(0, 8), false, false);
        })
        .catch(() => {
          if (reqId !== citySearchReqSeq) return;
          renderCitySearchItems(builtInItems, false, true);
        });
    }, 280);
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

// --- ניהול Service Worker, סטטוס רשת ומטמון אופליין ---
function updateOfflineStatusUI() {
  const dot = document.getElementById("offlineNetDot");
  const txt = document.getElementById("offlineStatusText");
  if (!dot || !txt) return;
  const online = navigator.onLine !== false;
  const stats = (typeof getOfflineStorageStats === "function")
    ? getOfflineStorageStats()
    : { topoCount: 0, elevCount: 0, builtInCities: 151 };

  dot.className = `w-2 h-2 rounded-full shrink-0 ${online ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`;
  const topoPart = stats.topoCount > 0 ? ` • ${stats.topoCount} פרופילי הרים שמורים` : "";
  txt.textContent = online
    ? `מקוון • ${stats.builtInCities} ערים מובנות${topoPart}`
    : `מצב אופליין • ${stats.builtInCities} ערים מובנות${topoPart}`;
}

window.addEventListener("online", updateOfflineStatusUI);
window.addEventListener("offline", updateOfflineStatusUI);
updateOfflineStatusUI();

const OFFLINE_PRECACHE_URLS = [
  "./libs/tailwindcss.js",
  "./libs/d3.min.js",
  "./libs/topojson.min.js",
  "./libs/tz.js",
  "./libs/astronomy.browser.min.js",
  "./libs/satellite.min.js",
  "./libs/hebcal-core.min.js",
  "./libs/three.min.js",
  "./libs/OrbitControls.js",
  "./fonts/fonts.css",
  "./textures/sunmap.jpg",
  "./textures/mercury.png",
  "./textures/mercurybump.jpg",
  "./textures/venus.png",
  "./textures/venusbump.jpg",
  "./textures/earth_atmos_2048.jpg",
  "./textures/earth_lights_2048.png",
  "./textures/earth_specular_2048.jpg",
  "./textures/earth_clouds_1024.png",
  "./textures/mars.png",
  "./textures/marsbump1k.jpg",
  "./textures/jupitermap.jpg",
  "./textures/saturnmap.jpg",
  "./textures/uranusmap.jpg",
  "./textures/neptunemap.jpg",
  "./textures/moon_1024.jpg",
  "./textures/moon_4k.jpg",
  "./textures/moonbump1k.jpg",
  "./stars/stars.8.json",
  "./stars/starnames.json",
  "./stars/constellations.lines.json",
  "./stars/constellations.bounds.json",
  "./stars/messier.json",
  "./stars/tiles/index.json",
  "./stars/stars3d.bin",
  "./stars/stars3d-meta.json",
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"
];

document.getElementById("btnPrepareOffline")?.addEventListener("click", async () => {
  const btn = document.getElementById("btnPrepareOffline");
  if (!btn) return;
  if (!("caches" in window)) {
    btn.textContent = "⚠️ לא נתמך בדפדפן";
    return;
  }
  btn.disabled = true;
  btn.textContent = "⏳ שומר לאופליין...";
  try {
    const cache = await caches.open("solar-sim-runtime-v21");
    let okCount = 0;
    for (let i = 0; i < OFFLINE_PRECACHE_URLS.length; i++) {
      const url = OFFLINE_PRECACHE_URLS[i];
      try {
        const isLocal = url.startsWith("./");
        const res = await fetch(url, isLocal ? { cache: "no-cache" } : { mode: "cors" });
        if (res && (res.ok || res.type === "opaque")) {
          await cache.put(url, res.clone());
          okCount++;
        }
      } catch (e) {}
    }
    btn.textContent = `✅ נשמרו ${okCount} קבצים!`;
    setTimeout(() => {
      btn.textContent = "💾 שמור לאופליין";
      btn.disabled = false;
    }, 3000);
  } catch (e) {
    btn.textContent = "⚠️ שגיאת שמירה";
    setTimeout(() => {
      btn.textContent = "💾 שמור לאופליין";
      btn.disabled = false;
    }, 2500);
  }
});

document.getElementById("btnClearOfflineCache")?.addEventListener("click", async () => {
  if (typeof clearPersistentAstroCaches === "function") clearPersistentAstroCaches();
  if ("caches" in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k.includes("runtime")).map(k => caches.delete(k)));
    } catch (e) {}
  }
  updateOfflineStatusUI();
  const btn = document.getElementById("btnClearOfflineCache");
  if (btn) {
    btn.textContent = "✅";
    setTimeout(() => { btn.textContent = "🗑️"; }, 1800);
  }
});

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
if (typeof initEclipsesUI === "function") {
  initEclipsesUI();
}
if (typeof initPhenomenaUI === "function") {
  initPhenomenaUI();
}
if (typeof initSpacecraftUI === "function") {
  initSpacecraftUI();
}
if (typeof initChazalSkyUI === "function") {
  initChazalSkyUI();
}
if (typeof initGlobalCrescentMapUI === "function") {
  initGlobalCrescentMapUI();
}
if (typeof initRambamKhUI === "function") {
  initRambamKhUI();
}
if (typeof initZmanimExportUI === "function") {
  initZmanimExportUI();
}
if (typeof initInterstellar3DUI === "function") {
  initInterstellar3DUI();
}

updateHeaderCityBadge();

// הפעלה בטוחה במקרה שמודול hebcal סיים להיטען לפני app-ui.js
if (window.hebcal && typeof window.initHebrewCalendarUI === "function") {
  window.initHebrewCalendarUI();
}

// --- תוויות הסבר מיידיות (Instant Tooltips) לכפתורי הסרגל התחתון ---
(function initHudInstantTooltips() {
  const pill = document.getElementById("hudTooltipPill");
  if (!pill) return;
  const supportsHover = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let activeBtn = null;

  function absorbTitle(btn) {
    const t = btn.getAttribute("title");
    if (t && t.trim()) {
      btn.dataset.tip = t.trim();
      btn.setAttribute("aria-label", t.trim());
      btn.removeAttribute("title");
      if (activeBtn === btn) {
        pill.textContent = btn.dataset.tip;
        positionPill(btn);
      }
    }
  }

  function positionPill(btn) {
    const text = btn.dataset.tip;
    if (!text) return;
    pill.textContent = text;
    const rect = btn.getBoundingClientRect();
    const pillW = pill.offsetWidth || 120;
    const pillH = pill.offsetHeight || 26;
    let left = rect.left + (rect.width - pillW) * 0.5;
    left = Math.max(8, Math.min(window.innerWidth - pillW - 8, left));
    let top = rect.top - pillH - 8;
    if (top < 8) top = rect.bottom + 8;
    pill.style.left = `${Math.round(left)}px`;
    pill.style.top = `${Math.round(top)}px`;
  }

  function showPill(btn) {
    if (!supportsHover || !btn || !btn.dataset.tip) return;
    activeBtn = btn;
    positionPill(btn);
    pill.classList.add("hud-tip-visible");
  }

  function hidePill() {
    activeBtn = null;
    pill.classList.remove("hud-tip-visible");
  }

  const obs = typeof MutationObserver !== "undefined"
    ? new MutationObserver((muts) => {
        muts.forEach(m => {
          if (m.type === "attributes" && m.attributeName === "title" && m.target) {
            absorbTitle(m.target);
          }
        });
      })
    : null;

  document.querySelectorAll(".hud-icon-btn").forEach(btn => {
    absorbTitle(btn);
    if (obs) obs.observe(btn, { attributes: true, attributeFilter: ["title"] });
    btn.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "touch") showPill(btn);
    });
    btn.addEventListener("pointerleave", hidePill);
    btn.addEventListener("pointerdown", hidePill);
    btn.addEventListener("blur", hidePill);
  });

  window.addEventListener("scroll", hidePill, { passive: true });
  window.addEventListener("resize", hidePill, { passive: true });
})();
