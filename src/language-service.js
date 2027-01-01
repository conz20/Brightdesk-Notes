'use strict';

const BUILTIN_LANGUAGES = [
  { code: 'en-AU', name: 'English (Australia)', nativeName: 'English (Australia)', file: 'en-AU.json', proofingCode: 'en-AU', isDefault: true },
  { code: 'en-US', name: 'English (United States)', nativeName: 'English (United States)', file: 'en-US.json', proofingCode: 'en', isDefault: false },
  { code: 'en-GB', name: 'English (United Kingdom)', nativeName: 'English (United Kingdom)', file: 'en-GB.json', proofingCode: 'en-GB', isDefault: false },
  { code: 'en-CA', name: 'English (Canada)', nativeName: 'English (Canada)', file: 'en-CA.json', proofingCode: 'en-CA', isDefault: false },
  { code: 'en-NZ', name: 'English (New Zealand)', nativeName: 'English (New Zealand)', file: 'en-NZ.json', proofingCode: 'en-AU', isDefault: false },
  { code: 'en-IE', name: 'English (Ireland)', nativeName: 'English (Ireland)', file: 'en-IE.json', proofingCode: 'en-GB', isDefault: false },
  { code: 'en-ZA', name: 'English (South Africa)', nativeName: 'English (South Africa)', file: 'en-ZA.json', proofingCode: 'en-ZA', isDefault: false },
  { code: 'en-IN', name: 'English (India)', nativeName: 'English (India)', file: 'en-IN.json', proofingCode: 'en-GB', isDefault: false },
  { code: 'en-SG', name: 'English (Singapore)', nativeName: 'English (Singapore)', file: 'en-SG.json', proofingCode: 'en-GB', isDefault: false },
  { code: 'fr-FR', name: 'French (France)', nativeName: 'Français (France)', file: 'fr-FR.json', proofingCode: 'fr', isDefault: false },
  { code: 'de-DE', name: 'German (Germany)', nativeName: 'Deutsch (Deutschland)', file: 'de-DE.json', proofingCode: 'de', isDefault: false },
  { code: 'es-ES', name: 'Spanish (Spain)', nativeName: 'Español (España)', file: 'es-ES.json', proofingCode: 'es', isDefault: false },
  { code: 'ar-SA', name: 'Arabic', nativeName: 'العربية', file: 'ar-SA.json', proofingCode: 'ar', isDefault: false },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', file: 'zh-CN.json', proofingCode: 'zh-CN', isDefault: false },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文', file: 'zh-TW.json', proofingCode: 'zh-TW', isDefault: false },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', file: 'hi-IN.json', proofingCode: 'hi', isDefault: false },
  { code: 'id-ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia', file: 'id-ID.json', proofingCode: 'id', isDefault: false },
  { code: 'it-IT', name: 'Italian', nativeName: 'Italiano', file: 'it-IT.json', proofingCode: 'it', isDefault: false },
  { code: 'ja-JP', name: 'Japanese', nativeName: '日本語', file: 'ja-JP.json', proofingCode: 'ja', isDefault: false },
  { code: 'ko-KR', name: 'Korean', nativeName: '한국어', file: 'ko-KR.json', proofingCode: 'ko', isDefault: false },
  { code: 'pt-BR', name: 'Portuguese (Brazil)', nativeName: 'Português (Brasil)', file: 'pt-BR.json', proofingCode: 'pt-BR', isDefault: false },
  { code: 'ru-RU', name: 'Russian', nativeName: 'Русский', file: 'ru-RU.json', proofingCode: 'ru', isDefault: false },
  { code: 'tr-TR', name: 'Turkish', nativeName: 'Türkçe', file: 'tr-TR.json', proofingCode: 'tr', isDefault: false },
  { code: 'vi-VN', name: 'Vietnamese', nativeName: 'Tiếng Việt', file: 'vi-VN.json', proofingCode: 'vi', isDefault: false },
  { code: 'nl-NL', name: 'Dutch', nativeName: 'Nederlands', file: 'nl-NL.json', proofingCode: 'nl', isDefault: false },
  { code: 'pl-PL', name: 'Polish', nativeName: 'Polski', file: 'pl-PL.json', proofingCode: 'pl', isDefault: false },
  { code: 'uk-UA', name: 'Ukrainian', nativeName: 'Українська', file: 'uk-UA.json', proofingCode: 'uk', isDefault: false },
  { code: 'sv-SE', name: 'Swedish', nativeName: 'Svenska', file: 'sv-SE.json', proofingCode: 'sv', isDefault: false },
  { code: 'el-GR', name: 'Greek', nativeName: 'Ελληνικά', file: 'el-GR.json', proofingCode: 'el', isDefault: false },
  { code: 'cs-CZ', name: 'Czech', nativeName: 'Čeština', file: 'cs-CZ.json', proofingCode: 'cs', isDefault: false },
  { code: 'th-TH', name: 'Thai', nativeName: 'ไทย', file: 'th-TH.json', proofingCode: 'th', isDefault: false },
  { code: 'bn-BD', name: 'Bengali', nativeName: 'বাংলা', file: 'bn-BD.json', proofingCode: 'bn', isDefault: false },
  { code: 'ms-MY', name: 'Malay', nativeName: 'Bahasa Melayu', file: 'ms-MY.json', proofingCode: 'ms', isDefault: false },
  { code: 'fil-PH', name: 'Filipino', nativeName: 'Filipino', file: 'fil-PH.json', proofingCode: 'fil', isDefault: false },
  { code: 'ur-PK', name: 'Urdu', nativeName: 'اردو', file: 'ur-PK.json', proofingCode: 'ur', isDefault: false },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', file: 'ta-IN.json', proofingCode: 'ta', isDefault: false },
  { code: 'fa-IR', name: 'Persian', nativeName: 'فارسی', file: 'fa-IR.json', proofingCode: 'fa', isDefault: false },
  { code: 'he-IL', name: 'Hebrew', nativeName: 'עברית', file: 'he-IL.json', proofingCode: 'he', isDefault: false },
  { code: 'sw-KE', name: 'Swahili', nativeName: 'Kiswahili', file: 'sw-KE.json', proofingCode: 'sw', isDefault: false },
  { code: 'am-ET', name: 'Amharic', nativeName: 'አማርኛ', file: 'am-ET.json', proofingCode: 'am', isDefault: false },
  { code: 'ha-NG', name: 'Hausa', nativeName: 'Hausa', file: 'ha-NG.json', proofingCode: 'ha', isDefault: false },
  { code: 'yo-NG', name: 'Yoruba', nativeName: 'Yorùbá', file: 'yo-NG.json', proofingCode: 'yo', isDefault: false },
  { code: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', file: 'pa-IN.json', proofingCode: 'pa', isDefault: false },
  { code: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', file: 'mr-IN.json', proofingCode: 'mr', isDefault: false },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', file: 'te-IN.json', proofingCode: 'te', isDefault: false },
  { code: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', file: 'gu-IN.json', proofingCode: 'gu', isDefault: false },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', file: 'kn-IN.json', proofingCode: 'kn', isDefault: false },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', file: 'ml-IN.json', proofingCode: 'ml', isDefault: false },
  { code: 'ro-RO', name: 'Romanian', nativeName: 'Română', file: 'ro-RO.json', proofingCode: 'ro', isDefault: false },
  { code: 'hu-HU', name: 'Hungarian', nativeName: 'Magyar', file: 'hu-HU.json', proofingCode: 'hu', isDefault: false },
  { code: 'da-DK', name: 'Danish', nativeName: 'Dansk', file: 'da-DK.json', proofingCode: 'da', isDefault: false },
  { code: 'fi-FI', name: 'Finnish', nativeName: 'Suomi', file: 'fi-FI.json', proofingCode: 'fi', isDefault: false },
  { code: 'nb-NO', name: 'Norwegian', nativeName: 'Norsk bokmål', file: 'nb-NO.json', proofingCode: 'nb', isDefault: false },
  { code: 'sk-SK', name: 'Slovak', nativeName: 'Slovenčina', file: 'sk-SK.json', proofingCode: 'sk', isDefault: false },
  { code: 'my-MM', name: 'Burmese', nativeName: 'မြန်မာ', file: 'my-MM.json', proofingCode: 'my', isDefault: false },
  { code: 'km-KH', name: 'Khmer', nativeName: 'ខ្មែរ', file: 'km-KH.json', proofingCode: 'km', isDefault: false },
  { code: 'ne-NP', name: 'Nepali', nativeName: 'नेपाली', file: 'ne-NP.json', proofingCode: 'ne', isDefault: false },
  { code: 'si-LK', name: 'Sinhala', nativeName: 'සිංහල', file: 'si-LK.json', proofingCode: 'si', isDefault: false },
  { code: 'zu-ZA', name: 'Zulu', nativeName: 'isiZulu', file: 'zu-ZA.json', proofingCode: 'zu', isDefault: false },
  { code: 'ig-NG', name: 'Igbo', nativeName: 'Asụsụ Igbo', file: 'ig-NG.json', proofingCode: 'ig', isDefault: false }
];

