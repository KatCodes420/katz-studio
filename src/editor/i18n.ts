
// Offline KatZ Studio interface translations.
export const LANGUAGES = ([
  {
    "code": "en",
    "label": "English",
    "nativeName": "English"
  },
  {
    "code": "zh-CN",
    "label": "Mandarin Chinese",
    "nativeName": "中文（普通话）"
  },
  {
    "code": "hi",
    "label": "Hindi",
    "nativeName": "हिन्दी"
  },
  {
    "code": "es",
    "label": "Spanish",
    "nativeName": "Español"
  },
  {
    "code": "ar",
    "label": "Modern Standard Arabic",
    "nativeName": "العربية الفصحى"
  },
  {
    "code": "fr",
    "label": "French",
    "nativeName": "Français"
  },
  {
    "code": "bn",
    "label": "Bengali",
    "nativeName": "বাংলা"
  },
  {
    "code": "pt",
    "label": "Portuguese",
    "nativeName": "Português"
  },
  {
    "code": "id",
    "label": "Indonesian",
    "nativeName": "Bahasa Indonesia"
  },
  {
    "code": "ur",
    "label": "Urdu",
    "nativeName": "اردو"
  },
  {
    "code": "ru",
    "label": "Russian",
    "nativeName": "Русский"
  },
  {
    "code": "de",
    "label": "Standard German",
    "nativeName": "Deutsch"
  },
  {
    "code": "ja",
    "label": "Japanese",
    "nativeName": "日本語"
  },
  {
    "code": "pcm",
    "label": "Nigerian Pidgin",
    "nativeName": "Naijá Pidgin"
  },
  {
    "code": "arz",
    "label": "Egyptian Arabic",
    "nativeName": "العربية المصرية"
  },
  {
    "code": "mr",
    "label": "Marathi",
    "nativeName": "मराठी"
  },
  {
    "code": "vi",
    "label": "Vietnamese",
    "nativeName": "Tiếng Việt"
  },
  {
    "code": "te",
    "label": "Telugu",
    "nativeName": "తెలుగు"
  },
  {
    "code": "sw",
    "label": "Swahili",
    "nativeName": "Kiswahili"
  },
  {
    "code": "ha",
    "label": "Hausa",
    "nativeName": "Hausa"
  },
  {
    "code": "tr",
    "label": "Turkish",
    "nativeName": "Türkçe"
  },
  {
    "code": "pa-Arab",
    "label": "Western Punjabi",
    "nativeName": "پنجابی"
  },
  {
    "code": "tl",
    "label": "Tagalog",
    "nativeName": "Tagalog"
  },
  {
    "code": "ta",
    "label": "Tamil",
    "nativeName": "தமிழ்"
  },
  {
    "code": "yue",
    "label": "Yue Chinese",
    "nativeName": "粵語"
  },
  {
    "code": "wuu",
    "label": "Wu Chinese",
    "nativeName": "吴语"
  },
  {
    "code": "fa",
    "label": "Iranian Persian",
    "nativeName": "فارسی"
  },
  {
    "code": "ko",
    "label": "Korean",
    "nativeName": "한국어"
  },
  {
    "code": "am",
    "label": "Amharic",
    "nativeName": "አማርኛ"
  },
  {
    "code": "th",
    "label": "Thai",
    "nativeName": "ไทย"
  }
] as const).slice().sort((a, b) => a.label.localeCompare(b.label, "en"));
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
const KEYS = ["Options", "Language", "Choose language", "Undo", "Redo", "Export", "Tools", "Layers", "Properties", "Grid", "Snap", "Fill", "Stroke / Brush", "Rectangle", "Ellipse", "Text", "Freehand Brush", "Eraser"] as const;
const ROWS: Record<string, string[]> = {
  "zh-CN": [
    "选项",
    "语言",
    "选择语言",
    "撤销",
    "重做",
    "导出",
    "工具",
    "图层",
    "属性",
    "网格",
    "吸附",
    "填充",
    "描边 / 画笔",
    "矩形",
    "椭圆",
    "文本",
    "自由画笔",
    "橡皮擦"
  ],
  "hi": [
    "विकल्प",
    "भाषा",
    "भाषा चुनें",
    "पूर्ववत करें",
    "फिर से करें",
    "निर्यात",
    "उपकरण",
    "परतें",
    "गुण",
    "ग्रिड",
    "स्नैप",
    "भराव",
    "स्ट्रोक / ब्रश",
    "आयत",
    "दीर्घवृत्त",
    "पाठ",
    "मुक्तहस्त ब्रश",
    "इरेज़र"
  ],
  "es": [
    "Opciones",
    "Idioma",
    "Elegir idioma",
    "Deshacer",
    "Rehacer",
    "Exportar",
    "Herramientas",
    "Capas",
    "Propiedades",
    "Cuadrícula",
    "Ajustar",
    "Relleno",
    "Trazo / Pincel",
    "Rectángulo",
    "Elipse",
    "Texto",
    "Pincel a mano alzada",
    "Borrador"
  ],
  "ar": [
    "خيارات",
    "اللغة",
    "اختر اللغة",
    "تراجع",
    "إعادة",
    "تصدير",
    "الأدوات",
    "الطبقات",
    "الخصائص",
    "الشبكة",
    "محاذاة",
    "تعبئة",
    "حد / فرشاة",
    "مستطيل",
    "شكل بيضاوي",
    "نص",
    "فرشاة الرسم الحر",
    "ممحاة"
  ],
  "fr": [
    "Options",
    "Langue",
    "Choisir la langue",
    "Annuler",
    "Rétablir",
    "Exporter",
    "Outils",
    "Calques",
    "Propriétés",
    "Grille",
    "Magnétisme",
    "Remplissage",
    "Contour / Pinceau",
    "Rectangle",
    "Ellipse",
    "Texte",
    "Pinceau à main levée",
    "Gomme"
  ],
  "bn": [
    "বিকল্প",
    "ভাষা",
    "ভাষা নির্বাচন করুন",
    "পূর্বাবস্থায় ফেরান",
    "আবার করুন",
    "রপ্তানি",
    "সরঞ্জাম",
    "স্তর",
    "বৈশিষ্ট্য",
    "গ্রিড",
    "স্ন্যাপ",
    "রং ভরুন",
    "স্ট্রোক / ব্রাশ",
    "আয়তক্ষেত্র",
    "উপবৃত্ত",
    "লেখা",
    "মুক্তহস্ত ব্রাশ",
    "ইরেজার"
  ],
  "pt": [
    "Opções",
    "Idioma",
    "Escolher idioma",
    "Desfazer",
    "Refazer",
    "Exportar",
    "Ferramentas",
    "Camadas",
    "Propriedades",
    "Grade",
    "Ajustar",
    "Preenchimento",
    "Traço / Pincel",
    "Retângulo",
    "Elipse",
    "Texto",
    "Pincel à mão livre",
    "Borracha"
  ],
  "id": [
    "Opsi",
    "Bahasa",
    "Pilih bahasa",
    "Urungkan",
    "Ulangi",
    "Ekspor",
    "Alat",
    "Lapisan",
    "Properti",
    "Kisi",
    "Jepret",
    "Isi",
    "Garis / Kuas",
    "Persegi panjang",
    "Elips",
    "Teks",
    "Kuas bebas",
    "Penghapus"
  ],
  "ur": [
    "اختیارات",
    "زبان",
    "زبان منتخب کریں",
    "واپس کریں",
    "دوبارہ کریں",
    "برآمد کریں",
    "اوزار",
    "تہیں",
    "خصوصیات",
    "گرڈ",
    "اسنیپ",
    "بھراؤ",
    "اسٹروک / برش",
    "مستطیل",
    "بیضوی",
    "متن",
    "فری ہینڈ برش",
    "ربڑ"
  ],
  "ru": [
    "Параметры",
    "Язык",
    "Выбрать язык",
    "Отменить",
    "Повторить",
    "Экспорт",
    "Инструменты",
    "Слои",
    "Свойства",
    "Сетка",
    "Привязка",
    "Заливка",
    "Обводка / Кисть",
    "Прямоугольник",
    "Эллипс",
    "Текст",
    "Кисть от руки",
    "Ластик"
  ],
  "de": [
    "Optionen",
    "Sprache",
    "Sprache wählen",
    "Rückgängig",
    "Wiederholen",
    "Exportieren",
    "Werkzeuge",
    "Ebenen",
    "Eigenschaften",
    "Raster",
    "Einrasten",
    "Füllung",
    "Kontur / Pinsel",
    "Rechteck",
    "Ellipse",
    "Text",
    "Freihandpinsel",
    "Radierer"
  ],
  "ja": [
    "オプション",
    "言語",
    "言語を選択",
    "元に戻す",
    "やり直し",
    "書き出し",
    "ツール",
    "レイヤー",
    "プロパティ",
    "グリッド",
    "スナップ",
    "塗り",
    "線 / ブラシ",
    "長方形",
    "楕円",
    "テキスト",
    "フリーハンドブラシ",
    "消しゴム"
  ],
  "pcm": [
    "Options",
    "Language",
    "Choose language",
    "Undo",
    "Redo",
    "Export",
    "Tools",
    "Layers",
    "Properties",
    "Grid",
    "Snap",
    "Fill",
    "Stroke / Brush",
    "Rectangle",
    "Ellipse",
    "Text",
    "Freehand Brush",
    "Eraser"
  ],
  "arz": [
    "اختيارات",
    "اللغة",
    "اختار اللغة",
    "تراجع",
    "إعادة",
    "تصدير",
    "الأدوات",
    "الطبقات",
    "الخصائص",
    "الشبكة",
    "محاذاة",
    "تعبئة",
    "حد / فرشة",
    "مستطيل",
    "بيضاوي",
    "نص",
    "فرشة رسم حر",
    "ممحاة"
  ],
  "mr": [
    "पर्याय",
    "भाषा",
    "भाषा निवडा",
    "पूर्ववत करा",
    "पुन्हा करा",
    "निर्यात",
    "साधने",
    "स्तर",
    "गुणधर्म",
    "जाळी",
    "स्नॅप",
    "भरणे",
    "रेषा / ब्रश",
    "आयत",
    "लंबवर्तुळ",
    "मजकूर",
    "मुक्तहस्त ब्रश",
    "खोडरबर"
  ],
  "vi": [
    "Tùy chọn",
    "Ngôn ngữ",
    "Chọn ngôn ngữ",
    "Hoàn tác",
    "Làm lại",
    "Xuất",
    "Công cụ",
    "Lớp",
    "Thuộc tính",
    "Lưới",
    "Bám lưới",
    "Tô màu",
    "Nét / Cọ vẽ",
    "Hình chữ nhật",
    "Hình elip",
    "Văn bản",
    "Cọ vẽ tự do",
    "Tẩy"
  ],
  "te": [
    "ఎంపికలు",
    "భాష",
    "భాషను ఎంచుకోండి",
    "రద్దు చేయి",
    "మళ్లీ చేయి",
    "ఎగుమతి",
    "పరికరాలు",
    "లేయర్లు",
    "లక్షణాలు",
    "గ్రిడ్",
    "స్నాప్",
    "నింపు",
    "స్ట్రోక్ / బ్రష్",
    "దీర్ఘచతురస్రం",
    "దీర్ఘవృత్తం",
    "వచనం",
    "ఫ్రీహ్యాండ్ బ్రష్",
    "ఎరేజర్"
  ],
  "sw": [
    "Chaguo",
    "Lugha",
    "Chagua lugha",
    "Tendua",
    "Rudia",
    "Hamisha",
    "Zana",
    "Tabaka",
    "Sifa",
    "Gridi",
    "Shikiza",
    "Jaza",
    "Mstari / Brashi",
    "Mstatili",
    "Duara bapa",
    "Maandishi",
    "Brashi ya mkono huru",
    "Kifutio"
  ],
  "ha": [
    "Zaɓuɓɓuka",
    "Harshe",
    "Zaɓi harshe",
    "Soke",
    "Maimaita",
    "Fitarwa",
    "Kayan aiki",
    "Yadudduka",
    "Siffofi",
    "Grid",
    "Daidaita",
    "Cika",
    "Layi / Goga",
    "Ɗan-rectangular",
    "Ellipse",
    "Rubutu",
    "Goga na hannu",
    "Goge"
  ],
  "tr": [
    "Seçenekler",
    "Dil",
    "Dil seçin",
    "Geri al",
    "Yinele",
    "Dışa aktar",
    "Araçlar",
    "Katmanlar",
    "Özellikler",
    "Izgara",
    "Yasla",
    "Dolgu",
    "Kontur / Fırça",
    "Dikdörtgen",
    "Elips",
    "Metin",
    "Serbest çizim fırçası",
    "Silgi"
  ],
  "pa-Arab": [
    "اختیارات",
    "زبان",
    "زبان چنو",
    "واپس کرو",
    "دوبارہ کرو",
    "ایکسپورٹ",
    "ٹولز",
    "لیئرز",
    "خصوصیات",
    "گرڈ",
    "سنیپ",
    "رنگ بھرو",
    "اسٹروک / برش",
    "مستطیل",
    "بیضوی",
    "متن",
    "فری ہینڈ برش",
    "ربڑ"
  ],
  "tl": [
    "Mga Opsyon",
    "Wika",
    "Pumili ng wika",
    "I-undo",
    "I-redo",
    "I-export",
    "Mga Tool",
    "Mga Layer",
    "Mga Katangian",
    "Grid",
    "I-snap",
    "Punuin",
    "Stroke / Brush",
    "Parihaba",
    "Elipse",
    "Teksto",
    "Freehand na Brush",
    "Pambura"
  ],
  "ta": [
    "விருப்பங்கள்",
    "மொழி",
    "மொழியைத் தேர்ந்தெடு",
    "செயல்தவிர்",
    "மீண்டும் செய்",
    "ஏற்றுமதி",
    "கருவிகள்",
    "அடுக்குகள்",
    "பண்புகள்",
    "கட்டம்",
    "ஒட்டச்செய்",
    "நிரப்பு",
    "கோடு / தூரிகை",
    "செவ்வகம்",
    "நீள்வட்டம்",
    "உரை",
    "கையால் வரையும் தூரிகை",
    "அழிப்பான்"
  ],
  "yue": [
    "選項",
    "語言",
    "選擇語言",
    "復原",
    "重做",
    "匯出",
    "工具",
    "圖層",
    "屬性",
    "網格",
    "吸附",
    "填色",
    "描邊 / 畫筆",
    "矩形",
    "橢圓",
    "文字",
    "自由畫筆",
    "橡皮擦"
  ],
  "wuu": [
    "选项",
    "语言",
    "选择语言",
    "撤销",
    "重做",
    "导出",
    "工具",
    "图层",
    "属性",
    "网格",
    "吸附",
    "填充",
    "描边 / 画笔",
    "矩形",
    "椭圆",
    "文本",
    "自由画笔",
    "橡皮擦"
  ],
  "fa": [
    "گزینه‌ها",
    "زبان",
    "انتخاب زبان",
    "واگرد",
    "ازنو",
    "خروجی گرفتن",
    "ابزارها",
    "لایه‌ها",
    "ویژگی‌ها",
    "شبکه",
    "چسباندن",
    "رنگ‌آمیزی",
    "خط دور / قلم‌مو",
    "مستطیل",
    "بیضی",
    "متن",
    "قلم‌موی آزاد",
    "پاک‌کن"
  ],
  "ko": [
    "옵션",
    "언어",
    "언어 선택",
    "실행 취소",
    "다시 실행",
    "내보내기",
    "도구",
    "레이어",
    "속성",
    "격자",
    "스냅",
    "채우기",
    "윤곽선 / 브러시",
    "사각형",
    "타원",
    "텍스트",
    "자유 브러시",
    "지우개"
  ],
  "am": [
    "አማራጮች",
    "ቋንቋ",
    "ቋንቋ ይምረጡ",
    "መልስ ሰርዝ",
    "እንደገና አድርግ",
    "ወደ ውጭ ላክ",
    "መሳሪያዎች",
    "ንብርብሮች",
    "ባህሪያት",
    "ፍርግርግ",
    "ማጣመር",
    "ሙላ",
    "መስመር / ብሩሽ",
    "አራት ማዕዘን",
    "ኤሊፕስ",
    "ጽሑፍ",
    "በነፃ እጅ ብሩሽ",
    "ማጥፊያ"
  ],
  "th": [
    "ตัวเลือก",
    "ภาษา",
    "เลือกภาษา",
    "เลิกทำ",
    "ทำซ้ำ",
    "ส่งออก",
    "เครื่องมือ",
    "เลเยอร์",
    "คุณสมบัติ",
    "เส้นตาราง",
    "ดูดติด",
    "เติมสี",
    "เส้นขอบ / แปรง",
    "สี่เหลี่ยมผืนผ้า",
    "วงรี",
    "ข้อความ",
    "แปรงวาดอิสระ",
    "ยางลบ"
  ]
};
const RTL = new Set(["ar", "arz", "ur", "pa-Arab", "fa"]);

