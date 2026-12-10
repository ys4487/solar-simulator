/* =========================================================================
   hebrew-ui.js — לוח עברי, חגים, פרשת שבוע, מולד, קידוש לבנה וראיית הלבנה
   ========================================================================= */

// ================= לוח עברי, חגים ומולד =================
const HEB_MONTHS_REGULAR = [
  { id: 7, name: "תשרי" }, { id: 8, name: "חשוון" }, { id: 9, name: "כסלו" },
  { id: 10, name: "טבת" }, { id: 11, name: "שבט" }, { id: 12, name: "אדר" },
  { id: 1, name: "ניסן" }, { id: 2, name: "אייר" }, { id: 3, name: "סיוון" },
  { id: 4, name: "תמוז" }, { id: 5, name: "אב" }, { id: 6, name: "אלול" }
];
const HEB_MONTHS_LEAP = [
  { id: 7, name: "תשרי" }, { id: 8, name: "חשוון" }, { id: 9, name: "כסלו" },
  { id: 10, name: "טבת" }, { id: 11, name: "שבט" }, { id: 12, name: "אדר א׳" },
  { id: 13, name: "אדר ב׳" }, { id: 1, name: "ניסן" }, { id: 2, name: "אייר" },
  { id: 3, name: "סיוון" }, { id: 4, name: "תמוז" }, { id: 5, name: "אב" },
  { id: 6, name: "אלול" }
];

let lastMoladTarget = null;
let lastAstroMoladTarget = null;
let lastCandleLightingTarget = null;
let lastCrescentTarget = null;
let hebUiInitialized = false;

function populateHebDropdowns(hYear, hMonth, hDay) {
  if (!window.hebcal) return;
  const { HDate, gematriya } = window.hebcal;
  const selDay = document.getElementById("selectHebDay");
  const selMonth = document.getElementById("selectHebMonth");
  const selYear = document.getElementById("selectHebYear");
  if (!selDay || !selMonth || !selYear) return;

  // שנים (טווח של ±150 שנה סביב השנה הנוכחית)
  const minY = Math.min(5500, hYear - 50);
  const maxY = Math.max(6000, hYear + 50);
  if (selYear.options.length === 0 || hYear < parseInt(selYear.options[0].value) || hYear > parseInt(selYear.options[selYear.options.length - 1].value)) {
    selYear.innerHTML = "";
    for (let y = minY; y <= maxY; y++) {
      const opt = document.createElement("option");
      opt.value = y;
      opt.textContent = `${gematriya(y)} (${y})`;
      selYear.appendChild(opt);
    }
  }
  selYear.value = String(hYear);

  // חודשים (רגילה או מעוברת)
  const list = HDate.isLeapYear(hYear) ? HEB_MONTHS_LEAP : HEB_MONTHS_REGULAR;
  selMonth.innerHTML = "";
  list.forEach(m => {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.name;
    selMonth.appendChild(opt);
  });
  selMonth.value = String(hMonth);

  // ימים בחודש (29 או 30)
  const daysCount = HDate.daysInMonth(hMonth, hYear);
  selDay.innerHTML = "";
  for (let d = 1; d <= daysCount; d++) {
    const opt = document.createElement("option");
    opt.value = d;
    opt.textContent = gematriya(d);
    selDay.appendChild(opt);
  }
  selDay.value = String(Math.min(hDay, daysCount));
}

