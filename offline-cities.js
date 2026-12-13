/* =========================================================================
   offline-cities.js — מאגר מובנה של 151 ערים וקהילות בארץ ובעולם לעבודה 100% אופליין
   • כולל קואורדינטות מדויקות, גובה מעל/מתחת לפני הים ואזור זמן בסיסי
   • משולב אוטומטית בחיפוש הערים המהיר ובגיבוי גובה במצב ללא אינטרנט
   ========================================================================= */

const OFFLINE_CITIES_DB = [
  { id: "il_jerusalem", name: "ירושלים", en: "Jerusalem", country: "ישראל", lat: 31.7767, lon: 35.2345, elev: 754, tz: 2, aliases: "הכותל ירושלם" },
  { id: "il_bneibrak", name: "בני ברק", en: "Bnei Brak", country: "ישראל", lat: 32.0833, lon: 34.8333, elev: 25, tz: 2, aliases: "ב״ב" },
  { id: "il_telaviv", name: "תל אביב-יפו", en: "Tel Aviv", country: "ישראל", lat: 32.0853, lon: 34.7818, elev: 15, tz: 2, aliases: "ת״א יפו" },
  { id: "il_modiinilit", name: "מודיעין עילית", en: "Modiin Illit", country: "ישראל", lat: 31.9322, lon: 35.0425, elev: 320, tz: 2, aliases: "קרית ספר" },
  { id: "il_beitar", name: "ביתר עילית", en: "Beitar Illit", country: "ישראל", lat: 31.6989, lon: 35.1158, elev: 880, tz: 2, aliases: "ביתר" },
  { id: "il_beitshemesh", name: "בית שמש", en: "Beit Shemesh", country: "ישראל", lat: 31.747, lon: 34.9881, elev: 240, tz: 2, aliases: "רמת בית שמש" },
  { id: "il_elad", name: "אלעד", en: "Elad", country: "ישראל", lat: 32.0519, lon: 34.9519, elev: 130, tz: 2 },
  { id: "il_ashdod", name: "אשדוד", en: "Ashdod", country: "ישראל", lat: 31.8044, lon: 34.6553, elev: 22, tz: 2 },
  { id: "il_haifa", name: "חיפה", en: "Haifa", country: "ישראל", lat: 32.794, lon: 34.9896, elev: 150, tz: 2, aliases: "כרמל" },
  { id: "il_safed", name: "צפת", en: "Safed", country: "ישראל", lat: 32.9646, lon: 35.496, elev: 850, tz: 2, aliases: "Tzfat" },
  { id: "il_tiberias", name: "טבריה", en: "Tiberias", country: "ישראל", lat: 32.7922, lon: 35.5312, elev: -160, tz: 2, aliases: "כנרת" },
  { id: "il_meron", name: "מירון", en: "Meron", country: "ישראל", lat: 32.9825, lon: 35.4425, elev: 690, tz: 2, aliases: "רשב״י הר מירון" },
  { id: "il_beersheba", name: "באר שבע", en: "Beer Sheva", country: "ישראל", lat: 31.2518, lon: 34.7913, elev: 260, tz: 2, aliases: "ב״ש" },
  { id: "il_eilat", name: "אילת", en: "Eilat", country: "ישראל", lat: 29.5577, lon: 34.9519, elev: 25, tz: 2, aliases: "ים סוף" },
  { id: "il_mitzperamon", name: "מצפה רמון", en: "Mitzpe Ramon", country: "ישראל", lat: 30.6094, lon: 34.8011, elev: 860, tz: 2, aliases: "מכתש רמון" },
  { id: "il_hebron", name: "חברון / קריית ארבע", en: "Hebron", country: "ישראל", lat: 31.5247, lon: 35.1107, elev: 930, tz: 2, aliases: "מערת המכפלה" },
  { id: "il_petahtikva", name: "פתח תקווה", en: "Petah Tikva", country: "ישראל", lat: 32.084, lon: 34.8878, elev: 55, tz: 2, aliases: "פ״ת" },
  { id: "il_rishon", name: "ראשון לציון", en: "Rishon LeZion", country: "ישראל", lat: 31.973, lon: 34.7925, elev: 45, tz: 2, aliases: "ראשל״צ" },
  { id: "il_netanya", name: "נתניה", en: "Netanya", country: "ישראל", lat: 32.3215, lon: 34.8532, elev: 35, tz: 2, aliases: "קרית צאנז" },
  { id: "il_rehovot", name: "רחובות", en: "Rehovot", country: "ישראל", lat: 31.8928, lon: 34.8113, elev: 60, tz: 2 },
  { id: "il_raanana", name: "רעננה", en: "Raanana", country: "ישראל", lat: 32.1848, lon: 34.8713, elev: 55, tz: 2 },
  { id: "il_kfarsaba", name: "כפר סבא", en: "Kfar Saba", country: "ישראל", lat: 32.178, lon: 34.9066, elev: 52, tz: 2 },
  { id: "il_herzliya", name: "הרצליה", en: "Herzliya", country: "ישראל", lat: 32.1624, lon: 34.8447, elev: 30, tz: 2 },
  { id: "il_holon", name: "חולון", en: "Holon", country: "ישראל", lat: 32.0158, lon: 34.7874, elev: 30, tz: 2 },
  { id: "il_batyam", name: "בת ים", en: "Bat Yam", country: "ישראל", lat: 32.0171, lon: 34.7454, elev: 15, tz: 2 },
  { id: "il_ramatgan", name: "רמת גן", en: "Ramat Gan", country: "ישראל", lat: 32.068, lon: 34.8248, elev: 40, tz: 2 },
  { id: "il_givatayim", name: "גבעתיים", en: "Givatayim", country: "ישראל", lat: 32.0723, lon: 34.8089, elev: 55, tz: 2 },
  { id: "il_modiin", name: "מודיעין-מכבים-רעות", en: "Modiin", country: "ישראל", lat: 31.8903, lon: 35.0104, elev: 260, tz: 2 },
  { id: "il_ashkelon", name: "אשקלון", en: "Ashkelon", country: "ישראל", lat: 31.6688, lon: 34.5743, elev: 30, tz: 2 },
  { id: "il_kiryatgat", name: "קריית גת", en: "Kiryat Gat", country: "ישראל", lat: 31.6099, lon: 34.7642, elev: 130, tz: 2 },
  { id: "il_ofakim", name: "אופקים", en: "Ofakim", country: "ישראל", lat: 31.3141, lon: 34.6203, elev: 140, tz: 2 },
  { id: "il_netivot", name: "נתיבות", en: "Netivot", country: "ישראל", lat: 31.4231, lon: 34.5891, elev: 140, tz: 2 },
  { id: "il_sderot", name: "שדרות", en: "Sderot", country: "ישראל", lat: 31.525, lon: 34.5969, elev: 100, tz: 2 },
  { id: "il_arad", name: "ערד", en: "Arad", country: "ישראל", lat: 31.2588, lon: 35.2128, elev: 600, tz: 2 },
  { id: "il_dimona", name: "דימונה", en: "Dimona", country: "ישראל", lat: 31.0694, lon: 35.0332, elev: 560, tz: 2 },
  { id: "il_afula", name: "עפולה", en: "Afula", country: "ישראל", lat: 32.6078, lon: 35.2897, elev: 65, tz: 2 },
  { id: "il_nofhagalil", name: "נוף הגליל / נצרת", en: "Nof HaGalil", country: "ישראל", lat: 32.7081, lon: 35.3249, elev: 430, tz: 2, aliases: "Nazareth" },
  { id: "il_karmiel", name: "כרמיאל", en: "Karmiel", country: "ישראל", lat: 32.9199, lon: 35.2901, elev: 290, tz: 2 },
  { id: "il_nahariya", name: "נהריה", en: "Nahariya", country: "ישראל", lat: 33.0059, lon: 35.0941, elev: 12, tz: 2 },
  { id: "il_akko", name: "עכו", en: "Acre", country: "ישראל", lat: 32.9278, lon: 35.0818, elev: 10, tz: 2, aliases: "Akko" },
  { id: "il_maalot", name: "מעלות-תרשיחא", en: "Maalot-Tarshiha", country: "ישראל", lat: 33.0167, lon: 35.2708, elev: 520, tz: 2 },
  { id: "il_kiryatshmona", name: "קריית שמונה", en: "Kiryat Shmona", country: "ישראל", lat: 33.2073, lon: 35.5721, elev: 150, tz: 2 },
  { id: "il_katzrin", name: "קצרין (רמת הגולן)", en: "Katzrin", country: "ישראל", lat: 32.9926, lon: 35.6915, elev: 340, tz: 2, aliases: "גולן" },
  { id: "il_hermon", name: "הר החרמון (נווה אטי״ב)", en: "Mount Hermon", country: "ישראל", lat: 33.261, lon: 35.746, elev: 1600, tz: 2, aliases: "חרמון" },
  { id: "il_ariel", name: "אריאל", en: "Ariel", country: "ישראל", lat: 32.1065, lon: 35.1845, elev: 580, tz: 2 },
  { id: "il_maaleadumim", name: "מעלה אדומים", en: "Maale Adumim", country: "ישראל", lat: 31.7774, lon: 35.2979, elev: 480, tz: 2 },
  { id: "il_efrat", name: "אפרת (גוש עציון)", en: "Efrat", country: "ישראל", lat: 31.6566, lon: 35.1506, elev: 940, tz: 2, aliases: "גוש עציון" },
  { id: "il_givatzeev", name: "גבעת זאב", en: "Givat Zeev", country: "ישראל", lat: 31.8603, lon: 35.1681, elev: 770, tz: 2 },
  { id: "il_yavne", name: "יבנה", en: "Yavne", country: "ישראל", lat: 31.878, lon: 34.7398, elev: 30, tz: 2 },
  { id: "il_lod", name: "לוד / רמלה", en: "Lod", country: "ישראל", lat: 31.9514, lon: 34.8881, elev: 65, tz: 2, aliases: "Ramla" },
  { id: "il_hadera", name: "חדרה", en: "Hadera", country: "ישראל", lat: 32.434, lon: 34.9197, elev: 25, tz: 2 },
  { id: "il_zichron", name: "זכרון יעקב", en: "Zichron Yaakov", country: "ישראל", lat: 32.5708, lon: 34.9519, elev: 170, tz: 2 },
  { id: "il_roshhaayin", name: "ראש העין", en: "Rosh HaAyin", country: "ישראל", lat: 32.0956, lon: 34.9566, elev: 95, tz: 2 },
  { id: "il_rechasim", name: "רכסים", en: "Rekhasim", country: "ישראל", lat: 32.7486, lon: 35.0989, elev: 85, tz: 2 },
  { id: "il_harish", name: "חריש", en: "Harish", country: "ישראל", lat: 32.4597, lon: 35.0419, elev: 110, tz: 2 },
  { id: "il_emanuel", name: "עמנואל", en: "Immanuel", country: "ישראל", lat: 32.1603, lon: 35.1342, elev: 410, tz: 2 },
  { id: "il_telzstone", name: "קריית יערים (טלז-סטון)", en: "Kiryat Yearim", country: "ישראל", lat: 31.8025, lon: 35.1042, elev: 680, tz: 2, aliases: "טלזסטון" },
  { id: "il_kfarchabad", name: "כפר חב״ד", en: "Kfar Chabad", country: "ישראל", lat: 31.9896, lon: 34.8519, elev: 45, tz: 2 },
  { id: "il_eingedi", name: "עין גדי / ים המלח", en: "Ein Gedi Dead Sea", country: "ישראל", lat: 31.4519, lon: 35.3886, elev: -395, tz: 2, aliases: "מצדה ים המלח" },
  { id: "us_newyork", name: "ניו יורק (ברוקלין)", en: "New York", country: "ארה״ב", lat: 40.7128, lon: -74.006, elev: 10, tz: -5, aliases: "Brooklyn Manhattan NY" },
  { id: "us_lakewood", name: "לייקווד (ניו ג׳רזי)", en: "Lakewood", country: "ארה״ב", lat: 40.0979, lon: -74.2176, elev: 20, tz: -5, aliases: "NJ" },
  { id: "us_monsey", name: "מונסי (ניו יורק)", en: "Monsey", country: "ארה״ב", lat: 41.1112, lon: -74.0685, elev: 165, tz: -5, aliases: "Spring Valley" },
  { id: "us_kiryasjoel", name: "קריית יואל (מונרו)", en: "Kiryas Joel", country: "ארה״ב", lat: 41.3404, lon: -74.1674, elev: 215, tz: -5, aliases: "Monroe" },
  { id: "us_miami", name: "מיאמי", en: "Miami", country: "ארה״ב", lat: 25.7617, lon: -80.1918, elev: 2, tz: -5, aliases: "Boca Raton Florida" },
  { id: "us_losangeles", name: "לוס אנג׳לס", en: "Los Angeles", country: "ארה״ב", lat: 34.0522, lon: -118.2437, elev: 89, tz: -8, aliases: "LA California" },
  { id: "us_chicago", name: "שיקגו", en: "Chicago", country: "ארה״ב", lat: 41.8781, lon: -87.6298, elev: 182, tz: -6, aliases: "Skokie" },
  { id: "us_boston", name: "בוסטון", en: "Boston", country: "ארה״ב", lat: 42.3601, lon: -71.0589, elev: 14, tz: -5, aliases: "Brookline" },
  { id: "us_philadelphia", name: "פילדלפיה", en: "Philadelphia", country: "ארה״ב", lat: 39.9526, lon: -75.1652, elev: 12, tz: -5 },
  { id: "us_baltimore", name: "בולטימור", en: "Baltimore", country: "ארה״ב", lat: 39.2904, lon: -76.6122, elev: 30, tz: -5 },
  { id: "us_cleveland", name: "קליבלנד", en: "Cleveland", country: "ארה״ב", lat: 41.4993, lon: -81.6944, elev: 199, tz: -5 },
  { id: "us_detroit", name: "דטרויט", en: "Detroit", country: "ארה״ב", lat: 42.3314, lon: -83.0458, elev: 183, tz: -5 },
  { id: "us_washington", name: "וושינגטון די.סי.", en: "Washington DC", country: "ארה״ב", lat: 38.9072, lon: -77.0369, elev: 25, tz: -5 },
  { id: "us_atlanta", name: "אטלנטה", en: "Atlanta", country: "ארה״ב", lat: 33.749, lon: -84.388, elev: 320, tz: -5 },
  { id: "us_dallas", name: "דאלאס", en: "Dallas", country: "ארה״ב", lat: 32.7767, lon: -96.797, elev: 131, tz: -6 },
  { id: "us_houston", name: "יוסטון", en: "Houston", country: "ארה״ב", lat: 29.7604, lon: -95.3698, elev: 15, tz: -6 },
  { id: "us_denver", name: "דנבר", en: "Denver", country: "ארה״ב", lat: 39.7392, lon: -104.9903, elev: 1609, tz: -7 },
  { id: "us_phoenix", name: "פיניקס", en: "Phoenix", country: "ארה״ב", lat: 33.4484, lon: -112.074, elev: 331, tz: -7 },
  { id: "us_lasvegas", name: "לאס וגאס", en: "Las Vegas", country: "ארה״ב", lat: 36.1699, lon: -115.1398, elev: 610, tz: -8 },
  { id: "us_sanfrancisco", name: "סן פרנסיסקו", en: "San Francisco", country: "ארה״ב", lat: 37.7749, lon: -122.4194, elev: 16, tz: -8 },
  { id: "us_seattle", name: "סיאטל", en: "Seattle", country: "ארה״ב", lat: 47.6062, lon: -122.3321, elev: 56, tz: -8 },
  { id: "us_anchorage", name: "אנקורג׳ (אלסקה)", en: "Anchorage", country: "ארה״ב", lat: 61.2181, lon: -149.9003, elev: 31, tz: -9, aliases: "Alaska" },
  { id: "us_honolulu", name: "הונולולו (הוואי)", en: "Honolulu", country: "ארה״ב", lat: 21.3069, lon: -157.8583, elev: 6, tz: -10, aliases: "Hawaii" },
  { id: "ca_toronto", name: "טורונטו", en: "Toronto", country: "קנדה", lat: 43.6532, lon: -79.3832, elev: 76, tz: -5 },
  { id: "ca_montreal", name: "מונטריאול", en: "Montreal", country: "קנדה", lat: 45.5017, lon: -73.5673, elev: 36, tz: -5 },
  { id: "ca_vancouver", name: "ונקובר", en: "Vancouver", country: "קנדה", lat: 49.2827, lon: -123.1207, elev: 20, tz: -8 },
  { id: "mx_mexicocity", name: "מקסיקו סיטי", en: "Mexico City", country: "מקסיקו", lat: 19.4326, lon: -99.1332, elev: 2240, tz: -6 },
  { id: "pa_panamacity", name: "פנמה סיטי", en: "Panama City", country: "פנמה", lat: 8.9824, lon: -79.5199, elev: 20, tz: -5 },
  { id: "ua_uman", name: "אומן", en: "Uman", country: "אוקראינה", lat: 48.7484, lon: 30.2218, elev: 210, tz: 2, aliases: "רבי נחמן" },
  { id: "ua_kyiv", name: "קייב", en: "Kyiv", country: "אוקראינה", lat: 50.4501, lon: 30.5234, elev: 179, tz: 2, aliases: "Kiev" },
  { id: "ua_medzhybizh", name: "מעז׳יבוז׳", en: "Medzhybizh", country: "אוקראינה", lat: 49.4394, lon: 27.405, elev: 285, tz: 2, aliases: "בעש״ט" },
  { id: "ua_berdychev", name: "ברדיטשוב", en: "Berdychiv", country: "אוקראינה", lat: 49.8993, lon: 28.5877, elev: 250, tz: 2 },
  { id: "ua_odessa", name: "אודסה", en: "Odesa", country: "אוקראינה", lat: 46.4825, lon: 30.7233, elev: 45, tz: 2, aliases: "Odessa" },
  { id: "pl_warsaw", name: "ורשה", en: "Warsaw", country: "פולין", lat: 52.2297, lon: 21.0122, elev: 110, tz: 1 },
  { id: "pl_krakow", name: "קרקוב", en: "Krakow", country: "פולין", lat: 50.0647, lon: 19.945, elev: 219, tz: 1, aliases: "רמ״א" },
  { id: "pl_lezajsk", name: "ליז׳נסק", en: "Lezajsk", country: "פולין", lat: 50.2614, lon: 22.4192, elev: 185, tz: 1, aliases: "רבי אלימלך" },
  { id: "lt_vilnius", name: "וילנה", en: "Vilnius", country: "ליטא", lat: 54.6872, lon: 25.2797, elev: 112, tz: 2, aliases: "Vilna הגר״א" },
  { id: "hu_budapest", name: "בודפשט", en: "Budapest", country: "הונגריה", lat: 47.4979, lon: 19.0402, elev: 102, tz: 1 },
  { id: "hu_kerestir", name: "קרעסטיר (בודרוגקרסטור)", en: "Bodrogkeresztur", country: "הונגריה", lat: 48.1558, lon: 21.3636, elev: 115, tz: 1, aliases: "רבי ישעיהלה Kerestir" },
  { id: "cz_prague", name: "פראג", en: "Prague", country: "צ׳כיה", lat: 50.0755, lon: 14.4378, elev: 235, tz: 1, aliases: "מהר״ל" },
  { id: "at_vienna", name: "וינה", en: "Vienna", country: "אוסטריה", lat: 48.2082, lon: 16.3738, elev: 171, tz: 1 },
  { id: "gb_london", name: "לונדון", en: "London", country: "בריטניה", lat: 51.5074, lon: -0.1278, elev: 11, tz: 0, aliases: "Stamford Hill Golders Green" },
  { id: "gb_manchester", name: "מנצ׳סטר", en: "Manchester", country: "בריטניה", lat: 53.4808, lon: -2.2426, elev: 38, tz: 0 },
  { id: "gb_gateshead", name: "גייטסהד", en: "Gateshead", country: "בריטניה", lat: 54.9621, lon: -1.6017, elev: 65, tz: 0 },
  { id: "be_antwerp", name: "אנטוורפן", en: "Antwerp", country: "בלגיה", lat: 51.2194, lon: 4.4025, elev: 10, tz: 1 },
  { id: "be_brussels", name: "בריסל", en: "Brussels", country: "בלגיה", lat: 50.8503, lon: 4.3517, elev: 50, tz: 1 },
  { id: "nl_amsterdam", name: "אמסטרדם", en: "Amsterdam", country: "הולנד", lat: 52.3676, lon: 4.9041, elev: 2, tz: 1 },
  { id: "fr_paris", name: "פריז", en: "Paris", country: "צרפת", lat: 48.8566, lon: 2.3522, elev: 35, tz: 1 },
  { id: "fr_marseille", name: "מרסיי", en: "Marseille", country: "צרפת", lat: 43.2965, lon: 5.3698, elev: 20, tz: 1 },
  { id: "fr_lyon", name: "ליון", en: "Lyon", country: "צרפת", lat: 45.764, lon: 4.8357, elev: 175, tz: 1 },
  { id: "fr_strasbourg", name: "שטרסבורג", en: "Strasbourg", country: "צרפת", lat: 48.5734, lon: 7.7521, elev: 142, tz: 1 },
  { id: "ch_zurich", name: "ציריך", en: "Zurich", country: "שווייץ", lat: 47.3769, lon: 8.5417, elev: 408, tz: 1 },
  { id: "ch_geneva", name: "ז׳נבה", en: "Geneva", country: "שווייץ", lat: 46.2044, lon: 6.1432, elev: 375, tz: 1 },
  { id: "de_berlin", name: "ברלין", en: "Berlin", country: "גרמניה", lat: 52.52, lon: 13.405, elev: 34, tz: 1 },
  { id: "de_frankfurt", name: "פרנקפורט", en: "Frankfurt", country: "גרמניה", lat: 50.1109, lon: 8.6821, elev: 112, tz: 1 },
  { id: "de_munich", name: "מינכן", en: "Munich", country: "גרמניה", lat: 48.1351, lon: 11.582, elev: 519, tz: 1 },
  { id: "it_rome", name: "רומא", en: "Rome", country: "איטליה", lat: 41.9028, lon: 12.4964, elev: 21, tz: 1 },
  { id: "it_milan", name: "מילאנו", en: "Milan", country: "איטליה", lat: 45.4642, lon: 9.19, elev: 122, tz: 1 },
  { id: "es_madrid", name: "מדריד", en: "Madrid", country: "ספרד", lat: 40.4168, lon: -3.7038, elev: 657, tz: 1 },
  { id: "es_barcelona", name: "ברצלונה", en: "Barcelona", country: "ספרד", lat: 41.3874, lon: 2.1686, elev: 12, tz: 1 },
  { id: "pt_lisbon", name: "ליסבון", en: "Lisbon", country: "פורטוגל", lat: 38.7223, lon: -9.1393, elev: 35, tz: 0 },
  { id: "gr_athens", name: "אתונה", en: "Athens", country: "יוון", lat: 37.9838, lon: 23.7275, elev: 70, tz: 2 },
  { id: "tr_istanbul", name: "איסטנבול", en: "Istanbul", country: "טורקיה", lat: 41.0082, lon: 28.9784, elev: 40, tz: 3 },
  { id: "ru_moscow", name: "מוסקבה", en: "Moscow", country: "רוסיה", lat: 55.7558, lon: 37.6173, elev: 156, tz: 3 },
  { id: "ru_stpetersburg", name: "סנט פטרסבורג", en: "Saint Petersburg", country: "רוסיה", lat: 59.9343, lon: 30.3351, elev: 12, tz: 3 },
  { id: "is_reykjavik", name: "רייקיאוויק", en: "Reykjavik", country: "איסלנד", lat: 64.1466, lon: -21.9426, elev: 15, tz: 0 },
  { id: "se_stockholm", name: "סטוקהולם", en: "Stockholm", country: "שוודיה", lat: 59.3293, lon: 18.0686, elev: 28, tz: 1 },
  { id: "ar_buenosaires", name: "בואנוס איירס", en: "Buenos Aires", country: "ארגנטינה", lat: -34.6037, lon: -58.3816, elev: 25, tz: -3 },
  { id: "br_saopaulo", name: "סאו פאולו", en: "Sao Paulo", country: "ברזיל", lat: -23.5505, lon: -46.6333, elev: 760, tz: -3 },
  { id: "br_rio", name: "ריו דה ז׳ניירו", en: "Rio de Janeiro", country: "ברזיל", lat: -22.9068, lon: -43.1729, elev: 11, tz: -3 },
  { id: "cl_santiago", name: "סנטיאגו", en: "Santiago", country: "צ׳ילה", lat: -33.4489, lon: -70.6693, elev: 570, tz: -4 },
  { id: "pe_lima", name: "לימה", en: "Lima", country: "פרו", lat: -12.0464, lon: -77.0428, elev: 154, tz: -5 },
  { id: "co_bogota", name: "בוגוטה", en: "Bogota", country: "קולומביה", lat: 4.711, lon: -74.0721, elev: 2640, tz: -5 },
  { id: "ma_casablanca", name: "קזבלנקה", en: "Casablanca", country: "מרוקו", lat: 33.5731, lon: -7.5898, elev: 25, tz: 1 },
  { id: "ma_marrakesh", name: "מרקש", en: "Marrakesh", country: "מרוקו", lat: 31.6295, lon: -7.9811, elev: 466, tz: 1 },
  { id: "tn_djerba", name: "ג׳רבה", en: "Djerba", country: "תוניסיה", lat: 33.8076, lon: 10.8451, elev: 15, tz: 1, aliases: "אלגריבה" },
  { id: "za_johannesburg", name: "יוהנסבורג", en: "Johannesburg", country: "דרום אפריקה", lat: -26.2041, lon: 28.0473, elev: 1753, tz: 2 },
  { id: "za_capetown", name: "קייפטאון", en: "Cape Town", country: "דרום אפריקה", lat: -33.9249, lon: 18.4241, elev: 25, tz: 2 },
  { id: "eg_cairo", name: "קהיר", en: "Cairo", country: "מצרים", lat: 30.0444, lon: 31.2357, elev: 23, tz: 2, aliases: "פוסטאט רמב״ם" },
  { id: "ae_dubai", name: "דובאי", en: "Dubai", country: "איחוד האמירויות", lat: 25.2048, lon: 55.2708, elev: 5, tz: 4 },
  { id: "in_mumbai", name: "מומבאי", en: "Mumbai", country: "הודו", lat: 19.076, lon: 72.8777, elev: 14, tz: 5.5 },
  { id: "in_delhi", name: "ניו דלהי", en: "New Delhi", country: "הודו", lat: 28.6139, lon: 77.209, elev: 216, tz: 5.5 },
  { id: "th_bangkok", name: "בנגקוק", en: "Bangkok", country: "תאילנד", lat: 13.7563, lon: 100.5018, elev: 2, tz: 7 },
  { id: "sg_singapore", name: "סינגפור", en: "Singapore", country: "סינגפור", lat: 1.3521, lon: 103.8198, elev: 15, tz: 8 },
  { id: "hk_hongkong", name: "הונג קונג", en: "Hong Kong", country: "סין", lat: 22.3193, lon: 114.1694, elev: 32, tz: 8 },
  { id: "cn_beijing", name: "בייג׳ינג", en: "Beijing", country: "סין", lat: 39.9042, lon: 116.4074, elev: 43, tz: 8 },
  { id: "cn_shanghai", name: "שנחאי", en: "Shanghai", country: "סין", lat: 31.2304, lon: 121.4737, elev: 4, tz: 8 },
  { id: "jp_tokyo", name: "טוקיו", en: "Tokyo", country: "יפן", lat: 35.6762, lon: 139.6503, elev: 40, tz: 9 },
  { id: "kr_seoul", name: "סיאול", en: "Seoul", country: "דרום קוריאה", lat: 37.5665, lon: 126.978, elev: 38, tz: 9 },
  { id: "au_melbourne", name: "מלבורן", en: "Melbourne", country: "אוסטרליה", lat: -37.8136, lon: 144.9631, elev: 31, tz: 10 },
  { id: "au_sydney", name: "סידני", en: "Sydney", country: "אוסטרליה", lat: -33.8688, lon: 151.2093, elev: 19, tz: 10 },
  { id: "nz_auckland", name: "אוקלנד", en: "Auckland", country: "ניו זילנד", lat: -36.8485, lon: 174.7633, elev: 26, tz: 12 }
];