const textCache = new WeakMap<Text, { source: string; applied: string }>();
const attrCache = new WeakMap<Element, Map<string, { source: string; applied: string }>>();

function translateValue(value: string, language: LanguageCode): string {
  const match = value.trim().match(/^(.*?)(\s+\([^)]+\))?$/);
  const key = match?.[1] ?? value.trim();
  const suffix = match?.[2] ?? "";
  const index = (KEYS as readonly string[]).findIndex(
    (item) => item.toLowerCase() === key.toLowerCase()
  );
  if (index < 0) return value;
  const result = ROWS[language]?.[index];
  if (!result) return value;
  const start = value.indexOf(value.trim());
  return value.slice(0, start) + result + suffix +
    value.slice(start + value.trim().length);
}

export function applyInterfaceLanguage(
  root: Element,
  language: LanguageCode
): () => void {
  const oldLang = root.getAttribute("lang");
  const oldDir = root.getAttribute("dir");
  root.setAttribute("lang", language);
  root.setAttribute("dir", RTL.has(language) ? "rtl" : "ltr");

  const attrs = ["title", "aria-label", "placeholder", "alt"];

  function updateText(node: Text) {
    const current = node.data;
    let record = textCache.get(node);
    if (!record) record = { source: current, applied: current };
    else if (current !== record.applied) record.source = current;

    const next = translateValue(record.source, language);
    record.applied = next;
    textCache.set(node, record);
    if (current !== next) node.data = next;
  }

  function updateAttributes(element: Element) {
    let records = attrCache.get(element);
    if (!records) {
      records = new Map();
      attrCache.set(element, records);
    }

    for (const attr of attrs) {
      const current = element.getAttribute(attr);
      if (current === null) continue;
      let record = records.get(attr);
      if (!record) record = { source: current, applied: current };
      else if (current !== record.applied) record.source = current;

      const next = translateValue(record.source, language);
      record.applied = next;
      records.set(attr, record);
      if (current !== next) element.setAttribute(attr, next);
    }
  }

  function visit(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      updateText(node as Text);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const element = node as Element;
      updateAttributes(element);
      for (const child of Array.from(element.childNodes)) visit(child);
    }
  }

  visit(root);

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData" && record.target.nodeType === Node.TEXT_NODE) {
        updateText(record.target as Text);
      } else if (record.type === "attributes" && record.target.nodeType === Node.ELEMENT_NODE) {
        updateAttributes(record.target as Element);
      } else if (record.type === "childList") {
        for (const added of Array.from(record.addedNodes)) visit(added);
      }
    }
  });

  observer.observe(root, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: attrs
  });

  return () => {
    observer.disconnect();
    if (oldLang === null) root.removeAttribute("lang");
    else root.setAttribute("lang", oldLang);
    if (oldDir === null) root.removeAttribute("dir");
    else root.setAttribute("dir", oldDir);
  };
}