// Every word on the language page of Notes. The twelve newer languages have these;
// the longer list below also has the words of screens that Notes never shows.
const NOTES_TRANSLATION_KEYS = [
  'sidebar.languages', 'sidebar.checkUpdates', 'top.savedOnDevice', 'apps.pages', 'apps.notes', 'ribbon.home',
  'ribbon.insert', 'ribbon.layout', 'ribbon.review', 'ribbon.view', 'ribbon.mailings', 'ribbon.help',
  'ribbon.design', 'language.title', 'language.description', 'language.displayTitle', 'language.displayDescription', 'language.proofingTitle',
  'language.proofingDescription', 'language.installedTitle', 'language.availableTitle', 'language.installed', 'language.install', 'language.restartNotNeeded',
  'language.proofingNative', 'language.proofingSupported', 'language.proofingUnavailable', 'language.selectDisplay', 'language.selectProofing', 'language.backToApps',
  'language.packInstalled', 'common.text', 'common.paragraph', 'common.editing', 'common.proofing', 'common.zoom',
  'common.delete', 'common.wordCount', 'common.spellCheck', 'common.focusMode', 'common.bold', 'common.italic',
  'common.underline', 'common.heading1', 'common.heading2', 'common.bullets', 'common.numbering', 'common.quote',
  'common.undo', 'common.redo', 'common.horizontalLine', 'common.date', 'common.alignLeft', 'common.centre',
  'common.alignRight', 'common.justify', 'common.saved', 'common.saveFailed', 'apps.pagesSubtitle',
  'apps.pagesDescription', 'apps.sheetsSubtitle', 'apps.sheetsDescription', 'apps.slidesSubtitle', 'apps.slidesDescription', 'apps.notesSubtitle',
  'apps.notesDescription', 'language.allInstalled', 'common.zoomIn', 'common.zoomOut',
  'language.typingFontTitle', 'language.typingFontDescription', 'language.typingFontUsual', 'language.followComputer', 'language.followComputerHelp', 'language.menuFallback', 'language.dictationUnavailable', 'language.fontSuggestion'
];

