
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
const KEYS = ["Options", "Language", "Choose language", "Undo", "Redo", "Export", "Tools", "Layers", "Properties", "Grid", "Snap", "Fill", "Stroke / Brush", "Rectangle", "Ellipse", "Text", "Freehand Brush", "Eraser", "Close", "Apply", "Preview", "Reset", "Delete", "Copy", "Paste", "Remove", "Rename", "Select all", "Zoom in", "Zoom out", "Import media", "Settings", "Ripple Delete", "Ripple Trim", "Piano Roll", "Playlist", "Mixer", "Audio Assets", "RGB histogram", "Luma waveform", "Vectorscope", "Save", "Save As", "New", "Open project…", "Select", "Split", "Cut", "Fit", "Group", "Ungroup", "Duplicate", "Clear", "Left", "Right", "Top", "Bottom", "Center", "Width", "Height", "Opacity", "Rotation", "Duration", "Frame", "Font", "Font size", "Effects", "Track", "Motion Path", "Object properties", "Objects", "Name", "Format", "Scale", "Size", "Visual", "Image", "Audio", "Instrument", "Automation", "Mute selected", "Unmute selected", "Metronome", "Tempo", "Swing", "Record WAV", "Export MIDI", "Fade in", "Fade out", "Clip gain", "Clip effects", "Ready", "Media library", "Media type", "Render queue", "History", "Name · A to Z", "Import library", "Export library", "Save Project", "Load Project", "Project", "Preview volume", "Playback position", "Quantize", "Add keyframe", "Delete keyframe", "Delete note", "Delete notes", "Copy notes", "Paste notes", "Duplicate notes", "Effect easing", "Clip duration (seconds)", "Timeline position (seconds)", "Transition type", "Transition duration (seconds)", "Source in-point (seconds)", "Refresh", "Retry", "Relink", "Remove clip", "Remove selected", "Restore", "Restore Backup", "Download MP4", "Download WAV", "Export MP4", "Import your media", "New animation project", "Open a saved local project", "Save current project locally", "Search media library", "Search commands and workspaces...", "Search files, formats and types…", "Search name, type or format…", "Your canvas is empty.", "Delete selection", "Drag to change the gradient direction", "Fill type", "Go to start", "Layer opacity", "Marker", "Refresh library", "Refresh media library", "Remove current", "Save preset", "Saved presets", "Active step", "Add a marker at the playhead", "Add an editable text title at the playhead", "Add a rectangle, ellipse or text object to begin", "Add an object to create its first animation track and keyframes", "Add audio track", "Add keyframe for selected object", "Add to render queue", "Add to timeline", "Add visual track", "Alternative redo shortcut", "BARS", "BAR", "ATTACK", "RELEASE", "SLICES", "STEP", "VELOCITY", "VOLUME", "Animated volume", "All Tracks", "+ Add bar", "+ Add color stop", "− Remove bar", "◆ Add / update at playhead", "◆ Add / update effect keyframe", "Undo (Ctrl+Z)", "Redo (Ctrl+Y)", "Drag to change the radial gradient radius", "Drag to move the radial gradient center", "Rotation (degrees)", "Assets", "Asset Browser", "Background", "Background color", "Color theme", "Brush presets", "Brush diameter", "Blend mode", "File unavailable", "No media matches this search.", "Loading assets…", "Clear selected", "Animation background", "Animation duration in seconds", "Animation export format", "Animation frame rate", "Animation playhead", "Animation timeline", "Add ellipse", "Add rectangle", "Add text", "Clear entire canvas", "Choose a drawing tool to get started.", "Color correction", "Brush / stroke width", "Brush preset name", "Canvas size preset", "Center X", "Center Y", "Color stops", "Change selected marker colour", "Choose a preset…", "Click to select. Double-click to rename.", "Click to select the group. Double-click to rename.", "Contrast (0 to 200%)", "Background box", "Click an empty cell to add a note. Select a note to edit its length and velocity.", "Click the lane to add a point. Drag points to shape automation. Right-click a point to remove it. Values interpolate between points.", "Audio settings are stored separately from your project.", "Choose an asset and add it to the selected bar to create your first clip.", "Choose audio asset…", "Choose which tracks ripple edits affect", "Clip inspector", "Channel Rack", "Audio Clips", "Backup Vault", "Choose Folder", "Clear clip", "Apply Template", "Arm automation write recording", "Clear selected clip (undo available)", "Clear lane", "Clear finished", "Controls the interpolation from the selected keyframe to the next", "Changes apply to all selected, visible and unlocked layers. Use Normal to remove a blend effect.", "Color(s)", "Commands"] as const;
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
  , "关闭", "应用", "预览", "重置", "删除", "复制", "粘贴", "移除", "重命名", "全选", "放大", "缩小", "导入媒体", "设置", "波纹删除", "波纹修剪", "钢琴卷帘", "播放列表", "混音器", "音频素材", "RGB 直方图", "亮度波形", "矢量示波器", "保存", "另存为", "新建", "打开项目…", "选择", "分割", "剪切", "适合", "编组", "取消编组", "复制一份", "清除", "左", "右", "上", "下", "居中", "宽度", "高度", "不透明度", "旋转", "时长", "帧", "字体", "字号", "效果", "轨道", "运动路径", "对象属性", "对象", "名称", "格式", "缩放", "大小", "视觉", "图像", "音频", "乐器", "自动化", "静音所选项", "取消所选项静音", "节拍器", "速度", "摇摆", "录制 WAV", "导出 MIDI", "淡入", "淡出", "片段增益", "片段效果", "就绪", "媒体库", "媒体类型", "渲染队列", "历史记录", "名称 · A 到 Z", "导入库", "导出库", "保存项目", "加载项目", "项目", "预览音量", "播放位置", "量化", "添加关键帧", "删除关键帧", "删除音符", "删除音符", "复制音符", "粘贴音符", "复制音符组", "效果缓动", "片段时长（秒）", "时间线位置（秒）", "转场类型", "转场时长（秒）", "源入点（秒）", "刷新", "重试", "重新链接", "移除片段", "移除所选项", "恢复", "恢复备份", "下载 MP4", "下载 WAV", "导出 MP4", "导入媒体", "新建动画项目", "打开已保存的本地项目", "在本地保存当前项目", "搜索媒体库", "搜索命令和工作区…", "搜索文件、格式和类型…", "搜索名称、类型或格式…", "画布为空。", "删除所选项", "拖动以更改渐变方向", "填充类型", "转到起点", "图层不透明度", "标记", "刷新库", "刷新媒体库", "移除当前项", "保存预设", "已保存的预设", "当前步骤", "在播放头处添加标记", "在播放头处添加可编辑文本标题", "添加矩形、椭圆或文本对象以开始", "添加对象以创建其首条动画轨道和关键帧", "添加音轨", "为所选对象添加关键帧", "添加到渲染队列", "添加到时间线", "添加视觉轨道", "替代重做快捷键", "小节数", "小节", "起音", "释音", "切片", "步进", "力度", "音量", "音量动画", "所有轨道", "+ 添加小节", "+ 添加色标", "− 移除小节", "◆ 在播放头添加/更新", "◆ 在播放头添加/更新效果关键帧", "撤销 (Ctrl+Z)", "重做 (Ctrl+Y)", "拖动以更改径向渐变半径", "拖动以移动径向渐变中心", "旋转（度）", "资源", "资源浏览器", "背景", "背景颜色", "颜色主题", "画笔预设", "画笔直径", "混合模式", "文件不可用", "没有媒体符合此搜索。", "正在加载资源…", "清除所选内容", "动画背景", "动画时长（秒）", "动画导出格式", "动画帧率", "动画播放头", "动画时间轴", "添加椭圆", "添加矩形", "添加文本", "清空整个画布", "选择绘图工具以开始。", "色彩校正", "画笔 / 描边宽度", "画笔预设名称", "画布尺寸预设", "中心 X", "中心 Y", "颜色渐变色标", "更改所选标记颜色", "选择一个预设…", "单击以选择。双击以重命名。", "单击以选择此组。双击以重命名。", "对比度（0 到 200%）", "背景框", "单击空白单元格以添加音符。选择音符可编辑其时值和力度。", "单击轨道以添加控制点。拖动控制点以调整自动化曲线。右键单击控制点可将其删除。数值会在控制点之间平滑插值。", "音频设置单独保存在项目文件之外。", "选择一个素材并将其添加到所选小节，即可创建第一个片段。", "选择音频素材…", "选择涟漪编辑要影响的轨道", "片段检查器", "通道机架", "音频片段", "备份库", "选择文件夹", "清除片段", "应用模板", "启用自动化写入录制", "清除所选片段（可撤销）", "清空轨道", "清除已完成项", "控制所选关键帧到下一个关键帧之间的插值方式", "更改将应用于所有已选、可见且未锁定的图层。选择“正常”可移除混合效果。", "颜色", "命令"],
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
  , "बंद करें", "लागू करें", "पूर्वावलोकन", "रीसेट", "हटाएँ", "कॉपी करें", "पेस्ट करें", "निकालें", "नाम बदलें", "सभी चुनें", "ज़ूम इन", "ज़ूम आउट", "मीडिया आयात करें", "सेटिंग्स", "रिपल डिलीट", "रिपल ट्रिम", "पियानो रोल", "प्लेलिस्ट", "मिक्सर", "ऑडियो एसेट", "RGB हिस्टोग्राम", "लूमा वेवफ़ॉर्म", "वेक्टरस्कोप", "सहेजें", "इस रूप में सहेजें", "नया", "प्रोजेक्ट खोलें…", "चुनें", "विभाजित करें", "काटें", "फ़िट करें", "समूहित करें", "समूह हटाएँ", "डुप्लिकेट करें", "साफ़ करें", "बाएँ", "दाएँ", "ऊपर", "नीचे", "केंद्र", "चौड़ाई", "ऊँचाई", "अपारदर्शिता", "घुमाव", "अवधि", "फ़्रेम", "फ़ॉन्ट", "फ़ॉन्ट आकार", "प्रभाव", "ट्रैक", "मोशन पथ", "ऑब्जेक्ट गुण", "ऑब्जेक्ट", "नाम", "प्रारूप", "स्केल", "आकार", "दृश्य", "छवि", "ऑडियो", "वाद्ययंत्र", "ऑटोमेशन", "चयनित को म्यूट करें", "चयनित का म्यूट हटाएँ", "मेट्रोनोम", "टेम्पो", "स्विंग", "WAV रिकॉर्ड करें", "MIDI निर्यात करें", "फ़ेड इन", "फ़ेड आउट", "क्लिप गेन", "क्लिप प्रभाव", "तैयार", "मीडिया लाइब्रेरी", "मीडिया प्रकार", "रेंडर कतार", "इतिहास", "नाम · A से Z", "लाइब्रेरी आयात करें", "लाइब्रेरी निर्यात करें", "प्रोजेक्ट सहेजें", "प्रोजेक्ट लोड करें", "प्रोजेक्ट", "पूर्वावलोकन वॉल्यूम", "प्लेबैक स्थिति", "क्वांटाइज़ करें", "कीफ़्रेम जोड़ें", "कीफ़्रेम हटाएँ", "नोट हटाएँ", "नोट हटाएँ", "नोट कॉपी करें", "नोट पेस्ट करें", "नोट डुप्लिकेट करें", "इफ़ेक्ट ईज़िंग", "क्लिप अवधि (सेकंड)", "टाइमलाइन स्थिति (सेकंड)", "ट्रांज़िशन प्रकार", "ट्रांज़िशन अवधि (सेकंड)", "स्रोत प्रारंभ बिंदु (सेकंड)", "रीफ़्रेश करें", "पुनः प्रयास करें", "फिर से लिंक करें", "क्लिप हटाएँ", "चयनित हटाएँ", "पुनर्स्थापित करें", "बैकअप पुनर्स्थापित करें", "MP4 डाउनलोड करें", "WAV डाउनलोड करें", "MP4 निर्यात करें", "मीडिया आयात करें", "नया एनीमेशन प्रोजेक्ट", "सहेजा गया स्थानीय प्रोजेक्ट खोलें", "वर्तमान प्रोजेक्ट स्थानीय रूप से सहेजें", "मीडिया लाइब्रेरी खोजें", "कमांड और वर्कस्पेस खोजें…", "फ़ाइलें, फ़ॉर्मेट और प्रकार खोजें…", "नाम, प्रकार या फ़ॉर्मेट खोजें…", "आपका कैनवास खाली है।", "चयन हटाएँ", "ग्रेडिएंट की दिशा बदलने के लिए खींचें", "भराव प्रकार", "शुरुआत पर जाएँ", "लेयर अपारदर्शिता", "मार्कर", "लाइब्रेरी रीफ़्रेश करें", "मीडिया लाइब्रेरी रीफ़्रेश करें", "वर्तमान हटाएँ", "प्रीसेट सहेजें", "सहेजे गए प्रीसेट", "सक्रिय चरण", "प्लहेड पर मार्कर जोड़ें", "प्लहेड पर संपादन योग्य टेक्स्ट शीर्षक जोड़ें", "शुरू करने के लिए आयत, दीर्घवृत्त या टेक्स्ट ऑब्जेक्ट जोड़ें", "पहला एनीमेशन ट्रैक और कीफ़्रेम बनाने के लिए ऑब्जेक्ट जोड़ें", "ऑडियो ट्रैक जोड़ें", "चयनित ऑब्जेक्ट के लिए कीफ़्रेम जोड़ें", "रेंडर कतार में जोड़ें", "टाइमलाइन में जोड़ें", "विज़ुअल ट्रैक जोड़ें", "Redo का वैकल्पिक शॉर्टकट", "बार", "बार", "अटैक", "रिलीज़", "स्लाइस", "स्टेप", "वेग", "वॉल्यूम", "एनिमेटेड वॉल्यूम", "सभी ट्रैक", "+ बार जोड़ें", "+ रंग स्टॉप जोड़ें", "− बार हटाएँ", "◆ प्लेहेड पर जोड़ें / अपडेट करें", "◆ प्लेहेड पर इफ़ेक्ट कीफ़्रेम जोड़ें / अपडेट करें", "पूर्ववत करें (Ctrl+Z)", "फिर से करें (Ctrl+Y)", "रेडियल ग्रेडिएंट की त्रिज्या बदलने के लिए खींचें", "रेडियल ग्रेडिएंट के केंद्र को स्थानांतरित करने के लिए खींचें", "घुमाव (डिग्री)", "संसाधन", "संसाधन ब्राउज़र", "पृष्ठभूमि", "पृष्ठभूमि का रंग", "रंग थीम", "ब्रश प्रीसेट", "ब्रश का व्यास", "मिश्रण मोड", "फ़ाइल उपलब्ध नहीं है", "इस खोज से कोई मीडिया मेल नहीं खाता।", "संसाधन लोड हो रहे हैं…", "चयन साफ़ करें", "एनीमेशन की पृष्ठभूमि", "एनीमेशन की अवधि (सेकंड)", "एनीमेशन निर्यात प्रारूप", "एनीमेशन फ़्रेम दर", "एनीमेशन प्लेहेड", "एनीमेशन टाइमलाइन", "दीर्घवृत्त जोड़ें", "आयत जोड़ें", "टेक्स्ट जोड़ें", "पूरा कैनवास साफ़ करें", "शुरू करने के लिए ड्रॉइंग टूल चुनें।", "रंग सुधार", "ब्रश / स्ट्रोक की चौड़ाई", "ब्रश प्रीसेट का नाम", "कैनवास आकार प्रीसेट", "केंद्र X", "केंद्र Y", "रंग स्टॉप", "चुने गए मार्कर का रंग बदलें", "एक प्रीसेट चुनें…", "चुनने के लिए क्लिक करें। नाम बदलने के लिए डबल-क्लिक करें।", "समूह चुनने के लिए क्लिक करें। नाम बदलने के लिए डबल-क्लिक करें।", "कंट्रास्ट (0 से 200%)", "पृष्ठभूमि बॉक्स", "नोट जोड़ने के लिए खाली सेल पर क्लिक करें। उसकी अवधि और वेलोसिटी संपादित करने के लिए नोट चुनें।", "पॉइंट जोड़ने के लिए लेन पर क्लिक करें। ऑटोमेशन का आकार तय करने के लिए पॉइंट खींचें। हटाने के लिए किसी पॉइंट पर राइट-क्लिक करें। मानों के बीच अपने-आप इंटरपोलेशन होता है।", "ऑडियो सेटिंग्स आपके प्रोजेक्ट से अलग सहेजी जाती हैं।", "अपना पहला क्लिप बनाने के लिए कोई एसेट चुनें और उसे चुने गए बार में जोड़ें।", "ऑडियो एसेट चुनें…", "चुनें कि रिपल एडिट किन ट्रैक्स को प्रभावित करे", "क्लिप निरीक्षक", "चैनल रैक", "ऑडियो क्लिप", "बैकअप संग्रह", "फ़ोल्डर चुनें", "क्लिप साफ़ करें", "टेम्पलेट लागू करें", "ऑटोमेशन राइट रिकॉर्डिंग सक्रिय करें", "चुनी हुई क्लिप साफ़ करें (पूर्ववत किया जा सकता है)", "लेन साफ़ करें", "पूर्ण आइटम साफ़ करें", "चुने गए कीफ़्रेम से अगले कीफ़्रेम तक इंटरपोलेशन नियंत्रित करता है", "बदलाव सभी चुनी गई, दिखाई देने वाली और अनलॉक की गई परतों पर लागू होंगे। ब्लेंड प्रभाव हटाने के लिए सामान्य चुनें।", "रंग", "कमांड"],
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
  , "Cerrar", "Aplicar", "Vista previa", "Restablecer", "Eliminar", "Copiar", "Pegar", "Quitar", "Renombrar", "Seleccionar todo", "Acercar", "Alejar", "Importar medios", "Ajustes", "Eliminación en cadena", "Recorte en cadena", "Editor de piano", "Lista de reproducción", "Mezclador", "Recursos de audio", "Histograma RGB", "Forma de onda de luminancia", "Vectorscopio", "Guardar", "Guardar como", "Nuevo", "Abrir proyecto…", "Seleccionar", "Dividir", "Cortar", "Ajustar", "Agrupar", "Desagrupar", "Duplicar", "Limpiar", "Izquierda", "Derecha", "Arriba", "Abajo", "Centrar", "Ancho", "Alto", "Opacidad", "Rotación", "Duración", "Fotograma", "Fuente", "Tamaño de fuente", "Efectos", "Pista", "Ruta de movimiento", "Propiedades del objeto", "Objetos", "Nombre", "Formato", "Escala", "Tamaño", "Visual", "Imagen", "Audio", "Instrumento", "Automatización", "Silenciar selección", "Reactivar selección", "Metrónomo", "Tempo", "Swing", "Grabar WAV", "Exportar MIDI", "Fundido de entrada", "Fundido de salida", "Ganancia del clip", "Efectos del clip", "Listo", "Biblioteca multimedia", "Tipo de medio", "Cola de renderizado", "Historial", "Nombre · A a Z", "Importar biblioteca", "Exportar biblioteca", "Guardar proyecto", "Cargar proyecto", "Proyecto", "Volumen de vista previa", "Posición de reproducción", "Cuantizar", "Añadir fotograma clave", "Eliminar fotograma clave", "Eliminar nota", "Eliminar notas", "Copiar notas", "Pegar notas", "Duplicar notas", "Suavizado del efecto", "Duración del clip (segundos)", "Posición en la línea de tiempo (segundos)", "Tipo de transición", "Duración de la transición (segundos)", "Punto de entrada de origen (segundos)", "Actualizar", "Reintentar", "Volver a vincular", "Quitar clip", "Quitar selección", "Restaurar", "Restaurar copia de seguridad", "Descargar MP4", "Descargar WAV", "Exportar MP4", "Importar tus medios", "Nuevo proyecto de animación", "Abrir un proyecto local guardado", "Guardar el proyecto actual localmente", "Buscar en la biblioteca multimedia", "Buscar comandos y espacios de trabajo...", "Buscar archivos, formatos y tipos…", "Buscar por nombre, tipo o formato…", "Tu lienzo está vacío.", "Eliminar selección", "Arrastra para cambiar la dirección del degradado", "Tipo de relleno", "Ir al inicio", "Opacidad de capa", "Marcador", "Actualizar biblioteca", "Actualizar biblioteca multimedia", "Quitar actual", "Guardar preajuste", "Preajustes guardados", "Paso activo", "Añadir un marcador en el cabezal de reproducción", "Añadir un título de texto editable en el cabezal de reproducción", "Añade un rectángulo, una elipse o un objeto de texto para comenzar", "Añade un objeto para crear su primera pista de animación y sus fotogramas clave", "Añadir pista de audio", "Añadir fotograma clave al objeto seleccionado", "Añadir a la cola de renderizado", "Añadir a la línea de tiempo", "Añadir pista visual", "Atajo alternativo para rehacer", "COMPASES", "COMPÁS", "ATAQUE", "LIBERACIÓN", "CORTES", "PASO", "VELOCIDAD", "VOLUMEN", "Volumen animado", "Todas las pistas", "+ Añadir compás", "+ Añadir parada de color", "− Eliminar compás", "◆ Añadir / actualizar en el cabezal de reproducción", "◆ Añadir / actualizar fotograma clave del efecto", "Deshacer (Ctrl+Z)", "Rehacer (Ctrl+Y)", "Arrastra para cambiar el radio del degradado radial", "Arrastra para mover el centro del degradado radial", "Rotación (grados)", "Recursos", "Explorador de recursos", "Fondo", "Color de fondo", "Tema de color", "Pinceles predefinidos", "Diámetro del pincel", "Modo de fusión", "Archivo no disponible", "Ningún archivo multimedia coincide con esta búsqueda.", "Cargando recursos…", "Borrar selección", "Fondo de la animación", "Duración de la animación en segundos", "Formato de exportación de la animación", "Velocidad de fotogramas de la animación", "Cabezal de reproducción de la animación", "Línea de tiempo de la animación", "Añadir elipse", "Añadir rectángulo", "Añadir texto", "Borrar todo el lienzo", "Elige una herramienta de dibujo para empezar.", "Corrección de color", "Ancho del pincel / trazo", "Nombre del pincel predefinido", "Ajuste predefinido del tamaño del lienzo", "Centro X", "Centro Y", "Puntos de color", "Cambiar el color del marcador seleccionado", "Elige un ajuste preestablecido…", "Haz clic para seleccionar. Haz doble clic para cambiar el nombre.", "Haz clic para seleccionar el grupo. Haz doble clic para cambiar el nombre.", "Contraste (de 0 a 200%)", "Cuadro de fondo", "Haz clic en una celda vacía para añadir una nota. Selecciona una nota para editar su duración y velocidad.", "Haz clic en la pista para añadir un punto. Arrastra los puntos para dar forma a la automatización. Haz clic derecho en un punto para eliminarlo. Los valores se interpolan entre los puntos.", "La configuración de audio se guarda por separado del proyecto.", "Elige un recurso y añádelo al compás seleccionado para crear tu primer clip.", "Elegir recurso de audio…", "Elige qué pistas se ven afectadas por las ediciones en cascada", "Inspector de clips", "Rack de canales", "Clips de audio", "Archivo de copias de seguridad", "Elegir carpeta", "Borrar clip", "Aplicar plantilla", "Activar la grabación de escritura de automatización", "Borrar el clip seleccionado (se puede deshacer)", "Vaciar pista", "Borrar elementos completados", "Controla la interpolación desde el fotograma clave seleccionado hasta el siguiente", "Los cambios se aplican a todas las capas seleccionadas, visibles y desbloqueadas. Usa Normal para quitar un efecto de fusión.", "Color(es)", "Comandos"],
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
  , "إغلاق", "تطبيق", "معاينة", "إعادة ضبط", "حذف", "نسخ", "لصق", "إزالة", "إعادة تسمية", "تحديد الكل", "تكبير", "تصغير", "استيراد الوسائط", "الإعدادات", "حذف متتابع", "قص متتابع", "محرر البيانو", "قائمة التشغيل", "المازج", "أصول صوتية", "مدرج RGB التكراري", "شكل موجة الإضاءة", "منظار المتجهات", "حفظ", "حفظ باسم", "جديد", "فتح مشروع…", "تحديد", "تقسيم", "قص", "ملاءمة", "تجميع", "إلغاء التجميع", "تكرار", "مسح", "يسار", "يمين", "أعلى", "أسفل", "توسيط", "العرض", "الارتفاع", "العتامة", "الدوران", "المدة", "إطار", "الخط", "حجم الخط", "التأثيرات", "المسار", "مسار الحركة", "خصائص الكائن", "الكائنات", "الاسم", "التنسيق", "المقياس", "الحجم", "مرئي", "صورة", "صوت", "آلة موسيقية", "الأتمتة", "كتم المحدد", "إلغاء كتم المحدد", "مترونوم", "الإيقاع", "التأرجح", "تسجيل WAV", "تصدير MIDI", "تلاشي الدخول", "تلاشي الخروج", "كسب المقطع", "تأثيرات المقطع", "جاهز", "مكتبة الوسائط", "نوع الوسائط", "قائمة انتظار العرض", "السجل", "الاسم · من A إلى Z", "استيراد المكتبة", "تصدير المكتبة", "حفظ المشروع", "تحميل المشروع", "المشروع", "مستوى صوت المعاينة", "موضع التشغيل", "تكميم", "إضافة إطار مفتاحي", "حذف إطار مفتاحي", "حذف نغمة", "حذف النغمات", "نسخ النغمات", "لصق النغمات", "تكرار النغمات", "تنعيم التأثير", "مدة المقطع (بالثواني)", "موضع المخطط الزمني (بالثواني)", "نوع الانتقال", "مدة الانتقال (بالثواني)", "نقطة بدء المصدر (بالثواني)", "تحديث", "إعادة المحاولة", "إعادة ربط", "إزالة المقطع", "إزالة المحدد", "استعادة", "استعادة النسخة الاحتياطية", "تنزيل MP4", "تنزيل WAV", "تصدير MP4", "استيراد الوسائط", "مشروع رسوم متحركة جديد", "فتح مشروع محلي محفوظ", "حفظ المشروع الحالي محليًا", "البحث في مكتبة الوسائط", "البحث عن الأوامر ومساحات العمل...", "البحث عن الملفات والتنسيقات والأنواع…", "البحث بالاسم أو النوع أو التنسيق…", "لوحة الرسم فارغة.", "حذف التحديد", "اسحب لتغيير اتجاه التدرج", "نوع التعبئة", "الانتقال إلى البداية", "عتامة الطبقة", "علامة", "تحديث المكتبة", "تحديث مكتبة الوسائط", "إزالة الحالي", "حفظ إعداد مسبق", "الإعدادات المسبقة المحفوظة", "الخطوة النشطة", "إضافة علامة عند مؤشر التشغيل", "إضافة عنوان نصي قابل للتحرير عند مؤشر التشغيل", "أضف مستطيلاً أو قطعًا ناقصًا أو كائنًا نصيًا للبدء", "أضف كائنًا لإنشاء مسار الرسوم المتحركة الأول والإطارات المفتاحية", "إضافة مسار صوتي", "إضافة إطار مفتاحي للكائن المحدد", "إضافة إلى قائمة انتظار العرض", "إضافة إلى المخطط الزمني", "إضافة مسار مرئي", "اختصار بديل للإعادة", "موازير", "مازورة", "الهجوم", "التحرير", "شرائح", "خطوة", "شدة النغمة", "مستوى الصوت", "مستوى صوت متحرك", "كل المسارات", "+ إضافة مازورة", "+ إضافة نقطة لون", "− إزالة مازورة", "◆ إضافة / تحديث عند مؤشر التشغيل", "◆ إضافة / تحديث إطار مفتاحي للتأثير", "تراجع (Ctrl+Z)", "إعادة (Ctrl+Y)", "اسحب لتغيير نصف قطر التدرج الشعاعي", "اسحب لتحريك مركز التدرج الشعاعي", "الدوران (درجات)", "الموارد", "متصفح الموارد", "الخلفية", "لون الخلفية", "سمة الألوان", "إعدادات الفرش", "قطر الفرشاة", "وضع المزج", "الملف غير متاح", "لا توجد وسائط تطابق هذا البحث.", "جارٍ تحميل الموارد…", "مسح التحديد", "خلفية الرسوم المتحركة", "مدة الرسوم المتحركة بالثواني", "تنسيق تصدير الرسوم المتحركة", "معدل إطارات الرسوم المتحركة", "مؤشر تشغيل الرسوم المتحركة", "المخطط الزمني للرسوم المتحركة", "إضافة شكل بيضاوي", "إضافة مستطيل", "إضافة نص", "مسح اللوحة بالكامل", "اختر أداة رسم للبدء.", "تصحيح الألوان", "عرض الفرشاة / سُمك الحد", "اسم إعداد الفرشاة المسبق", "إعداد مسبق لحجم اللوحة", "المركز X", "المركز Y", "نقاط توقف اللون", "تغيير لون العلامة المحددة", "اختر إعدادًا مسبقًا…", "انقر للتحديد. انقر نقرًا مزدوجًا لإعادة التسمية.", "انقر لتحديد المجموعة. انقر نقرًا مزدوجًا لإعادة التسمية.", "التباين (من 0 إلى 200%)", "مربع الخلفية", "انقر على خلية فارغة لإضافة نغمة. اختر نغمة لتعديل مدتها وشدتها.", "انقر على المسار لإضافة نقطة. اسحب النقاط لتشكيل الأتمتة. انقر بزر الفأرة الأيمن على نقطة لإزالتها. تُستوفى القيم بين النقاط.", "تُحفظ إعدادات الصوت بشكل منفصل عن مشروعك.", "اختر مورداً وأضفه إلى المازورة المحددة لإنشاء أول مقطع لك.", "اختر مورداً صوتياً…", "اختر المسارات التي ستتأثر بتعديلات التتابع", "مفتش المقاطع", "مجموعة القنوات", "مقاطع صوتية", "خزنة النسخ الاحتياطية", "اختر مجلدًا", "مسح المقطع", "تطبيق القالب", "تفعيل تسجيل كتابة الأتمتة", "مسح المقطع المحدد (يمكن التراجع)", "مسح المسار", "مسح العناصر المكتملة", "يتحكم في الاستيفاء من الإطار المفتاحي المحدد إلى الإطار التالي", "تُطبّق التغييرات على كل الطبقات المحددة والمرئية وغير المقفلة. استخدم «عادي» لإزالة تأثير المزج.", "اللون (الألوان)", "الأوامر"],
  "fr": [
    "Préférences",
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
    "Forme rectangulaire",
    "Forme elliptique",
    "Texte",
    "Pinceau à main levée",
    "Gomme"
  , "Fermer", "Appliquer", "Aperçu", "Réinitialiser", "Supprimer", "Copier", "Coller", "Retirer", "Renommer", "Tout sélectionner", "Zoom avant", "Zoom arrière", "Importer des médias", "Paramètres", "Suppression en cascade", "Rogner en cascade", "Rouleau de piano", "Liste de lecture", "Mixeur", "Ressources audio", "Histogramme RVB", "Forme d’onde de luminance", "Analyseur vectoriel", "Enregistrer", "Enregistrer sous", "Nouveau", "Ouvrir le projet…", "Sélectionner", "Scinder", "Couper", "Ajuster", "Grouper", "Dégrouper", "Dupliquer", "Effacer", "Gauche", "Droite", "Haut", "Bas", "Centrer", "Largeur", "Hauteur", "Opacité", "Angle de rotation", "Durée", "Image", "Police", "Taille de police", "Effets", "Piste", "Trajectoire", "Propriétés de l’objet", "Objets", "Nom", "Format du fichier", "Échelle", "Taille", "Visuel", "Illustration", "Son", "Instrument musical", "Automatisation", "Couper le son de la sélection", "Rétablir le son de la sélection", "Métronome", "Vitesse musicale", "Rythme swing", "Enregistrer en WAV", "Exporter en MIDI", "Fondu d’entrée", "Fondu de sortie", "Gain du clip", "Effets du clip", "Prêt", "Bibliothèque multimédia", "Type de média", "File d’attente de rendu", "Historique", "Nom · A à Z", "Importer la bibliothèque", "Exporter la bibliothèque", "Enregistrer le projet", "Charger le projet", "Projet", "Volume de l’aperçu", "Position de lecture", "Quantifier", "Ajouter une image clé", "Supprimer l’image clé", "Supprimer la note", "Supprimer les notes", "Copier les notes", "Coller les notes", "Dupliquer les notes", "Lissage de l’effet", "Durée du clip (secondes)", "Position dans la timeline (secondes)", "Type de transition", "Durée de transition (secondes)", "Point d’entrée de la source (secondes)", "Actualiser", "Réessayer", "Relier à nouveau", "Supprimer le clip", "Supprimer la sélection", "Restaurer", "Restaurer la sauvegarde", "Télécharger MP4", "Télécharger WAV", "Exporter en MP4", "Importer vos médias", "Nouveau projet d’animation", "Ouvrir un projet local enregistré", "Enregistrer le projet actuel localement", "Rechercher dans la bibliothèque multimédia", "Rechercher des commandes et des espaces de travail...", "Rechercher des fichiers, formats et types…", "Rechercher par nom, type ou format…", "Votre canevas est vide.", "Supprimer la sélection", "Faites glisser pour modifier la direction du dégradé", "Type de remplissage", "Aller au début", "Opacité du calque", "Marqueur", "Actualiser la bibliothèque", "Actualiser la bibliothèque multimédia", "Supprimer l’élément actuel", "Enregistrer le préréglage", "Préréglages enregistrés", "Étape active", "Ajouter un marqueur à la tête de lecture", "Ajouter un titre texte modifiable à la tête de lecture", "Ajoutez un rectangle, une ellipse ou un objet texte pour commencer", "Ajoutez un objet pour créer sa première piste d’animation et ses images clés", "Ajouter une piste audio", "Ajouter une image clé à l’objet sélectionné", "Ajouter à la file de rendu", "Ajouter à la timeline", "Ajouter une piste visuelle", "Raccourci alternatif pour rétablir", "MESURES", "MESURE", "ATTAQUE", "RELÂCHEMENT", "TRANCHES", "PAS", "VÉLOCITÉ", "NIVEAU SONORE", "Volume animé", "Toutes les pistes", "+ Ajouter une mesure", "+ Ajouter un point de couleur", "− Supprimer une mesure", "◆ Ajouter / mettre à jour à la tête de lecture", "◆ Ajouter / mettre à jour l’image clé de l’effet", "Annuler (Ctrl+Z)", "Rétablir (Ctrl+Y)", "Faites glisser pour modifier le rayon du dégradé radial", "Faites glisser pour déplacer le centre du dégradé radial", "Rotation (degrés)", "Ressources", "Explorateur de ressources", "Arrière-plan", "Couleur d’arrière-plan", "Thème de couleurs", "Préréglages de pinceau", "Diamètre du pinceau", "Mode de fusion", "Fichier indisponible", "Aucun média ne correspond à cette recherche.", "Chargement des ressources…", "Effacer la sélection", "Arrière-plan de l’animation", "Durée de l’animation en secondes", "Format d’exportation de l’animation", "Fréquence d’images de l’animation", "Tête de lecture de l’animation", "Chronologie de l’animation", "Ajouter une ellipse", "Ajouter un rectangle", "Ajouter du texte", "Effacer tout le canevas", "Choisissez un outil de dessin pour commencer.", "Correction des couleurs", "Largeur du pinceau / du contour", "Nom du préréglage du pinceau", "Préréglage de la taille du canevas", "Centre X", "Centre Y", "Points de couleur", "Modifier la couleur du marqueur sélectionné", "Choisir un préréglage…", "Cliquez pour sélectionner. Double-cliquez pour renommer.", "Cliquez pour sélectionner le groupe. Double-cliquez pour le renommer.", "Contraste (de 0 à 200 %)", "Cadre d’arrière-plan", "Cliquez sur une cellule vide pour ajouter une note. Sélectionnez une note pour modifier sa durée et sa vélocité.", "Cliquez sur la piste pour ajouter un point. Faites glisser les points pour façonner l’automatisation. Faites un clic droit sur un point pour le supprimer. Les valeurs sont interpolées entre les points.", "Les paramètres audio sont enregistrés séparément de votre projet.", "Choisissez un élément et ajoutez-le à la mesure sélectionnée pour créer votre premier clip.", "Choisir un élément audio…", "Choisissez les pistes affectées par les modifications en cascade", "Inspecteur de clip", "Rack de canaux", "Clips audio", "Coffre de sauvegarde", "Choisir un dossier", "Effacer le clip", "Appliquer le modèle", "Armer l’enregistrement de l’écriture de l’automatisation", "Effacer le clip sélectionné (annulable)", "Effacer la piste", "Effacer les éléments terminés", "Contrôle l’interpolation entre l’image clé sélectionnée et la suivante", "Les modifications s’appliquent à tous les calques sélectionnés, visibles et déverrouillés. Utilisez Normal pour supprimer un effet de fusion.", "Couleur(s)", "Commandes"],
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
  , "বন্ধ করুন", "প্রয়োগ করুন", "পূর্বরূপ", "রিসেট", "মুছুন", "কপি করুন", "পেস্ট করুন", "সরান", "নাম পরিবর্তন", "সব নির্বাচন", "জুম ইন", "জুম আউট", "মিডিয়া আমদানি", "সেটিংস", "রিপল ডিলিট", "রিপল ট্রিম", "পিয়ানো রোল", "প্লেলিস্ট", "মিক্সার", "অডিও সম্পদ", "RGB হিস্টোগ্রাম", "লুমা ওয়েভফর্ম", "ভেক্টরস্কোপ", "সংরক্ষণ করুন", "নতুন নামে সংরক্ষণ", "নতুন", "প্রকল্প খুলুন…", "নির্বাচন", "বিভক্ত", "কাটুন", "ফিট করুন", "গ্রুপ করুন", "গ্রুপ ভাঙুন", "ডুপ্লিকেট", "মুছুন", "বামে", "ডানে", "উপরে", "নিচে", "কেন্দ্র", "প্রস্থ", "উচ্চতা", "অস্বচ্ছতা", "ঘূর্ণন", "সময়কাল", "ফ্রেম", "ফন্ট", "ফন্টের আকার", "প্রভাব", "ট্র্যাক", "মোশন পাথ", "অবজেক্টের বৈশিষ্ট্য", "অবজেক্ট", "নাম", "ফরম্যাট", "স্কেল", "আকার", "দৃশ্য", "ছবি", "অডিও", "বাদ্যযন্ত্র", "অটোমেশন", "নির্বাচিতটি মিউট করুন", "নির্বাচিতটির মিউট সরান", "মেট্রোনোম", "টেম্পো", "সুইং", "WAV রেকর্ড করুন", "MIDI রপ্তানি করুন", "ফেড ইন", "ফেড আউট", "ক্লিপ গেইন", "ক্লিপের প্রভাব", "প্রস্তুত", "মিডিয়া লাইব্রেরি", "মিডিয়ার ধরন", "রেন্ডার সারি", "ইতিহাস", "নাম · A থেকে Z", "লাইব্রেরি আমদানি", "লাইব্রেরি রপ্তানি", "প্রকল্প সংরক্ষণ", "প্রকল্প লোড", "প্রকল্প", "পূর্বরূপের ভলিউম", "প্লেব্যাক অবস্থান", "কোয়ান্টাইজ", "কীফ্রেম যোগ করুন", "কীফ্রেম মুছুন", "নোট মুছুন", "নোটগুলো মুছুন", "নোট কপি করুন", "নোট পেস্ট করুন", "নোট ডুপ্লিকেট করুন", "ইফেক্ট ইজিং", "ক্লিপের সময়কাল (সেকেন্ড)", "টাইমলাইনের অবস্থান (সেকেন্ড)", "ট্রানজিশনের ধরন", "ট্রানজিশনের সময়কাল (সেকেন্ড)", "উৎসের শুরুর বিন্দু (সেকেন্ড)", "রিফ্রেশ করুন", "আবার চেষ্টা করুন", "পুনরায় লিঙ্ক করুন", "ক্লিপ সরান", "নির্বাচিতটি সরান", "পুনরুদ্ধার করুন", "ব্যাকআপ পুনরুদ্ধার করুন", "MP4 ডাউনলোড করুন", "WAV ডাউনলোড করুন", "MP4 রপ্তানি করুন", "আপনার মিডিয়া আমদানি করুন", "নতুন অ্যানিমেশন প্রকল্প", "সংরক্ষিত স্থানীয় প্রকল্প খুলুন", "বর্তমান প্রকল্প স্থানীয়ভাবে সংরক্ষণ করুন", "মিডিয়া লাইব্রেরি অনুসন্ধান করুন", "কমান্ড ও কর্মক্ষেত্র অনুসন্ধান করুন...", "ফাইল, ফরম্যাট ও ধরন অনুসন্ধান করুন…", "নাম, ধরন বা ফরম্যাট অনুসন্ধান করুন…", "আপনার ক্যানভাস খালি।", "নির্বাচিতটি মুছুন", "গ্রেডিয়েন্টের দিক পরিবর্তন করতে টানুন", "ভরাটের ধরন", "শুরুতে যান", "লেয়ারের অস্বচ্ছতা", "মার্কার", "লাইব্রেরি রিফ্রেশ করুন", "মিডিয়া লাইব্রেরি রিফ্রেশ করুন", "বর্তমানটি সরান", "প্রিসেট সংরক্ষণ করুন", "সংরক্ষিত প্রিসেট", "সক্রিয় ধাপ", "প্লেহেডে মার্কার যোগ করুন", "প্লেহেডে সম্পাদনাযোগ্য টেক্সট শিরোনাম যোগ করুন", "শুরু করতে একটি আয়তক্ষেত্র, উপবৃত্ত বা টেক্সট অবজেক্ট যোগ করুন", "প্রথম অ্যানিমেশন ট্র্যাক ও কীফ্রেম তৈরি করতে একটি অবজেক্ট যোগ করুন", "অডিও ট্র্যাক যোগ করুন", "নির্বাচিত অবজেক্টে কীফ্রেম যোগ করুন", "রেন্ডার সারিতে যোগ করুন", "টাইমলাইনে যোগ করুন", "ভিজ্যুয়াল ট্র্যাক যোগ করুন", "পুনরায় করার বিকল্প শর্টকাট", "মাত্রা", "মাত্রা", "অ্যাটাক", "রিলিজ", "স্লাইস", "ধাপ", "ভেলোসিটি", "ভলিউম", "অ্যানিমেটেড ভলিউম", "সব ট্র্যাক", "+ মাত্রা যোগ করুন", "+ রঙের স্টপ যোগ করুন", "− মাত্রা সরান", "◆ প্লেহেডে যোগ / আপডেট করুন", "◆ প্লেহেডে ইফেক্ট কীফ্রেম যোগ / আপডেট করুন", "পূর্বাবস্থায় ফেরান (Ctrl+Z)", "আবার করুন (Ctrl+Y)", "রেডিয়াল গ্রেডিয়েন্টের ব্যাসার্ধ পরিবর্তন করতে টানুন", "রেডিয়াল গ্রেডিয়েন্টের কেন্দ্র সরাতে টানুন", "ঘূর্ণন (ডিগ্রি)", "সম্পদ", "সম্পদ ব্রাউজার", "পটভূমি", "পটভূমির রং", "রঙের থিম", "ব্রাশ প্রিসেট", "ব্রাশের ব্যাস", "ব্লেন্ড মোড", "ফাইল পাওয়া যাচ্ছে না", "এই অনুসন্ধানে কোনো মিডিয়া মেলেনি।", "সম্পদ লোড হচ্ছে…", "নির্বাচন মুছুন", "অ্যানিমেশনের পটভূমি", "অ্যানিমেশনের সময়কাল (সেকেন্ড)", "অ্যানিমেশন এক্সপোর্ট ফরম্যাট", "অ্যানিমেশন ফ্রেম রেট", "অ্যানিমেশন প্লেহেড", "অ্যানিমেশন টাইমলাইন", "উপবৃত্ত যোগ করুন", "আয়তক্ষেত্র যোগ করুন", "টেক্সট যোগ করুন", "সম্পূর্ণ ক্যানভাস মুছুন", "শুরু করতে একটি অঙ্কন সরঞ্জাম বেছে নিন।", "রঙ সংশোধন", "ব্রাশ / স্ট্রোকের প্রস্থ", "ব্রাশ প্রিসেটের নাম", "ক্যানভাসের আকারের প্রিসেট", "কেন্দ্র X", "কেন্দ্র Y", "রঙের স্টপ", "নির্বাচিত মার্কারের রং পরিবর্তন করুন", "একটি প্রিসেট বেছে নিন…", "নির্বাচন করতে ক্লিক করুন। নাম পরিবর্তন করতে ডাবল-ক্লিক করুন।", "গ্রুপ নির্বাচন করতে ক্লিক করুন। নাম পরিবর্তন করতে ডাবল-ক্লিক করুন।", "কনট্রাস্ট (০ থেকে ২০০%)", "পটভূমির বাক্স", "নোট যোগ করতে একটি খালি ঘরে ক্লিক করুন। নোটের দৈর্ঘ্য ও ভেলোসিটি সম্পাদনা করতে সেটি নির্বাচন করুন।", "একটি পয়েন্ট যোগ করতে লেনে ক্লিক করুন। অটোমেশন সাজাতে পয়েন্ট টেনে নিন। পয়েন্ট সরাতে সেটিতে ডান-ক্লিক করুন। পয়েন্টগুলোর মধ্যে মান স্বয়ংক্রিয়ভাবে পরিবর্তিত হয়।", "অডিও সেটিংস আপনার প্রজেক্ট থেকে আলাদাভাবে সংরক্ষিত হয়।", "প্রথম ক্লিপ তৈরি করতে একটি অ্যাসেট বেছে নিয়ে নির্বাচিত বারে যোগ করুন।", "অডিও অ্যাসেট বেছে নিন…", "রিপল এডিট কোন ট্র্যাকগুলোতে প্রয়োগ হবে তা বেছে নিন", "ক্লিপ পরিদর্শক", "চ্যানেল র্যাক", "অডিও ক্লিপ", "ব্যাকআপ ভান্ডার", "ফোল্ডার বেছে নিন", "ক্লিপ মুছুন", "টেমপ্লেট প্রয়োগ করুন", "অটোমেশন রাইট রেকর্ডিং চালু করুন", "নির্বাচিত ক্লিপ মুছুন (পূর্বাবস্থায় ফেরানো যাবে)", "লেন খালি করুন", "সম্পন্ন আইটেম মুছুন", "নির্বাচিত কীফ্রেম থেকে পরবর্তী কীফ্রেম পর্যন্ত ইন্টারপোলেশন নিয়ন্ত্রণ করে", "পরিবর্তনগুলো নির্বাচিত, দৃশ্যমান ও আনলক করা সব স্তরে প্রয়োগ হবে। ব্লেন্ড প্রভাব সরাতে Normal ব্যবহার করুন।", "রং", "কমান্ড"],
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
  , "Fechar", "Aplicar", "Pré-visualizar", "Redefinir", "Excluir", "Copiar", "Colar", "Remover", "Renomear", "Selecionar tudo", "Aproximar", "Afastar", "Importar mídia", "Configurações", "Exclusão em cascata", "Corte em cascata", "Editor de notas de piano", "Lista de reprodução", "Misturador", "Recursos de áudio", "Histograma RGB", "Forma de onda de luminância", "Vetorscópio", "Salvar", "Salvar como", "Novo", "Abrir projeto…", "Selecionar", "Dividir", "Recortar", "Ajustar", "Agrupar", "Desagrupar", "Duplicar", "Limpar", "Esquerda", "Direita", "Topo", "Base", "Centralizar", "Largura", "Altura", "Opacidade", "Rotação", "Duração", "Quadro", "Fonte", "Tamanho da fonte", "Efeitos", "Faixa", "Trajeto de movimento", "Propriedades do objeto", "Objetos", "Nome", "Formato", "Escala", "Tamanho", "Visual", "Imagem", "Áudio", "Instrumento", "Automação", "Silenciar selecionado", "Ativar som do selecionado", "Metrônomo", "Andamento", "Ritmo swing", "Gravar WAV", "Exportar MIDI", "Aumentar gradualmente", "Diminuir gradualmente", "Ganho do clipe", "Efeitos do clipe", "Pronto", "Biblioteca de mídia", "Tipo de mídia", "Fila de renderização", "Histórico", "Nome · A a Z", "Importar biblioteca", "Exportar biblioteca", "Salvar projeto", "Carregar projeto", "Projeto", "Volume da pré-visualização", "Posição de reprodução", "Quantizar", "Adicionar quadro-chave", "Excluir quadro-chave", "Excluir nota", "Excluir notas", "Copiar notas", "Colar notas", "Duplicar notas", "Suavização do efeito", "Duração do clipe (segundos)", "Posição na linha do tempo (segundos)", "Tipo de transição", "Duração da transição (segundos)", "Ponto de entrada da origem (segundos)", "Atualizar", "Tentar novamente", "Vincular novamente", "Remover clipe", "Remover selecionado", "Restaurar", "Restaurar backup", "Baixar MP4", "Baixar WAV", "Exportar MP4", "Importar sua mídia", "Novo projeto de animação", "Abrir um projeto local salvo", "Salvar o projeto atual localmente", "Pesquisar na biblioteca de mídia", "Pesquisar comandos e espaços de trabalho...", "Pesquisar arquivos, formatos e tipos…", "Pesquisar por nome, tipo ou formato…", "Seu canvas está vazio.", "Excluir seleção", "Arraste para alterar a direção do gradiente", "Tipo de preenchimento", "Ir para o início", "Opacidade da camada", "Marcador", "Atualizar biblioteca", "Atualizar biblioteca de mídia", "Remover atual", "Salvar predefinição", "Predefinições salvas", "Etapa ativa", "Adicionar marcador no indicador de reprodução", "Adicionar título de texto editável no indicador de reprodução", "Adicione um retângulo, uma elipse ou um objeto de texto para começar", "Adicione um objeto para criar sua primeira faixa de animação e seus quadros-chave", "Adicionar faixa de áudio", "Adicionar quadro-chave ao objeto selecionado", "Adicionar à fila de renderização", "Adicionar à linha do tempo", "Adicionar faixa visual", "Atalho alternativo para refazer", "COMPASSOS", "COMPASSO", "ATAQUE", "LIBERAÇÃO", "FATIAS", "ETAPA", "VELOCIDADE", "VOLUME", "Volume animado", "Todas as faixas", "+ Adicionar compasso", "+ Adicionar parada de cor", "− Remover compasso", "◆ Adicionar / atualizar no indicador de reprodução", "◆ Adicionar / atualizar quadro-chave do efeito", "Desfazer (Ctrl+Z)", "Refazer (Ctrl+Y)", "Arraste para alterar o raio do gradiente radial", "Arraste para mover o centro do gradiente radial", "Rotação (graus)", "Recursos", "Navegador de recursos", "Fundo", "Cor de fundo", "Tema de cores", "Predefinições de pincel", "Diâmetro do pincel", "Modo de mesclagem", "Arquivo indisponível", "Nenhuma mídia corresponde a esta pesquisa.", "Carregando recursos…", "Limpar seleção", "Plano de fundo da animação", "Duração da animação em segundos", "Formato de exportação da animação", "Taxa de quadros da animação", "Indicador de reprodução da animação", "Linha do tempo da animação", "Adicionar elipse", "Adicionar retângulo", "Adicionar texto", "Limpar toda a tela", "Escolha uma ferramenta de desenho para começar.", "Correção de cores", "Largura do pincel / traço", "Nome da predefinição do pincel", "Predefinição do tamanho da tela", "Centro X", "Centro Y", "Pontos de cor", "Alterar a cor do marcador selecionado", "Escolha uma predefinição…", "Clique para selecionar. Clique duas vezes para renomear.", "Clique para selecionar o grupo. Clique duas vezes para renomear.", "Contraste (de 0 a 200%)", "Caixa de fundo", "Clique em uma célula vazia para adicionar uma nota. Selecione uma nota para editar sua duração e velocidade.", "Clique na faixa para adicionar um ponto. Arraste os pontos para ajustar a automação. Clique com o botão direito em um ponto para removê-lo. Os valores são interpolados entre os pontos.", "As configurações de áudio são salvas separadamente do projeto.", "Escolha um recurso e adicione-o ao compasso selecionado para criar seu primeiro clipe.", "Escolher recurso de áudio…", "Escolha quais faixas serão afetadas pelas edições em cascata", "Inspetor de clipes", "Rack de canais", "Clipes de áudio", "Cofre de backups", "Escolher pasta", "Limpar clipe", "Aplicar modelo", "Ativar gravação de escrita da automação", "Limpar clipe selecionado (é possível desfazer)", "Limpar faixa", "Limpar itens concluídos", "Controla a interpolação do quadro-chave selecionado até o próximo", "As alterações se aplicam a todas as camadas selecionadas, visíveis e desbloqueadas. Use Normal para remover um efeito de mesclagem.", "Cor(es)", "Comandos"],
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
  , "Tutup", "Terapkan", "Pratinjau", "Atur ulang", "Hapus", "Salin", "Tempel", "Singkirkan", "Ganti nama", "Pilih semua", "Perbesar", "Perkecil", "Impor media", "Pengaturan", "Hapus berantai", "Pangkas berantai", "Editor notasi piano", "Daftar putar", "Pencampur audio", "Aset audio", "Histogram RGB", "Gelombang luma", "Vektorskop", "Simpan", "Simpan sebagai", "Baru", "Buka proyek…", "Pilih", "Bagi", "Potong", "Sesuaikan", "Grupkan", "Lepas grup", "Gandakan", "Bersihkan", "Kiri", "Kanan", "Atas", "Bawah", "Tengah", "Lebar", "Tinggi", "Opasitas", "Rotasi", "Durasi", "Bingkai", "Jenis huruf", "Ukuran font", "Efek", "Trek", "Jalur gerakan", "Properti objek", "Objek", "Nama", "Format berkas", "Skala", "Ukuran", "Tampilan visual", "Gambar", "Suara", "Instrumen", "Otomatisasi", "Bisukan pilihan", "Aktifkan suara pilihan", "Metronom", "Kecepatan irama", "Irama swing", "Rekam WAV", "Ekspor MIDI", "Fade masuk", "Fade keluar", "Gain klip", "Efek klip", "Siap", "Pustaka media", "Jenis media", "Antrean render", "Riwayat", "Nama · A sampai Z", "Impor pustaka", "Ekspor pustaka", "Simpan Proyek", "Muat Proyek", "Proyek", "Volume pratinjau", "Posisi pemutaran", "Kuantisasi", "Tambah keyframe", "Hapus keyframe", "Hapus not", "Hapus not-not", "Salin not", "Tempel not", "Gandakan not", "Pelunakan efek", "Durasi klip (detik)", "Posisi timeline (detik)", "Jenis transisi", "Durasi transisi (detik)", "Titik masuk sumber (detik)", "Segarkan", "Coba lagi", "Tautkan ulang", "Hapus klip", "Hapus yang dipilih", "Pulihkan", "Pulihkan cadangan", "Unduh MP4", "Unduh WAV", "Ekspor MP4", "Impor media Anda", "Proyek animasi baru", "Buka proyek lokal yang tersimpan", "Simpan proyek saat ini secara lokal", "Cari pustaka media", "Cari perintah dan ruang kerja...", "Cari file, format, dan jenis…", "Cari nama, jenis, atau format…", "Kanvas Anda kosong.", "Hapus pilihan", "Seret untuk mengubah arah gradien", "Jenis isian", "Ke awal", "Opasitas layer", "Penanda", "Segarkan pustaka", "Segarkan pustaka media", "Hapus yang sekarang", "Simpan preset", "Preset tersimpan", "Langkah aktif", "Tambahkan penanda pada playhead", "Tambahkan judul teks yang dapat diedit pada playhead", "Tambahkan persegi panjang, elips, atau objek teks untuk memulai", "Tambahkan objek untuk membuat track animasi dan keyframe pertamanya", "Tambahkan track audio", "Tambahkan keyframe ke objek yang dipilih", "Tambahkan ke antrean render", "Tambahkan ke timeline", "Tambahkan track visual", "Pintasan alternatif untuk mengulangi", "BIRAMA", "BIRAMA", "SERANGAN SUARA", "PELEPASAN SUARA", "IRISAN", "LANGKAH", "KEKUATAN NADA", "TINGKAT SUARA", "Volume animasi", "Semua track", "+ Tambah birama", "+ Tambah titik warna", "− Hapus birama", "◆ Tambah / perbarui pada playhead", "◆ Tambah / perbarui keyframe efek", "Urungkan (Ctrl+Z)", "Ulangi (Ctrl+Y)", "Seret untuk mengubah radius gradien radial", "Seret untuk memindahkan pusat gradien radial", "Rotasi (derajat)", "Aset", "Penjelajah aset", "Latar belakang", "Warna latar belakang", "Tema warna", "Preset kuas", "Diameter kuas", "Mode campuran", "File tidak tersedia", "Tidak ada media yang cocok dengan pencarian ini.", "Memuat aset…", "Hapus pilihan", "Latar belakang animasi", "Durasi animasi dalam detik", "Format ekspor animasi", "Kecepatan bingkai animasi", "Playhead animasi", "Linimasa animasi", "Tambahkan elips", "Tambahkan persegi panjang", "Tambahkan teks", "Hapus seluruh kanvas", "Pilih alat gambar untuk mulai.", "Koreksi warna", "Lebar kuas / goresan", "Nama preset kuas", "Preset ukuran kanvas", "Pusat X", "Pusat Y", "Titik warna", "Ubah warna penanda yang dipilih", "Pilih preset…", "Klik untuk memilih. Klik dua kali untuk mengganti nama.", "Klik untuk memilih grup. Klik dua kali untuk mengganti nama.", "Kontras (0 hingga 200%)", "Kotak latar belakang", "Klik sel kosong untuk menambahkan not. Pilih not untuk mengubah durasi dan velocity-nya.", "Klik lajur untuk menambahkan titik. Seret titik untuk membentuk otomatisasi. Klik kanan titik untuk menghapusnya. Nilai akan diinterpolasi di antara titik.", "Pengaturan audio disimpan terpisah dari proyek Anda.", "Pilih aset dan tambahkan ke bar yang dipilih untuk membuat klip pertama Anda.", "Pilih aset audio…", "Pilih trek mana yang terpengaruh oleh edit ripple", "Pemeriksa klip", "Rak kanal", "Klip audio", "Gudang cadangan", "Pilih folder", "Hapus klip", "Terapkan templat", "Aktifkan perekaman penulisan otomatisasi", "Hapus klip yang dipilih (dapat dibatalkan)", "Kosongkan lajur", "Hapus item yang selesai", "Mengontrol interpolasi dari keyframe yang dipilih ke keyframe berikutnya", "Perubahan berlaku untuk semua lapisan yang dipilih, terlihat, dan tidak terkunci. Gunakan Normal untuk menghapus efek campuran.", "Warna", "Perintah"],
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
  , "بند کریں", "لاگو کریں", "پیش نظارہ", "ری سیٹ", "حذف کریں", "نقل کریں", "چسپاں کریں", "ہٹائیں", "نام تبدیل کریں", "سب منتخب کریں", "زوم اِن", "زوم آؤٹ", "میڈیا درآمد کریں", "ترتیبات", "رِپل ڈیلیٹ", "رِپل ٹرم", "پیانو رول", "پلے لسٹ", "مکسر", "آڈیو اثاثے", "RGB ہسٹوگرام", "لوما ویوفارم", "ویکٹر اسکوپ", "محفوظ کریں", "اس طور محفوظ کریں", "نیا", "پروجیکٹ کھولیں…", "منتخب کریں", "تقسیم کریں", "کاٹیں", "فٹ کریں", "گروپ بنائیں", "گروپ ختم کریں", "نقل بنائیں", "صاف کریں", "بائیں", "دائیں", "اوپر", "نیچے", "درمیان", "چوڑائی", "اونچائی", "دھندلاپن", "گردش", "دورانیہ", "فریم", "فونٹ", "فونٹ کا سائز", "اثرات", "ٹریک", "حرکت کا راستہ", "آبجیکٹ کی خصوصیات", "آبجیکٹس", "نام", "فارمیٹ", "پیمانہ", "سائز", "بصری", "تصویر", "آڈیو", "آلہ موسیقی", "آٹومیشن", "منتخب کو خاموش کریں", "منتخب کی خاموشی ختم کریں", "میٹرونوم", "رفتار", "سوئنگ", "WAV ریکارڈ کریں", "MIDI برآمد کریں", "آہستہ شروع", "آہستہ ختم", "کلپ گین", "کلپ کے اثرات", "تیار", "میڈیا لائبریری", "میڈیا کی قسم", "رینڈر قطار", "تاریخ", "نام · A سے Z", "لائبریری درآمد کریں", "لائبریری برآمد کریں", "پروجیکٹ محفوظ کریں", "پروجیکٹ لوڈ کریں", "پروجیکٹ", "پیش نظارہ والیوم", "پلے بیک کی پوزیشن", "کوانٹائز", "کی فریم شامل کریں", "کی فریم حذف کریں", "نوٹ حذف کریں", "نوٹس حذف کریں", "نوٹس نقل کریں", "نوٹس چسپاں کریں", "نوٹس کی نقل بنائیں", "اثر کی نرمی", "کلپ کا دورانیہ (سیکنڈ)", "ٹائم لائن کی پوزیشن (سیکنڈ)", "ٹرانزیشن کی قسم", "ٹرانزیشن کا دورانیہ (سیکنڈ)", "ماخذ کا ابتدائی نقطہ (سیکنڈ)", "تازہ کریں", "دوبارہ کوشش کریں", "دوبارہ منسلک کریں", "کلپ ہٹائیں", "منتخب کردہ ہٹائیں", "بحال کریں", "بیک اپ بحال کریں", "MP4 ڈاؤن لوڈ کریں", "WAV ڈاؤن لوڈ کریں", "MP4 برآمد کریں", "اپنا میڈیا درآمد کریں", "نیا اینیمیشن پروجیکٹ", "محفوظ شدہ مقامی پروجیکٹ کھولیں", "موجودہ پروجیکٹ مقامی طور پر محفوظ کریں", "میڈیا لائبریری تلاش کریں", "کمانڈز اور ورک اسپیس تلاش کریں...", "فائلیں، فارمیٹس اور اقسام تلاش کریں…", "نام، قسم یا فارمیٹ تلاش کریں…", "آپ کا کینوس خالی ہے۔", "انتخاب حذف کریں", "گریڈینٹ کی سمت بدلنے کے لیے کھینچیں", "فل کی قسم", "شروع پر جائیں", "لیئر کی دھندلاپن", "مارکر", "لائبریری تازہ کریں", "میڈیا لائبریری تازہ کریں", "موجودہ کو ہٹائیں", "پری سیٹ محفوظ کریں", "محفوظ شدہ پری سیٹس", "فعال مرحلہ", "پلے ہیڈ پر مارکر شامل کریں", "پلے ہیڈ پر قابلِ ترمیم متنی عنوان شامل کریں", "شروع کرنے کے لیے مستطیل، بیضوی شکل یا متنی آبجیکٹ شامل کریں", "پہلا اینیمیشن ٹریک اور کی فریم بنانے کے لیے آبجیکٹ شامل کریں", "آڈیو ٹریک شامل کریں", "منتخب آبجیکٹ میں کی فریم شامل کریں", "رینڈر قطار میں شامل کریں", "ٹائم لائن میں شامل کریں", "بصری ٹریک شامل کریں", "دوبارہ کرنے کا متبادل شارٹ کٹ", "موازین", "میزان", "اٹیک", "ریلیز", "سلائسز", "مرحلہ", "رفتار", "حجم", "متحرک حجم", "تمام ٹریکس", "+ میزان شامل کریں", "+ رنگ کا اسٹاپ شامل کریں", "− میزان ہٹائیں", "◆ پلے ہیڈ پر شامل / اپ ڈیٹ کریں", "◆ پلے ہیڈ پر ایفیکٹ کی فریم شامل / اپ ڈیٹ کریں", "واپس کریں (Ctrl+Z)", "دوبارہ کریں (Ctrl+Y)", "ریڈیل گریڈینٹ کا رداس بدلنے کے لیے کھینچیں", "ریڈیل گریڈینٹ کا مرکز منتقل کرنے کے لیے کھینچیں", "گردش (درجے)", "وسائل", "وسائل کا براؤزر", "پس منظر", "پس منظر کا رنگ", "رنگوں کی تھیم", "برش کے پری سیٹس", "برش کا قطر", "بلینڈ موڈ", "فائل دستیاب نہیں", "اس تلاش سے کوئی میڈیا مطابقت نہیں رکھتا۔", "وسائل لوڈ ہو رہے ہیں…", "انتخاب صاف کریں", "اینیمیشن کا پس منظر", "اینیمیشن کا دورانیہ (سیکنڈ)", "اینیمیشن برآمد کرنے کی قسم", "اینیمیشن فریم ریٹ", "اینیمیشن پلے ہیڈ", "اینیمیشن ٹائم لائن", "بیضوی شکل شامل کریں", "مستطیل شامل کریں", "متن شامل کریں", "پورا کینوس صاف کریں", "شروع کرنے کے لیے ڈرائنگ کا کوئی ٹول منتخب کریں۔", "رنگ کی درستی", "برش / اسٹروک کی چوڑائی", "برش پری سیٹ کا نام", "کینوس کے سائز کا پری سیٹ", "مرکز X", "مرکز Y", "رنگ کے نقاط", "منتخب کردہ مارکر کا رنگ تبدیل کریں", "کوئی پری سیٹ منتخب کریں…", "منتخب کرنے کے لیے کلک کریں۔ نام بدلنے کے لیے دو بار کلک کریں۔", "گروپ منتخب کرنے کے لیے کلک کریں۔ نام بدلنے کے لیے دو بار کلک کریں۔", "کنٹراسٹ (0 سے 200%)", "پس منظر کا خانہ", "نوٹ شامل کرنے کے لیے خالی خانے پر کلک کریں۔ اس کی لمبائی اور رفتار میں ترمیم کے لیے نوٹ منتخب کریں۔", "پوائنٹ شامل کرنے کے لیے لین پر کلک کریں۔ آٹومیشن کی شکل بنانے کے لیے پوائنٹس کو گھسیٹیں۔ پوائنٹ ہٹانے کے لیے اس پر رائٹ کلک کریں۔ قدریں پوائنٹس کے درمیان خودکار طور پر تبدیل ہوتی ہیں۔", "آڈیو کی ترتیبات آپ کے پروجیکٹ سے الگ محفوظ ہوتی ہیں۔", "اپنا پہلا کلپ بنانے کے لیے کوئی اثاثہ منتخب کریں اور اسے منتخب بار میں شامل کریں۔", "آڈیو اثاثہ منتخب کریں…", "منتخب کریں کہ رِپل ایڈیٹس کن ٹریکس کو متاثر کریں", "کلپ کا معائنہ کار", "چینل ریک", "آڈیو کلپس", "بیک اپ محفوظ گاہ", "فولڈر منتخب کریں", "کلپ صاف کریں", "سانچہ لاگو کریں", "آٹومیشن رائٹ ریکارڈنگ فعال کریں", "منتخب کلپ صاف کریں (واپس کیا جا سکتا ہے)", "لین صاف کریں", "مکمل شدہ آئٹمز صاف کریں", "منتخب کی فریم سے اگلی کی فریم تک انٹرپولیشن کو کنٹرول کرتا ہے", "تبدیلیاں تمام منتخب، نظر آنے والی اور غیر مقفل تہوں پر لاگو ہوں گی۔ بلینڈ اثر ہٹانے کے لیے Normal استعمال کریں۔", "رنگ", "کمانڈز"],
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
  , "Закрыть", "Применить", "Предпросмотр", "Сбросить", "Удалить", "Копировать", "Вставить", "Убрать", "Переименовать", "Выбрать всё", "Приблизить", "Отдалить", "Импортировать медиа", "Настройки", "Удаление со сдвигом", "Обрезка со сдвигом", "Пиано-ролл", "Плейлист", "Микшер", "Аудиоресурсы", "RGB-гистограмма", "Волновая форма яркости", "Вектороскоп", "Сохранить", "Сохранить как", "Новый", "Открыть проект…", "Выбрать", "Разделить", "Вырезать", "Вписать", "Сгруппировать", "Разгруппировать", "Дублировать", "Очистить", "Слева", "Справа", "Сверху", "Снизу", "По центру", "Ширина", "Высота", "Непрозрачность", "Поворот", "Длительность", "Кадр", "Шрифт", "Размер шрифта", "Эффекты", "Дорожка", "Траектория движения", "Свойства объекта", "Объекты", "Имя", "Формат", "Масштаб", "Размер", "Визуальный", "Изображение", "Аудио", "Инструмент", "Автоматизация", "Выключить звук выбранного", "Включить звук выбранного", "Метроном", "Темп", "Свинг", "Записать WAV", "Экспортировать MIDI", "Плавное появление", "Плавное затухание", "Усиление клипа", "Эффекты клипа", "Готово", "Медиатека", "Тип медиа", "Очередь рендеринга", "История", "Имя · от A до Z", "Импортировать библиотеку", "Экспортировать библиотеку", "Сохранить проект", "Загрузить проект", "Проект", "Громкость предпросмотра", "Позиция воспроизведения", "Квантизация", "Добавить ключевой кадр", "Удалить ключевой кадр", "Удалить ноту", "Удалить ноты", "Копировать ноты", "Вставить ноты", "Дублировать ноты", "Сглаживание эффекта", "Длительность клипа (секунды)", "Позиция на таймлайне (секунды)", "Тип перехода", "Длительность перехода (секунды)", "Начальная точка источника (секунды)", "Обновить", "Повторить попытку", "Связать заново", "Удалить клип", "Удалить выбранное", "Восстановить", "Восстановить резервную копию", "Скачать MP4", "Скачать WAV", "Экспортировать MP4", "Импортировать медиа", "Новый проект анимации", "Открыть сохранённый локальный проект", "Сохранить текущий проект локально", "Поиск в медиатеке", "Поиск команд и рабочих пространств...", "Поиск файлов, форматов и типов…", "Поиск по имени, типу или формату…", "Ваш холст пуст.", "Удалить выделение", "Перетащите, чтобы изменить направление градиента", "Тип заливки", "В начало", "Непрозрачность слоя", "Маркер", "Обновить библиотеку", "Обновить медиатеку", "Удалить текущий элемент", "Сохранить пресет", "Сохранённые пресеты", "Активный шаг", "Добавить маркер в позицию воспроизведения", "Добавить редактируемый текстовый заголовок в позицию воспроизведения", "Добавьте прямоугольник, эллипс или текстовый объект, чтобы начать", "Добавьте объект, чтобы создать первую дорожку анимации и ключевые кадры", "Добавить аудиодорожку", "Добавить ключевой кадр выбранному объекту", "Добавить в очередь рендеринга", "Добавить на таймлайн", "Добавить визуальную дорожку", "Альтернативное сочетание клавиш для повтора", "ТАКТЫ", "ТАКТ", "АТАКА", "ЗАТУХАНИЕ", "СРЕЗЫ", "ШАГ", "ВЕЛОСИТИ", "ГРОМКОСТЬ", "Анимируемая громкость", "Все дорожки", "+ Добавить такт", "+ Добавить цветовую точку", "− Удалить такт", "◆ Добавить / обновить в позиции воспроизведения", "◆ Добавить / обновить ключевой кадр эффекта", "Отменить (Ctrl+Z)", "Повторить (Ctrl+Y)", "Перетащите, чтобы изменить радиус радиального градиента", "Перетащите, чтобы переместить центр радиального градиента", "Поворот (градусы)", "Ресурсы", "Браузер ресурсов", "Фон", "Цвет фона", "Цветовая тема", "Наборы кистей", "Диаметр кисти", "Режим наложения", "Файл недоступен", "По этому запросу ничего не найдено.", "Загрузка ресурсов…", "Снять выделение", "Фон анимации", "Длительность анимации в секундах", "Формат экспорта анимации", "Частота кадров анимации", "Индикатор воспроизведения анимации", "Таймлайн анимации", "Добавить эллипс", "Добавить прямоугольник", "Добавить текст", "Очистить весь холст", "Выберите инструмент рисования, чтобы начать.", "Цветокоррекция", "Ширина кисти / штриха", "Название набора кисти", "Шаблон размера холста", "Центр X", "Центр Y", "Цветовые маркеры", "Изменить цвет выбранного маркера", "Выберите шаблон…", "Нажмите, чтобы выбрать. Дважды нажмите, чтобы переименовать.", "Нажмите, чтобы выбрать группу. Дважды нажмите, чтобы переименовать.", "Контрастность (от 0 до 200%)", "Фоновый блок", "Щёлкните пустую ячейку, чтобы добавить ноту. Выберите ноту, чтобы изменить её длительность и velocity.", "Щёлкните по дорожке, чтобы добавить точку. Перетаскивайте точки, чтобы настроить автоматизацию. Щёлкните точку правой кнопкой мыши, чтобы удалить её. Значения интерполируются между точками.", "Настройки аудио сохраняются отдельно от проекта.", "Выберите ресурс и добавьте его в выбранный такт, чтобы создать первый клип.", "Выбрать аудиоресурс…", "Выберите дорожки, на которые повлияют каскадные правки", "Инспектор клипа", "Рэк каналов", "Аудиоклипы", "Хранилище резервных копий", "Выбрать папку", "Очистить клип", "Применить шаблон", "Включить запись автоматизации", "Очистить выбранный клип (можно отменить)", "Очистить дорожку", "Очистить завершённые элементы", "Управляет интерполяцией от выбранного ключевого кадра к следующему", "Изменения применяются ко всем выбранным, видимым и разблокированным слоям. Выберите «Обычный», чтобы убрать эффект смешивания.", "Цвет(а)", "Команды"],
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
  , "Schließen", "Anwenden", "Vorschau", "Zurücksetzen", "Löschen", "Kopieren", "Einfügen", "Entfernen", "Umbenennen", "Alles auswählen", "Vergrößern", "Verkleinern", "Medien importieren", "Einstellungen", "Ripple-Löschen", "Ripple-Trimmen", "Piano-Roll", "Wiedergabeliste", "Mixer", "Audioressourcen", "RGB-Histogramm", "Luma-Wellenform", "Vektorskop", "Speichern", "Speichern unter", "Neu", "Projekt öffnen…", "Auswählen", "Teilen", "Ausschneiden", "Einpassen", "Gruppieren", "Gruppierung aufheben", "Duplizieren", "Leeren", "Links", "Rechts", "Oben", "Unten", "Zentrieren", "Breite", "Höhe", "Deckkraft", "Drehung", "Dauer", "Bild", "Schriftart", "Schriftgröße", "Effekte", "Spur", "Bewegungspfad", "Objekteigenschaften", "Objekte", "Name", "Format", "Skalierung", "Größe", "Visuell", "Bild", "Audio", "Instrument", "Automatisierung", "Auswahl stummschalten", "Stummschaltung der Auswahl aufheben", "Metronom", "Tempo", "Swing", "WAV aufnehmen", "MIDI exportieren", "Einblenden", "Ausblenden", "Clip-Verstärkung", "Clip-Effekte", "Bereit", "Medienbibliothek", "Medientyp", "Render-Warteschlange", "Verlauf", "Name · A bis Z", "Bibliothek importieren", "Bibliothek exportieren", "Projekt speichern", "Projekt laden", "Projekt", "Vorschau-Lautstärke", "Wiedergabeposition", "Quantisieren", "Keyframe hinzufügen", "Keyframe löschen", "Note löschen", "Noten löschen", "Noten kopieren", "Noten einfügen", "Noten duplizieren", "Effekt-Interpolation", "Clipdauer (Sekunden)", "Timeline-Position (Sekunden)", "Übergangstyp", "Übergangsdauer (Sekunden)", "Quell-Eingangspunkt (Sekunden)", "Aktualisieren", "Erneut versuchen", "Erneut verknüpfen", "Clip entfernen", "Auswahl entfernen", "Wiederherstellen", "Backup wiederherstellen", "MP4 herunterladen", "WAV herunterladen", "MP4 exportieren", "Medien importieren", "Neues Animationsprojekt", "Gespeichertes lokales Projekt öffnen", "Aktuelles Projekt lokal speichern", "Medienbibliothek durchsuchen", "Befehle und Arbeitsbereiche durchsuchen...", "Dateien, Formate und Typen durchsuchen…", "Nach Name, Typ oder Format suchen…", "Deine Arbeitsfläche ist leer.", "Auswahl löschen", "Ziehen, um die Verlaufsrichtung zu ändern", "Fülltyp", "Zum Anfang", "Ebenendeckkraft", "Markierung", "Bibliothek aktualisieren", "Medienbibliothek aktualisieren", "Aktuelles entfernen", "Voreinstellung speichern", "Gespeicherte Voreinstellungen", "Aktiver Schritt", "Marker an der Abspielposition hinzufügen", "Bearbeitbaren Texttitel an der Abspielposition hinzufügen", "Füge zum Starten ein Rechteck, eine Ellipse oder ein Textobjekt hinzu", "Füge ein Objekt hinzu, um die erste Animationsspur und Keyframes zu erstellen", "Audiospur hinzufügen", "Keyframe für ausgewähltes Objekt hinzufügen", "Zur Render-Warteschlange hinzufügen", "Zur Timeline hinzufügen", "Visuelle Spur hinzufügen", "Alternative Tastenkombination für Wiederholen", "TAKTE", "TAKT", "ATTACKE", "FREIGABE", "SEGMENTE", "SCHRITT", "Anschlagstärke", "LAUTSTÄRKE", "Animierte Lautstärke", "Alle Spuren", "+ Takt hinzufügen", "+ Farbstopp hinzufügen", "− Takt entfernen", "◆ An der Abspielposition hinzufügen / aktualisieren", "◆ Effekt-Keyframe hinzufügen / aktualisieren", "Rückgängig (Ctrl+Z)", "Wiederholen (Ctrl+Y)", "Ziehen, um den Radius des radialen Farbverlaufs zu ändern", "Ziehen, um den Mittelpunkt des radialen Farbverlaufs zu verschieben", "Drehung (Grad)", "Ressourcen", "Ressourcenbrowser", "Hintergrund", "Hintergrundfarbe", "Farbthema", "Pinselvorgaben", "Pinseldurchmesser", "Mischmodus", "Datei nicht verfügbar", "Keine Medien für diese Suche gefunden.", "Ressourcen werden geladen…", "Auswahl aufheben", "Animationshintergrund", "Animationsdauer in Sekunden", "Animationsexportformat", "Bildrate der Animation", "Animations-Abspielkopf", "Animations-Zeitleiste", "Ellipse hinzufügen", "Rechteck hinzufügen", "Text hinzufügen", "Gesamte Zeichenfläche leeren", "Wähle ein Zeichenwerkzeug, um zu beginnen.", "Farbkorrektur", "Pinsel- / Strichbreite", "Name der Pinselvorgabe", "Vorgabe für die Zeichenflächengröße", "Mitte X", "Mitte Y", "Farbstopps", "Farbe der ausgewählten Markierung ändern", "Vorgabe auswählen…", "Zum Auswählen klicken. Zum Umbenennen doppelklicken.", "Zum Auswählen der Gruppe klicken. Zum Umbenennen doppelklicken.", "Kontrast (0 bis 200 %)", "Hintergrundfeld", "Klicke auf eine leere Zelle, um eine Note hinzuzufügen. Wähle eine Note aus, um ihre Länge und Anschlagstärke zu bearbeiten.", "Klicke auf die Spur, um einen Punkt hinzuzufügen. Ziehe Punkte, um die Automation zu formen. Klicke mit der rechten Maustaste auf einen Punkt, um ihn zu entfernen. Die Werte werden zwischen den Punkten interpoliert.", "Audioeinstellungen werden getrennt von deinem Projekt gespeichert.", "Wähle ein Asset aus und füge es zum ausgewählten Takt hinzu, um deinen ersten Clip zu erstellen.", "Audio-Asset auswählen…", "Wähle aus, welche Spuren von Ripple-Bearbeitungen betroffen sind", "Clip-Inspektor", "Kanal-Rack", "Audioclips", "Backup-Archiv", "Ordner auswählen", "Clip leeren", "Vorlage anwenden", "Automations-Schreibaufzeichnung aktivieren", "Ausgewählten Clip leeren (rückgängig möglich)", "Spur leeren", "Abgeschlossene Elemente entfernen", "Steuert die Interpolation vom ausgewählten zum nächsten Keyframe", "Änderungen gelten für alle ausgewählten, sichtbaren und nicht gesperrten Ebenen. Wähle Normal, um einen Mischeffekt zu entfernen.", "Farbe(n)", "Befehle"],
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
  , "閉じる", "適用", "プレビュー", "リセット", "削除", "コピー", "貼り付け", "取り除く", "名前を変更", "すべて選択", "拡大", "縮小", "メディアを読み込む", "設定", "リップル削除", "リップルトリム", "ピアノロール", "プレイリスト", "ミキサー", "オーディオ素材", "RGBヒストグラム", "ルマ波形", "ベクトルスコープ", "保存", "名前を付けて保存", "新規", "プロジェクトを開く…", "選択", "分割", "切り取り", "フィット", "グループ化", "グループ解除", "複製", "クリア", "左", "右", "上", "下", "中央", "幅", "高さ", "不透明度", "回転", "時間", "フレーム", "フォント", "フォントサイズ", "エフェクト", "トラック", "モーションパス", "オブジェクトのプロパティ", "オブジェクト", "名前", "形式", "倍率", "サイズ", "ビジュアル", "画像", "オーディオ", "楽器", "オートメーション", "選択項目をミュート", "選択項目のミュートを解除", "メトロノーム", "テンポ", "スウィング", "WAV録音", "MIDIを書き出す", "フェードイン", "フェードアウト", "クリップゲイン", "クリップエフェクト", "準備完了", "メディアライブラリ", "メディアの種類", "レンダーキュー", "履歴", "名前 · AからZ", "ライブラリを読み込む", "ライブラリを書き出す", "プロジェクトを保存", "プロジェクトを読み込む", "プロジェクト", "プレビュー音量", "再生位置", "クオンタイズ", "キーフレームを追加", "キーフレームを削除", "ノートを削除", "ノートを削除", "ノートをコピー", "ノートを貼り付け", "ノートを複製", "エフェクトのイージング", "クリップの長さ（秒）", "タイムライン位置（秒）", "トランジションの種類", "トランジションの長さ（秒）", "ソースの開始位置（秒）", "更新", "再試行", "再リンク", "クリップを削除", "選択項目を削除", "復元", "バックアップを復元", "MP4をダウンロード", "WAVをダウンロード", "MP4を書き出す", "メディアを読み込む", "新しいアニメーションプロジェクト", "保存済みのローカルプロジェクトを開く", "現在のプロジェクトをローカルに保存", "メディアライブラリを検索", "コマンドとワークスペースを検索...", "ファイル、形式、種類を検索…", "名前、種類、形式で検索…", "キャンバスは空です。", "選択項目を削除", "ドラッグしてグラデーションの方向を変更", "塗りの種類", "先頭へ移動", "レイヤーの不透明度", "マーカー", "ライブラリを更新", "メディアライブラリを更新", "現在の項目を削除", "プリセットを保存", "保存済みプリセット", "アクティブなステップ", "再生ヘッドにマーカーを追加", "再生ヘッドに編集可能なテキストタイトルを追加", "開始するには長方形、楕円、またはテキストオブジェクトを追加してください", "オブジェクトを追加して最初のアニメーショントラックとキーフレームを作成", "オーディオトラックを追加", "選択したオブジェクトにキーフレームを追加", "レンダーキューに追加", "タイムラインに追加", "ビジュアルトラックを追加", "やり直しの代替ショートカット", "小節数", "小節", "アタック", "リリース", "スライス", "ステップ", "ベロシティ", "音量", "音量アニメーション", "すべてのトラック", "+ 小節を追加", "+ カラーストップを追加", "− 小節を削除", "◆ 再生ヘッド位置に追加 / 更新", "◆ 再生ヘッド位置のエフェクトキーフレームを追加 / 更新", "元に戻す (Ctrl+Z)", "やり直す (Ctrl+Y)", "ドラッグして放射状グラデーションの半径を変更", "ドラッグして放射状グラデーションの中心を移動", "回転（度）", "アセット", "アセットブラウザー", "背景", "背景色", "カラーテーマ", "ブラシプリセット", "ブラシの直径", "合成モード", "ファイルを利用できません", "この検索に一致するメディアはありません。", "アセットを読み込み中…", "選択をクリア", "アニメーションの背景", "アニメーションの長さ（秒）", "アニメーションの書き出し形式", "アニメーションのフレームレート", "アニメーションの再生ヘッド", "アニメーションのタイムライン", "楕円を追加", "長方形を追加", "テキストを追加", "キャンバス全体をクリア", "描画ツールを選択して開始してください。", "色補正", "ブラシ / 線の幅", "ブラシプリセット名", "キャンバスサイズのプリセット", "中心 X", "中心 Y", "カラーストップ", "選択したマーカーの色を変更", "プリセットを選択…", "クリックして選択。ダブルクリックして名前を変更。", "クリックしてグループを選択。ダブルクリックして名前を変更。", "コントラスト（0～200%）", "背景ボックス", "空のセルをクリックしてノートを追加します。ノートを選択すると長さとベロシティを編集できます。", "レーンをクリックしてポイントを追加します。ポイントをドラッグしてオートメーションを調整します。ポイントを右クリックすると削除できます。ポイント間の値は補間されます。", "オーディオ設定はプロジェクトとは別に保存されます。", "アセットを選択して選択中の小節に追加すると、最初のクリップを作成できます。", "オーディオアセットを選択…", "リップル編集の対象にするトラックを選択", "クリップインスペクター", "チャンネルラック", "オーディオクリップ", "バックアップ保管庫", "フォルダーを選択", "クリップをクリア", "テンプレートを適用", "オートメーション書き込み録音を有効化", "選択したクリップをクリア（元に戻せます）", "レーンをクリア", "完了した項目をクリア", "選択したキーフレームから次のキーフレームへの補間を制御します", "変更は選択済みで表示され、ロックされていないすべてのレイヤーに適用されます。「通常」を選ぶとブレンド効果を解除できます。", "色", "コマンド"],
  "pcm": [
    "Wetin you fit change",
    "Language wey you dey use",
    "Choose the language wey you wan use",
    "Comot the last change",
    "Do the last change again",
    "Bring the file come out",
    "Tools wey dey available",
    "Drawing layers",
    "Settings for this item",
    "Grid lines",
    "Snap to grid",
    "Inside colour",
    "Outline / Brush",
    "Rectangle shape",
    "Oval shape",
    "Write text",
    "Brush for freehand drawing",
    "Rubber"
  , "Close am", "Use am", "See how e go look", "Set am back", "Delete am", "Copy am", "Paste am", "Comot am", "Change the name", "Select everything", "Make the view bigger", "Make the view smaller", "Bring media enter", "Settings wey you fit change", "Delete clip and shift the rest", "Trim clip and shift the rest", "Piano note editor", "List of clips", "Audio mixer panel", "Sound files", "RGB colour graph", "Luma brightness graph", "Colour vectorscope display", "Save am", "Save as", "Start new one", "Open project wey you don save…", "Choose am", "Cut am into two", "Cut am", "Make am fit for view", "Join them as one group", "Separate the group", "Make another copy", "Clear am", "Side wey dey left", "Side wey dey right", "Upper side", "Lower side", "Middle", "How wide e be", "How tall e be", "How see-through e be", "Turn angle", "How long e go last", "Picture frame", "Writing style", "Size of the writing", "Changes wey affect picture or sound", "Sound or video track", "Path wey object go follow", "Settings for the object", "Things for the canvas", "Name for am", "File format", "Size level", "How big e be", "Picture and drawing", "Picture", "Sound", "Music instrument", "Automatic control", "Silence the one wey you select", "Make the one you select sound again", "Beat timer", "Speed of the beat", "Swing rhythm feel", "Record sound as WAV", "Bring MIDI file come out", "Make sound enter small-small", "Make sound reduce small-small", "Sound level for this clip", "Effects for this clip", "E don ready", "Collection of media files", "Kind of media", "List of work wey dey render", "Wetin don happen before", "Arrange by name, A reach Z", "Bring library enter", "Bring library come out", "Save this project", "Open saved project", "Project work", "Sound level for preview", "Where playback reach", "Align notes to the beat", "Put keyframe here", "Comot keyframe", "Comot music note", "Comot all the music notes", "Copy the music notes", "Put the copied music notes here", "Make copies of the notes", "How effect dey change smooth", "How long this clip go last (seconds)", "Where e dey for timeline (seconds)", "Kind of transition", "How long transition go last (seconds)", "Starting point for source (seconds)", "Load am again", "Try again", "Link am again", "Comot this clip", "Remove wetin dem select", "Bring am back", "Restore backup", "Download MP4 file", "Download WAV file", "Bring MP4 file come out", "Bring your media enter", "Start new animation project", "Open saved local project", "Save this project for this device", "Find media files", "Find commands and workspaces...", "Find files, formats and types…", "Search by name, type or format…", "Your canvas never get anything.", "Delete wetin dem select", "Drag am to change gradient direction", "Kind of fill", "Go to the beginning", "How see-through this layer be", "Timeline marker", "Load library again", "Load media library again", "Comot this one", "Save this preset", "Presets wey don save", "Step wey dey active", "Add marker for playhead", "Add text title wey person fit edit for playhead", "Add rectangle, ellipse or text object to start", "Add object make e get first animation track and keyframes", "Add sound track", "Add keyframe for the object wey dem select", "Add am to render queue", "Add am to timeline", "Add picture track", "Another shortcut to redo", "HOW MANY MUSIC BARS", "ONE MUSIC BAR", "HOW SOUND START", "HOW SOUND END", "SOUND PIECES", "SEQUENCER STEP", "NOTE POWER", "SOUND LEVEL", "Sound level wey dey change", "All track dem", "+ Add one music bar", "+ Add colour point", "− Comot one music bar", "◆ Add am / update am for playhead", "◆ Put or update effect keyframe for playhead", "Comot last action (Ctrl+Z)", "Do last action again (Ctrl+Y)", "Drag am to change radial gradient radius", "Drag am to move radial gradient center", "Turn angle (degrees)", "Wetin you fit add", "Window wey you fit find files", "Wetin dey back", "Colour for wetin dey back", "Colour style", "Brush settings wey don save", "Brush width", "How colours dey mix", "You no fit use this file", "No media file match wetin you search", "E dey load your files…", "Comot the things wey you select", "Back wey animation dey", "How long animation go last for seconds", "Format wey animation go use come out", "How many frames animation get each second", "Position wey animation dey play", "Timeline for animation", "Add oval shape", "Add rectangle", "Add text", "Comot everything for the canvas", "Choose drawing tool make you start.", "Correct the colours", "Brush / line width", "Name wey you give brush setting", "Canvas size wey don set", "Middle X", "Middle Y", "Colour points", "Change colour of the marker wey you select", "Choose one preset…", "Click am to select. Double-click am to change the name.", "Click the group to select am. Double-click to change the name.", "Contrast (0 reach 200%)", "Box for background", "Click empty box make you add note. Select note to change how long e go last and how strong e sound.", "Click the lane to add point. Drag points to set the automation. Right-click point to comot am. Values dey change smoothly between points.", "Audio settings dey save separate from your project.", "Choose one asset add am to the bar wey you select, make your first clip.", "Choose audio asset…", "Choose the tracks wey ripple edit go affect", "Place wey you fit check clip details", "Rack for channels", "Audio clips", "Backup store", "Choose folder", "Clear the clip", "Use template", "Make automation write recording ready", "Clear the clip wey you select (you fit undo am)", "Clear the lane", "Comot the ones wey don finish", "E control how movement dey change from this keyframe go the next one", "Changes go affect all the layers wey you select, wey show and wey no lock. Use Normal to remove colour mix effect.", "Colour(s)", "Commands"],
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
  , "اقفل", "تطبيق", "معاينة", "إعادة ضبط", "امسح", "انسخ", "الصق", "شيل", "غيّر الاسم", "اختار الكل", "كبّر", "صغّر", "استورد الوسائط", "الإعدادات", "حذف متتابع", "قص متتابع", "بيانو رول", "قائمة التشغيل", "ميكسر", "ملفات الصوت", "هيستوجرام RGB", "شكل موجة اللوما", "فيكتورسكوب", "احفظ", "احفظ باسم", "جديد", "افتح مشروع…", "اختار", "قسم", "قص", "ملاءمة", "جمّع", "فك التجميع", "كرر", "امسح", "شمال", "يمين", "فوق", "تحت", "وسط", "العرض", "الارتفاع", "الشفافية", "الدوران", "المدة", "إطار", "الخط", "حجم الخط", "تأثيرات", "مسار", "مسار الحركة", "خصائص العنصر", "العناصر", "الاسم", "الصيغة", "المقياس", "الحجم", "مرئي", "صورة", "صوت", "آلة موسيقية", "أتمتة", "اكتم المحدد", "افتح صوت المحدد", "مترونوم", "السرعة", "سوينج", "سجل WAV", "صدّر MIDI", "ظهور تدريجي", "اختفاء تدريجي", "مستوى صوت المقطع", "تأثيرات المقطع", "جاهز", "مكتبة الميديا", "نوع الميديا", "طابور الرندر", "السجل", "الاسم · من A لـ Z", "استورد المكتبة", "صدّر المكتبة", "احفظ المشروع", "حمّل المشروع", "المشروع", "صوت المعاينة", "مكان التشغيل", "كوانتايز", "ضيف كي فريم", "امسح كي فريم", "امسح النوتة", "امسح النوتات", "انسخ النوتات", "الصق النوتات", "كرر النوتات", "تنعيم التأثير", "مدة المقطع (بالثواني)", "مكان التايملاين (بالثواني)", "نوع الانتقال", "مدة الانتقال (بالثواني)", "نقطة بداية المصدر (بالثواني)", "تحديث", "جرّب تاني", "اربط تاني", "شيل المقطع", "شيل المحدد", "استعادة", "استعادة النسخة الاحتياطية", "نزّل MP4", "نزّل WAV", "صدّر MP4", "استورد الميديا بتاعتك", "مشروع أنيميشن جديد", "افتح مشروع محلي محفوظ", "احفظ المشروع الحالي على الجهاز", "دوّر في مكتبة الميديا", "دوّر على الأوامر ومساحات الشغل...", "دوّر على الملفات والصيغ والأنواع…", "دوّر بالاسم أو النوع أو الصيغة…", "الكانفاس فاضي.", "امسح التحديد", "اسحب عشان تغيّر اتجاه التدرج", "نوع التعبئة", "روح للبداية", "شفافية الطبقة", "علامة", "حدّث المكتبة", "حدّث مكتبة الميديا", "شيل الحالي", "احفظ الإعداد المسبق", "الإعدادات المحفوظة", "الخطوة النشطة", "ضيف علامة عند مؤشر التشغيل", "ضيف عنوان نص قابل للتعديل عند مؤشر التشغيل", "ضيف مستطيل أو شكل بيضاوي أو نص عشان تبدأ", "ضيف عنصر عشان تعمل أول مسار أنيميشن وإطاراته المفتاحية", "ضيف مسار صوت", "ضيف إطار مفتاحي للعنصر المحدد", "ضيف لطابور الرندر", "ضيف للتايملاين", "ضيف مسار مرئي", "اختصار بديل للإعادة", "موازير", "مازورة", "هجوم", "إطلاق", "شرائح", "خطوة", "قوة النغمة", "الصوت", "صوت متحرك", "كل المسارات", "+ ضيف مازورة", "+ ضيف نقطة لون", "− شيل مازورة", "◆ ضيف / حدّث عند مؤشر التشغيل", "◆ ضيف / حدّث الإطار المفتاحي للتأثير", "تراجع (Ctrl+Z)", "إعادة (Ctrl+Y)", "اسحب لتغيير نصف قطر التدرج الدائري", "اسحب لتحريك مركز التدرج الدائري", "الدوران (درجات)", "الموارد", "متصفح الموارد", "الخلفية", "لون الخلفية", "شكل الألوان", "إعدادات الفرش", "قطر الفرشة", "وضع الدمج", "الملف مش متاح", "مفيش وسائط مطابقة للبحث ده.", "تحميل الموارد…", "امسح التحديد", "خلفية الأنيميشن", "مدة الأنيميشن بالثواني", "صيغة تصدير الأنيميشن", "معدل فريمات الأنيميشن", "مؤشر تشغيل الأنيميشن", "الخط الزمني للأنيميشن", "ضيف شكل بيضاوي", "ضيف مستطيل", "ضيف نص", "امسح مساحة الرسم كلها", "اختار أداة رسم عشان تبدأ.", "تصحيح الألوان", "عرض الفرشة / سُمك الخط", "اسم إعداد الفرشة", "إعداد مسبق لحجم مساحة الرسم", "المركز X", "المركز Y", "نقاط توقف اللون", "غيّر لون العلامة اللي متحددة", "اختار إعداد جاهز…", "دوس عشان تختار. دوس مرتين عشان تغيّر الاسم.", "دوس عشان تختار المجموعة. دوس مرتين عشان تغيّر الاسم.", "التباين (من 0 لـ 200%)", "مربع الخلفية", "دوس على خانة فاضية عشان تضيف نوتة. اختار النوتة عشان تعدّل طولها وقوة صوتها.", "دوس على المسار عشان تضيف نقطة. اسحب النقط عشان تشكّل الأوتوميشن. دوس كليك يمين على نقطة عشان تمسحها. القيم بتتدرّج بين النقط.", "إعدادات الصوت بتتحفظ بشكل منفصل عن المشروع.", "اختار أصل وضيفه للمازورة المحددة عشان تعمل أول مقطع ليك.", "اختار أصل صوتي…", "اختار المسارات اللي تعديلات الريبل هتأثر عليها", "فاحص المقاطع", "مجموعة القنوات", "مقاطع صوتية", "خزنة النسخ الاحتياطية", "اختار مجلد", "امسح المقطع", "تطبيق القالب", "تفعيل تسجيل كتابة الأوتوميشن", "امسح المقطع المحدد (ممكن تتراجع)", "امسح المسار", "امسح العناصر اللي خلصت", "بيتحكم في الاستيفاء من الإطار المفتاحي المحدد للي بعده", "التغييرات هتتطبق على كل الطبقات المحددة والظاهرة ومش المقفولة. استخدم «عادي» عشان تشيل تأثير الدمج.", "اللون (الألوان)", "الأوامر"],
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
  , "बंद करा", "लागू करा", "पूर्वावलोकन", "रीसेट", "हटवा", "कॉपी करा", "पेस्ट करा", "काढून टाका", "नाव बदला", "सर्व निवडा", "झूम वाढवा", "झूम कमी करा", "मीडिया आयात करा", "सेटिंग्ज", "रिपल डिलीट", "रिपल ट्रिम", "पियानो रोल", "प्लेलिस्ट", "मिक्सर", "ऑडिओ मालमत्ता", "RGB हिस्टोग्राम", "लुमा वेव्हफॉर्म", "व्हेक्टरस्कोप", "जतन करा", "म्हणून जतन करा", "नवीन", "प्रकल्प उघडा…", "निवडा", "विभाजित करा", "कापा", "बसवा", "गट करा", "गटमुक्त करा", "प्रतिकृती करा", "साफ करा", "डावे", "उजवे", "वर", "खाली", "मध्यभागी", "रुंदी", "उंची", "अपारदर्शकता", "फिरवणे", "कालावधी", "फ्रेम", "फॉन्ट", "फॉन्ट आकार", "प्रभाव", "ट्रॅक", "गतीचा मार्ग", "ऑब्जेक्ट गुणधर्म", "ऑब्जेक्ट्स", "नाव", "स्वरूप", "प्रमाण", "आकार", "दृश्य", "प्रतिमा", "ऑडिओ", "वाद्य", "स्वयंचलन", "निवडलेले म्यूट करा", "निवडलेल्याचे म्यूट काढा", "मेट्रोनोम", "टेम्पो", "स्विंग", "WAV रेकॉर्ड करा", "MIDI निर्यात करा", "फेड इन", "फेड आउट", "क्लिप गेन", "क्लिप प्रभाव", "तयार", "मीडिया लायब्ररी", "मीडिया प्रकार", "रेंडर रांग", "इतिहास", "नाव · A ते Z", "लायब्ररी आयात करा", "लायब्ररी निर्यात करा", "प्रकल्प जतन करा", "प्रकल्प लोड करा", "प्रकल्प", "पूर्वावलोकन आवाज", "प्लेबॅक स्थान", "क्वांटाइझ", "कीफ्रेम जोडा", "कीफ्रेम हटवा", "नोट हटवा", "नोट्स हटवा", "नोट्स कॉपी करा", "नोट्स पेस्ट करा", "नोट्सची प्रत बनवा", "इफेक्ट इझिंग", "क्लिप कालावधी (सेकंद)", "टाइमलाइन स्थान (सेकंद)", "ट्रान्झिशन प्रकार", "ट्रान्झिशन कालावधी (सेकंद)", "स्रोत प्रारंभ बिंदू (सेकंद)", "रिफ्रेश करा", "पुन्हा प्रयत्न करा", "पुन्हा लिंक करा", "क्लिप काढा", "निवडलेले काढा", "पुनर्संचयित करा", "बॅकअप पुनर्संचयित करा", "MP4 डाउनलोड करा", "WAV डाउनलोड करा", "MP4 निर्यात करा", "तुमचा मीडिया आयात करा", "नवीन अॅनिमेशन प्रकल्प", "जतन केलेला स्थानिक प्रकल्प उघडा", "सध्याचा प्रकल्प स्थानिकरीत्या जतन करा", "मीडिया लायब्ररी शोधा", "आदेश आणि कार्यक्षेत्र शोधा...", "फाइल्स, स्वरूप आणि प्रकार शोधा…", "नाव, प्रकार किंवा स्वरूप शोधा…", "तुमचा कॅनव्हास रिकामा आहे.", "निवड हटवा", "ग्रेडियंटची दिशा बदलण्यासाठी ड्रॅग करा", "भरण्याचा प्रकार", "सुरुवातीला जा", "लेयर अपारदर्शकता", "मार्कर", "लायब्ररी रिफ्रेश करा", "मीडिया लायब्ररी रिफ्रेश करा", "सध्याचे काढा", "प्रीसेट जतन करा", "जतन केलेले प्रीसेट", "सक्रिय पायरी", "प्लेहेडवर मार्कर जोडा", "प्लेहेडवर संपादनयोग्य मजकूर शीर्षक जोडा", "सुरुवात करण्यासाठी आयत, लंबवर्तुळ किंवा मजकूर ऑब्जेक्ट जोडा", "पहिला अॅनिमेशन ट्रॅक आणि कीफ्रेम तयार करण्यासाठी ऑब्जेक्ट जोडा", "ऑडिओ ट्रॅक जोडा", "निवडलेल्या ऑब्जेक्टसाठी कीफ्रेम जोडा", "रेंडर रांगेत जोडा", "टाइमलाइनमध्ये जोडा", "व्हिज्युअल ट्रॅक जोडा", "रीडूचा पर्यायी शॉर्टकट", "तालमात्रा", "ताल", "अटॅक", "रिलीज", "स्लाइस", "स्टेप", "व्हेलॉसिटी", "व्हॉल्यूम", "अॅनिमेटेड व्हॉल्यूम", "सर्व ट्रॅक", "+ ताल जोडा", "+ रंग स्टॉप जोडा", "− ताल काढा", "◆ प्लेहेडवर जोडा / अद्यतनित करा", "◆ प्लेहेडवर इफेक्ट कीफ्रेम जोडा / अद्यतनित करा", "पूर्ववत करा (Ctrl+Z)", "पुन्हा करा (Ctrl+Y)", "रेडियल ग्रेडियंटची त्रिज्या बदलण्यासाठी ड्रॅग करा", "रेडियल ग्रेडियंटचा केंद्रबिंदू हलवण्यासाठी ड्रॅग करा", "फिरवणे (अंश)", "संसाधने", "संसाधन ब्राउझर", "पार्श्वभूमी", "पार्श्वभूमीचा रंग", "रंग थीम", "ब्रश प्रीसेट", "ब्रशचा व्यास", "ब्लेंड मोड", "फाइल उपलब्ध नाही", "या शोधाशी जुळणारा मीडिया नाही.", "संसाधने लोड होत आहेत…", "निवड साफ करा", "अॅनिमेशनची पार्श्वभूमी", "अॅनिमेशनचा कालावधी (सेकंद)", "अॅनिमेशन निर्यात स्वरूप", "अॅनिमेशनचा फ्रेम दर", "अॅनिमेशन प्लेहेड", "अॅनिमेशन टाइमलाइन", "लंबवर्तुळ जोडा", "आयत जोडा", "मजकूर जोडा", "संपूर्ण कॅनव्हास साफ करा", "सुरू करण्यासाठी चित्र काढण्याचे साधन निवडा.", "रंग सुधारणा", "ब्रश / रेषेची रुंदी", "ब्रश प्रीसेटचे नाव", "कॅनव्हास आकाराचे प्रीसेट", "मध्य X", "मध्य Y", "रंग थांबे", "निवडलेल्या मार्करचा रंग बदला", "प्रीसेट निवडा…", "निवडण्यासाठी क्लिक करा. नाव बदलण्यासाठी दोनदा क्लिक करा.", "गट निवडण्यासाठी क्लिक करा. नाव बदलण्यासाठी दोनदा क्लिक करा.", "कॉन्ट्रास्ट (० ते २००%)", "पार्श्वभूमी चौकट", "नोट जोडण्यासाठी रिकाम्या सेलवर क्लिक करा. त्याची लांबी आणि व्हेलोसिटी संपादित करण्यासाठी नोट निवडा.", "पॉइंट जोडण्यासाठी लेनवर क्लिक करा. ऑटोमेशनचा आकार बदलण्यासाठी पॉइंट्स ओढा. पॉइंट काढण्यासाठी त्यावर उजवे-क्लिक करा. पॉइंट्समधील मूल्ये इंटरपोलेट होतात.", "ऑडिओ सेटिंग्ज तुमच्या प्रोजेक्टपासून वेगळ्या सेव्ह केल्या जातात.", "पहिली क्लिप तयार करण्यासाठी एखादी मालमत्ता निवडा आणि ती निवडलेल्या बारमध्ये जोडा.", "ऑडिओ मालमत्ता निवडा…", "रिपल एडिटचा परिणाम कोणत्या ट्रॅकवर होईल ते निवडा", "क्लिप तपासक", "चॅनेल रॅक", "ऑडिओ क्लिप", "बॅकअप संग्रह", "फोल्डर निवडा", "क्लिप साफ करा", "टेम्पलेट लागू करा", "ऑटोमेशन लेखन रेकॉर्डिंग सुरू करा", "निवडलेली क्लिप साफ करा (पूर्ववत करता येईल)", "लेन साफ करा", "पूर्ण झालेले घटक साफ करा", "निवडलेल्या कीफ्रेमपासून पुढील कीफ्रेमपर्यंतचे इंटरपोलेशन नियंत्रित करते", "बदल सर्व निवडलेल्या, दिसणाऱ्या आणि अनलॉक केलेल्या स्तरांवर लागू होतील. ब्लेंड प्रभाव काढण्यासाठी Normal निवडा.", "रंग", "आदेश"],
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
  , "Đóng", "Áp dụng", "Xem trước", "Đặt lại", "Xóa", "Sao chép", "Dán", "Gỡ bỏ", "Đổi tên", "Chọn tất cả", "Phóng to", "Thu nhỏ", "Nhập phương tiện", "Cài đặt", "Xóa dồn", "Cắt dồn", "Trình chỉnh sửa nốt nhạc piano", "Danh sách phát", "Bộ trộn", "Tài nguyên âm thanh", "Biểu đồ RGB", "Dạng sóng độ sáng", "Kính vectơ", "Lưu", "Lưu thành", "Mới", "Mở dự án…", "Chọn", "Tách", "Cắt", "Vừa khung", "Nhóm", "Bỏ nhóm", "Nhân bản", "Xóa nội dung", "Trái", "Phải", "Trên", "Dưới", "Căn giữa", "Chiều rộng", "Chiều cao", "Độ mờ", "Xoay", "Thời lượng", "Khung hình", "Phông chữ", "Cỡ chữ", "Hiệu ứng", "Bản nhạc", "Đường chuyển động", "Thuộc tính đối tượng", "Đối tượng", "Tên", "Định dạng", "Tỷ lệ", "Kích thước", "Hình ảnh", "Ảnh", "Âm thanh", "Nhạc cụ", "Tự động hóa", "Tắt tiếng mục đã chọn", "Bật tiếng mục đã chọn", "Máy đếm nhịp", "Nhịp độ", "Nhịp lắc", "Ghi WAV", "Xuất MIDI", "Mờ dần vào", "Mờ dần ra", "Mức âm lượng clip", "Hiệu ứng clip", "Sẵn sàng", "Thư viện phương tiện", "Loại phương tiện", "Hàng đợi kết xuất", "Lịch sử", "Tên · A đến Z", "Nhập thư viện", "Xuất thư viện", "Lưu dự án", "Tải dự án", "Dự án", "Âm lượng xem trước", "Vị trí phát lại", "Lượng tử hóa", "Thêm khung hình chính", "Xóa khung hình chính", "Xóa nốt", "Xóa các nốt", "Sao chép nốt", "Dán nốt", "Nhân bản nốt", "Làm mượt hiệu ứng", "Thời lượng clip (giây)", "Vị trí dòng thời gian (giây)", "Loại chuyển cảnh", "Thời lượng chuyển cảnh (giây)", "Điểm vào của nguồn (giây)", "Làm mới", "Thử lại", "Liên kết lại", "Xóa clip", "Xóa mục đã chọn", "Khôi phục", "Khôi phục bản sao lưu", "Tải MP4", "Tải WAV", "Xuất MP4", "Nhập phương tiện của bạn", "Dự án hoạt hình mới", "Mở dự án cục bộ đã lưu", "Lưu dự án hiện tại vào máy", "Tìm trong thư viện phương tiện", "Tìm lệnh và không gian làm việc...", "Tìm tệp, định dạng và loại…", "Tìm theo tên, loại hoặc định dạng…", "Canvas của bạn đang trống.", "Xóa vùng chọn", "Kéo để thay đổi hướng chuyển màu", "Kiểu tô", "Về đầu", "Độ mờ của lớp", "Điểm đánh dấu", "Làm mới thư viện", "Làm mới thư viện phương tiện", "Xóa mục hiện tại", "Lưu giá trị đặt sẵn", "Các giá trị đặt sẵn đã lưu", "Bước đang hoạt động", "Thêm điểm đánh dấu tại đầu phát", "Thêm tiêu đề văn bản có thể chỉnh sửa tại đầu phát", "Thêm hình chữ nhật, hình elip hoặc đối tượng văn bản để bắt đầu", "Thêm đối tượng để tạo bản nhạc hoạt hình và khung hình chính đầu tiên", "Thêm bản nhạc âm thanh", "Thêm khung hình chính cho đối tượng đã chọn", "Thêm vào hàng đợi kết xuất", "Thêm vào dòng thời gian", "Thêm bản nhạc hình ảnh", "Phím tắt thay thế để làm lại", "NHỊP", "NHỊP", "TẤN CÔNG", "NHẢ", "LÁT CẮT", "BƯỚC", "VẬN TỐC", "ÂM LƯỢNG", "Âm lượng động", "Tất cả bản nhạc", "+ Thêm nhịp", "+ Thêm điểm màu", "− Xóa nhịp", "◆ Thêm / cập nhật tại đầu phát", "◆ Thêm / cập nhật khung hình chính hiệu ứng", "Hoàn tác (Ctrl+Z)", "Làm lại (Ctrl+Y)", "Kéo để thay đổi bán kính chuyển màu xuyên tâm", "Kéo để di chuyển tâm chuyển màu xuyên tâm", "Xoay (độ)", "Tài nguyên", "Trình duyệt tài nguyên", "Nền", "Màu nền", "Chủ đề màu", "Cài đặt cọ", "Đường kính cọ", "Chế độ hòa trộn", "Tệp không khả dụng", "Không có nội dung phù hợp với tìm kiếm này.", "Đang tải tài nguyên…", "Xóa lựa chọn", "Nền hoạt ảnh", "Thời lượng hoạt ảnh (giây)", "Định dạng xuất hoạt ảnh", "Tốc độ khung hình hoạt ảnh", "Đầu phát hoạt ảnh", "Dòng thời gian hoạt ảnh", "Thêm hình elip", "Thêm hình chữ nhật", "Thêm văn bản", "Xóa toàn bộ canvas", "Chọn một công cụ vẽ để bắt đầu.", "Hiệu chỉnh màu", "Độ rộng cọ / nét vẽ", "Tên cài đặt sẵn của cọ", "Cài đặt sẵn kích thước canvas", "Tâm X", "Tâm Y", "Điểm màu", "Đổi màu điểm đánh dấu đã chọn", "Chọn một cài đặt sẵn…", "Nhấp để chọn. Nhấp đúp để đổi tên.", "Nhấp để chọn nhóm. Nhấp đúp để đổi tên.", "Độ tương phản (0 đến 200%)", "Khung nền", "Nhấp vào ô trống để thêm nốt nhạc. Chọn một nốt để chỉnh độ dài và lực nhấn.", "Nhấp vào làn để thêm điểm. Kéo các điểm để định hình tự động hóa. Nhấp chuột phải vào điểm để xóa. Các giá trị được nội suy giữa các điểm.", "Cài đặt âm thanh được lưu riêng, không nằm trong dự án.", "Chọn một tài nguyên và thêm vào ô nhịp đã chọn để tạo clip đầu tiên.", "Chọn tài nguyên âm thanh…", "Chọn những track sẽ chịu ảnh hưởng của chỉnh sửa ripple", "Trình kiểm tra clip", "Giá kênh", "Các clip âm thanh", "Kho bản sao lưu", "Chọn thư mục", "Xóa clip", "Áp dụng mẫu", "Kích hoạt ghi tự động hóa", "Xóa clip đã chọn (có thể hoàn tác)", "Xóa nội dung làn", "Xóa các mục đã hoàn tất", "Điều khiển phép nội suy từ khung hình chính đã chọn đến khung hình tiếp theo", "Các thay đổi áp dụng cho tất cả lớp đã chọn, đang hiển thị và không bị khóa. Chọn Bình thường để xóa hiệu ứng hòa trộn.", "Màu sắc", "Lệnh"],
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
  , "మూసివేయి", "వర్తింపజేయి", "ప్రివ్యూ", "రీసెట్", "తొలగించు", "కాపీ చేయి", "అతికించు", "తీసివేయి", "పేరు మార్చు", "అన్నీ ఎంచుకో", "జూమ్ ఇన్", "జూమ్ అవుట్", "మీడియాను దిగుమతి చేయి", "సెట్టింగ్‌లు", "రిపుల్ డిలీట్", "రిపుల్ ట్రిమ్", "పియానో రోల్", "ప్లేలిస్ట్", "మిక్సర్", "ఆడియో ఆస్తులు", "RGB హిస్టోగ్రామ్", "లుమా వేవ్‌ఫార్మ్", "వెక్టర్స్‌కోప్", "సేవ్ చేయి", "ఇలా సేవ్ చేయి", "కొత్తది", "ప్రాజెక్ట్ తెరువు…", "ఎంచుకో", "విభజించు", "కత్తిరించు", "సరిపడు", "గ్రూప్ చేయి", "గ్రూప్ విడదీయి", "నకలు చేయి", "ఖాళీ చేయి", "ఎడమ", "కుడి", "పై", "క్రింద", "మధ్య", "వెడల్పు", "ఎత్తు", "అపారదర్శకత", "భ్రమణం", "వ్యవధి", "ఫ్రేమ్", "ఫాంట్", "ఫాంట్ పరిమాణం", "ప్రభావాలు", "ట్రాక్", "చలన మార్గం", "ఆబ్జెక్ట్ లక్షణాలు", "ఆబ్జెక్టులు", "పేరు", "ఫార్మాట్", "స్కేల్", "పరిమాణం", "విజువల్", "చిత్రం", "ఆడియో", "వాయిద్యం", "ఆటోమేషన్", "ఎంచుకున్నదాన్ని మ్యూట్ చేయి", "ఎంచుకున్నదాని మ్యూట్ తీసివేయి", "మెట్రోనోమ్", "టెంపో", "స్వింగ్", "WAV రికార్డ్ చేయి", "MIDI ఎగుమతి చేయి", "ఫేడ్ ఇన్", "ఫేడ్ అవుట్", "క్లిప్ గెయిన్", "క్లిప్ ప్రభావాలు", "సిద్ధంగా ఉంది", "మీడియా లైబ్రరీ", "మీడియా రకం", "రెండర్ క్యూ", "చరిత్ర", "పేరు · A నుండి Z", "లైబ్రరీని దిగుమతి చేయి", "లైబ్రరీని ఎగుమతి చేయి", "ప్రాజెక్ట్ సేవ్ చేయి", "ప్రాజెక్ట్ లోడ్ చేయి", "ప్రాజెక్ట్", "ప్రివ్యూ వాల్యూమ్", "ప్లేబ్యాక్ స్థానం", "క్వాంటైజ్", "కీఫ్రేమ్ జోడించు", "కీఫ్రేమ్ తొలగించు", "నోట్ తొలగించు", "నోట్లను తొలగించు", "నోట్లను కాపీ చేయి", "నోట్లను అతికించు", "నోట్లను నకలు చేయి", "ఎఫెక్ట్ ఈజింగ్", "క్లిప్ వ్యవధి (సెకన్లు)", "టైమ్‌లైన్ స్థానం (సెకన్లు)", "ట్రాన్సిషన్ రకం", "ట్రాన్సిషన్ వ్యవధి (సెకన్లు)", "సోర్స్ ప్రారంభ స్థానం (సెకన్లు)", "రిఫ్రెష్ చేయి", "మళ్లీ ప్రయత్నించు", "మళ్లీ లింక్ చేయి", "క్లిప్ తొలగించు", "ఎంచుకున్నదాన్ని తొలగించు", "పునరుద్ధరించు", "బ్యాకప్ పునరుద్ధరించు", "MP4 డౌన్‌లోడ్ చేయి", "WAV డౌన్‌లోడ్ చేయి", "MP4 ఎగుమతి చేయి", "మీడియాను దిగుమతి చేయి", "కొత్త యానిమేషన్ ప్రాజెక్ట్", "సేవ్ చేసిన స్థానిక ప్రాజెక్ట్ తెరువు", "ప్రస్తుత ప్రాజెక్ట్‌ను స్థానికంగా సేవ్ చేయి", "మీడియా లైబ్రరీని వెతుకు", "కమాండ్‌లు మరియు వర్క్‌స్పేస్‌లను వెతుకు...", "ఫైల్‌లు, ఫార్మాట్‌లు మరియు రకాలను వెతుకు…", "పేరు, రకం లేదా ఫార్మాట్ ద్వారా వెతుకు…", "మీ కాన్వాస్ ఖాళీగా ఉంది.", "ఎంపికను తొలగించు", "గ్రేడియంట్ దిశను మార్చడానికి లాగండి", "ఫిల్ రకం", "ప్రారంభానికి వెళ్లు", "లేయర్ అపారదర్శకత", "మార్కర్", "లైబ్రరీని రిఫ్రెష్ చేయి", "మీడియా లైబ్రరీని రిఫ్రెష్ చేయి", "ప్రస్తుతదాన్ని తొలగించు", "ప్రీసెట్ సేవ్ చేయి", "సేవ్ చేసిన ప్రీసెట్లు", "సక్రియ దశ", "ప్లేహెడ్ వద్ద మార్కర్ జోడించు", "ప్లేహెడ్ వద్ద సవరించగలిగే టెక్స్ట్ శీర్షికను జోడించు", "ప్రారంభించడానికి దీర్ఘచతురస్రం, దీర్ఘవృత్తం లేదా టెక్స్ట్ ఆబ్జెక్ట్ జోడించు", "మొదటి యానిమేషన్ ట్రాక్ మరియు కీఫ్రేమ్‌లను సృష్టించడానికి ఆబ్జెక్ట్ జోడించు", "ఆడియో ట్రాక్ జోడించు", "ఎంచుకున్న ఆబ్జెక్ట్‌కు కీఫ్రేమ్ జోడించు", "రెండర్ క్యూకు జోడించు", "టైమ్‌లైన్‌కు జోడించు", "విజువల్ ట్రాక్ జోడించు", "రీడూ కోసం ప్రత్యామ్నాయ షార్ట్‌కట్", "బార్లు", "బార్", "అటాక్", "రిలీజ్", "స్లైసులు", "దశ", "వెలాసిటీ", "వాల్యూమ్", "యానిమేటెడ్ వాల్యూమ్", "అన్ని ట్రాక్‌లు", "+ బార్ జోడించు", "+ రంగు స్టాప్ జోడించు", "− బార్ తొలగించు", "◆ ప్లేహెడ్ వద్ద జోడించు / నవీకరించు", "◆ ప్లేహెడ్ వద్ద ఎఫెక్ట్ కీఫ్రేమ్ జోడించు / నవీకరించు", "రద్దు చేయి (Ctrl+Z)", "మళ్లీ చేయి (Ctrl+Y)", "రేడియల్ గ్రేడియంట్ వ్యాసార్థాన్ని మార్చడానికి లాగండి", "రేడియల్ గ్రేడియంట్ కేంద్రాన్ని కదిలించడానికి లాగండి", "భ్రమణం (డిగ్రీలు)", "వనరులు", "వనరుల బ్రౌజర్", "నేపథ్యం", "నేపథ్య రంగు", "రంగు థీమ్", "బ్రష్ ప్రీసెట్‌లు", "బ్రష్ వ్యాసం", "బ్లెండ్ మోడ్", "ఫైల్ అందుబాటులో లేదు", "ఈ శోధనకు సరిపోయే మీడియా లేదు.", "వనరులు లోడ్ అవుతున్నాయి…", "ఎంపికను క్లియర్ చేయండి", "యానిమేషన్ నేపథ్యం", "యానిమేషన్ వ్యవధి (సెకన్లు)", "యానిమేషన్ ఎగుమతి ఫార్మాట్", "యానిమేషన్ ఫ్రేమ్ రేట్", "యానిమేషన్ ప్లేహెడ్", "యానిమేషన్ టైమ్‌లైన్", "దీర్ఘవృత్తాన్ని జోడించండి", "దీర్ఘచతురస్రాన్ని జోడించండి", "వచనాన్ని జోడించండి", "మొత్తం కాన్వాస్‌ను క్లియర్ చేయండి", "ప్రారంభించడానికి డ్రాయింగ్ సాధనాన్ని ఎంచుకోండి.", "రంగు సవరణ", "బ్రష్ / స్ట్రోక్ వెడల్పు", "బ్రష్ ప్రీసెట్ పేరు", "కాన్వాస్ పరిమాణ ప్రీసెట్", "కేంద్రం X", "కేంద్రం Y", "రంగు స్టాప్‌లు", "ఎంచుకున్న మార్కర్ రంగును మార్చండి", "ప్రీసెట్‌ను ఎంచుకోండి…", "ఎంచుకోవడానికి క్లిక్ చేయండి. పేరు మార్చడానికి రెండుసార్లు క్లిక్ చేయండి.", "గ్రూప్‌ను ఎంచుకోవడానికి క్లిక్ చేయండి. పేరు మార్చడానికి రెండుసార్లు క్లిక్ చేయండి.", "కాంట్రాస్ట్ (0 నుండి 200%)", "నేపథ్య పెట్టె", "నోట్ జోడించడానికి ఖాళీ సెల్‌పై క్లిక్ చేయండి. దాని పొడవు మరియు వేగాన్ని సవరించడానికి నోట్‌ను ఎంచుకోండి.", "పాయింట్ జోడించడానికి లేన్‌పై క్లిక్ చేయండి. ఆటోమేషన్ ఆకారాన్ని మార్చడానికి పాయింట్లను లాగండి. పాయింట్‌ను తొలగించడానికి దానిపై కుడి-క్లిక్ చేయండి. పాయింట్ల మధ్య విలువలు ఇంటర్‌పొలేట్ అవుతాయి.", "ఆడియో సెట్టింగ్‌లు మీ ప్రాజెక్ట్‌కు వేరుగా సేవ్ చేయబడతాయి.", "మీ మొదటి క్లిప్‌ను సృష్టించడానికి ఒక అసెట్‌ను ఎంచుకుని, ఎంచుకున్న బార్‌కు జోడించండి.", "ఆడియో అసెట్‌ను ఎంచుకోండి…", "రిపుల్ ఎడిట్ ప్రభావితం చేసే ట్రాక్‌లను ఎంచుకోండి", "క్లిప్ పరిశీలకం", "ఛానెల్ ర్యాక్", "ఆడియో క్లిప్‌లు", "బ్యాకప్ నిల్వ", "ఫోల్డర్‌ను ఎంచుకోండి", "క్లిప్‌ను క్లియర్ చేయండి", "టెంప్లేట్‌ను వర్తింపజేయండి", "ఆటోమేషన్ రైట్ రికార్డింగ్‌ను ప్రారంభించండి", "ఎంచుకున్న క్లిప్‌ను క్లియర్ చేయండి (రద్దు చేయవచ్చు)", "లేన్‌ను క్లియర్ చేయండి", "పూర్తయిన అంశాలను క్లియర్ చేయండి", "ఎంచుకున్న కీఫ్రేమ్ నుండి తదుపరి కీఫ్రేమ్ వరకు ఇంటర్‌పొలేషన్‌ను నియంత్రిస్తుంది", "మార్పులు ఎంచుకున్న, కనిపించే మరియు లాక్ చేయని అన్ని లేయర్‌లకు వర్తిస్తాయి. బ్లెండ్ ప్రభావాన్ని తొలగించడానికి Normal ఎంచుకోండి.", "రంగులు", "ఆదేశాలు"],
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
  , "Funga", "Tekeleza", "Hakiki", "Weka upya", "Futa", "Nakili", "Bandika", "Ondoa", "Badili jina", "Chagua yote", "Vuta karibu", "Vuta mbali", "Leta midia", "Mipangilio", "Futa kwa kusogeza", "Punguza kwa kusogeza", "Kihariri cha noti za piano", "Orodha ya kucheza", "Kichanganyaji", "Vipengee vya sauti", "Histogramu ya RGB", "Mawimbi ya mwangaza", "Vektoskopu", "Hifadhi", "Hifadhi kama", "Mpya", "Fungua mradi…", "Chagua", "Gawanya", "Kata", "Tosheleza", "Panga pamoja", "Tenganisha vikundi", "Nakili mara mbili", "Futa yaliyomo", "Kushoto", "Kulia", "Juu", "Chini", "Weka katikati", "Upana", "Urefu", "Uwazi", "Mzunguko", "Muda", "Fremu", "Fonti", "Ukubwa wa fonti", "Madhara", "Wimbo", "Njia ya mwendo", "Sifa za kitu", "Vitu", "Jina", "Umbizo", "Mizani", "Ukubwa", "Mwonekano", "Picha", "Sauti", "Chombo", "Uendeshaji otomatiki", "Nyamazisha kilichochaguliwa", "Washa sauti ya kilichochaguliwa", "Metronomu", "Kasi ya muziki", "Mdundo wa swing", "Rekodi WAV", "Hamisha MIDI", "Ingiza sauti taratibu", "Punguza sauti taratibu", "Kiwango cha klipu", "Madhara ya klipu", "Tayari", "Maktaba ya midia", "Aina ya midia", "Foleni ya uwasilishaji", "Historia", "Jina · A hadi Z", "Ingiza maktaba", "Hamisha maktaba", "Hifadhi mradi", "Pakia mradi", "Mradi", "Sauti ya hakikisho", "Mahali pa uchezaji", "Kuweka kwenye vipimo", "Ongeza fremu muhimu", "Futa fremu muhimu", "Futa noti", "Futa noti zote", "Nakili noti", "Bandika noti", "Nakili noti mara mbili", "Ulainishaji wa athari", "Muda wa klipu (sekunde)", "Mahali kwenye ratiba (sekunde)", "Aina ya mpito", "Muda wa mpito (sekunde)", "Mahali pa kuanzia chanzo (sekunde)", "Onyesha upya", "Jaribu tena", "Unganisha tena", "Ondoa klipu", "Ondoa kilichochaguliwa", "Rejesha", "Rejesha nakala rudufu", "Pakua MP4", "Pakua WAV", "Hamisha MP4", "Ingiza midia yako", "Mradi mpya wa uhuishaji", "Fungua mradi wa ndani uliohifadhiwa", "Hifadhi mradi wa sasa kwenye kifaa", "Tafuta maktaba ya midia", "Tafuta amri na nafasi za kazi...", "Tafuta faili, fomati na aina…", "Tafuta kwa jina, aina au fomati…", "Turubai yako haina kitu.", "Futa uteuzi", "Buruta ili kubadilisha mwelekeo wa upinde rangi", "Aina ya ujazo", "Nenda mwanzo", "Uwazi wa safu", "Alama", "Onyesha upya maktaba", "Onyesha upya maktaba ya midia", "Ondoa cha sasa", "Hifadhi mpangilio", "Mipangilio iliyohifadhiwa", "Hatua inayotumika", "Ongeza alama kwenye kichwa cha uchezaji", "Ongeza kichwa cha maandishi kinachoweza kuhaririwa kwenye kichwa cha uchezaji", "Ongeza mstatili, duaradufu au kitu cha maandishi ili kuanza", "Ongeza kitu ili kuunda wimbo wake wa kwanza wa uhuishaji na fremu muhimu", "Ongeza wimbo wa sauti", "Ongeza fremu muhimu kwa kitu kilichochaguliwa", "Ongeza kwenye foleni ya uwasilishaji", "Ongeza kwenye ratiba", "Ongeza wimbo wa picha", "Njia mbadala ya mkato ya kurudia", "VIPIMO", "KIPIMO", "SHAMBULIO", "KUACHIA", "VIPANDE", "HATUA", "KASI YA NOTI", "SAUTI", "Sauti inayohuishwa", "Nyimbo zote", "+ Ongeza kipimo", "+ Ongeza kituo cha rangi", "− Ondoa kipimo", "◆ Ongeza / sasisha kwenye kichwa cha uchezaji", "◆ Ongeza / sasisha fremu muhimu ya athari", "Tendua (Ctrl+Z)", "Rudia (Ctrl+Y)", "Buruta ili kubadilisha radius ya upinde rangi wa radial", "Buruta ili kusogeza katikati ya upinde rangi wa radial", "Mzunguko (digrii)", "Rasilimali", "Kivinjari cha rasilimali", "Mandharinyuma", "Rangi ya mandharinyuma", "Mandhari ya rangi", "Mipangilio ya brashi", "Kipenyo cha brashi", "Hali ya kuchanganya", "Faili haipatikani", "Hakuna midia inayolingana na utafutaji huu.", "Rasilimali zinapakiwa…", "Futa uteuzi", "Mandharinyuma ya uhuishaji", "Muda wa uhuishaji kwa sekunde", "Umbizo la uhamishaji wa uhuishaji", "Kasi ya fremu za uhuishaji", "Kichwa cha uchezaji wa uhuishaji", "Ratiba ya uhuishaji", "Ongeza duaradufu", "Ongeza mstatili", "Ongeza maandishi", "Futa turubai yote", "Chagua zana ya kuchora ili uanze.", "Marekebisho ya rangi", "Upana wa brashi / mstari", "Jina la mipangilio ya brashi", "Mpangilio wa ukubwa wa turubai", "Katikati X", "Katikati Y", "Vituo vya rangi", "Badilisha rangi ya alama iliyochaguliwa", "Chagua mpangilio…", "Bofya ili kuchagua. Bofya mara mbili ili kubadilisha jina.", "Bofya ili kuchagua kikundi. Bofya mara mbili ili kubadilisha jina.", "Utofautishaji (0 hadi 200%)", "Kisanduku cha mandharinyuma", "Bofya kisanduku tupu ili kuongeza noti. Chagua noti ili kuhariri urefu na kasi yake.", "Bofya njia ili kuongeza nukta. Buruta nukta ili kuunda otomatiki. Bofya nukta kwa kitufe cha kulia ili kuiondoa. Thamani hubadilika kati ya nukta.", "Mipangilio ya sauti huhifadhiwa kando na mradi wako.", "Chagua kipengee na ukiongeze kwenye kipimo kilichochaguliwa ili kuunda klipu yako ya kwanza.", "Chagua kipengee cha sauti…", "Chagua ni nyimbo zipi zitakazoathiriwa na uhariri wa ripple", "Kikagua klipu", "Rafu ya chaneli", "Klipu za sauti", "Hifadhi ya nakala rudufu", "Chagua folda", "Futa klipu", "Tumia kiolezo", "Washa kurekodi uandishi wa otomatiki", "Futa klipu iliyochaguliwa (inaweza kutenduliwa)", "Futa njia", "Futa vipengee vilivyokamilika", "Hudhibiti ukalimani kutoka fremu muhimu iliyochaguliwa hadi inayofuata", "Mabadiliko yanatumika kwa tabaka zote zilizochaguliwa, zinazoonekana na zisizofungwa. Tumia Kawaida kuondoa athari ya kuchanganya.", "Rangi", "Amri"],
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
    "Layukan jagora",
    "Daidaita",
    "Cika",
    "Layi / Goga",
    "Ɗan-rectangular",
    "Siffar oval",
    "Rubutu",
    "Goga na hannu",
    "Goge"
  , "Rufe", "Aiwatar", "Dubawa", "Sake saiti", "Goge", "Kwafi", "Manna", "Cire", "Sake suna", "Zaɓi duka", "Zuƙowa ciki", "Zuƙowa waje", "Shigo da kafofin watsa labarai", "Saituna", "Goge tare da matsarwa", "Yanke tare da matsarwa", "Editan bayanan piano", "Jerin waƙa", "Na'urar haɗa sauti", "Kayan sauti", "Histogram na RGB", "Siffar igiyar haske", "Ma'aunin launi na vectorscope", "Ajiye", "Ajiye da suna", "Sabo", "Buɗe aikin…", "Zaɓa", "Raba", "Yanke", "Daidaita", "Haɗa rukuni", "Raba rukuni", "Kwafi", "Share", "Hagu", "Dama", "Sama", "Ƙasa", "Tsakiya", "Faɗi", "Tsawo", "Rashin rufewa", "Juyawa", "Tsawon lokaci", "Firam", "Nau'in rubutu", "Girman rubutu", "Tasiri", "Waƙa", "Hanyar motsi", "Kaddarorin abu", "Abubuwa", "Suna", "Tsari", "Girma", "Ɗaura", "Na gani", "Hoto", "Sauti", "Kayan kiɗa", "Aikin sarrafa kai", "Kashe sautin wanda aka zaɓa", "Kunna sautin wanda aka zaɓa", "Ma'aunin bugun kiɗa", "Gudun kiɗa", "Salon swing na kiɗa", "Yi rikodin WAV", "Fitar da MIDI", "Shigar sauti a hankali", "Rage sauti a hankali", "Ƙarfin sautin clip", "Tasirin clip", "A shirye", "Laburaren kafofin watsa labarai", "Nau'in kafofin watsa labarai", "Jeren jiran render", "Tarihi", "Suna · A zuwa Z", "Shigo da laburare", "Fitar da laburare", "Ajiye aiki", "Loda aiki", "Aiki", "Ƙarar sautin samfoti", "Matsayin kunna sauti", "Daidaita ma'auni", "Ƙara keyframe", "Share keyframe", "Share not", "Share not-not", "Kwafi not-not", "Manna not-not", "Kwafi not-not sau biyu", "Sauƙaƙe tasiri", "Tsawon clip (daƙiƙa)", "Matsayin layin lokaci (daƙiƙa)", "Nau'in canji", "Tsawon canji (daƙiƙa)", "Matsayin shigar tushen (daƙiƙa)", "Sabunta", "Sake gwadawa", "Sake haɗawa", "Cire clip", "Cire abin da aka zaɓa", "Mayar", "Mayar da madadin ajiya", "Sauke MP4", "Sauke WAV", "Fitar da MP4", "Shigo da kafofin watsa labaranka", "Sabon aikin motsin hoto", "Buɗe aikin gida da aka ajiye", "Ajiye aikin yanzu a wannan na'ura", "Nemo a laburaren kafofin watsa labarai", "Nemo umarni da wuraren aiki...", "Nemo fayiloli, tsari da nau'o'i…", "Nemo da suna, nau'i ko tsari…", "Allon zanenka babu komai.", "Share zaɓin", "Jawo don canza alkiblar gradient", "Nau'in cika", "Je zuwa farkon", "Rashin rufewar layer", "Alama", "Sabunta laburare", "Sabunta laburaren kafofin watsa labarai", "Cire na yanzu", "Ajiye preset", "Preset da aka ajiye", "Matakin aiki", "Ƙara alama a wurin playhead", "Ƙara taken rubutu mai sauyawa a wurin playhead", "Ƙara murabba'i, ellipse ko abu na rubutu don farawa", "Ƙara abu don ƙirƙirar waƙar animation ta farko da keyframes", "Ƙara waƙar sauti", "Ƙara keyframe ga abin da aka zaɓa", "Ƙara zuwa jerin render", "Ƙara zuwa layin lokaci", "Ƙara waƙar gani", "Wata madadin gajeriyar hanyar redo", "MIZANAI", "MA'AUNI", "FARA SAUTI", "SAKIN SAUTI", "YANKA", "MATAKI", "ƘARFIN NOT", "ƘARAR SAUTI", "Ƙarar sauti mai motsi", "Duk waƙoƙi", "+ Ƙara ma'auni", "+ Ƙara wurin launi", "− Cire ma'auni", "◆ Ƙara / sabunta a wurin playhead", "◆ Ƙara / sabunta keyframe na tasiri", "Soke (Ctrl+Z)", "Maimaita (Ctrl+Y)", "Jawo don canza radius na radial gradient", "Jawo don motsa tsakiyar radial gradient", "Juyawa (digiri)", "Kayayyaki", "Mai binciken kayayyaki", "Bayan fage", "Launin bayan fage", "Jigon launi", "Tsarin goga", "Faɗin bakin goga", "Yanayin haɗawa", "Ba a samun fayil ɗin", "Babu kafofin watsa labarai da suka dace da wannan bincike.", "Ana loda kayayyaki…", "Share abin da aka zaɓa", "Bayan fagen raye-raye", "Tsawon raye-raye a daƙiƙa", "Tsarin fitar da raye-raye", "Adadin firam na raye-raye", "Alamar wurin kunna raye-raye", "Jadawalin lokaci na raye-raye", "Ƙara siffar oval", "Ƙara murabba'i mai tsawo", "Ƙara rubutu", "Share dukkan zanen allo", "Zaɓi kayan aikin zane don farawa.", "Gyaran launi", "Faɗin goga / layi", "Sunan tsarin goga", "Tsarin girman zanen allo", "Tsakiya X", "Tsakiya Y", "Matakan launi", "Canza launin alamar da aka zaɓa", "Zaɓi wani tsari…", "Danna don zaɓar. Danna sau biyu don canza suna.", "Danna don zaɓar rukuni. Danna sau biyu don canza suna.", "Bambancin haske (0 zuwa 200%)", "Akwatin bayan fage", "Danna kan tantanin halitta mara domin ƙara sauti. Zaɓi sautin domin gyara tsawonsa da ƙarfinsa.", "Danna layin domin ƙara aya. Ja ayoyin domin tsara aikin atomatik. Danna aya da maɓallin dama domin cire ta. Ana daidaita ƙimomi tsakanin ayoyin.", "Ana adana saitunan sauti dabam da aikin ku.", "Zaɓi wani abu ka ƙara shi a ma'aunin da aka zaɓa domin ƙirƙirar shirin kiɗa na farko.", "Zaɓi kayan sauti…", "Zaɓi waƙoƙin da gyaran ripple zai shafa", "Mai duba shirin sauti", "Tarin tashoshi", "Shirye-shiryen sauti", "Ma'ajiyar madadin fayiloli", "Zaɓi babban fayil", "Share shirin", "Aiwatar da samfuri", "Kunna rikodin rubuta aikin atomatik", "Share shirin da aka zaɓa (ana iya mayarwa)", "Share layin", "Share abubuwan da suka ƙare", "Yana sarrafa canjin ƙima daga firam ɗin maɓalli da aka zaɓa zuwa na gaba", "Canje-canjen za su shafi dukkan matakan da aka zaɓa, ake gani kuma ba a kulle ba. Yi amfani da Normal domin cire tasirin haɗa launuka.", "Launuka", "Umarni"],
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
  , "Kapat", "Uygula", "Önizleme", "Sıfırla", "Sil", "Kopyala", "Yapıştır", "Kaldır", "Yeniden adlandır", "Tümünü seç", "Yakınlaştır", "Uzaklaştır", "Medya içe aktar", "Ayarlar", "Dalga silme", "Dalga kırpma", "Piyano rulosu", "Çalma listesi", "Mikser", "Ses varlıkları", "RGB histogramı", "Parlaklık dalga biçimi", "Vektörskop", "Kaydet", "Farklı kaydet", "Yeni", "Projeyi aç…", "Seç", "Böl", "Kes", "Sığdır", "Grupla", "Grubu çöz", "Çoğalt", "Temizle", "Sol", "Sağ", "Üst", "Alt", "Ortala", "Genişlik", "Yükseklik", "Opaklık", "Döndürme", "Süre", "Kare", "Yazı tipi", "Yazı tipi boyutu", "Efektler", "Parça", "Hareket yolu", "Nesne özellikleri", "Nesneler", "Ad", "Biçim", "Ölçek", "Boyut", "Görsel", "Görüntü", "Ses", "Enstrüman", "Otomasyon", "Seçileni sessize al", "Seçilenin sesini aç", "Metronom", "Müzik hızı", "Swing ritmi", "WAV kaydet", "MIDI dışa aktar", "Sese giriş", "Sesi azalt", "Klip kazancı", "Klip efektleri", "Hazır", "Medya kitaplığı", "Medya türü", "İşleme kuyruğu", "Geçmiş", "Ad · A'dan Z'ye", "Kitaplığı içe aktar", "Kitaplığı dışa aktar", "Projeyi kaydet", "Projeyi yükle", "Proje", "Önizleme sesi", "Oynatma konumu", "Nicemle", "Anahtar kare ekle", "Anahtar kareyi sil", "Notayı sil", "Notaları sil", "Notaları kopyala", "Notaları yapıştır", "Notaları çoğalt", "Efekt yumuşatma", "Klip süresi (saniye)", "Zaman çizelgesi konumu (saniye)", "Geçiş türü", "Geçiş süresi (saniye)", "Kaynak giriş noktası (saniye)", "Yenile", "Yeniden dene", "Yeniden bağla", "Klibi kaldır", "Seçileni kaldır", "Geri yükle", "Yedeklemeyi geri yükle", "MP4 indir", "WAV indir", "MP4 dışa aktar", "Medyanı içe aktar", "Yeni animasyon projesi", "Kaydedilmiş yerel projeyi aç", "Geçerli projeyi yerel olarak kaydet", "Medya kitaplığında ara", "Komutlarda ve çalışma alanlarında ara...", "Dosya, biçim ve türlerde ara…", "Ad, tür veya biçime göre ara…", "Tuvaliniz boş.", "Seçimi sil", "Degrade yönünü değiştirmek için sürükleyin", "Dolgu türü", "Başa git", "Katman opaklığı", "İşaretçi", "Kitaplığı yenile", "Medya kitaplığını yenile", "Geçerli olanı kaldır", "Ön ayarı kaydet", "Kaydedilmiş ön ayarlar", "Etkin adım", "Oynatma kafasına işaretçi ekle", "Oynatma kafasına düzenlenebilir metin başlığı ekle", "Başlamak için bir dikdörtgen, elips veya metin nesnesi ekleyin", "İlk animasyon parçasını ve anahtar karelerini oluşturmak için nesne ekleyin", "Ses parçası ekle", "Seçili nesneye anahtar kare ekle", "İşleme kuyruğuna ekle", "Zaman çizelgesine ekle", "Görsel parça ekle", "Yineleme için alternatif kısayol", "ÖLÇÜLER", "ÖLÇÜ", "ATAK", "SERBEST BIRAKMA", "DİLİMLER", "ADIM", "Nota şiddeti", "SES", "Animasyonlu ses", "Tüm parçalar", "+ Ölçü ekle", "+ Renk durağı ekle", "− Ölçüyü kaldır", "◆ Oynatma kafasına ekle / güncelle", "◆ Efekt anahtar karesini ekle / güncelle", "Geri al (Ctrl+Z)", "Yinele (Ctrl+Y)", "Radyal gradyan yarıçapını değiştirmek için sürükleyin", "Radyal gradyan merkezini taşımak için sürükleyin", "Döndürme (derece)", "Varlıklar", "Varlık tarayıcısı", "Arka plan", "Arka plan rengi", "Renk teması", "Fırça hazır ayarları", "Fırça çapı", "Karışım modu", "Dosya kullanılamıyor", "Bu aramayla eşleşen medya yok.", "Varlıklar yükleniyor…", "Seçimi temizle", "Animasyon arka planı", "Animasyon süresi (saniye)", "Animasyon dışa aktarma biçimi", "Animasyon kare hızı", "Animasyon oynatma kafası", "Animasyon zaman çizelgesi", "Elips ekle", "Dikdörtgen ekle", "Metin ekle", "Tüm tuvali temizle", "Başlamak için bir çizim aracı seçin.", "Renk düzeltme", "Fırça / çizgi kalınlığı", "Fırça hazır ayarının adı", "Tuval boyutu hazır ayarı", "Merkez X", "Merkez Y", "Renk durakları", "Seçili işaretçinin rengini değiştir", "Bir hazır ayar seç…", "Seçmek için tıkla. Yeniden adlandırmak için çift tıkla.", "Grubu seçmek için tıkla. Yeniden adlandırmak için çift tıkla.", "Kontrast (0 ile 200% arası)", "Arka plan kutusu", "Nota eklemek için boş bir hücreye tıklayın. Uzunluğunu ve velocity değerini düzenlemek için notayı seçin.", "Otomasyon noktası eklemek için şeride tıklayın. Otomasyonu şekillendirmek için noktaları sürükleyin. Bir noktayı kaldırmak için sağ tıklayın. Değerler noktalar arasında enterpole edilir.", "Ses ayarları projenizden ayrı kaydedilir.", "İlk klibinizi oluşturmak için bir varlık seçin ve seçili ölçüye ekleyin.", "Ses varlığı seç…", "Ripple düzenlemesinin etkileyeceği parçaları seçin", "Klip denetçisi", "Kanal rafı", "Ses klipleri", "Yedekleme kasası", "Klasör seç", "Klibi temizle", "Şablonu uygula", "Otomasyon yazma kaydını etkinleştir", "Seçili klibi temizle (geri alınabilir)", "Şeridi temizle", "Tamamlanan öğeleri temizle", "Seçili anahtar kareden sonrakine geçiş enterpolasyonunu kontrol eder", "Değişiklikler seçili, görünür ve kilitli olmayan tüm katmanlara uygulanır. Karışım efektini kaldırmak için Normal'i kullanın.", "Renk(ler)", "Komutlar"],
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
  , "بند کرو", "لاگو کرو", "پیش نظارہ", "ری سیٹ کرو", "مٹاؤ", "نقل کرو", "چسپاں کرو", "ہٹاؤ", "ناں بدلو", "سارے چنو", "زوم اندر", "زوم باہر", "میڈیا درآمد کرو", "ترتیباں", "رپل ڈیلیٹ", "رپل ٹرم", "پیانو رول", "پلے لسٹ", "مکسر", "آڈیو اثاثے", "آر جی بی ہسٹوگرام", "لوما ویوفارم", "ویکٹر اسکوپ", "محفوظ کرو", "وکھرے ناں نال محفوظ کرو", "نواں", "پروجیکٹ کھولو…", "چنو", "تقسیم کرو", "کاٹو", "فٹ کرو", "گروپ کرو", "گروپ کھولو", "نقل بناؤ", "صاف کرو", "کھبے", "سجے", "اُتے", "تھلے", "وچکار", "چوڑائی", "اُچائی", "دھندلاپن", "گھماؤ", "مدت", "فریم", "فونٹ", "فونٹ دا سائز", "اثرات", "ٹریک", "حرکت دا راستہ", "آبجیکٹ دیاں خصوصیات", "آبجیکٹس", "ناں", "فارمیٹ", "پیمانہ", "سائز", "بصری", "تصویر", "آڈیو", "ساز", "خودکار کنٹرول", "چنے ہوئے نوں خاموش کرو", "چنے ہوئے دی آواز کھولو", "میٹرونوم", "رفتار", "سوئنگ", "WAV ریکارڈ کرو", "MIDI ایکسپورٹ کرو", "فیڈ اِن", "فیڈ آؤٹ", "کلپ گین", "کلپ اثرات", "تیار", "میڈیا لائبریری", "میڈیا دی قسم", "رینڈر قطار", "تاریخ", "ناں · A توں Z", "لائبریری درآمد کرو", "لائبریری ایکسپورٹ کرو", "پروجیکٹ محفوظ کرو", "پروجیکٹ لوڈ کرو", "پروجیکٹ", "پیش نظارہ آواز", "پلے بیک دی جگہ", "کوانٹائز", "کی فریم شامل کرو", "کی فریم مٹاؤ", "نوٹ مٹاؤ", "نوٹس مٹاؤ", "نوٹس نقل کرو", "نوٹس چسپاں کرو", "نوٹس دی نقل بناؤ", "اثر دی نرمی", "کلپ دا دورانیہ (سیکنڈ)", "ٹائم لائن دی جگہ (سیکنڈ)", "ٹرانزیشن دی قسم", "ٹرانزیشن دا دورانیہ (سیکنڈ)", "ماخذ دا ابتدائی نقطہ (سیکنڈ)", "تازہ کرو", "دوبارہ کوشش کرو", "دوبارہ لنک کرو", "کلپ ہٹاؤ", "چنیا ہویا ہٹاؤ", "بحال کرو", "بیک اپ بحال کرو", "MP4 ڈاؤن لوڈ کرو", "WAV ڈاؤن لوڈ کرو", "MP4 ایکسپورٹ کرو", "اپنا میڈیا درآمد کرو", "نواں اینیمیشن پروجیکٹ", "محفوظ کیتا مقامی پروجیکٹ کھولو", "موجودہ پروجیکٹ مقامی طور تے محفوظ کرو", "میڈیا لائبریری لبھو", "کمانڈز تے ورک سپیس لبھو...", "فائلز، فارمیٹس تے قسماں لبھو…", "ناں، قسم یا فارمیٹ نال لبھو…", "تہاڈا کینوس خالی اے۔", "چون نوں مٹاؤ", "گریڈینٹ دی سمت بدلݨ لئی کھچو", "فل دی قسم", "شروع تے جاؤ", "لیئر دا دھندلاپن", "مارکر", "لائبریری تازہ کرو", "میڈیا لائبریری تازہ کرو", "موجودہ ہٹاؤ", "پری سیٹ محفوظ کرو", "محفوظ شدہ پری سیٹس", "فعال قدم", "پلے ہیڈ تے مارکر شامل کرو", "پلے ہیڈ تے بدلݨ جوگ متن دا عنوان شامل کرو", "شروع کرݨ لئی مستطیل، بیضوی شکل یا متن دا آبجیکٹ شامل کرو", "پہلا اینیمیشن ٹریک تے کی فریم بناؤن لئی آبجیکٹ شامل کرو", "آڈیو ٹریک شامل کرو", "چنے ہوئے آبجیکٹ لئی کی فریم شامل کرو", "رینڈر قطار وچ شامل کرو", "ٹائم لائن وچ شامل کرو", "بصری ٹریک شامل کرو", "ریڈو دا متبادل شارٹ کٹ", "میزاناں", "میزان", "اٹیک", "ریلیز", "سلائسز", "قدم", "ویلاسٹی", "آواز", "متحرک آواز", "سارے ٹریک", "+ میزان شامل کرو", "+ رنگ دا اسٹاپ شامل کرو", "− میزان ہٹاؤ", "◆ پلے ہیڈ تے شامل / اپ ڈیٹ کرو", "◆ ایفیکٹ کی فریم شامل / اپ ڈیٹ کرو", "واپس کرو (Ctrl+Z)", "دوبارہ کرو (Ctrl+Y)", "ریڈیل گریڈینٹ دا رداس بدلݨ لئی کھچو", "ریڈیل گریڈینٹ دا مرکز ہلاؤن لئی کھچو", "گھماؤ (درجے)", "وسائل", "وسائل دا براؤزر", "پس منظر", "پس منظر دا رنگ", "رنگاں دی تھیم", "برش پری سیٹ", "برش دا قطر", "بلینڈ موڈ", "فائل دستیاب نئیں", "ایس تلاش نال میل کھاندی کوئی میڈیا نئیں۔", "وسائل لوڈ ہو رہے نیں…", "انتخاب صاف کرو", "اینیمیشن دا پس منظر", "اینیمیشن دا دورانیہ (سیکنڈ)", "اینیمیشن ایکسپورٹ فارمیٹ", "اینیمیشن فریم ریٹ", "اینیمیشن پلے ہیڈ", "اینیمیشن ٹائم لائن", "بیضوی شکل شامل کرو", "مستطیل شامل کرو", "متن شامل کرو", "سارا کینوس صاف کرو", "شروع کرن لئی کوئی ڈرائنگ ٹول چنو۔", "رنگ دی درستی", "برش / لکیر دی چوڑائی", "برش پری سیٹ دا ناں", "کینوس دے سائز دا پری سیٹ", "مرکز X", "مرکز Y", "رنگ دے پوائنٹ", "چنے ہوئے مارکر دا رنگ بدلو", "کوئی پری سیٹ چنو…", "چنݨ لئی کلک کرو۔ ناں بدلݨ لئی دو واری کلک کرو۔", "گروپ چنݨ لئی کلک کرو۔ ناں بدلݨ لئی دو واری کلک کرو۔", "کنٹراسٹ (0 توں 200%)", "پس منظر دا ڈبہ", "نوٹ شامل کرن لئی خالی خانے تے کلک کرو۔ لمبائی تے طاقت بدلݨ لئی نوٹ چنو۔", "پوائنٹ شامل کرن لئی لین تے کلک کرو۔ آٹومیشن دی شکل بناوݨ لئی پوائنٹس کھچو۔ پوائنٹ ہٹاوݨ لئی اوہدے تے رائٹ کلک کرو۔ قدراں پوائنٹس دے وچکار بدل دیاں نیں۔", "آڈیو سیٹنگز تہاڈے پروجیکٹ توں وکھریاں محفوظ ہوندیاں نیں۔", "اپنا پہلا کلپ بناوݨ لئی کوئی اثاثہ چنو تے چنے ہوئے بار وچ شامل کرو۔", "آڈیو اثاثہ چنو…", "چنو کہ رِپل ایڈٹ کنہاں ٹریکاں تے اثر کرے", "کلپ جانچݨ والا", "چینل ریک", "آڈیو کلپس", "بیک اپ محفوظ گاہ", "فولڈر چنو", "کلپ صاف کرو", "سانچہ لاگو کرو", "آٹومیشن لکھݨ دی ریکارڈنگ چالو کرو", "چنیا ہویا کلپ صاف کرو (واپس ہو سکدا اے)", "لین صاف کرو", "مکمل ہوئیاں چیزاں صاف کرو", "چنے ہوئے کی فریم توں اگلی کی فریم تک انٹرپولیشن کنٹرول کردا اے", "تبدیلیاں ساریاں چنیاں ہوئیاں، نظر آؤندیاں تے اَن لاک تہواں تے لاگو ہون گیاں۔ بلینڈ اثر ہٹاوݨ لئی Normal ورتو۔", "رنگ", "کمانڈز"],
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
    "Grid na gabay",
    "I-snap",
    "Punuin",
    "Guhit / Brotsa",
    "Parihaba",
    "Elipse",
    "Teksto",
    "Freehand na Brush",
    "Pambura"
  , "Isara", "Ilapat", "Silipin", "I-reset", "Tanggalin", "Kopyahin", "Idikit", "Alisin", "Palitan ang pangalan", "Piliin lahat", "Palakihin", "Paliitin", "Mag-import ng media", "Mga Setting", "Burahin at ilipat ang kasunod na mga clip", "Paikliin at ilipat ang kasunod na mga clip", "Grid ng mga nota", "Listahan ng mga clip", "Panghalo ng tunog", "Mga audio asset", "Histogram ng RGB", "Waveform ng liwanag", "Grap ng direksiyon ng kulay", "I-save", "I-save bilang", "Bago", "Buksan ang proyekto…", "Piliin", "Hatiin", "Gupitin", "Iakma", "Pangkatin", "Alisin sa pangkat", "I-duplicate", "Linisin", "Kaliwa", "Kanan", "Itaas", "Ibaba", "Gitna", "Lapad", "Taas", "Pagiging transparent", "Pag-ikot", "Tagal", "Kuadro", "Tipo ng titik", "Laki ng font", "Mga epekto", "Track ng media", "Landas ng galaw", "Mga katangian ng object", "Mga object", "Pangalan", "Anyo", "Sukat", "Laki", "Biswal", "Larawan", "Tunog", "Instrumento", "Awtomatikong kontrol", "I-mute ang napili", "I-unmute ang napili", "Metronomo", "Bilis ng tugtog", "Indayog (swing)", "Mag-record ng WAV", "I-export ang MIDI", "Unti-unting paglakas ng tunog", "Unti-unting paghina ng tunog", "Lakas ng tunog ng clip", "Mga epekto ng clip", "Handa na", "Aklatan ng media", "Uri ng media", "Pila ng mga ire-render", "Kasaysayan", "Pangalan · A hanggang Z", "I-import ang library", "I-export ang library", "I-save ang proyekto", "I-load ang proyekto", "Proyekto", "Lakas ng preview", "Posisyon ng playback", "I-quantize", "Magdagdag ng keyframe", "Tanggalin ang keyframe", "Tanggalin ang nota", "Tanggalin ang mga nota", "Kopyahin ang mga nota", "Idikit ang mga nota", "I-duplicate ang mga nota", "Pagpapakinis ng epekto", "Tagal ng clip (segundo)", "Posisyon sa timeline (segundo)", "Uri ng transition", "Tagal ng transition (segundo)", "Panimulang punto ng source (segundo)", "I-refresh", "Subukang muli", "I-link muli", "Alisin ang clip", "Alisin ang napili", "I-restore", "I-restore ang backup", "I-download ang MP4", "I-download ang WAV", "I-export ang MP4", "I-import ang iyong media", "Bagong animation project", "Buksan ang naka-save na lokal na proyekto", "I-save nang lokal ang kasalukuyang proyekto", "Maghanap sa media library", "Maghanap ng mga command at workspace...", "Maghanap ng mga file, format at uri…", "Maghanap ayon sa pangalan, uri o format…", "Walang laman ang canvas mo.", "Burahin ang pinili", "I-drag upang baguhin ang direksyon ng gradient", "Uri ng fill", "Pumunta sa simula", "Opacity ng layer", "Pananda", "I-refresh ang library", "I-refresh ang media library", "Alisin ang kasalukuyan", "I-save ang preset", "Mga naka-save na preset", "Aktibong hakbang", "Magdagdag ng marker sa playhead", "Magdagdag ng nae-edit na text title sa playhead", "Magdagdag ng parihaba, elipse o text object upang magsimula", "Magdagdag ng object upang gawin ang unang animation track at mga keyframe nito", "Magdagdag ng audio track", "Magdagdag ng keyframe sa napiling object", "Idagdag sa render queue", "Idagdag sa timeline", "Magdagdag ng visual track", "Alternatibong shortcut para sa redo", "MGA TAKTA", "TAKT", "PAGSISIMULA NG TUNOG", "PAGBITAW NG TUNOG", "MGA SLICE", "HAKBANG", "LAKAS NG NOTA", "LAKAS NG TUNOG", "Nagbabagong lakas ng tunog", "Lahat ng track", "+ Magdagdag ng takt", "+ Magdagdag ng color stop", "− Alisin ang takt", "◆ Idagdag / i-update sa playhead", "◆ Idagdag / i-update ang effect keyframe", "I-undo (Ctrl+Z)", "I-redo (Ctrl+Y)", "I-drag upang baguhin ang radius ng radial gradient", "I-drag upang ilipat ang gitna ng radial gradient", "Pag-ikot (degree)", "Mga mapagkukunan", "Browser ng mga mapagkukunan", "Background", "Kulay ng background", "Tema ng kulay", "Mga preset ng brush", "Diyametro ng brush", "Blend mode", "Hindi available ang file", "Walang media na tumutugma sa paghahanap na ito.", "Naglo-load ang mga mapagkukunan…", "I-clear ang pinili", "Background ng animation", "Tagal ng animation sa segundo", "Format ng pag-export ng animation", "Bilis ng frame ng animation", "Playhead ng animation", "Timeline ng animation", "Magdagdag ng ellipse", "Magdagdag ng parihaba", "Magdagdag ng teksto", "I-clear ang buong canvas", "Pumili ng drawing tool para makapagsimula.", "Pagwawasto ng kulay", "Lapad ng brush / guhit", "Pangalan ng preset ng brush", "Preset ng laki ng canvas", "Gitna X", "Gitna Y", "Mga color stop", "Palitan ang kulay ng napiling marker", "Pumili ng preset…", "I-click para piliin. I-double-click para palitan ang pangalan.", "I-click para piliin ang grupo. I-double-click para palitan ang pangalan.", "Contrast (0 hanggang 200%)", "Kahon ng background", "I-click ang bakanteng cell para magdagdag ng nota. Pumili ng nota para baguhin ang haba at velocity nito.", "I-click ang lane para magdagdag ng punto. I-drag ang mga punto para hubugin ang automation. I-right-click ang punto para alisin ito. Nag-i-interpolate ang mga value sa pagitan ng mga punto.", "Hinihiwalay ang pag-save ng mga setting ng audio sa iyong proyekto.", "Pumili ng asset at idagdag ito sa napiling bar para magawa ang una mong clip.", "Pumili ng audio asset…", "Piliin kung aling mga track ang maaapektuhan ng ripple edit", "Tagasuri ng clip", "Channel Rack", "Mga audio clip", "Imbakan ng backup", "Pumili ng folder", "I-clear ang clip", "Ilapat ang template", "I-aktibo ang pagre-record ng automation write", "I-clear ang napiling clip (maaaring i-undo)", "I-clear ang lane", "I-clear ang mga natapos na item", "Kinokontrol ang interpolation mula sa napiling keyframe papunta sa susunod", "Ilalapat ang mga pagbabago sa lahat ng napili, nakikita, at naka-unlock na layer. Gamitin ang Normal para alisin ang blend effect.", "Mga kulay", "Mga command"],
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
  , "மூடு", "பயன்படுத்து", "முன்னோட்டம்", "மீட்டமை", "நீக்கு", "நகலெடு", "ஒட்டு", "அகற்று", "பெயரை மாற்று", "அனைத்தையும் தேர்ந்தெடு", "பெரிதாக்கு", "சிறிதாக்கு", "மீடியாவை இறக்குமதி செய்", "அமைப்புகள்", "ரிப்பிள் நீக்கம்", "ரிப்பிள் ட்ரிம்", "பியானோ ரோல்", "பிளேலிஸ்ட்", "மிக்சர்", "ஒலி வளங்கள்", "RGB ஹிஸ்டோகிராம்", "லூமா அலைவடிவம்", "வெக்டர் ஸ்கோப்", "சேமி", "இவ்வாறு சேமி", "புதியது", "திட்டத்தைத் திற…", "தேர்ந்தெடு", "பிரி", "வெட்டு", "பொருத்து", "குழுவாக்கு", "குழுவிலிருந்து நீக்கு", "நகலாக்கு", "அழி", "இடது", "வலது", "மேல்", "கீழ்", "மையம்", "அகலம்", "உயரம்", "ஒளிபுகாமை", "சுழற்சி", "கால அளவு", "சட்டகம்", "எழுத்துரு", "எழுத்துரு அளவு", "விளைவுகள்", "பாதை", "இயக்கப் பாதை", "பொருள் பண்புகள்", "பொருள்கள்", "பெயர்", "வடிவம்", "அளவுகோல்", "அளவு", "காட்சி", "படம்", "ஒலி", "இசைக்கருவி", "தானியக்கம்", "தேர்ந்தெடுத்ததை ஒலியடக்கு", "தேர்ந்தெடுத்ததின் ஒலியடக்கத்தை நீக்கு", "மெட்ரோனோம்", "வேகம்", "ஸ்விங்", "WAV பதிவு செய்", "MIDI ஏற்றுமதி செய்", "மங்கலாகத் தொடங்கு", "மங்கலாக முடி", "கிளிப் ஒலி அளவு", "கிளிப் விளைவுகள்", "தயார்", "ஊடக நூலகம்", "ஊடக வகை", "ரெண்டர் வரிசை", "வரலாறு", "பெயர் · A முதல் Z வரை", "நூலகத்தை இறக்குமதி செய்", "நூலகத்தை ஏற்றுமதி செய்", "திட்டத்தைச் சேமி", "திட்டத்தை ஏற்று", "திட்டம்", "முன்னோட்ட ஒலி அளவு", "இயக்க நிலை", "குவாண்டைஸ்", "கீஃப்ரேமைச் சேர்", "கீஃப்ரேமை நீக்கு", "குறிப்பை நீக்கு", "குறிப்புகளை நீக்கு", "குறிப்புகளை நகலெடு", "குறிப்புகளை ஒட்டு", "குறிப்புகளை நகலாக்கு", "விளைவு மென்மையாக்கம்", "கிளிப் கால அளவு (விநாடிகள்)", "காலவரிசை இடம் (விநாடிகள்)", "மாற்ற வகை", "மாற்ற கால அளவு (விநாடிகள்)", "மூல தொடக்கப் புள்ளி (விநாடிகள்)", "புதுப்பி", "மீண்டும் முயற்சி செய்", "மீண்டும் இணை", "கிளிப்பை அகற்று", "தேர்ந்தெடுத்ததை அகற்று", "மீட்டமை", "காப்புப்பிரதியை மீட்டமை", "MP4 பதிவிறக்கு", "WAV பதிவிறக்கு", "MP4 ஏற்றுமதி செய்", "உங்கள் ஊடகத்தை இறக்குமதி செய்", "புதிய அசைவூட்டத் திட்டம்", "சேமித்த உள்ளூர் திட்டத்தைத் திற", "தற்போதைய திட்டத்தை உள்ளூரில் சேமி", "ஊடக நூலகத்தில் தேடு", "கட்டளைகள் மற்றும் பணியிடங்களில் தேடு...", "கோப்புகள், வடிவங்கள் மற்றும் வகைகளில் தேடு…", "பெயர், வகை அல்லது வடிவத்தின் அடிப்படையில் தேடு…", "உங்கள் வரைவுப்பலகை காலியாக உள்ளது.", "தேர்வை நீக்கு", "சாய்வு திசையை மாற்ற இழுக்கவும்", "நிரப்பு வகை", "தொடக்கத்திற்குச் செல்", "அடுக்கு ஒளிபுகாமை", "குறியீட்டாளர்", "நூலகத்தைப் புதுப்பி", "ஊடக நூலகத்தைப் புதுப்பி", "தற்போதையதை அகற்று", "முன்னமைவைச் சேமி", "சேமித்த முன்னமைவுகள்", "செயலில் உள்ள படி", "இயக்கத் தலைப்பில் குறியீட்டாளரைச் சேர்", "இயக்கத் தலைப்பில் திருத்தக்கூடிய உரைத் தலைப்பைச் சேர்", "தொடங்க செவ்வகம், நீள்வட்டம் அல்லது உரைப் பொருளைச் சேர்க்கவும்", "முதல் அசைவூட்டப் பாதை மற்றும் கீஃப்ரேம்களை உருவாக்க ஒரு பொருளைச் சேர்க்கவும்", "ஒலிப் பாதையைச் சேர்", "தேர்ந்தெடுத்த பொருளுக்குக் கீஃப்ரேமைச் சேர்", "ரெண்டர் வரிசையில் சேர்", "காலவரிசையில் சேர்", "காட்சிப் பாதையைச் சேர்", "மீண்டும் செய்வதற்கான மாற்று குறுக்குவழி", "அளவைகள்", "அளவை", "தொடக்கம்", "விடுவிப்பு", "துண்டுகள்", "படி", "வேகம்", "ஒலி அளவு", "அசையும் ஒலி அளவு", "அனைத்து பாதைகளும்", "+ அளவைச் சேர்", "+ வண்ண நிறுத்தத்தைச் சேர்", "− அளவை அகற்று", "◆ இயக்கத் தலைப்பில் சேர் / புதுப்பி", "◆ விளைவு கீஃப்ரேமைச் சேர் / புதுப்பி", "செயல்தவிர் (Ctrl+Z)", "மீண்டும் செய் (Ctrl+Y)", "ஆர ஆரச் சாய்வின் ஆரத்தை மாற்ற இழுக்கவும்", "ஆர ஆரச் சாய்வின் மையத்தை நகர்த்த இழுக்கவும்", "சுழற்சி (பாகைகள்)", "வளங்கள்", "வள உலாவி", "பின்னணி", "பின்னணி நிறம்", "வண்ணத் தீம்", "தூரிகை முன்னமைவுகள்", "தூரிகை விட்டம்", "கலப்பு முறை", "கோப்பு கிடைக்கவில்லை", "இந்தத் தேடலுக்குப் பொருந்தும் ஊடகம் இல்லை.", "வளங்கள் ஏற்றப்படுகின்றன…", "தேர்வை அழி", "அசைவூட்டத்தின் பின்னணி", "அசைவூட்ட நேரம் (வினாடிகள்)", "அசைவூட்ட ஏற்றுமதி வடிவம்", "அசைவூட்ட சட்டக வீதம்", "அசைவூட்ட இயக்கத் தலை", "அசைவூட்ட காலவரிசை", "நீள்வட்டத்தைச் சேர்", "செவ்வகத்தைச் சேர்", "உரையைச் சேர்", "முழு வரைவுப் பலகையையும் அழி", "தொடங்குவதற்கு ஒரு வரைதல் கருவியைத் தேர்ந்தெடுக்கவும்.", "வண்ணத் திருத்தம்", "தூரிகை / கோட்டின் அகலம்", "தூரிகை முன்னமைவின் பெயர்", "வரைவுப் பலகை அளவு முன்னமைவு", "மையம் X", "மையம் Y", "வண்ண நிறுத்தப் புள்ளிகள்", "தேர்ந்தெடுத்த குறியீட்டின் நிறத்தை மாற்று", "ஒரு முன்னமைவைத் தேர்ந்தெடு…", "தேர்ந்தெடுக்கச் சொடுக்கவும். பெயரை மாற்ற இருமுறை சொடுக்கவும்.", "குழுவைத் தேர்ந்தெடுக்கச் சொடுக்கவும். பெயரை மாற்ற இருமுறை சொடுக்கவும்.", "மாறுபாடு (0 முதல் 200% வரை)", "பின்னணிப் பெட்டி", "குறிப்பைச் சேர்க்க காலியான கலத்தில் சொடுக்கவும். அதன் நீளத்தையும் வேகத்தையும் திருத்த குறிப்பைத் தேர்ந்தெடுக்கவும்.", "புள்ளியைச் சேர்க்க பாதையில் சொடுக்கவும். தானியக்கத்தைக் வடிவமைக்க புள்ளிகளை இழுக்கவும். புள்ளியை அகற்ற அதில் வலது கிளிக் செய்யவும். புள்ளிகளுக்கு இடையே மதிப்புகள் இடைநிலையாக்கம் செய்யப்படும்.", "ஒலி அமைப்புகள் உங்கள் திட்டத்திலிருந்து தனியாகச் சேமிக்கப்படும்.", "உங்கள் முதல் கிளிப்பை உருவாக்க ஒரு வளத்தைத் தேர்ந்தெடுத்து தேர்ந்தெடுத்த அளவுக்கட்டத்தில் சேர்க்கவும்.", "ஒலி வளத்தைத் தேர்ந்தெடுக்கவும்…", "ரிப்பிள் திருத்தம் பாதிக்க வேண்டிய தடங்களைத் தேர்ந்தெடுக்கவும்", "கிளிப் ஆய்வி", "சேனல் அடுக்கு", "ஒலிக் கிளிப்புகள்", "காப்புப் பிரதி சேமிப்பகம்", "கோப்புறையைத் தேர்ந்தெடு", "கிளிப்பை அழி", "வார்ப்புருவைப் பயன்படுத்து", "தானியக்க எழுதுப் பதிவைச் செயல்படுத்து", "தேர்ந்தெடுத்த கிளிப்பை அழி (செயலை மீட்டெடுக்கலாம்)", "பாதையை அழி", "முடிந்த உருப்படிகளை அழி", "தேர்ந்தெடுத்த கீஃப்ரேமிலிருந்து அடுத்த கீஃப்ரேமிற்கான இடைநிலையாக்கத்தைக் கட்டுப்படுத்துகிறது", "தேர்ந்தெடுக்கப்பட்ட, தெரியும் மற்றும் பூட்டப்படாத அனைத்து அடுக்குகளுக்கும் மாற்றங்கள் பொருந்தும். கலப்பு விளைவை நீக்க Normal என்பதைப் பயன்படுத்தவும்.", "வண்ணங்கள்", "கட்டளைகள்"],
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
  , "關閉", "套用", "預覽", "重設", "刪除", "複製", "貼上", "移除", "重新命名", "全部選取", "放大", "縮小", "匯入媒體", "設定", "漣波刪除", "漣波修剪", "鋼琴卷軸", "播放清單", "混音器", "音訊資產", "RGB 直方圖", "亮度波形", "向量示波器", "儲存", "另存為", "新增", "開啟專案…", "選取", "分割", "剪下", "符合", "群組", "取消群組", "複製", "清除", "左", "右", "上", "下", "置中", "寬度", "高度", "不透明度", "旋轉", "持續時間", "影格", "字型", "字型大小", "效果", "音軌", "動作路徑", "物件屬性", "物件", "名稱", "格式", "縮放", "大小", "視覺", "圖片", "音訊", "樂器", "自動化", "將已選項目靜音", "取消已選項目靜音", "節拍器", "速度", "搖擺", "錄製 WAV", "匯出 MIDI", "淡入", "淡出", "片段增益", "片段效果", "就緒", "媒體庫", "媒體類型", "算圖佇列", "歷史紀錄", "名稱 · A 到 Z", "匯入媒體庫", "匯出媒體庫", "儲存專案", "載入專案", "專案", "預覽音量", "播放位置", "量化", "新增關鍵影格", "刪除關鍵影格", "刪除音符", "刪除音符", "複製音符", "貼上音符", "複製音符", "效果緩動", "片段長度（秒）", "時間軸位置（秒）", "轉場類型", "轉場長度（秒）", "來源起點（秒）", "重新整理", "重試", "重新連結", "移除片段", "移除已選項目", "還原", "還原備份", "下載 MP4", "下載 WAV", "匯出 MP4", "匯入媒體", "新增動畫專案", "開啟已儲存的本機專案", "將目前專案儲存到本機", "搜尋媒體庫", "搜尋指令及工作區...", "搜尋檔案、格式及類型…", "依名稱、類型或格式搜尋…", "畫布目前是空的。", "刪除選取項目", "拖曳以變更漸層方向", "填滿類型", "移至開頭", "圖層不透明度", "標記", "重新整理媒體庫", "重新整理媒體庫", "移除目前項目", "儲存預設", "已儲存的預設", "目前步驟", "在播放頭新增標記", "在播放頭新增可編輯文字標題", "新增矩形、橢圓或文字物件以開始", "新增物件以建立第一條動畫軌道及關鍵影格", "新增音訊軌道", "為所選物件新增關鍵影格", "加入算圖佇列", "新增至時間軸", "新增視覺軌道", "重做的替代快捷鍵", "小節數", "小節", "起音", "釋音", "切片", "步驟", "力度", "音量", "音量動畫", "所有音軌", "+ 新增小節", "+ 新增色標", "− 移除小節", "◆ 在播放頭新增 / 更新", "◆ 在播放頭新增 / 更新效果關鍵影格", "復原 (Ctrl+Z)", "重做 (Ctrl+Y)", "拖曳以變更放射漸層半徑", "拖曳以移動放射漸層中心", "旋轉（度）", "資源", "資源瀏覽器", "背景", "背景顏色", "色彩主題", "畫筆預設", "畫筆直徑", "混合模式", "檔案無法使用", "搵唔到符合呢個搜尋嘅媒體。", "正在載入資源…", "清除選取項目", "動畫背景", "動畫時長（秒）", "動畫匯出格式", "動畫影格率", "動畫播放頭", "動畫時間軸", "新增橢圓", "新增矩形", "新增文字", "清除整個畫布", "選擇繪圖工具開始。", "色彩校正", "畫筆 / 筆劃寬度", "畫筆預設名稱", "畫布尺寸預設", "中心 X", "中心 Y", "顏色漸變色標", "更改已選標記嘅顏色", "選擇預設…", "點擊選取。連點兩下重新命名。", "點擊選取群組。連點兩下重新命名。", "對比度（0 至 200%）", "背景方框", "撳空白格新增音符。選取音符即可編輯長度同力度。", "撳音軌新增控制點。拖動控制點調整自動化。喺控制點上按右鍵即可移除。控制點之間嘅數值會自動插值。", "音訊設定會同專案分開儲存。", "選擇素材並加入已選小節，即可建立第一個片段。", "選擇音訊素材…", "選擇要受漣漪編輯影響嘅音軌", "片段檢查器", "頻道架", "音訊片段", "備份庫", "選擇資料夾", "清除片段", "套用範本", "啟用自動化寫入錄製", "清除已選片段（可以復原）", "清除音軌", "清除已完成項目", "控制由已選關鍵影格到下一個關鍵影格嘅插值方式", "變更會套用到所有已選取、可見而且未鎖定嘅圖層。選擇「正常」即可移除混合效果。", "顏色", "指令"],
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
  , "关闭", "应用", "预览", "重设", "删除", "复制", "粘贴", "拿掉", "改名字", "全部选中", "放大", "缩小", "导入媒体", "设置", "波纹删除", "波纹修剪", "钢琴卷帘", "播放列表", "混音器", "音频素材", "RGB直方图", "亮度波形", "向量示波器", "保存", "另存为", "新建", "打开项目…", "选择", "分割", "剪切", "适合", "编组", "取消编组", "复制", "清除", "左", "右", "上", "下", "居中", "宽度", "高度", "不透明度", "旋转", "时长", "帧", "字体", "字号", "效果", "轨道", "运动路径", "对象属性", "对象", "名称", "格式", "缩放", "大小", "视觉", "图像", "音频", "乐器", "自动化", "静音选中项", "取消选中项静音", "节拍器", "速度", "摇摆", "录制 WAV", "导出 MIDI", "淡入", "淡出", "片段增益", "片段效果", "就绪", "媒体库", "媒体类型", "渲染队列", "历史记录", "名称 · A 到 Z", "导入库", "导出库", "保存项目", "加载项目", "项目", "预览音量", "播放位置", "量化", "添加关键帧", "删除关键帧", "删除音符", "删除音符", "复制音符", "粘贴音符", "复制音符组", "效果缓动", "片段时长（秒）", "时间线位置（秒）", "转场类型", "转场时长（秒）", "源入点（秒）", "刷新", "重试", "重新链接", "移除片段", "移除选中项", "恢复", "恢复备份", "下载 MP4", "下载 WAV", "导出 MP4", "导入媒体", "新建动画项目", "打开已保存的本地项目", "在本地保存当前项目", "搜索媒体库", "搜索命令和工作区...", "搜索文件、格式和类型…", "按名称、类型或格式搜索…", "画布是空的。", "删除选中项", "拖动来改变渐变方向", "填充类型", "转到开头", "图层不透明度", "标记", "刷新库", "刷新媒体库", "移除当前项", "保存预设", "已保存的预设", "当前步骤", "在播放头添加标记", "在播放头添加可编辑文本标题", "添加矩形、椭圆或文本对象开始", "添加对象来创建第一条动画轨道和关键帧", "添加音轨", "给选中对象添加关键帧", "添加到渲染队列", "添加到时间线", "添加视觉轨道", "重做的替代快捷键", "小节数", "小节", "起音", "释音", "切片", "步进", "力度", "音量", "音量动画", "所有轨道", "+ 添加小节", "+ 添加色标", "− 移除小节", "◆ 在播放头添加 / 更新", "◆ 在播放头添加 / 更新效果关键帧", "撤销 (Ctrl+Z)", "重做 (Ctrl+Y)", "拖动来改变径向渐变半径", "拖动来移动径向渐变中心", "旋转（度）", "资源", "资源浏览器", "背景", "背景颜色", "颜色主题", "画笔预设", "画笔直径", "混合模式", "文件不可用", "没有找到符合这次搜索的媒体。", "资源加载中…", "清除选中内容", "动画背景", "动画时长（秒）", "动画导出格式", "动画帧率", "动画播放头", "动画时间轴", "添加椭圆", "添加矩形", "添加文字", "清空整个画布", "选一个绘图工具开始。", "色彩校正", "画笔 / 描边宽度", "画笔预设名称", "画布尺寸预设", "中心 X", "中心 Y", "颜色渐变色标", "更改选中标记颜色", "选择一个预设…", "点一下选中。双击改名字。", "点一下选中分组。双击改名字。", "对比度（0 到 200%）", "背景框", "点空白格子添加音符。选中音符可以改长度和力度。", "点轨道添加控制点。拖动控制点调整自动化。右键点控制点可以删掉。控制点之间的数值会自动插值。", "音频设置会和项目分开保存。", "选一个素材加到选中的小节里，就能创建第一个片段。", "选择音频素材…", "选择涟漪编辑会影响哪些轨道", "片段检查器", "通道机架", "音频片段", "备份库", "选择文件夹", "清除片段", "应用模板", "启用自动化写入录制", "清除选中片段（可以撤销）", "清空轨道", "清除已完成项", "控制从选中的关键帧到下一个关键帧之间的插值方式", "更改会应用到所有选中、可见且未锁定的图层。选择“正常”可以移除混合效果。", "颜色", "命令"],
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
  , "بستن", "اعمال", "پیش‌نمایش", "بازنشانی", "حذف", "کپی", "جای‌گذاری", "برداشتن", "تغییر نام", "انتخاب همه", "بزرگ‌نمایی", "کوچک‌نمایی", "وارد کردن رسانه", "تنظیمات", "حذف موجی", "کوتاه‌سازی موجی", "پیانو رول", "فهرست پخش", "میکسر", "دارایی‌های صوتی", "هیستوگرام RGB", "شکل موج لوما", "بردارنگار", "ذخیره", "ذخیره با نام", "جدید", "باز کردن پروژه…", "انتخاب", "تقسیم", "برش", "متناسب‌سازی", "گروه‌بندی", "لغو گروه‌بندی", "تکثیر", "پاک‌کردن", "چپ", "راست", "بالا", "پایین", "وسط", "عرض", "ارتفاع", "کدری", "چرخش", "مدت", "فریم", "قلم", "اندازه قلم", "جلوه‌ها", "مسیر", "مسیر حرکت", "ویژگی‌های شیء", "اشیا", "نام", "قالب", "مقیاس", "اندازه", "دیداری", "تصویر", "صدا", "ساز", "خودکارسازی", "بی‌صدا کردن موارد انتخاب‌شده", "لغو بی‌صدا کردن موارد انتخاب‌شده", "مترونوم", "سرعت", "سوئینگ", "ضبط WAV", "خروجی MIDI", "محو تدریجی ورودی", "محو تدریجی خروجی", "بهره کلیپ", "جلوه‌های کلیپ", "آماده", "کتابخانه رسانه", "نوع رسانه", "صف رندر", "تاریخچه", "نام · A تا Z", "وارد کردن کتابخانه", "خروجی گرفتن از کتابخانه", "ذخیره پروژه", "بارگذاری پروژه", "پروژه", "صدای پیش‌نمایش", "موقعیت پخش", "کوانتیزه", "افزودن کی‌فریم", "حذف کی‌فریم", "حذف نت", "حذف نت‌ها", "کپی نت‌ها", "جای‌گذاری نت‌ها", "تکثیر نت‌ها", "نرم‌سازی جلوه", "مدت کلیپ (ثانیه)", "موقعیت خط زمان (ثانیه)", "نوع گذار", "مدت گذار (ثانیه)", "نقطه ورود منبع (ثانیه)", "تازه‌سازی", "تلاش دوباره", "پیوند مجدد", "حذف کلیپ", "حذف موارد انتخاب‌شده", "بازیابی", "بازیابی نسخه پشتیبان", "بارگیری MP4", "بارگیری WAV", "خروجی MP4", "وارد کردن رسانه شما", "پروژه انیمیشن جدید", "باز کردن پروژه محلی ذخیره‌شده", "ذخیره محلی پروژه فعلی", "جستجو در کتابخانه رسانه", "جستجوی فرمان‌ها و محیط‌های کاری...", "جستجوی فایل‌ها، قالب‌ها و انواع…", "جستجو بر اساس نام، نوع یا قالب…", "بوم شما خالی است.", "حذف انتخاب", "برای تغییر جهت گرادیان بکشید", "نوع پُرکردن", "رفتن به ابتدا", "کدری لایه", "نشانگر", "تازه‌سازی کتابخانه", "تازه‌سازی کتابخانه رسانه", "حذف مورد فعلی", "ذخیره پیش‌تنظیم", "پیش‌تنظیم‌های ذخیره‌شده", "گام فعال", "افزودن نشانگر در محل پخش", "افزودن عنوان متنی قابل ویرایش در محل پخش", "برای شروع یک مستطیل، بیضی یا شیء متنی اضافه کنید", "برای ساخت نخستین مسیر انیمیشن و فریم‌های کلیدی آن یک شیء اضافه کنید", "افزودن مسیر صوتی", "افزودن فریم کلیدی به شیء انتخاب‌شده", "افزودن به صف رندر", "افزودن به خط زمان", "افزودن مسیر بصری", "میانبر جایگزین برای انجام مجدد", "میزان‌ها", "میزان", "حمله", "رهاسازی", "برش‌ها", "گام", "شدت نت", "بلندی صدا", "بلندی صدای متحرک", "همه مسیرها", "+ افزودن میزان", "+ افزودن توقف رنگ", "− حذف میزان", "◆ افزودن / به‌روزرسانی در محل پخش", "◆ افزودن / به‌روزرسانی فریم کلیدی جلوه", "واگرد (Ctrl+Z)", "ازنو (Ctrl+Y)", "برای تغییر شعاع گرادیان شعاعی بکشید", "برای جابه‌جایی مرکز گرادیان شعاعی بکشید", "چرخش (درجه)", "منابع", "مرورگر منابع", "پس‌زمینه", "رنگ پس‌زمینه", "پوستهٔ رنگ", "پیش‌تنظیم‌های قلم‌مو", "قطر قلم‌مو", "حالت ترکیب", "فایل در دسترس نیست", "هیچ رسانه‌ای با این جست‌وجو مطابقت ندارد.", "منابع در حال بارگذاری‌اند…", "پاک کردن گزینش", "پس‌زمینهٔ پویانمایی", "مدت پویانمایی به ثانیه", "قالب خروجی پویانمایی", "نرخ فریم پویانمایی", "نشانگر پخش پویانمایی", "خط زمانی پویانمایی", "افزودن بیضی", "افزودن مستطیل", "افزودن متن", "پاک کردن کل بوم", "برای شروع یک ابزار رسم انتخاب کنید.", "اصلاح رنگ", "ضخامت قلم‌مو / خط", "نام پیش‌تنظیم قلم‌مو", "پیش‌تنظیم اندازهٔ بوم", "مرکز X", "مرکز Y", "نقاط توقف رنگ", "تغییر رنگ نشانگر انتخاب‌شده", "یک پیش‌تنظیم انتخاب کنید…", "برای انتخاب کلیک کنید. برای تغییر نام دوبار کلیک کنید.", "برای انتخاب گروه کلیک کنید. برای تغییر نام دوبار کلیک کنید.", "کنتراست (۰ تا ۲۰۰٪)", "کادر پس‌زمینه", "برای افزودن نت روی خانهٔ خالی کلیک کنید. برای ویرایش طول و شدت نت، آن را انتخاب کنید.", "برای افزودن نقطه روی خط کلیک کنید. برای شکل دادن به خودکارسازی، نقاط را بکشید. برای حذف یک نقطه روی آن راست‌کلیک کنید. مقادیر بین نقاط درون‌یابی می‌شوند.", "تنظیمات صدا جدا از پروژهٔ شما ذخیره می‌شوند.", "برای ساخت اولین کلیپ، یک منبع انتخاب کنید و آن را به میزان انتخاب‌شده اضافه کنید.", "انتخاب منبع صوتی…", "مشخص کنید ویرایش ریپل روی کدام ترک‌ها اثر بگذارد", "بازرس کلیپ", "رک کانال‌ها", "کلیپ‌های صوتی", "مخزن نسخهٔ پشتیبان", "انتخاب پوشه", "پاک کردن کلیپ", "اعمال قالب", "فعال‌سازی ضبط نوشتن خودکارسازی", "پاک کردن کلیپ انتخاب‌شده (قابل بازگشت)", "پاک کردن خط", "پاک کردن موارد تکمیل‌شده", "درون‌یابی از فریم کلیدی انتخاب‌شده تا فریم بعدی را کنترل می‌کند", "تغییرات روی همهٔ لایه‌های انتخاب‌شده، قابل‌مشاهده و قفل‌نشده اعمال می‌شوند. برای حذف جلوهٔ ترکیب، حالت عادی را انتخاب کنید.", "رنگ‌ها", "فرمان‌ها"],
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
  , "닫기", "적용", "미리보기", "초기화", "삭제", "복사", "붙여넣기", "제거", "이름 변경", "모두 선택", "확대", "축소", "미디어 가져오기", "설정", "리플 삭제", "리플 트림", "피아노 롤", "재생목록", "믹서", "오디오 에셋", "RGB 히스토그램", "루마 파형", "벡터스코프", "저장", "다른 이름으로 저장", "새로 만들기", "프로젝트 열기…", "선택", "분할", "잘라내기", "맞춤", "그룹화", "그룹 해제", "복제", "지우기", "왼쪽", "오른쪽", "위", "아래", "가운데", "너비", "높이", "불투명도", "회전", "기간", "프레임", "글꼴", "글꼴 크기", "효과", "트랙", "모션 경로", "개체 속성", "개체", "이름", "형식", "배율", "크기", "시각", "이미지", "오디오", "악기", "자동화", "선택 항목 음소거", "선택 항목 음소거 해제", "메트로놈", "템포", "스윙", "WAV 녹음", "MIDI 내보내기", "페이드 인", "페이드 아웃", "클립 게인", "클립 효과", "준비 완료", "미디어 라이브러리", "미디어 유형", "렌더링 대기열", "기록", "이름 · A부터 Z", "라이브러리 가져오기", "라이브러리 내보내기", "프로젝트 저장", "프로젝트 불러오기", "프로젝트", "미리보기 볼륨", "재생 위치", "양자화", "키프레임 추가", "키프레임 삭제", "음표 삭제", "음표 삭제", "음표 복사", "음표 붙여넣기", "음표 복제", "효과 이징", "클립 길이(초)", "타임라인 위치(초)", "전환 유형", "전환 길이(초)", "소스 시작 지점(초)", "새로고침", "다시 시도", "다시 연결", "클립 제거", "선택 항목 제거", "복원", "백업 복원", "MP4 다운로드", "WAV 다운로드", "MP4 내보내기", "미디어 가져오기", "새 애니메이션 프로젝트", "저장된 로컬 프로젝트 열기", "현재 프로젝트를 로컬에 저장", "미디어 라이브러리 검색", "명령 및 작업 공간 검색...", "파일, 형식 및 유형 검색…", "이름, 유형 또는 형식으로 검색…", "캔버스가 비어 있습니다.", "선택 항목 삭제", "드래그하여 그라데이션 방향 변경", "채우기 유형", "시작으로 이동", "레이어 불투명도", "마커", "라이브러리 새로고침", "미디어 라이브러리 새로고침", "현재 항목 제거", "프리셋 저장", "저장된 프리셋", "활성 단계", "재생 헤드에 마커 추가", "재생 헤드에 편집 가능한 텍스트 제목 추가", "시작하려면 사각형, 타원 또는 텍스트 개체를 추가하세요", "첫 애니메이션 트랙과 키프레임을 만들 개체를 추가하세요", "오디오 트랙 추가", "선택한 개체에 키프레임 추가", "렌더링 대기열에 추가", "타임라인에 추가", "비주얼 트랙 추가", "다시 실행 대체 단축키", "마디 수", "마디", "어택", "릴리스", "슬라이스", "단계", "벨로시티", "볼륨", "애니메이션 볼륨", "모든 트랙", "+ 마디 추가", "+ 색상 정지점 추가", "− 마디 제거", "◆ 재생 헤드에 추가 / 업데이트", "◆ 재생 헤드에 효과 키프레임 추가 / 업데이트", "실행 취소 (Ctrl+Z)", "다시 실행 (Ctrl+Y)", "드래그하여 방사형 그라데이션 반경 변경", "드래그하여 방사형 그라데이션 중심 이동", "회전 (도)", "에셋", "에셋 브라우저", "배경", "배경색", "색상 테마", "브러시 프리셋", "브러시 지름", "혼합 모드", "파일을 사용할 수 없음", "검색과 일치하는 미디어가 없습니다.", "에셋 로드 중…", "선택 항목 지우기", "애니메이션 배경", "애니메이션 길이(초)", "애니메이션 내보내기 형식", "애니메이션 프레임 속도", "애니메이션 재생 헤드", "애니메이션 타임라인", "타원 추가", "사각형 추가", "텍스트 추가", "캔버스 전체 지우기", "시작하려면 그리기 도구를 선택하세요.", "색상 보정", "브러시 / 선 두께", "브러시 프리셋 이름", "캔버스 크기 프리셋", "중심 X", "중심 Y", "색상 정지점", "선택한 마커 색상 변경", "프리셋 선택…", "클릭하여 선택하고, 두 번 클릭하여 이름을 변경하세요.", "클릭하여 그룹을 선택하고, 두 번 클릭하여 이름을 변경하세요.", "대비(0~200%)", "배경 상자", "빈 셀을 클릭해 음표를 추가하세요. 음표를 선택하면 길이와 세기를 편집할 수 있습니다.", "레인을 클릭해 포인트를 추가하세요. 포인트를 드래그해 자동화를 조정하세요. 포인트를 삭제하려면 마우스 오른쪽 버튼을 클릭하세요. 포인트 사이의 값은 보간됩니다.", "오디오 설정은 프로젝트와 별도로 저장됩니다.", "에셋을 선택해 선택한 마디에 추가하면 첫 클립을 만들 수 있습니다.", "오디오 에셋 선택…", "리플 편집의 영향을 받을 트랙을 선택하세요", "클립 검사기", "채널 랙", "오디오 클립", "백업 보관함", "폴더 선택", "클립 지우기", "템플릿 적용", "자동화 쓰기 녹음 활성화", "선택한 클립 지우기(실행 취소 가능)", "레인 지우기", "완료된 항목 지우기", "선택한 키프레임에서 다음 키프레임까지의 보간을 제어합니다", "변경 사항은 선택되고 표시되며 잠기지 않은 모든 레이어에 적용됩니다. 혼합 효과를 제거하려면 보통을 선택하세요.", "색상", "명령"],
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
  , "ዝጋ", "ተግብር", "ቅድመ እይታ", "ዳግም አስጀምር", "ሰርዝ", "ቅዳ", "ለጥፍ", "አስወግድ", "ስም ቀይር", "ሁሉንም ምረጥ", "አስፋ", "አሳንስ", "ሚዲያ አስገባ", "ቅንብሮች", "ሪፕል ሰርዝ", "ሪፕል ቁረጥ", "ፒያኖ ሮል", "የማጫወቻ ዝርዝር", "ሚክሰር", "የድምፅ ንብረቶች", "RGB ሂስቶግራም", "የሉማ ሞገድ", "ቬክተርስኮፕ", "አስቀምጥ", "በሌላ ስም አስቀምጥ", "አዲስ", "ፕሮጀክት ክፈት…", "ምረጥ", "ክፈል", "ቁረጥ", "አስማማ", "በቡድን አድርግ", "ቡድን ፍታ", "ድገም", "አጽዳ", "ግራ", "ቀኝ", "ላይ", "ታች", "መሃል", "ስፋት", "ቁመት", "ግልጽነት", "ማዞር", "ቆይታ", "ፍሬም", "ቅርጸ ቁምፊ", "የቅርጸ ቁምፊ መጠን", "ተፅዕኖዎች", "ትራክ", "የእንቅስቃሴ መንገድ", "የነገር ባህሪያት", "ነገሮች", "ስም", "ቅርጸት", "ሚዛን", "መጠን", "ምስላዊ", "ምስል", "ድምፅ", "የሙዚቃ መሣሪያ", "ራስ-ሰር ቁጥጥር", "የተመረጠውን ድምፅ ዝጋ", "የተመረጠውን ድምፅ ክፈት", "ሜትሮኖም", "ፍጥነት", "ስዊንግ", "WAV ቅዳ", "MIDI ላክ", "ቀስ ብሎ ድምፅ ጀምር", "ቀስ ብሎ ድምፅ ጨርስ", "የክሊፕ ድምፅ መጠን", "የክሊፕ ተፅዕኖዎች", "ዝግጁ", "የሚዲያ ቤተ-መጽሐፍት", "የሚዲያ አይነት", "የማቀናበሪያ ወረፋ", "ታሪክ", "ስም · A እስከ Z", "ቤተ-መጽሐፍት አስገባ", "ቤተ-መጽሐፍት ላክ", "ፕሮጀክት አስቀምጥ", "ፕሮጀክት ጫን", "ፕሮጀክት", "የቅድመ እይታ ድምፅ", "የማጫወቻ ቦታ", "መጠን አስተካክል", "ቁልፍ ፍሬም ጨምር", "ቁልፍ ፍሬም ሰርዝ", "ማስታወሻ ሰርዝ", "ማስታወሻዎችን ሰርዝ", "ማስታወሻዎችን ቅዳ", "ማስታወሻዎችን ለጥፍ", "ማስታወሻዎችን ድገም", "የውጤት ማለስለስ", "የክሊፕ ቆይታ (ሰከንዶች)", "የጊዜ መስመር ቦታ (ሰከንዶች)", "የሽግግር አይነት", "የሽግግር ቆይታ (ሰከንዶች)", "የምንጭ መጀመሪያ ነጥብ (ሰከንዶች)", "አድስ", "እንደገና ሞክር", "እንደገና አገናኝ", "ክሊፕ አስወግድ", "የተመረጠውን አስወግድ", "መልስ", "የመጠባበቂያ ቅጂን መልስ", "MP4 አውርድ", "WAV አውርድ", "MP4 ላክ", "ሚዲያዎን አስገባ", "አዲስ የእንቅስቃሴ ፕሮጀክት", "የተቀመጠ የአካባቢ ፕሮጀክት ክፈት", "የአሁኑን ፕሮጀክት በአካባቢው አስቀምጥ", "የሚዲያ ቤተ-መጽሐፍት ፈልግ", "ትእዛዞችን እና የሥራ ቦታዎችን ፈልግ...", "ፋይሎችን፣ ቅርጸቶችን እና አይነቶችን ፈልግ…", "በስም፣ በአይነት ወይም በቅርጸት ፈልግ…", "የእርስዎ ሸራ ባዶ ነው።", "የተመረጠውን ሰርዝ", "የቀለም ሽግግር አቅጣጫን ለመቀየር ይጎትቱ", "የመሙያ አይነት", "ወደ መጀመሪያ ሂድ", "የንብርብር ግልጽነት", "ማርከር", "ቤተ-መጽሐፍትን አድስ", "የሚዲያ ቤተ-መጽሐፍትን አድስ", "የአሁኑን አስወግድ", "ቅድመ ቅንብር አስቀምጥ", "የተቀመጡ ቅድመ ቅንብሮች", "ንቁ ደረጃ", "በማጫወቻ ቦታ ላይ ማርከር ጨምር", "በማጫወቻ ቦታ ላይ ሊስተካከል የሚችል የጽሑፍ ርዕስ ጨምር", "ለመጀመር አራት ማዕዘን፣ ሞላላ ወይም የጽሑፍ ነገር ጨምር", "የመጀመሪያውን የእንቅስቃሴ ትራክ እና ቁልፍ ፍሬሞች ለመፍጠር ነገር ጨምር", "የድምፅ ትራክ ጨምር", "ለተመረጠው ነገር ቁልፍ ፍሬም ጨምር", "ወደ ማቀናበሪያ ወረፋ ጨምር", "ወደ የጊዜ መስመር ጨምር", "የምስል ትራክ ጨምር", "ለድጋሚ ማድረግ አማራጭ አቋራጭ", "መለኪያዎች", "መለኪያ", "ጥቃት", "መልቀቅ", "ቁርጥራጮች", "ደረጃ", "የኖት ጥንካሬ", "ድምፅ", "እንቅስቃሴ ያለው ድምፅ", "ሁሉም ትራኮች", "+ መለኪያ ጨምር", "+ የቀለም ማቆሚያ ጨምር", "− መለኪያ አስወግድ", "◆ በማጫወቻ ቦታ ላይ ጨምር / አዘምን", "◆ የውጤት ቁልፍ ፍሬም ጨምር / አዘምን", "ተመለስ (Ctrl+Z)", "ድገም (Ctrl+Y)", "የራዲያል ቀለም ሽግግር ራዲየስን ለመቀየር ይጎትቱ", "የራዲያል ቀለም ሽግግር ማዕከሉን ለማንቀሳቀስ ይጎትቱ", "ማዞር (ዲግሪ)", "ሀብቶች", "የሀብት አሳሽ", "ጀርባ", "የጀርባ ቀለም", "የቀለም ገጽታ", "የብሩሽ ቅድመ ቅንብሮች", "የብሩሽ ዲያሜትር", "የቀለም ማደባለቅ ሁነታ", "ፋይሉ አይገኝም", "ከዚህ ፍለጋ ጋር የሚዛመድ ሚዲያ የለም።", "ሀብቶች በመጫን ላይ…", "ምርጫውን አጽዳ", "የእንቅስቃሴ ጀርባ", "የእንቅስቃሴ ቆይታ በሰከንዶች", "የእንቅስቃሴ የውጪ ማውጫ ቅርጸት", "የእንቅስቃሴ የፍሬም ፍጥነት", "የእንቅስቃሴ ማጫወቻ ጠቋሚ", "የእንቅስቃሴ የጊዜ መስመር", "ሞላላ ጨምር", "አራት ማዕዘን ጨምር", "ጽሑፍ ጨምር", "ሙሉውን ሸራ አጽዳ", "ለመጀመር የስዕል መሣሪያ ይምረጡ።", "የቀለም ማስተካከያ", "የብሩሽ / የመስመር ስፋት", "የብሩሽ ቅድመ ቅንብር ስም", "የሸራ መጠን ቅድመ ቅንብር", "መሃል X", "መሃል Y", "የቀለም ማቆሚያ ነጥቦች", "የተመረጠውን ምልክት ቀለም ቀይር", "ቅድመ ቅንብር ምረጥ…", "ለመምረጥ ጠቅ ያድርጉ። ስሙን ለመቀየር ሁለት ጊዜ ጠቅ ያድርጉ።", "ቡድኑን ለመምረጥ ጠቅ ያድርጉ። ስሙን ለመቀየር ሁለት ጊዜ ጠቅ ያድርጉ።", "ንፅፅር (0 እስከ 200%)", "የጀርባ ሳጥን", "ማስታወሻ ለመጨመር ባዶ ሳጥን ላይ ጠቅ ያድርጉ። ርዝመቱንና ጥንካሬውን ለማስተካከል ማስታወሻውን ይምረጡ።", "ነጥብ ለመጨመር በመስመሩ ላይ ጠቅ ያድርጉ። አውቶሜሽኑን ለመቅረጽ ነጥቦቹን ይጎትቱ። ነጥቡን ለማስወገድ በቀኝ ጠቅ ያድርጉ። እሴቶቹ በነጥቦቹ መካከል ይገመታሉ።", "የድምጽ ቅንብሮች ከፕሮጀክትዎ ተለይተው ይቀመጣሉ።", "የመጀመሪያ ክሊፕዎን ለመፍጠር አንድ ሀብት ይምረጡና ወደ ተመረጠው መለኪያ ይጨምሩ።", "የድምጽ ሀብት ይምረጡ…", "በሪፕል ማስተካከያ የሚነኩ ትራኮችን ይምረጡ", "የክሊፕ መመርመሪያ", "የቻናል መደርደሪያ", "የድምጽ ክሊፖች", "የመጠባበቂያ ማከማቻ", "አቃፊ ይምረጡ", "ክሊፑን አጽዳ", "አብነት ተግብር", "የአውቶሜሽን ጽሕፈት ቀረጻን አንቃ", "የተመረጠውን ክሊፕ አጽዳ (መተው ይቻላል)", "መስመሩን አጽዳ", "የተጠናቀቁ ንጥሎችን አጽዳ", "ከተመረጠው ቁልፍ ፍሬም ወደ ቀጣዩ ያለውን ግምታዊ ለውጥ ይቆጣጠራል", "ለውጦቹ በተመረጡ፣ በሚታዩና በማይቆለፉ ሁሉም ንብርብሮች ላይ ይተገበራሉ። የቀለም ቅልቅል ተፅዕኖን ለማስወገድ Normal ይጠቀሙ።", "ቀለሞች", "ትእዛዞች"],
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
  , "ปิด", "ใช้", "ดูตัวอย่าง", "รีเซ็ต", "ลบ", "คัดลอก", "วาง", "เอาออก", "เปลี่ยนชื่อ", "เลือกทั้งหมด", "ขยาย", "ย่อ", "นำเข้าสื่อ", "การตั้งค่า", "ลบแบบเลื่อน", "ตัดแบบเลื่อน", "เปียโนโรล", "เพลย์ลิสต์", "มิกเซอร์", "ไฟล์เสียง", "ฮิสโตแกรม RGB", "รูปคลื่นความสว่าง", "เวกเตอร์สโคป", "บันทึก", "บันทึกเป็น", "ใหม่", "เปิดโปรเจกต์…", "เลือก", "แยก", "ตัด", "พอดี", "จัดกลุ่ม", "ยกเลิกกลุ่ม", "ทำซ้ำ", "ล้าง", "ซ้าย", "ขวา", "บน", "ล่าง", "กึ่งกลาง", "ความกว้าง", "ความสูง", "ความทึบ", "การหมุน", "ระยะเวลา", "เฟรม", "แบบอักษร", "ขนาดแบบอักษร", "เอฟเฟกต์", "แทร็ก", "เส้นทางการเคลื่อนไหว", "คุณสมบัติวัตถุ", "วัตถุ", "ชื่อ", "รูปแบบ", "มาตราส่วน", "ขนาด", "ภาพ", "รูปภาพ", "เสียง", "เครื่องดนตรี", "ระบบอัตโนมัติ", "ปิดเสียงรายการที่เลือก", "เปิดเสียงรายการที่เลือก", "เครื่องเคาะจังหวะ", "จังหวะ", "สวิง", "บันทึก WAV", "ส่งออก MIDI", "เฟดเข้า", "เฟดออก", "เกนของคลิป", "เอฟเฟกต์ของคลิป", "พร้อม", "คลังสื่อ", "ประเภทสื่อ", "คิวเรนเดอร์", "ประวัติ", "ชื่อ · A ถึง Z", "นำเข้าคลัง", "ส่งออกคลัง", "บันทึกโปรเจกต์", "โหลดโปรเจกต์", "โปรเจกต์", "ระดับเสียงตัวอย่าง", "ตำแหน่งการเล่น", "ควอนไทซ์", "เพิ่มคีย์เฟรม", "ลบคีย์เฟรม", "ลบโน้ต", "ลบโน้ต", "คัดลอกโน้ต", "วางโน้ต", "ทำซ้ำโน้ต", "ปรับการเปลี่ยนเอฟเฟกต์", "ระยะเวลาคลิป (วินาที)", "ตำแหน่งไทม์ไลน์ (วินาที)", "ประเภทการเปลี่ยนฉาก", "ระยะเวลาการเปลี่ยนฉาก (วินาที)", "จุดเริ่มต้นของแหล่งที่มา (วินาที)", "รีเฟรช", "ลองอีกครั้ง", "เชื่อมโยงใหม่", "นำคลิปออก", "นำรายการที่เลือกออก", "กู้คืน", "กู้คืนข้อมูลสำรอง", "ดาวน์โหลด MP4", "ดาวน์โหลด WAV", "ส่งออก MP4", "นำเข้าสื่อของคุณ", "โปรเจกต์แอนิเมชันใหม่", "เปิดโปรเจกต์ในเครื่องที่บันทึกไว้", "บันทึกโปรเจกต์ปัจจุบันไว้ในเครื่อง", "ค้นหาในคลังสื่อ", "ค้นหาคำสั่งและพื้นที่ทำงาน...", "ค้นหาไฟล์ รูปแบบ และประเภท…", "ค้นหาตามชื่อ ประเภท หรือรูปแบบ…", "แคนวาสของคุณว่างเปล่า", "ลบรายการที่เลือก", "ลากเพื่อเปลี่ยนทิศทางการไล่ระดับสี", "ประเภทการเติม", "ไปยังจุดเริ่มต้น", "ความทึบของเลเยอร์", "เครื่องหมาย", "รีเฟรชคลัง", "รีเฟรชคลังสื่อ", "นำรายการปัจจุบันออก", "บันทึกค่าที่ตั้งไว้", "ค่าที่ตั้งไว้ที่บันทึกแล้ว", "ขั้นตอนที่ใช้งานอยู่", "เพิ่มเครื่องหมายที่ตำแหน่งหัวเล่น", "เพิ่มชื่อข้อความที่แก้ไขได้ที่ตำแหน่งหัวเล่น", "เพิ่มสี่เหลี่ยม วงรี หรือวัตถุข้อความเพื่อเริ่มต้น", "เพิ่มวัตถุเพื่อสร้างแทร็กแอนิเมชันและคีย์เฟรมแรก", "เพิ่มแทร็กเสียง", "เพิ่มคีย์เฟรมให้วัตถุที่เลือก", "เพิ่มลงในคิวเรนเดอร์", "เพิ่มลงในไทม์ไลน์", "เพิ่มแทร็กภาพ", "ปุ่มลัดทางเลือกสำหรับทำซ้ำ", "ห้องเพลง", "ห้องเพลง", "เริ่มเสียง", "ปล่อยเสียง", "ชิ้นเสียง", "ขั้น", "ความแรงโน้ต", "ระดับเสียง", "ระดับเสียงแบบเคลื่อนไหว", "แทร็กทั้งหมด", "+ เพิ่มห้องเพลง", "+ เพิ่มจุดสี", "− ลบห้องเพลง", "◆ เพิ่ม / อัปเดตที่ตำแหน่งหัวเล่น", "◆ เพิ่ม / อัปเดตคีย์เฟรมเอฟเฟกต์", "เลิกทำ (Ctrl+Z)", "ทำซ้ำ (Ctrl+Y)", "ลากเพื่อเปลี่ยนรัศมีของการไล่ระดับสีแบบรัศมี", "ลากเพื่อย้ายจุดศูนย์กลางของการไล่ระดับสีแบบรัศมี", "การหมุน (องศา)", "ทรัพยากร", "เบราว์เซอร์ทรัพยากร", "พื้นหลัง", "สีพื้นหลัง", "ธีมสี", "พรีเซ็ตแปรง", "เส้นผ่านศูนย์กลางแปรง", "โหมดผสมสี", "ไม่พบไฟล์", "ไม่มีสื่อที่ตรงกับการค้นหานี้", "กำลังโหลดทรัพยากร…", "ล้างรายการที่เลือก", "พื้นหลังภาพเคลื่อนไหว", "ระยะเวลาภาพเคลื่อนไหว (วินาที)", "รูปแบบส่งออกภาพเคลื่อนไหว", "อัตราเฟรมภาพเคลื่อนไหว", "หัวเล่นภาพเคลื่อนไหว", "ไทม์ไลน์ภาพเคลื่อนไหว", "เพิ่มวงรี", "เพิ่มสี่เหลี่ยมผืนผ้า", "เพิ่มข้อความ", "ล้างพื้นที่วาดทั้งหมด", "เลือกเครื่องมือวาดเพื่อเริ่มต้น", "การปรับแก้สี", "ความกว้างของแปรง / เส้น", "ชื่อพรีเซ็ตแปรง", "พรีเซ็ตขนาดพื้นที่วาด", "จุดกึ่งกลาง X", "จุดกึ่งกลาง Y", "จุดหยุดสี", "เปลี่ยนสีเครื่องหมายที่เลือก", "เลือกพรีเซ็ต…", "คลิกเพื่อเลือก ดับเบิลคลิกเพื่อเปลี่ยนชื่อ", "คลิกเพื่อเลือกกลุ่ม ดับเบิลคลิกเพื่อเปลี่ยนชื่อ", "คอนทราสต์ (0 ถึง 200%)", "กรอบพื้นหลัง", "คลิกเซลล์ว่างเพื่อเพิ่มโน้ต เลือกโน้ตเพื่อแก้ไขความยาวและความแรง", "คลิกเลนเพื่อเพิ่มจุด ลากจุดเพื่อปรับรูปร่างระบบอัตโนมัติ คลิกขวาที่จุดเพื่อลบ ค่าในระหว่างจุดจะถูกคำนวณแทรกให้อัตโนมัติ", "การตั้งค่าเสียงจะถูกบันทึกแยกจากโปรเจกต์ของคุณ", "เลือกทรัพยากรแล้วเพิ่มลงในห้องเพลงที่เลือกเพื่อสร้างคลิปแรกของคุณ", "เลือกทรัพยากรเสียง…", "เลือกแทร็กที่จะได้รับผลจากการแก้ไขแบบ Ripple", "ตัวตรวจสอบคลิป", "ชั้นวางแชนเนล", "คลิปเสียง", "คลังข้อมูลสำรอง", "เลือกโฟลเดอร์", "ล้างคลิป", "ใช้เทมเพลต", "เปิดใช้งานการบันทึกการเขียนระบบอัตโนมัติ", "ล้างคลิปที่เลือก (เลิกทำได้)", "ล้างเลน", "ล้างรายการที่เสร็จแล้ว", "ควบคุมการประมาณค่าระหว่างคีย์เฟรมที่เลือกไปยังคีย์เฟรมถัดไป", "การเปลี่ยนแปลงจะมีผลกับเลเยอร์ทั้งหมดที่เลือก มองเห็น และไม่ได้ล็อก ใช้ Normal เพื่อลบเอฟเฟกต์การผสมสี", "สี", "คำสั่ง"]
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