function getChanukahDisplayLabel(hDay, hMonth, hYear, isAfterSunset, HDate) {
  let chanukahDay = null; // 0 = כ״ד כסלו (ערב חנוכה), 1..8 = ימי חנוכה
  if (hMonth === 9) {
    if (hDay === 24) chanukahDay = 0;
    else if (hDay >= 25) chanukahDay = hDay - 24;
  } else if (hMonth === 10) {
    const kislevDays = HDate.daysInMonth(9, hYear);
    const d = (kislevDays - 24) + hDay;
    if (d >= 1 && d <= 8) chanukahDay = d;
  }
  if (chanukahDay === null) return null;

  const hebOrd = ["", "א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ז׳", "ח׳"];
  const fmtCandles = (n) => (n === 1 ? "נר 1" : `${n} נרות`);

  if (chanukahDay === 0) {
    // ליל כ״ד כסלו (מוצאי כ״ג) עדיין אינו חנוכה; ביום כ״ד כסלו זהו ערב חנוכה
    return isAfterSunset ? null : "ערב חנוכה (הערב: נר 1)";
  }
  if (isAfterSunset) {
    // אחרי השקיעה: התאריך העברי כבר התקדם ללילה החדש, ולכן מדליקים בדיוק chanukahDay נרות
    const prefix = chanukahDay === 8 ? "זאת חנוכה" : "חנוכה";
    return `${prefix} — ליל ${hebOrd[chanukahDay]} (מדליקים ${fmtCandles(chanukahDay)})`;
  }
  // במהלך היום (לפני השקיעה): מציין את יום החנוכה הנוכחי ואת ההדלקה של הערב הקרוב
  if (chanukahDay === 8) {
    return "זאת חנוכה (יום ח׳)";
  }
  return `חנוכה — יום ${hebOrd[chanukahDay]} (הערב: ${fmtCandles(chanukahDay + 1)})`;
}