function searchOfflineCities(rawQuery, limit = 8) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (q.length < 2) return [];
  const scored = [];
  for (let i = 0; i < OFFLINE_CITIES_DB.length; i++) {
    const c = OFFLINE_CITIES_DB[i];
    const nHe = c.name.toLowerCase();
    const nEn = c.en.toLowerCase();
    const ctry = c.country.toLowerCase();
    const als = (c.aliases || "").toLowerCase();
    let score = 0;
    if (nHe === q || nEn === q) score = 120;
    else if (nHe.startsWith(q) || nEn.startsWith(q)) score = 95;
    else if (nHe.includes(q) || nEn.includes(q)) score = 70;
    else if (als && als.includes(q)) score = 60;
    else if (ctry.startsWith(q)) score = 35;
    else if (ctry.includes(q)) score = 20;
    if (score > 0) {
      if (c.country === "ישראל") score += 6;
      scored.push({ city: c, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.city.name.localeCompare(b.city.name, "he"));
  return scored.slice(0, limit).map(x => x.city);
}

function findNearestOfflineCityElevation(lat, lon, maxDistKm = 18) {
  let best = null;
  let bestD = maxDistKm;
  for (let i = 0; i < OFFLINE_CITIES_DB.length; i++) {
    const c = OFFLINE_CITIES_DB[i];
    const dLat = (c.lat - lat) * 111.32;
    const dLon = (c.lon - lon) * 111.32 * Math.cos(lat * Math.PI / 180);
    const dKm = Math.hypot(dLat, dLon);
    if (dKm < bestD) {
      bestD = dKm;
      best = c.elev;
    }
  }
  return best;
}
