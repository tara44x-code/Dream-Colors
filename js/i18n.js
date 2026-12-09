// Dream Colors — translations (Arabic / English)
const DICT = {
  ar: {
    appName: 'ألوان الحلم',
    tagline: 'لوّن بإصبعك، بالقلم أو بالماوس',
    whatToColor: 'شنو نلوّن اليوم؟',
    kids: 'أطفال',
    adults: 'كبار',
    all: 'الكل',
    library: 'الرسومات',
    myArt: 'رسوماتي',
    settings: 'الإعدادات',
    back: 'رجوع',
    undo: 'تراجع',
    redo: 'إعادة',
    save: 'حفظ',
    download: 'تنزيل صورة',
    clear: 'مسح الكل',
    clearConfirm: 'أكيد تريد تمسح كل التلوين؟',
    reference: 'الصورة الملونة',
    refHint: 'المس الصورة حتى تاخذ منها لون',
    size: 'الحجم',
    opacity: 'الشفافية',
    stayInLines: 'داخل الخطوط',
    darkPaper: 'ورقة سوداء',
    zoomReset: 'حجم أصلي',
    customColor: 'لون خاص',
    recent: 'الأخيرة',
    saved: 'انحفظت ✓',
    loading: 'جاري التحميل…',
    loadFail: 'ما گدرت أحمّل',
    emptyGallery: 'بعدك ما لوّنت شي. اختار رسمة وابدي!',
    continueArt: 'كمّل',
    delete: 'حذف',
    deleteConfirm: 'تحذف هاي الرسمة؟',
    language: 'اللغة',
    mode: 'الوضع',
    penOnly: 'القلم بس يرسم (الأصابع للتكبير)',
    packs: 'حزم الرسومات',
    addPack: 'أضف حزمة من رابط',
    packUrlPh: 'https://…/pack.json',
    add: 'إضافة',
    remove: 'إزالة',
    builtIn: 'مدمجة',
    packAdded: 'انضافت الحزمة ✓',
    packBad: 'الرابط ما يشتغل أو الملف مو صحيح',
    myDrawings: 'رسوماتي الخاصة',
    importImage: 'أضف رسمة من جهازك',
    importLine: 'الصورة (ملونة أو أسود وأبيض)',
    importColor: 'نسخة ملونة للمرجع (اختياري)',
    importName: 'اسم الرسمة',
    importGo: 'أضف وابدأ',
    cancel: 'إلغاء',
    items: 'رسمة',
    tipNeon: 'النيون يطلع أحلى على الورقة السوداء',
    install: 'ثبّت التطبيق',
    about: 'تطبيق تلوين للأطفال والكبار',
    eyedropper: 'قطّارة',
    developer: 'المطوّر',
    parentTitle: 'للأهل فقط',
    parentAsk: 'جاوب على السؤال حتى تكمل:',
    answer: 'الجواب',
    ok: 'تمام',
    wrongAnswer: 'الجواب غلط',
    blankName: 'رسمة حرة',
    blankPage: 'صفحة بيضاء',
    updateAvail: 'أكو نسخة جديدة',
    updateNow: 'حدّث',
    updateHow: 'من يخلص التحميل افتح الملف واضغط تثبيت — رسوماتك تبقى',
    activateTitle: 'تفعيل التطبيق',
    activateText: 'اكتب مفتاح التفعيل حتى تبدي تلوّن.',
    keyLabel: 'المفتاح',
    activate: 'تفعيل',
    checking: 'جاري التحقق…',
    activated: 'انفعّل التطبيق ✓',
    keyFormat: 'المفتاح لازم يكون بهالشكل: DC-XXXX-XXXX-XXXX',
    keyOffline: 'تحتاج إنترنت حتى نتحقق من المفتاح',
    keyInvalid: 'المفتاح مو صحيح',
    keyRevoked: 'مفتاح التفعيل توقف، اكتب مفتاح جديد',
    getKey: 'حتى تحصل على مفتاح تواصل ويا المطوّر',
    byNumber: 'التلوين بالأرقام',
    more: 'المزيد',
    timelapse: 'فيديو التلوين',
    fillStyle: 'نوع التعبئة',
    fills: { solid: 'سادة', gradient: 'متدرج', dots: 'نقاط', stripes: 'خطوط', stars: 'نجوم', hearts: 'قلوب' },
    mirror: 'مرآة',
    off: 'لا',
    left: 'باقي',
    wellDone: 'أحسنت! خلصت الرسمة',
    preparing: 'جاري تجهيز الأرقام…',
    converting: 'جاري تحويل الصورة لرسمة تلوين…',
    noVideo: 'لوّن شوية أول حتى يصير فيديو',
    replay: 'إعادة',
    saveVideo: 'حفظ الفيديو',
    recording: 'جاري التسجيل…',
    noRecorder: 'هذا الجهاز ما يدعم حفظ الفيديو',
    importHint: 'تگدر تختار صورة ملونة، والتطبيق يطلع منها رسمة أسود وأبيض بروحه.',
    parentLock: 'قفل الأهل (سؤال قبل الإعدادات والحذف)',
    lockOn: 'انقفل ✓',
    lockOff: 'انفتح القفل',
    version: 'النسخة',
    checkUpdate: 'تحقق من التحديث',
    updating: 'جاري تحديث التطبيق…',
    updateNext: 'التحديث جاهز، ويشتغل من تفتح التطبيق المرة الجاية',
    upToDate: 'عندك آخر نسخة ✓',
    categories: {
      animals: 'حيوانات', nature: 'طبيعة', vehicles: 'مركبات', food: 'أكلات',
      space: 'فضاء', mandala: 'ماندالا', patterns: 'زخارف', mine: 'رسوماتي', new: 'جديد', other: 'متنوعة'
    },
    levels: { kids: 'سهل', adults: 'متقدم' },
    tools: {
      fill: 'تعبئة', marker: 'ماجك', crayon: 'شمع', pencil: 'خشب', oil: 'زيتي',
      water: 'مائي', neon: 'نيون', fluo: 'فسفوري', glitter: 'بريق', spray: 'بخاخ',
      eraser: 'ممحاة', picker: 'قطّارة', sticker: 'ملصقات'
    }
  },
  en: {
    appName: 'Dream Colors',
    tagline: 'Color with your finger, pen or mouse',
    whatToColor: 'What shall we color today?',
    kids: 'Kids',
    adults: 'Adults',
    all: 'All',
    library: 'Drawings',
    myArt: 'My art',
    settings: 'Settings',
    back: 'Back',
    undo: 'Undo',
    redo: 'Redo',
    save: 'Save',
    download: 'Download image',
    clear: 'Clear all',
    clearConfirm: 'Clear all your coloring?',
    reference: 'Color reference',
    refHint: 'Tap the picture to pick a color from it',
    size: 'Size',
    opacity: 'Opacity',
    stayInLines: 'Stay in lines',
    darkPaper: 'Black paper',
    zoomReset: 'Fit',
    customColor: 'Custom color',
    recent: 'Recent',
    saved: 'Saved ✓',
    loading: 'Loading…',
    loadFail: 'Could not load',
    emptyGallery: "You haven't colored anything yet. Pick a drawing and start!",
    continueArt: 'Continue',
    delete: 'Delete',
    deleteConfirm: 'Delete this artwork?',
    language: 'Language',
    mode: 'Mode',
    penOnly: 'Only the pen draws (fingers zoom)',
    packs: 'Drawing packs',
    addPack: 'Add a pack from a link',
    packUrlPh: 'https://…/pack.json',
    add: 'Add',
    remove: 'Remove',
    builtIn: 'Built-in',
    packAdded: 'Pack added ✓',
    packBad: 'That link does not work or the file is invalid',
    myDrawings: 'My own drawings',
    importImage: 'Add a drawing from your device',
    importLine: 'Picture (colored or black & white)',
    importColor: 'Colored version (optional)',
    importName: 'Drawing name',
    importGo: 'Add & start',
    cancel: 'Cancel',
    items: 'drawings',
    tipNeon: 'Neon looks best on black paper',
    install: 'Install app',
    about: 'A coloring app for kids and adults',
    eyedropper: 'Eyedropper',
    developer: 'Developer',
    parentTitle: 'Grown-ups only',
    parentAsk: 'Answer this to continue:',
    answer: 'Answer',
    ok: 'OK',
    wrongAnswer: 'Wrong answer',
    blankName: 'Free drawing',
    blankPage: 'Blank page',
    updateAvail: 'A new version is available',
    updateNow: 'Update',
    updateHow: 'When the download finishes, open the file and tap Install — your art stays',
    activateTitle: 'Activate the app',
    activateText: 'Enter your activation key to start coloring.',
    keyLabel: 'Key',
    activate: 'Activate',
    checking: 'Checking…',
    activated: 'App activated ✓',
    keyFormat: 'The key looks like this: DC-XXXX-XXXX-XXXX',
    keyOffline: 'Connect to the internet to check the key',
    keyInvalid: 'That key is not valid',
    keyRevoked: 'Your key was switched off, enter a new one',
    getKey: 'To get a key, contact the developer',
    byNumber: 'Color by number',
    more: 'More',
    timelapse: 'Coloring video',
    fillStyle: 'Fill style',
    fills: { solid: 'Solid', gradient: 'Gradient', dots: 'Dots', stripes: 'Stripes', stars: 'Stars', hearts: 'Hearts' },
    mirror: 'Mirror',
    off: 'Off',
    left: 'Left',
    wellDone: 'Well done! You finished it',
    preparing: 'Preparing the numbers…',
    converting: 'Turning the picture into a coloring page…',
    noVideo: 'Color a little first to make a video',
    replay: 'Replay',
    saveVideo: 'Save video',
    recording: 'Recording…',
    noRecorder: 'This device cannot save videos',
    importHint: 'You can pick a colored picture: the app draws the black & white lines for you.',
    parentLock: 'Parent lock (question before settings and deleting)',
    lockOn: 'Locked ✓',
    lockOff: 'Unlocked',
    version: 'Version',
    checkUpdate: 'Check for updates',
    updating: 'Updating the app…',
    updateNext: 'Update ready: it starts next time you open the app',
    upToDate: 'You have the latest version ✓',
    categories: {
      animals: 'Animals', nature: 'Nature', vehicles: 'Vehicles', food: 'Food',
      space: 'Space', mandala: 'Mandala', patterns: 'Patterns', mine: 'Mine', new: 'New', other: 'Other'
    },
    levels: { kids: 'Easy', adults: 'Advanced' },
    tools: {
      fill: 'Fill', marker: 'Marker', crayon: 'Crayon', pencil: 'Pencil', oil: 'Oil',
      water: 'Watercolor', neon: 'Neon', fluo: 'Fluorescent', glitter: 'Glitter', spray: 'Spray',
      eraser: 'Eraser', picker: 'Picker', sticker: 'Stickers'
    }
  }
};

let lang = 'ar';
try { lang = localStorage.getItem('dc.lang') || 'ar'; } catch (e) { /* ignore */ }
if (!DICT[lang]) lang = 'ar';

export function getLang() { return lang; }

export function setLang(l) {
  if (!DICT[l]) return;
  lang = l;
  try { localStorage.setItem('dc.lang', l); } catch (e) { /* ignore */ }
  applyDir();
}

export function applyDir() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = DICT[lang].appName;
}

export function t(key) {
  const parts = key.split('.');
  let v = DICT[lang];
  for (const p of parts) v = v && v[p];
  if (v == null) {
    v = DICT.en;
    for (const p of parts) v = v && v[p];
  }
  return v == null ? key : v;
}

// Pick a localized string from a pack field: either a string or {ar, en}
export function L(field) {
  if (field == null) return '';
  if (typeof field === 'string') return field;
  return field[lang] || field.en || field.ar || Object.values(field)[0] || '';
}