function updateHebrewDateUI(isAfterSunset = false) {
  if (!window.hebcal || !activeDate) return;
  const { HDate, HebrewCalendar, Molad } = window.hebcal;

  let hd = new HDate(activeDate);
  if (isAfterSunset) hd = hd.next();

  const hDay = hd.getDate();
  const hMonth = hd.getMonth();
  const hYear = hd.getFullYear();

  // 1. עדכון תגית התאריך העברי בסרגל העליון
  const hebEl = document.getElementById("textHebrewDate");
  const israelKeys = ["jerusalem", "bneibrak", "modiinilit", "haifa", "beersheba", "safed", "beitar", "tel_aviv", "eilat"];
  const activeLoc = typeof LOCATIONS !== "undefined" ? LOCATIONS[activeLocationKey] : null;
  const isIsrael = israelKeys.includes(activeLocationKey) || Boolean(
    activeLoc && activeLoc.lat >= 29.4 && activeLoc.lat <= 33.4 && activeLoc.lon >= 34.2 && activeLoc.lon <= 35.9
  );
  const events = HebrewCalendar.getHolidaysOnDate(hd, isIsrael) || [];

  // תיקון חנוכה לפי השקיעה: מחליף את ספירת הנרות של Hebcal (המוצמדת ליום הלועזי) בספירה הלכתית מדויקת
  const holidayNames = [];
  events.forEach(ev => {
    const desc = typeof ev.getDesc === "function" ? ev.getDesc() : "";
    const txt = ev.render("he-x-NoNikud");
    if (desc.startsWith("Chanukah") || txt.startsWith("חנוכה")) return;
    holidayNames.push(txt);
  });
  const chanukahLabel = getChanukahDisplayLabel(hDay, hMonth, hYear, isAfterSunset, HDate);
  if (chanukahLabel) {
    holidayNames.unshift(chanukahLabel);
  }

  if (hebEl) {
    const dateStr = hd.renderGematriya(true);
    hebEl.textContent = isAfterSunset ? `אור ל${dateStr}` : dateStr;
    if (holidayNames.length > 0) {
      hebEl.classList.remove("text-emerald-300", "border-slate-800");
      hebEl.classList.add("text-amber-300", "border-amber-500/50");
      hebEl.title = holidayNames.join(" | ");
    } else {
      hebEl.classList.remove("text-amber-300", "border-amber-500/50");
      hebEl.classList.add("text-emerald-300", "border-slate-800");
      hebEl.title = "";
    }
  }

  // 2. עדכון בוחר התאריך העברי בלוח הבקרה
  populateHebDropdowns(hYear, hMonth, hDay);

  // 3. עדכון תיבת חגים וראש חודש בלוח הבקרה
  const holidayBox = document.getElementById("hebrewHolidayBox");
  if (holidayBox) {
    if (holidayNames.length > 0) {
      holidayBox.textContent = `✨ ${holidayNames.join(" • ")}`;
      holidayBox.classList.remove("hidden");
    } else {
      holidayBox.classList.add("hidden");
    }
  }

  // 3.5. פרשת השבוע הקרובה וזמני כניסת/צאת שבת
  const parashaEl = document.getElementById("textShabbatParasha");
  const shabbatTimesEl = document.getElementById("shabbatTimesText");
  if (parashaEl && shabbatTimesEl && typeof getUpcomingShabbatTimes === "function") {
    const shabInfo = getUpcomingShabbatTimes(activeDate);
    if (shabInfo) {
      const shabHd = new HDate(shabInfo.shabbatDate);
      const sedraEvents = HebrewCalendar.calendar({
        start: shabInfo.shabbatDate,
        end: shabInfo.shabbatDate,
        sedrot: true,
        il: isIsrael,
        noHolidays: true
      }) || [];

      let parashaTitle = "";
      if (sedraEvents.length > 0) {
        parashaTitle = sedraEvents[0].render("he-x-NoNikud");
      } else {
        const shabHolidays = HebrewCalendar.getHolidaysOnDate(shabHd, isIsrael) || [];
        parashaTitle = shabHolidays.length > 0 ? `שבת ${shabHolidays[0].render("he-x-NoNikud")}` : "שבת";
      }

      parashaEl.textContent = `${parashaTitle} (${shabHd.renderGematriya(true)})`;

      const friStr = `${String(shabInfo.fridayDate.getDate()).padStart(2, "0")}/${String(shabInfo.fridayDate.getMonth() + 1).padStart(2, "0")}`;
      const shabStr = `${String(shabInfo.shabbatDate.getDate()).padStart(2, "0")}/${String(shabInfo.shabbatDate.getMonth() + 1).padStart(2, "0")}`;

      shabbatTimesEl.innerHTML =
        `הדלקת נרות (${friStr}, ${shabInfo.candleOffset} דק׳): <span class="font-sci-fi text-amber-300 font-bold">${formatTime(shabInfo.candleLighting)}</span><br>` +
        `צאת שבת (${shabStr}, 8.5°): <span class="font-sci-fi text-purple-300 font-bold">${formatTime(shabInfo.shabTzait8_5)}</span> &nbsp;|&nbsp; ר״ת: <span class="font-sci-fi text-indigo-300 font-bold">${formatTime(shabInfo.shabTzaitRT)}</span>`;

      if (shabInfo.candleLighting !== null) {
        lastCandleLightingTarget = { date: shabInfo.fridayDate, minutes: shabInfo.candleLighting };
      }
    }
  }

  // 4. חישוב והצגת המולד הקרב (הלכתי + אסטרונומי בפורמט אחיד)
  const moladTextEl = document.getElementById("textHebrewMolad");
  if (moladTextEl) {
    const dowNames = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
    const currentTz = typeof getLocationTimezone === "function" ? getLocationTimezone(activeLocationKey, activeDate) : 2;
    const currentUtcMs = Date.UTC(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate(), 0, 0, 0) + (activeMinuteOfDay - currentTz * 60) * 60000;

    // פונקציית עזר לחישוב נתוני מולד עבור חודש ושנה עבריים
    const computeMoladInfo = (y, m) => {
      const molad = new Molad(y, m);
      const dow = molad.getDow();
      const mHour = molad.getHour();
      const mMin = molad.getMinutes();
      const mChalakim = molad.getChalakim();

      const rcDate = new HDate(1, m, y).greg();
      let bestDelta = 0;
      for (const d of [0, -1, 1, -2, 2, -3, 3]) {
        if (((rcDate.getDay() + d) % 7 + 7) % 7 === dow) {
          bestDelta = d;
          break;
        }
      }
      const moladJmtDate = new Date(rcDate.getFullYear(), rcDate.getMonth(), rcDate.getDate() + bestDelta);
      const jmtMinutes = mHour * 60 + mMin + (mChalakim / 18);
      const moladUtcMs = Date.UTC(moladJmtDate.getFullYear(), moladJmtDate.getMonth(), moladJmtDate.getDate(), 0, 0, 0) + (jmtMinutes - 141) * 60000;
      return { y, m, dow, mHour, mMin, mChalakim, moladJmtDate, moladUtcMs };
    };

    // בחירת המולד הקרב: אם מולד החודש הנוכחי כבר עבר — עוברים לחודש הבא
    let targetInfo = computeMoladInfo(hYear, hMonth);
    if (targetInfo.moladUtcMs < currentUtcMs) {
      const nextMonthHd = new HDate(HDate.daysInMonth(hMonth, hYear), hMonth, hYear).next();
      targetInfo = computeMoladInfo(nextMonthHd.getFullYear(), nextMonthHd.getMonth());
    }

    const list = HDate.isLeapYear(targetInfo.y) ? HEB_MONTHS_LEAP : HEB_MONTHS_REGULAR;
    const mObj = list.find(m => m.id === targetInfo.m);
    const monthName = mObj ? mObj.name : "";

    // א. מולד הלכתי (המרה לשעון מקומי לקפיצה + תצוגה אחידה)
    const mTz = typeof getLocationTimezone === "function" ? getLocationTimezone(activeLocationKey, new Date(targetInfo.moladUtcMs)) : 2;
    const mLocal = new Date(targetInfo.moladUtcMs + mTz * 3600000);
    const mDateObj = new Date(mLocal.getUTCFullYear(), mLocal.getUTCMonth(), mLocal.getUTCDate());
    const mLocalMin = mLocal.getUTCHours() * 60 + mLocal.getUTCMinutes() + mLocal.getUTCSeconds() / 60;
    lastMoladTarget = { date: mDateObj, minutes: mLocalMin };

    const mHebStr = new HDate(targetInfo.moladJmtDate).renderGematriya(true);
    const mGregStr = `${String(targetInfo.moladJmtDate.getDate()).padStart(2, "0")}/${String(targetInfo.moladJmtDate.getMonth() + 1).padStart(2, "0")}`;
    const mLocalTimeStr = `${String(mLocal.getUTCHours()).padStart(2, "0")}:${String(mLocal.getUTCMinutes()).padStart(2, "0")}`;
    moladTextEl.textContent = `🌙 מולד ${monthName}: יום ${dowNames[targetInfo.dow]}, ${mHebStr} (${mGregStr}), ${String(targetInfo.mHour).padStart(2, "0")}:${String(targetInfo.mMin).padStart(2, "0")} ו-${targetInfo.mChalakim} חלקים (מקומי: ${mLocalTimeStr})`;

    // ב. מולד אסטרונומי אמיתי (לאותו חודש קרב, בפורמט אחיד)
    const astroMoladEl = document.getElementById("textAstroMolad");
    if (astroMoladEl && typeof findAstronomicalNewMoon === "function") {
      const exactUtcMs = findAstronomicalNewMoon(targetInfo.moladUtcMs);
      const astroTz = typeof getLocationTimezone === "function" ? getLocationTimezone(activeLocationKey, new Date(exactUtcMs)) : 2;
      const astroLocal = new Date(exactUtcMs + astroTz * 3600000);

      const astroDateObj = new Date(astroLocal.getUTCFullYear(), astroLocal.getUTCMonth(), astroLocal.getUTCDate());
      const astroMin = astroLocal.getUTCHours() * 60 + astroLocal.getUTCMinutes() + astroLocal.getUTCSeconds() / 60;
      lastAstroMoladTarget = { date: astroDateObj, minutes: astroMin };

      const aHebStr = new HDate(astroDateObj).renderGematriya(true);
      const aGregStr = `${String(astroLocal.getUTCDate()).padStart(2, "0")}/${String(astroLocal.getUTCMonth() + 1).padStart(2, "0")}`;
      const tStr = `${String(astroLocal.getUTCHours()).padStart(2, "0")}:${String(astroLocal.getUTCMinutes()).padStart(2, "0")}`;
      astroMoladEl.textContent = `🌑 מולד אסטרונומי (${monthName}): יום ${dowNames[astroDateObj.getDay()]}, ${aHebStr} (${aGregStr}), ${tStr}`;
    }

    // ג. חישוב חלון זמני קידוש לבנה (לפי המולד ההלכתי של החודש הנוכחי)
    const klStatusEl = document.getElementById("klStatusBadge");
    const klTimesEl = document.getElementById("klTimesText");
    if (klStatusEl && klTimesEl) {
      const curMonthMolad = computeMoladInfo(hYear, hMonth);
      const mMs = curMonthMolad.moladUtcMs;
      const start3Ms = mMs + 3 * 86400000;                                      // תחילה: 3 ימים (שו"ע / ספרדים)
      const start7Ms = mMs + 7 * 86400000;                                      // תחילה: 7 ימים (רמ"א / אשכנזים)
      const endMs = mMs + (14 * 86400000) + (18 * 3600000) + (22 * 60000);      // סוף זמן: 14 יום, 18 שעות ו-22 דקות

      const fmtLocalKl = (utcMs) => {
        const tz = typeof getLocationTimezone === "function" ? getLocationTimezone(activeLocationKey, new Date(utcMs)) : 2;
        const d = new Date(utcMs + tz * 3600000);
        const localDateObj = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        const dayIdx = localDateObj.getDay();
        const dayLabel = dayIdx === 6 ? "שבת" : `יום ${dowNames[dayIdx]}`;
        const hebStr = new HDate(localDateObj).renderGematriya(true);
        const timeStr = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
        return `${dayLabel}, ${hebStr} (${timeStr})`;
      };

      if (currentUtcMs >= start7Ms && currentUtcMs <= endMs) {
        klStatusEl.textContent = "בזמן (לכל הדעות)";
        klStatusEl.className = "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-950 text-emerald-300 border border-emerald-600/50";
      } else if (currentUtcMs >= start3Ms && currentUtcMs < start7Ms) {
        klStatusEl.textContent = "בזמן (למנהג 3 ימים)";
        klStatusEl.className = "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-950 text-amber-300 border border-amber-600/50";
      } else {
        klStatusEl.textContent = "לא בזמן";
        klStatusEl.className = "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400";
      }

      klTimesEl.innerHTML =
        `תחילה (3 ימים): <span class="text-amber-300">${fmtLocalKl(start3Ms)}</span><br>` +
        `תחילה (7 ימים): <span class="text-emerald-300">${fmtLocalKl(start7Ms)}</span><br>` +
        `סוף זמן: <span class="text-rose-300">${fmtLocalKl(endMs)}</span>`;
    }

    // ד. סימולטור ראיית הלבנה החדשה (קידוש החודש) לפי המיקום הפעיל
    const crBadgeEl = document.getElementById("crescentStatusBadge");
    const crTextEl = document.getElementById("crescentDetailsText");
    const crBtnLabelEl = document.getElementById("labelJumpCrescent");
    if (crBadgeEl && crTextEl && typeof calculateCrescentVisibility === "function" && typeof findAstronomicalNewMoon === "function") {
      const curMonthMolad = computeMoladInfo(hYear, hMonth);
      const curMonthAstroMs = findAstronomicalNewMoon(curMonthMolad.moladUtcMs);
      // אם אנחנו בתוך 48 שעות מהמולד האסטרונומי של החודש הנוכחי — נציג את הראייה של חודש זה; אחרת של החודש הקרב
      const useCurrent = currentUtcMs <= curMonthAstroMs + 48 * 3600000;
      const refAstroMs = useCurrent ? curMonthAstroMs : findAstronomicalNewMoon(targetInfo.moladUtcMs);

      const evenings = calculateCrescentVisibility(refAstroMs);
      if (evenings && evenings.length > 0) {
        const firstEv = evenings[0];
        const bestEv = evenings.find(e => e.status === "visible" || e.status === "marginal") || evenings[evenings.length - 1];

        crBadgeEl.textContent = firstEv.statusLabel;
        crBadgeEl.className = `px-1.5 py-0.5 rounded text-[10px] font-semibold ${firstEv.badgeClass}`;

        const fmtEvening = (ev, title) => {
          const dayIdx = ev.date.getDay();
          const dayLabel = dayIdx === 6 ? "מוצ״ש" : `ערב ${dowNames[(dayIdx + 1) % 7]}`;
          const hebAfterSunset = new HDate(ev.date).next().renderGematriya(true);
          const vStr = `${ev.odehV >= 0 ? "+" : ""}${ev.odehV.toFixed(2)}`;
          const qStr = `${ev.yallopQ >= 0 ? "+" : ""}${ev.yallopQ.toFixed(3)}`;
          const yColor = ev.yallopZone === "A" ? "text-emerald-300" : (ev.yallopZone === "B" ? "text-amber-300" : (ev.yallopZone === "C" || ev.yallopZone === "D" ? "text-orange-300" : "text-rose-300"));
          return `
            <div class="bg-slate-950/70 p-2 rounded-lg border border-slate-800/80 space-y-1">
              <div class="flex items-center justify-between gap-1">
                <span class="font-bold text-slate-200">${title}: ${dayLabel}, אור ל${hebAfterSunset}</span>
                <span class="px-1.5 py-0.5 rounded text-[9px] font-semibold ${ev.badgeClass}">${ev.statusLabel} (${ev.odehZone})</span>
              </div>
              <div class="text-[10px] text-slate-400 leading-relaxed">
                שקיעה: <span class="font-sci-fi text-amber-300">${formatTime(ev.sunsetMin)}</span> •
                גיל: <span class="font-sci-fi text-sky-300">${ev.ageHours.toFixed(1)} ש׳</span> •
                גובה בשקיעה: <span class="font-sci-fi text-indigo-300">${ev.moonAltAtSunset.toFixed(1)}°</span> •
                שהייה: <span class="font-sci-fi text-emerald-300">${Math.round(ev.lagMinutes)} דק׳</span><br>
                בזמן מיטבי (<span class="font-sci-fi text-slate-300">${formatTime(ev.bestMin)}</span>):
                <span dir="ltr" class="font-sci-fi text-slate-200">ARCL ${ev.arclDeg.toFixed(2)}°</span> •
                <span dir="ltr" class="font-sci-fi text-slate-200">ARCV ${ev.arcvDeg.toFixed(2)}°</span> •
                רוחב סהר <span dir="ltr" class="font-sci-fi text-cyan-300">${ev.widthArcmin.toFixed(2)}'</span>
                <span class="text-slate-500">(SD' ${ev.sdTopoArcmin.toFixed(2)}')</span>
              </div>
              <div class="pt-1 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                <span class="text-slate-300">עודה (Odeh): <strong dir="ltr" class="font-sci-fi text-sky-300">V=${vStr}</strong> <span class="text-slate-400">(${ev.odehZone})</span></span>
                <span class="text-slate-300">יאלופ (Yallop): <strong dir="ltr" class="font-sci-fi ${yColor}">q=${qStr}</strong> <span class="${yColor}">(${ev.yallopZone} — ${ev.yallopLabel})</span></span>
              </div>
            </div>`;
        };

        let html = fmtEvening(firstEv, "ערב ראשון");
        if (firstEv.status !== "visible" && evenings[1]) {
          html += fmtEvening(evenings[1], "ערב שני");
        }
        crTextEl.innerHTML = html;

        const bestHeb = new HDate(bestEv.date).next().renderGematriya(true);
        if (crBtnLabelEl) {
          crBtnLabelEl.textContent = `🌅 צפה בסהר בשקיעה — אור ל${bestHeb} (מבט אופק 3D)`;
        }
        lastCrescentTarget = bestEv;
      }
    }
  }
}