const BASE_TRANSLATION_KEYS = [
  'sidebar.workspace', 'sidebar.yourApps', 'sidebar.documents', 'sidebar.spreadsheets', 'sidebar.presentations', 'sidebar.quickNotes',
  'sidebar.getApps', 'sidebar.installManage', 'sidebar.languages', 'sidebar.languagePacks', 'sidebar.freeIndependent', 'sidebar.checkUpdates',
  'top.savedOnDevice', 'top.open', 'top.saveProject', 'top.export', 'top.storedLocally',
  'welcome.eyebrow', 'welcome.pagesHeading', 'welcome.pagesDesc', 'welcome.sheetsHeading', 'welcome.sheetsDesc',
  'welcome.slidesHeading', 'welcome.slidesDesc', 'welcome.notesHeading', 'welcome.notesDesc', 'notes.navigationCollapse', 'notes.navigationExpand', 'notes.createSection', 'notes.moveSectionUp', 'notes.moveSectionDown', 'notes.offlineMode', 'notes.offlineDescription', 'notes.pageTemplate', 'notes.templateBlank', 'notes.templateMeeting', 'notes.templateProject', 'notes.templateStudy', 'notes.pageBackground', 'notes.backgroundWhite', 'notes.backgroundMist', 'notes.backgroundCream', 'notes.backgroundSky', 'notes.backgroundMint', 'notes.backgroundLilac', 'notes.pagePattern', 'notes.patternNone', 'notes.patternDotsSmall', 'notes.patternDotsMedium', 'notes.patternDotsLarge', 'notes.patternDotsTriangle', 'notes.addContainer', 'notes.returnToText', 'notes.canvasContainer', 'notes.moveContainer', 'notes.resizeContainer', 'notes.canvasLimit', 'notes.shapes', 'notes.shapeRectangle', 'notes.shapeEllipse', 'notes.shapeTriangle', 'notes.shapeDiamond', 'notes.shapeLine', 'notes.shapeArrow', 'notes.shapeAdded', 'notes.exportToOneNote', 'notes.cancelOneNoteExport', 'notes.oneNoteExportConfirmPrompt',
  'notes.oneNoteExportAcceptanceNote', 'notes.oneNoteExportValidating', 'notes.oneNoteExportProgress',
  'notes.oneNoteExportCancelling', 'notes.oneNoteExportCancelled', 'notes.oneNoteExportComplete',
  'notes.oneNoteExportFailed', 'notes.insertEquation', 'notes.equationPrompt', 'notes.equationLabel', 'notes.equationComposerTitle', 'notes.equationComposerHelp', 'notes.equationSourceLabel', 'notes.equationToolsLabel', 'notes.equationPreviewLabel', 'notes.equationFraction', 'notes.equationRoot', 'notes.equationPower', 'notes.equationSubscript', 'notes.equationAlpha', 'notes.equationPi', 'notes.equationSum', 'notes.equationIntegral', 'notes.equationTimes', 'notes.equationLessEqual', 'notes.equationInfinity', 'notes.equationInsert', 'notes.equationCancel', 'notes.importOneNote', 'notes.previewOneNoteExport', 'notes.oneNoteExportPreviewTitle', 'notes.oneNoteExportPreviewStats', 'notes.oneNoteExportNotReady', 'notes.oneNoteExportWarningList', 'notes.oneNoteExportPreviewReady', 'notes.oneNoteExportPreviewFailed', 'notes.oneNoteExportNativeValidation', 'notes.cancelOneNoteImport', 'notes.oneNoteImportPrompt', 'notes.oneNoteImported', 'notes.oneNoteImportCancelled', 'notes.oneNoteImportCancelling', 'notes.oneNoteCancelFailed', 'notes.oneNoteImportFailed', 'notes.oneNoteReportTitle', 'notes.oneNoteReportIntro', 'notes.oneNoteReportTotalWarnings', 'notes.oneNoteReportDetailsListed', 'notes.oneNoteReportAdditionalTitle', 'notes.oneNoteReportAdditionalDescription', 'notes.oneNoteReportPageLabel', 'notes.oneNoteReportSourcePageIdLabel', 'notes.oneNoteReportCodeLabel', 'notes.importFile', 'notes.fileImportPrompt', 'notes.fileImported', 'notes.fileImportFailed', 'notes.importMarkdown', 'notes.exportMarkdown', 'notes.markdownImportPrompt', 'notes.markdownImported', 'notes.markdownExported', 'notes.markdownImportFailed', 'notes.printPage', 'notes.spellCheckOn', 'notes.spellCheckOff', 'notes.checkWithDictionary', 'notes.spellCheckOn', 'notes.spellCheckOff', 'notes.checkWithDictionary', 'notes.pageReminder', 'notes.clearReminder', 'notes.reminderNone', 'notes.reminderScheduled', 'notes.reminderOverdue', 'notes.reminderSaved', 'notes.reminderCleared', 'notes.reminderUnavailable', 'notes.previewImage', 'notes.hidePreview', 'notes.loadingPreview', 'notes.previewFailed', 'notes.previewText', 'notes.previewTextTruncated', 'notes.insertDiagramChart', 'notes.diagramSourcePrompt', 'notes.diagramAdded', 'notes.editDiagramSource', 'notes.diagramUpdated', 'notes.lassoCanvasLabel', 'notes.lassoHint', 'notes.inkMoveHint', 'notes.lassoSelect', 'notes.clearSelection', 'notes.inkSelected', 'notes.noInkSelection', 'notes.lassoLimit', 'notes.inkMoved', 'notes.inkMoveCancelled', 'notes.inkScaleUp', 'notes.inkScaleDown', 'notes.inkRotateLeft', 'notes.inkRotateRight', 'notes.inkTransformed', 'notes.inkTransformNoChange', 'notes.viewSource', 'notes.pageSourceTitle', 'notes.pageSourceDescription', 'notes.pageSourceContent', 'notes.pageSourceClose', 'notes.pageSourceTruncated', 'notes.eraser', 'notes.eraserActive', 'notes.drawHint', 'notes.eraserHint', 'notes.drawingCanvasLabel', 'notes.eraserCanvasLabel', 'notes.strokeErased', 'notes.noStrokeToErase', 'notes.penColour', 'notes.penThickness', 'notes.penThicknessValue', 'notes.penTool', 'notes.highlighter', 'notes.highlighterActive', 'notes.highlighterColour', 'notes.highlighterThickness', 'notes.highlighterThicknessValue', 'notes.highlighterHelp', 'notes.highlighterCanvasLabel', 'notes.inspectNoteCraft', 'notes.importNoteCraft', 'notes.cancelNoteCraftImport', 'notes.noteCraftImportPrompt', 'notes.noteCraftImportProgress', 'notes.noteCraftImported', 'notes.noteCraftImportCancelled', 'notes.noteCraftImportFailed', 'notes.noteCraftWarningsAfterImport', 'notes.exportToNoteCraft', 'notes.noteCraftExportPrompt', 'notes.noteCraftExportProgress', 'notes.noteCraftExported', 'notes.noteCraftExportCancelled', 'notes.noteCraftExportFailed', 'notes.noteCraftExportWarningList', 'notes.noteCraftPreviewTitle', 'notes.noteCraftPreviewComplete', 'notes.noteCraftInspectionFailed', 'notes.noteCraftPreviewStats', 'notes.noteCraftFormatWarning', 'notes.noteCraftReadOnlyNotice', 'notes.noteCraftWarningList', 'notes.automaticShapes', 'notes.automaticShapesHelp', 'notes.automaticShapesOn', 'notes.automaticShapesOff', 'notes.autoShapeRecognised', 'notes.fontSize', 'notes.textColour', 'notes.highlightColour', 'notes.formatSelectionRequired',
  'apps.pages', 'apps.sheets', 'apps.slides', 'apps.notes',
  'apps.pagesSubtitle', 'apps.pagesDescription', 'apps.sheetsSubtitle', 'apps.sheetsDescription', 'apps.slidesSubtitle', 'apps.slidesDescription', 'apps.notesSubtitle', 'apps.notesDescription', 'manager.includeApp', 'language.allInstalled', 'common.words', 'common.zoomIn', 'common.zoomOut',
  'manager.eyebrow', 'manager.chooseTitle', 'manager.manageTitle', 'manager.chooseDesc', 'manager.manageDesc', 'manager.note', 'manager.installSelected', 'manager.done', 'manager.install', 'manager.remove', 'manager.inWorkspace', 'manager.notInstalled',
  'ribbon.home', 'ribbon.insert', 'ribbon.draw', 'ribbon.layout', 'ribbon.review', 'ribbon.view', 'ribbon.formulas', 'ribbon.data', 'ribbon.design', 'ribbon.slideShow',
  'language.eyebrow', 'language.title', 'language.description', 'language.displayTitle', 'language.displayDescription', 'language.proofingTitle', 'language.proofingDescription',
  'language.installedTitle', 'language.availableTitle', 'language.installed', 'language.install', 'language.remove', 'language.default', 'language.import', 'language.importHelp',
  'language.restartNotNeeded', 'language.proofingNative', 'language.proofingSupported', 'language.proofingUnavailable', 'language.selectDisplay', 'language.selectProofing', 'language.backToApps', 'language.packImported', 'language.packInstalled', 'language.packRemoved', 'language.importFailed',
  'common.tools', 'common.text', 'common.paragraph', 'common.indentation', 'common.indent', 'common.outdent', 'common.editing', 'common.proofing', 'common.export', 'common.cells', 'common.cell', 'common.functions', 'common.sort', 'common.slides', 'common.slideContent', 'common.themes', 'common.startPresentation', 'common.note', 'common.zoom', 'common.row', 'common.column', 'common.newRow', 'common.newColumn', 'common.newSlide', 'common.duplicate', 'common.delete', 'common.titleSlide', 'common.textSlide', 'common.fitSlide', 'common.slideCount', 'common.wordCount', 'common.spellCheck', 'common.focusMode', 'common.bold', 'common.italic', 'common.underline', 'common.heading1', 'common.heading2', 'common.bullets', 'common.numbering', 'common.quote', 'common.undo', 'common.redo', 'common.pdf', 'common.table', 'common.horizontalLine', 'common.date', 'common.alignLeft', 'common.centre', 'common.alignRight', 'common.justify', 'common.enterValue', 'common.sortAZ', 'common.sortZA', 'common.fromCurrentSlide', 'common.exportNote', 'common.clearNote', 'common.divider', 'common.checklistItem', 'common.previous', 'common.next', 'common.slideNumber', 'common.of', 'common.startTyping', 'common.notesPlaceholder', 'common.notesHint', 'common.updateChecking', 'common.restartInstall', 'common.saved', 'common.saveFailed'
];

