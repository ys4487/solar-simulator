/* =========================================================================
   app-ui.js — טבלת זמני היום, מעבר תצוגות, שעון 60fps, חיפוש ערים ואירועי ממשק
   ========================================================================= */

/* =========================================================================
   6. HALACHIC TABLE & DRAWER SYNC
   ========================================================================= */
let lastZmanimTableKey = "";
let activeZmanimProfile = "itim"; // "itim" | "mga" | "baalHatanya"
try {
  const savedProf = localStorage.getItem("solarSimZmanimProfile");
  if (savedProf === "itim" || savedProf === "mga" || savedProf === "baalHatanya") {
    activeZmanimProfile = savedProf;
  }
} catch (e) {}

const ZMANIM_PROFILES_META = {
  itim: {
    heading: "לוח זמני היום (שיטת עיתים לבינה)",
    sub: "שעות זמניות לגר״א (הנץ–שקיעה) ומעלות 16.1° / 11.5° / 8.5°"
  },
  mga: {
    heading: "לוח זמני היום (שיטת מגן אברהם — מג״א)",
    sub: "שעות זמניות מעלות השחר (72 דק׳ / 16.1°) עד צאת הכוכבים"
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
  const meta = ZMANIM_PROFILES_META[activeZmanimProfile] || ZMANIM_PROFILES_META.itim;
  const hEl = document.getElementById("zmanimTableHeading");
  const sEl = document.getElementById("zmanimTableSubheading");
  if (hEl) hEl.textContent = meta.heading;
  if (sEl) sEl.textContent = meta.sub;
}

function updateHalachicTable() {
  const zmanim = getHalachicTimes();
  const optElevEl = document.getElementById("optHorizonElev");
  if (optElevEl) optElevEl.textContent = `גובה אסטרונומי (${zmanim.elevationMeters} מ׳)`;

  if (horizonCalcMode === "topo" && zmanim.topoStatus === "missing" && typeof fetchTopographicHorizonProfile === "function") {
    fetchTopographicHorizonProfile(activeLocationKey, activeDate);
  }

  const topoBarEl = document.getElementById("topoHorizonStatusBar");
  if (topoBarEl) {
    if (horizonCalcMode !== "topo") {
      topoBarEl.classList.add("hidden");
    } else {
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
        topoBarEl.innerHTML = `⛰️ <strong class="text-emerald-300">פרופיל הרים אמיתי</strong> (גובה קרקע ${tp.obsElevDem} מ׳) — ${fmtSide(tp.rise, "מזרח", tp.azRise)} &nbsp;|&nbsp; ${fmtSide(tp.set, "מערב", tp.azSet)}`;
      } else if (zmanim.topoStatus === "error") {
        topoBarEl.innerHTML = `⚠️ לא ניתן לטעון פרופיל הרים (אין חיבור רשת) — מוצג גיבוי לפי גובה אסטרונומי (${zmanim.elevationMeters} מ׳).`;
      } else {
        topoBarEl.innerHTML = `⛰️ מודד פרופיל הרים לאורך אזימוט הזריחה והשקיעה...`;
      }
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
      const eatTime = activeZmanimProfile === "baalHatanya"
        ? zmanim.achilatChametzBht
        : (activeZmanimProfile === "mga" ? zmanim.achilatChametzMga : zmanim.achilatChametzGra);
      const burnTime = activeZmanimProfile === "baalHatanya"
        ? zmanim.biurChametzBht
        : (activeZmanimProfile === "mga" ? zmanim.biurChametzMga : zmanim.biurChametzGra);
      const profTag = activeZmanimProfile === "baalHatanya" ? "בעל התניא" : (activeZmanimProfile === "mga" ? "מג״א" : "גר״א");
      const shabNote = seasonal.isErevPesachOnShabbat
        ? `<div class="text-[10px] text-amber-200 font-semibold">⚠️ ערב פסח שחל בשבת — ביעור החמץ מוקדם ליום שישי י״ג ניסן; סוף זמן אכילה וביטול בשבת בבוקר.</div>`
        : "";
      seasonalEl.innerHTML = `
        <div class="font-bold text-orange-300">🍞 ערב פסח (י״ד בניסן) — זמני חמץ (${profTag})</div>
        <div class="text-[10px] text-slate-200 flex flex-wrap gap-x-3 gap-y-0.5">
          <span>סוף אכילת חמץ: <strong dir="ltr" class="font-sci-fi text-amber-300">${fmtZ(eatTime)}</strong></span>
          <span>סוף ביעור חמץ: <strong dir="ltr" class="font-sci-fi text-orange-300">${fmtZ(burnTime)}</strong></span>
          ${activeZmanimProfile === "itim" ? `<span class="text-slate-400">(מג״א: אכילה <span dir="ltr" class="font-sci-fi">${fmtZ(zmanim.achilatChametzMga)}</span> • ביעור <span dir="ltr" class="font-sci-fi">${fmtZ(zmanim.biurChametzMga)}</span>)</span>` : ""}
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

  const topoSigKey = zmanim.topoProfile
    ? `${zmanim.topoProfile.obsElevDem}_${zmanim.topoProfile.rise ? zmanim.topoProfile.rise.maxAppDeg.toFixed(2) : "x"}_${zmanim.topoProfile.set ? zmanim.topoProfile.set.maxAppDeg.toFixed(2) : "x"}`
    : zmanim.topoStatus;
  const seasonalKey = seasonal ? `${seasonal.isErevPesach ? 1 : 0}_${seasonal.omerNight}_${seasonal.isErevBedikatChametz ? 1 : 0}` : "0";
  const tableKey = `${activeLocationKey}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${horizonCalcMode}_${activeZmanimProfile}_${seasonalKey}_${zmanim.elevationMeters}_${topoSigKey}_${typeof Astronomy !== 'undefined' ? 1 : 0}`;

  if (tableKey !== lastZmanimTableKey) {
    lastZmanimTableKey = tableKey;
    const tbody = document.getElementById("tableZmanimBody");
    tbody.innerHTML = "";

    const eT = zmanim.elevTimes;
    const tp = zmanim.topoProfile;
    const riseMethodStr = (horizonCalcMode === "topo" && tp && tp.rise)
      ? `נראה טופוגרפית (${tp.rise.maxAppDeg >= 0 ? "+" : ""}${tp.rise.maxAppDeg.toFixed(2)}° • ${tp.rise.isOpenSea ? "אופק פתוח" : tp.rise.blockingDistKm + " ק״מ"})`
      : ((horizonCalcMode !== "sea" && zmanim.elevationMeters > 0) ? `גובה אסטרונומי (${zmanim.elevationMeters} מ')` : "מישורי / גיאומטרי (0.833°-)");
    const setMethodStr = (horizonCalcMode === "topo" && tp && tp.set)
      ? `נראית טופוגרפית (${tp.set.maxAppDeg >= 0 ? "+" : ""}${tp.set.maxAppDeg.toFixed(2)}° • ${tp.set.isOpenSea ? "אופק פתוח" : tp.set.blockingDistKm + " ק״מ"})`
      : ((horizonCalcMode !== "sea" && zmanim.elevationMeters > 0) ? `גובה אסטרונומי (${zmanim.elevationMeters} מ')` : "מישורית / 0.833° מתחת לאופק");
    const secTitle = (horizonCalcMode === "topo" && tp) ? "חישוב לפי הנץ ושקיעה נראים טופוגרפית" : "חישוב אסטרונומי לפי גובה";
    const omerTzaitNote = (seasonal && seasonal.omerNight > 0) ? ` • 🌾 ספירת העומר (יום ${seasonal.omerNight})` : "";
    const bedikaNote = (seasonal && seasonal.isErevBedikatChametz) ? " • 🕯️ בדיקת חמץ" : "";

    let rows;
    if (activeZmanimProfile === "mga") {
      rows = [
        { name: "עלות השחר (90 דק׳)", method: "90 דקות שוות לפני הנץ (לחומרא)", time: zmanim.alot90min, hl: false },
        { name: "עלות השחר (מג״א 72 דק׳)", method: "72 דקות שוות לפני הנץ", time: zmanim.alot72min, elevTime: eT?.alot72min, hl: true },
        { name: "עלות השחר (16.1°)", method: "16.1° מתחת לאופק (72 דק׳ זמניות)", time: zmanim.alot16, hl: false },
        { name: "זמן משיכיר (מג״א / משנ״ב)", method: "11.0° מתחת לאופק (טלית ותפילין)", time: zmanim.misheyakir11_0, hl: false },
        { name: "הנץ החמה", method: riseMethodStr, time: zmanim.displaySunrise, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunrise !== zmanim.displaySunrise) ? zmanim.sunrise : null, hl: true },
        { name: "סוף זמן ק״ש (מג״א 72 דק׳)", method: "3 שעות זמניות (מעלות 72 עד צאת 72)", time: zmanim.shemaMga, elevTime: eT?.shemaMga, hl: true },
        { name: "סוף זמן ק״ש (מג״א 16.1°)", method: "3 שעות זמניות (מ-16.1°- עד 16.1°-)", time: zmanim.shemaMga16, hl: false },
        { name: "סוף זמן תפילה (מג״א 72 דק׳)", method: "4 שעות זמניות (מעלות 72 עד צאת 72)", time: zmanim.tefillahMga, elevTime: eT?.tefillahMga, hl: true },
        { name: "סוף זמן תפילה (מג״א 16.1°)", method: "4 שעות זמניות (מ-16.1°- עד 16.1°-)", time: zmanim.tefillahMga16, hl: false },
        ...(seasonal && seasonal.isErevPesach ? [
          { name: "🍞 סוף אכילת חמץ (מג״א)", method: "4 שעות זמניות (מג״א 72 דק׳)", time: zmanim.achilatChametzMga, elevTime: eT?.achilatChametzMga, seasonalRow: true },
          { name: "🔥 סוף ביעור חמץ (מג״א)", method: "5 שעות זמניות (מג״א 72 דק׳)", time: zmanim.biurChametzMga, elevTime: eT?.biurChametzMga, seasonalRow: true },
          { name: "🔥 ביעור חמץ (מג״א 16.1°)", method: "5 שעות זמניות (16.1°- לחומרא)", time: zmanim.biurChametzMga16, seasonalRow: true }
        ] : []),
        { name: "חצות היום והלילה", method: "שיא גובה השמש (דרום בדיוק)", time: zmanim.chatzot, hl: true },
        { name: "מנחה גדולה (מג״א)", method: "6.5 שעות זמניות מעלות (מינ׳ 30 דק׳)", time: zmanim.minchaGedolaMga, elevTime: eT?.minchaGedolaMga, hl: false },
        { name: "מנחה קטנה (מג״א)", method: "9.5 שעות זמניות מעלות 72", time: zmanim.minchaKetanaMga, elevTime: eT?.minchaKetanaMga, hl: false },
        { name: "פלג המנחה (מג״א)", method: "10.75 שעות זמניות מעלות 72", time: zmanim.plagHaMinchaMga, elevTime: eT?.plagHaMinchaMga, hl: false },
        { name: "שקיעת החמה", method: setMethodStr, time: zmanim.displaySunset, seaRefTime: (horizonCalcMode !== "sea" && zmanim.sunset !== zmanim.displaySunset) ? zmanim.sunset : null, hl: true },
        { name: "צאת הכוכבים (3 כוכבים)", method: `8.5° מתחת לאופק${omerTzaitNote}${bedikaNote}`, time: zmanim.tzait8_5, hl: true },
        { name: "צאת הכוכבים (ר״ת / מג״א)", method: "72 דקות רגילות אחר שקיעה", time: zmanim.tzaitRT, elevTime: eT?.tzaitRT, hl: true }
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
      // עיתים לבינה (גר״א + הפניית מג״א לק״ש וחמץ)
      rows = [
        { name: "עלות השחר (מעלות)", method: "16.1° מתחת לאופק (עיתים לבינה)", time: zmanim.alot16, hl: false },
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
        { name: "צאת הכוכבים (גאונים)", method: `8.5° (עיתים לבינה / 3 כוכבים)${omerTzaitNote}${bedikaNote}`, time: zmanim.tzait8_5, hl: true },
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
  chazalSky: {
    icon: "✡️",
    title: "שמיים במסורת ישראל וחז״ל",
    body: "שכבה ייעודית המדגישה על כיפת השמיים את גרמי השמיים והקבוצות המוזכרים במקרא, בגמרא (ברכות נ״ח–נ״ט) ובפרשנים: כימה (M45), כסיל (אוריון), עש על בניה (העגלה הגדולה), נחש בריח (הדרקון), חדרי תימן (שמי הדרום העמוק), נהר דינור (שביל החלב) וציר הצפון.",
    tip: "פתח את אקורדיון ✡️ שמיים במסורת ישראל וחז״ל בלוח הבקרה לקריאת הפסוקים ודברי חז״ל ולקפיצה ישירה לכל קבוצה בשמי הלילה."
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
  spacecraft: {
    icon: "🚀",
    title: "חלליות במערכת השמש (וויאג׳ר, ניו הורייזונס, פארקר, JWST וג׳ונו)",
    body: "מציג בזמן אמת במערכת השמש התלת-ממדית את 6 משימות החלל האיקוניות ביותר ואת מסלוליהן: וויאג׳ר 1 ו-2 בדרכן בחלל הבין-כוכבי, ניו הורייזונס בחגורת קויפר, פארקר הצוללת לעטרת השמש, ג׳יימס ווב בנקודת L2 וג׳ונו סביב צדק.",
    tip: "לחץ על כל חללית בתלת-ממד או דרך אקורדיון החלליות בלוח הבקרה כדי לקבל מרחק חי, מהירות וזמן הגעת אות רדיו מכדור הארץ."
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
  globalCrescentMap: {
    icon: "🌒",
    title: "מפת ראיית הלבנה העולמית על הגלובוס (3D)",
    body: "מחשבת ומקרינה על גבי כדור הארץ את אזורי הראות של הסהר החדש בערב ראש חודש לפי קריטריון עודה (Odeh 2004) או יאלופ (Yallop 1997): ירוק — נראה בקלות בעין, צהוב — נראה בתנאים מצוינים, כתום — משקפת/טלסקופ, ושקוף — אינו נראה.",
    tip: "דרך מקרא המפה שבפינה השמאלית העליונה ניתן לדפדף בין ערב 1, ערב 2 וערב 3 לאחר המולד ולראות כיצד פרבולת הראייה מתקדמת ממערב למזרח."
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

// --- בורר שיטת אופק להנץ ולשקיעה (מישורי / גובה אסטרונומי / הנץ נראה טופוגרפית מעל הרים) ---
const selectHorizonCalcMode = document.getElementById("selectHorizonCalcMode");
if (selectHorizonCalcMode) {
  selectHorizonCalcMode.addEventListener("change", (e) => {
    horizonCalcMode = e.target.value || "sea";
    useElevationForSunriseSunset = (horizonCalcMode !== "sea");
    if (typeof fetchElevationForLocation === "function") {
      fetchElevationForLocation(activeLocationKey);
    }
    if (horizonCalcMode === "topo" && typeof fetchTopographicHorizonProfile === "function") {
      fetchTopographicHorizonProfile(activeLocationKey, activeDate);
    }
    updateHalachicTable();
  });
}

// --- בורר פרופיל פוסקים (עיתים לבינה / מג״א / בעל התניא) וקפיצות עונתיות ---
document.querySelectorAll(".zmanim-profile-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const nextProf = btn.dataset.profile || "itim";
    activeZmanimProfile = nextProf;
    try { localStorage.setItem("solarSimZmanimProfile", activeZmanimProfile); } catch (e) {}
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

updateHeaderCityBadge();

// הפעלה בטוחה במקרה שמודול hebcal סיים להיטען לפני app-ui.js
if (window.hebcal && typeof window.initHebrewCalendarUI === "function") {
  window.initHebrewCalendarUI();
}