function applyHebrewSelection() {
  if (!window.hebcal) return;
  const { HDate } = window.hebcal;
  const hYear = parseInt(document.getElementById("selectHebYear").value, 10);
  let hMonth = parseInt(document.getElementById("selectHebMonth").value, 10);
  if (!HDate.isLeapYear(hYear) && hMonth === 13) hMonth = 12;
  const maxDay = HDate.daysInMonth(hMonth, hYear);
  const hDay = Math.min(parseInt(document.getElementById("selectHebDay").value, 10), maxDay);

  const gDate = new HDate(hDay, hMonth, hYear).greg();
  activeDate = new Date(gDate.getFullYear(), gDate.getMonth(), gDate.getDate());
  updateDateDisplay();
  refreshActiveView();
  updateHalachicTable();
}

window.initHebrewCalendarUI = function () {
  if (hebUiInitialized) return;
  hebUiInitialized = true;

  ["selectHebDay", "selectHebMonth", "selectHebYear"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", applyHebrewSelection);
  });

  const btnMolad = document.getElementById("btnHebrewMolad");
  if (btnMolad) {
    btnMolad.addEventListener("click", () => {
      if (!lastMoladTarget) return;
      activeDate = new Date(lastMoladTarget.date.getTime());
      activeMinuteOfDay = lastMoladTarget.minutes;
      sliderTime.value = Math.floor(activeMinuteOfDay);
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
      updateDateDisplay();
      toggleDrawer(false);
      refreshActiveView();
      updateHalachicTable();
    });
  }

  const btnCandle = document.getElementById("btnJumpCandleLighting");
  if (btnCandle) {
    btnCandle.addEventListener("click", () => {
      if (!lastCandleLightingTarget) return;
      activeDate = new Date(lastCandleLightingTarget.date.getTime());
      activeMinuteOfDay = lastCandleLightingTarget.minutes;
      sliderTime.value = Math.floor(activeMinuteOfDay);
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
      updateDateDisplay();
      toggleDrawer(false);
      refreshActiveView();
      updateHalachicTable();
    });
  }

  const btnCrescent = document.getElementById("btnJumpCrescentView");
  if (btnCrescent) {
    btnCrescent.addEventListener("click", () => {
      if (!lastCrescentTarget) return;
      activeDate = new Date(lastCrescentTarget.date.getTime());
      activeMinuteOfDay = lastCrescentTarget.viewMin;
      sliderTime.value = Math.floor(activeMinuteOfDay);
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
      updateDateDisplay();
      toggleDrawer(false);
      switchView("horizon");
      if (typeof setGroundLookDirection === "function") {
        setGroundLookDirection(lastCrescentTarget.moonViewAz, Math.max(6, lastCrescentTarget.moonViewAlt));
      }
      refreshActiveView();
      updateHalachicTable();
    });
  }

  const btnAstroMolad = document.getElementById("btnAstroMolad");
  if (btnAstroMolad) {
    btnAstroMolad.addEventListener("click", () => {
      if (!lastAstroMoladTarget) return;
      activeDate = new Date(lastAstroMoladTarget.date.getTime());
      activeMinuteOfDay = lastAstroMoladTarget.minutes;
      sliderTime.value = Math.floor(activeMinuteOfDay);
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
      updateDateDisplay();
      toggleDrawer(false);
      refreshActiveView();
      updateHalachicTable();
    });
  }

  updateHalachicTable();
};