function validateLanguagePack(pack) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) throw new Error('Language pack must be a JSON object.');
  if (typeof pack.code !== 'string' || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(pack.code)) throw new Error('Language pack code is invalid.');
  if (typeof pack.name !== 'string' || !pack.name.trim() || pack.name.length > 80) throw new Error('Language pack name is invalid.');
  if (typeof pack.nativeName !== 'string' || !pack.nativeName.trim() || pack.nativeName.length > 80) throw new Error('Language pack native name is invalid.');
  if (!['ltr', 'rtl'].includes(pack.direction || 'ltr')) throw new Error('Language pack text direction is invalid.');
  if (pack.proofingCode !== undefined && (typeof pack.proofingCode !== 'string' || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(pack.proofingCode))) throw new Error('Language pack proofing code is invalid.');
  if (!pack.translations || typeof pack.translations !== 'object' || Array.isArray(pack.translations)) throw new Error('Language pack translations are missing.');
  const entries = Object.entries(pack.translations);
  if (entries.length < 10 || entries.length > 1000) throw new Error('Language pack must contain between 10 and 1,000 translation entries.');
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z0-9_.-]+$/.test(key) || key.length > 100 || typeof value !== 'string' || value.length > 1000) throw new Error('Language pack contains an invalid translation entry.');
  }
  return pack;
}

function validateWindowWords(words) {
  if (!words || typeof words !== 'object' || Array.isArray(words)) throw new Error('The window words must be a JSON object.');
  const entries = Object.entries(words);
  if (!entries.length || entries.length > 5000) throw new Error('The window words are missing or too many.');
  for (const [english, shown] of entries) {
    if (!english || typeof shown !== 'string' || !shown.trim() || shown.length > 1000) throw new Error('The window words contain an invalid entry.');
  }
  return words;
}

function getBuiltinLanguage(code) {
  return BUILTIN_LANGUAGES.find(language => language.code === code) || null;
}

module.exports = { BUILTIN_LANGUAGES, BASE_TRANSLATION_KEYS, NOTES_TRANSLATION_KEYS, validateLanguagePack, validateWindowWords, getBuiltinLanguage };
