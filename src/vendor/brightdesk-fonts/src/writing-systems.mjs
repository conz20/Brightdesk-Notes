/**
 * Which writing systems a font can really be used for, and which languages
 * that covers. A font counts only when it has the core letters: one stray
 * character, such as the Thai baht sign in a Latin font, is not support.
 */
const range = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
const letters = text => [...text.replace(/\s/g, '')].map(character => character.codePointAt(0));
const core = (name, codePoints, share = 0.9) => ({ name, codePoints, minimum: Math.ceil(codePoints.length * share) });
const exact = (name, text) => core(name, letters(text), 1);
const count = (name, ranges, minimum) => ({ name, codePoints: ranges.flatMap(([first, last]) => range(first, last)), minimum });

const ASCII_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const WRITING_SYSTEMS = [
  core('Latin', letters(ASCII_LETTERS)),
  exact('Latin Extended', 'ĄąĆćČčĎďĐđĒēĖėĘęĚěĞğĢģĪīĮįİıĶķĻļĽľŁłŃńŅņŇňŐőŘřŚśŞşŠšŤťŪūŮůŰűŲųŹźŻżŽž'),
  exact('Vietnamese', 'ĂăĐđĨĩŨũƠơƯưẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặẸẹẺẻẼẽẾếỀềỂểỄễỆệỈỉỊịỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợỤụỦủỨứỪừỬửỮữỰựỲỳỴỵỶỷỸỹ'),
  exact('African Latin', 'ƁɓƊɗƎǝƐɛƔɣƘƙƝɲŊŋƆɔẸẹỌọṢṣ'),
  core('Greek', [...range(0x0391, 0x03a1), ...range(0x03a3, 0x03a9), ...range(0x03b1, 0x03c9)]),
  core('Coptic', range(0x2c80, 0x2cb1)),
  core('Cyrillic', range(0x0410, 0x044f)),
  exact('Cyrillic Extended', 'ӘәҒғҚқҢңӨөҰұҮүҺһІі'),
  core('Glagolitic', range(0x2c00, 0x2c2e)),
  core('Armenian', [...range(0x0531, 0x0556), ...range(0x0561, 0x0586)]),
  core('Georgian', range(0x10d0, 0x10f0)),
  core('Hebrew', range(0x05d0, 0x05ea)),
  core('Arabic', [...range(0x0621, 0x063a), ...range(0x0641, 0x064a)]),
  exact('Arabic Extended', 'پچژگکیٹڈڑںھہے'),
  core('Syriac', [0x0710, ...range(0x0712, 0x072c)]),
  core('Mandaic', range(0x0840, 0x0858)),
  core('Samaritan', range(0x0800, 0x0815)),
  core('Thaana', range(0x0780, 0x07a5)),
  core("N'Ko", range(0x07ca, 0x07ea)),
  core('Adlam', range(0x1e900, 0x1e943)),
  core('Hanifi Rohingya', range(0x10d00, 0x10d23)),
  core('Tifinagh', range(0x2d30, 0x2d65)),
  core('Ethiopic', [...range(0x1200, 0x1206), ...range(0x1208, 0x1246), ...range(0x1260, 0x1286), ...range(0x1290, 0x12ae)]),
  core('Vai', range(0xa500, 0xa60b)),
  core('Bamum', range(0xa6a0, 0xa6e5)),
  core('Mende Kikakui', range(0x1e800, 0x1e8c4)),
  core('Osmanya', range(0x10480, 0x1049d)),
  core('Medefaidrin', range(0x16e40, 0x16e7f)),
  core('Devanagari', [...range(0x0905, 0x090b), ...range(0x090f, 0x0910), ...range(0x0913, 0x0928), ...range(0x092a, 0x0930), 0x0932, ...range(0x0935, 0x0939), ...range(0x093e, 0x0943), 0x0947, 0x0948, 0x094b, 0x094c, 0x094d]),
  core('Bengali', [...range(0x0985, 0x098b), 0x098f, 0x0990, ...range(0x0993, 0x09a8), ...range(0x09aa, 0x09b0), 0x09b2, ...range(0x09b6, 0x09b9), ...range(0x09be, 0x09c3), 0x09cd]),
  core('Gurmukhi', [...range(0x0a05, 0x0a0a), ...range(0x0a13, 0x0a28), ...range(0x0a2a, 0x0a30), 0x0a32, 0x0a35, 0x0a38, 0x0a39, ...range(0x0a3e, 0x0a42), 0x0a70, 0x0a71]),
  core('Gujarati', [...range(0x0a85, 0x0a8b), ...range(0x0a93, 0x0aa8), ...range(0x0aaa, 0x0ab0), 0x0ab2, 0x0ab3, ...range(0x0ab5, 0x0ab9), ...range(0x0abe, 0x0ac3), 0x0acd]),
  core('Oriya', [...range(0x0b05, 0x0b0b), ...range(0x0b13, 0x0b28), ...range(0x0b2a, 0x0b30), 0x0b32, 0x0b33, ...range(0x0b36, 0x0b39), ...range(0x0b3e, 0x0b43), 0x0b4d]),
  core('Tamil', letters('அஆஇஈஉஊஎஏஐஒஓகஙசஜஞடணதநனபமயரறலளழவஷஸஹ')),
  core('Telugu', [...range(0x0c05, 0x0c0b), ...range(0x0c12, 0x0c28), ...range(0x0c2a, 0x0c33), ...range(0x0c35, 0x0c39), ...range(0x0c3e, 0x0c43), 0x0c4d]),
  core('Kannada', [...range(0x0c85, 0x0c8b), ...range(0x0c92, 0x0ca8), ...range(0x0caa, 0x0cb0), 0x0cb2, 0x0cb3, ...range(0x0cb5, 0x0cb9), ...range(0x0cbe, 0x0cc3), 0x0ccd]),
  core('Malayalam', [...range(0x0d05, 0x0d0b), ...range(0x0d12, 0x0d28), ...range(0x0d2a, 0x0d39), ...range(0x0d3e, 0x0d43), 0x0d4d]),
  core('Sinhala', [...range(0x0d85, 0x0d8a), ...range(0x0d9a, 0x0da5), ...range(0x0da7, 0x0db1), ...range(0x0db3, 0x0dbb), 0x0dbd, ...range(0x0dc0, 0x0dc6)]),
  core('Ol Chiki', range(0x1c50, 0x1c7d)),
  core('Meetei Mayek', range(0xabc0, 0xabe2)),
  core('Lepcha', range(0x1c00, 0x1c23)),
  core('Limbu', range(0x1901, 0x191c)),
  core('Chakma', range(0x11103, 0x11126)),
  core('Syloti Nagri', range(0xa800, 0xa822)),
  core('Saurashtra', range(0xa882, 0xa8b3)),
  core('Newa', range(0x11400, 0x11434)),
  core('Tirhuta', range(0x11481, 0x114af)),
  core('Sharada', range(0x11183, 0x111b2)),
  core('Modi', range(0x11600, 0x1162f)),
  core('Grantha', [...range(0x11305, 0x1130c), ...range(0x11313, 0x11328), ...range(0x1132a, 0x11330), 0x11332, 0x11333, ...range(0x11335, 0x11339)]),
  core('Brahmi', range(0x11003, 0x11037)),
  core('Warang Citi', range(0x118a0, 0x118df)),
  core('Mro', range(0x16a40, 0x16a5e)),
  core('Wancho', range(0x1e2c0, 0x1e2eb)),
  core('Tibetan', [...range(0x0f40, 0x0f47), ...range(0x0f49, 0x0f69), 0x0f72, 0x0f74, 0x0f7a, 0x0f7c]),
  core('Thai', [...range(0x0e01, 0x0e2e), ...range(0x0e30, 0x0e39), ...range(0x0e40, 0x0e44)]),
  core('Lao', letters('ກຂຄງຈຊຍດຕຖທນບປຜຝພຟມຢຣລວສຫອຮ')),
  core('Khmer', [...range(0x1780, 0x17a2), ...range(0x17b6, 0x17c5), 0x17d2]),
  core('Myanmar', [...range(0x1000, 0x1021), ...range(0x102c, 0x1032), ...range(0x1039, 0x103e)]),
  core('Tai Le', range(0x1950, 0x196d)),
  core('New Tai Lue', range(0x1980, 0x19ab)),
  core('Tai Tham', range(0x1a20, 0x1a54)),
  core('Tai Viet', range(0xaa80, 0xaaaf)),
  core('Kayah Li', range(0xa90a, 0xa925)),
  core('Cham', range(0xaa00, 0xaa28)),
  core('Nyiakeng Puachue Hmong', range(0x1e100, 0x1e12c)),
  core('Pahawh Hmong', range(0x16b00, 0x16b2f)),
  core('Pau Cin Hau', range(0x11ac0, 0x11af8)),
  core('Javanese', range(0xa984, 0xa9b2)),
  core('Balinese', range(0x1b05, 0x1b33)),
  core('Sundanese', range(0x1b83, 0x1ba0)),
  core('Batak', range(0x1bc0, 0x1be5)),
  core('Buginese', range(0x1a00, 0x1a16)),
  core('Makasar', range(0x11ee0, 0x11ef2)),
  core('Rejang', range(0xa930, 0xa946)),
  core('Tagalog', [...range(0x1700, 0x170c), ...range(0x170e, 0x1711)]),
  core('Hanunoo', range(0x1720, 0x1731)),
  core('Buhid', range(0x1740, 0x1751)),
  core('Tagbanwa', [...range(0x1760, 0x176c), ...range(0x176e, 0x1770)]),
  core('Cherokee', range(0x13a0, 0x13f4)),
  core('Canadian Aboriginal', [...range(0x1403, 0x1407), ...range(0x140a, 0x140b), ...range(0x142f, 0x1434), ...range(0x144c, 0x1454), ...range(0x146b, 0x1473), ...range(0x1489, 0x1491)]),
  core('Osage', [...range(0x104b0, 0x104d3), ...range(0x104d8, 0x104fb)]),
  core('Deseret', range(0x10400, 0x1044f)),
  core('Mongolian', range(0x1820, 0x1842)),
  core('Phags-pa', range(0xa840, 0xa871)),
  core('Hiragana', range(0x3042, 0x3093)),
  core('Katakana', range(0x30a2, 0x30f3)),
  core('Bopomofo', range(0x3105, 0x3129)),
  count('Hangul', [[0xac00, 0xd7a3]], 2000),
  count('Han', [[0x3400, 0x4dbf], [0x4e00, 0x9fff]], 500),
  exact('Simplified Han', '这个们来时国会学说发对开关门马鸟鱼龙车东书见语'),
  exact('Traditional Han', '這個們來時國會學說發對開關門馬鳥魚龍車東書見語'),
  core('Yi', range(0xa000, 0xa48c)),
  core('Lisu', range(0xa4d0, 0xa4f7)),
  count('Miao', [[0x16f00, 0x16f9f]], 100),
  core('Runic', range(0x16a0, 0x16ea)),
  core('Ogham', range(0x1681, 0x169a)),
  core('Gothic', range(0x10330, 0x1034a)),
  count('Cuneiform', [[0x12000, 0x123ff]], 400),
  count('Egyptian Hieroglyphs', [[0x13000, 0x1342f]], 400),
  count('Mathematical Symbols', [[0x2200, 0x22ff], [0x27c0, 0x27ef], [0x2980, 0x29ff], [0x2a00, 0x2aff], [0x1d400, 0x1d7ff]], 60),
  count('Symbols', [[0x2190, 0x21ff], [0x2300, 0x23ff], [0x2500, 0x27bf], [0x1f300, 0x1faff]], 60)
];

const contains = (ranges, codePoint) => {
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (codePoint < ranges[middle][0]) high = middle - 1;
    else if (codePoint > ranges[middle][1]) low = middle + 1;
    else return true;
  }
  return false;
};

/** `ranges` are a font's sorted, merged [first, last] Unicode ranges. */
export function writingSystemsFromRanges(ranges) {
  return WRITING_SYSTEMS.filter(({ codePoints, minimum }) => {
    let found = 0;
    for (let index = 0; index < codePoints.length; index += 1) {
      if (contains(ranges, codePoints[index]) && (found += 1) >= minimum) return true;
      if (found + codePoints.length - index - 1 < minimum) return false;
    }
    return false;
  }).map(system => system.name);
}

export const writingSystemNames = () => WRITING_SYSTEMS.map(system => system.name);

/** [tag, English name, the language's own name, writing systems a font needs]. */
const LANGUAGES = [
  ['af', 'Afrikaans', 'Afrikaans', 'Latin'], ['sq', 'Albanian', 'Shqip', 'Latin'], ['am', 'Amharic', 'አማርኛ', 'Ethiopic'],
  ['ar', 'Arabic', 'العربية', 'Arabic'], ['hy', 'Armenian', 'Հայերեն', 'Armenian'], ['as', 'Assamese', 'অসমীয়া', 'Bengali'],
  ['az', 'Azerbaijani', 'Azərbaycanca', 'Latin+Latin Extended+African Latin'], ['ban', 'Balinese', 'ᬩᬲᬩᬮᬶ', 'Balinese'],
  ['bm', 'Bambara', 'Bamanankan', 'Latin+African Latin'], ['bn', 'Bengali', 'বাংলা', 'Bengali'], ['eu', 'Basque', 'Euskara', 'Latin'],
  ['be', 'Belarusian', 'Беларуская', 'Cyrillic'], ['bo', 'Tibetan', 'བོད་སྐད་', 'Tibetan'], ['bs', 'Bosnian', 'Bosanski', 'Latin+Latin Extended'],
  ['bg', 'Bulgarian', 'Български', 'Cyrillic'], ['my', 'Burmese', 'မြန်မာ', 'Myanmar'], ['ca', 'Catalan', 'Català', 'Latin'],
  ['ccp', 'Chakma', '𑄌𑄋𑄴𑄟𑄳𑄦', 'Chakma'], ['chr', 'Cherokee', 'ᏣᎳᎩ', 'Cherokee'], ['cjm', 'Cham', 'ꨌꩌ', 'Cham'],
  ['zh-Hans', 'Chinese (Simplified)', '简体中文', 'Han+Simplified Han'], ['zh-Hant', 'Chinese (Traditional)', '繁體中文', 'Han+Traditional Han'],
  ['cr', 'Cree', 'ᓀᐦᐃᔭᐍᐏᐣ', 'Canadian Aboriginal'], ['hr', 'Croatian', 'Hrvatski', 'Latin+Latin Extended'], ['cs', 'Czech', 'Čeština', 'Latin+Latin Extended'],
  ['da', 'Danish', 'Dansk', 'Latin'], ['dv', 'Dhivehi', 'ދިވެހި', 'Thaana'], ['nl', 'Dutch', 'Nederlands', 'Latin'], ['dz', 'Dzongkha', 'རྫོང་ཁ', 'Tibetan'],
  ['en', 'English', 'English', 'Latin'], ['et', 'Estonian', 'Eesti', 'Latin+Latin Extended'], ['ee', 'Ewe', 'Eʋegbe', 'Latin+African Latin'],
  ['fil', 'Filipino', 'Filipino', 'Latin'], ['fi', 'Finnish', 'Suomi', 'Latin'], ['fr', 'French', 'Français', 'Latin'], ['ff', 'Fulah (Adlam)', '𞤆𞤵𞤤𞤢𞤪', 'Adlam'],
  ['ka', 'Georgian', 'ქართული', 'Georgian'], ['de', 'German', 'Deutsch', 'Latin'], ['el', 'Greek', 'Ελληνικά', 'Greek'], ['gu', 'Gujarati', 'ગુજરાતી', 'Gujarati'],
  ['ha', 'Hausa', 'Hausa', 'Latin+African Latin'], ['haw', 'Hawaiian', 'ʻŌlelo Hawaiʻi', 'Latin+Latin Extended'], ['he', 'Hebrew', 'עברית', 'Hebrew'],
  ['hi', 'Hindi', 'हिन्दी', 'Devanagari'], ['hu', 'Hungarian', 'Magyar', 'Latin+Latin Extended'], ['is', 'Icelandic', 'Íslenska', 'Latin'],
  ['ig', 'Igbo', 'Igbo', 'Latin+Vietnamese'], ['id', 'Indonesian', 'Indonesia', 'Latin'], ['iu', 'Inuktitut', 'ᐃᓄᒃᑎᑐᑦ', 'Canadian Aboriginal'],
  ['ga', 'Irish', 'Gaeilge', 'Latin'], ['it', 'Italian', 'Italiano', 'Latin'], ['ja', 'Japanese', '日本語', 'Hiragana+Katakana+Han'],
  ['jv-Java', 'Javanese', 'ꦧꦱꦗꦮ', 'Javanese'], ['kn', 'Kannada', 'ಕನ್ನಡ', 'Kannada'], ['kk', 'Kazakh', 'Қазақ тілі', 'Cyrillic+Cyrillic Extended'],
  ['km', 'Khmer', 'ខ្មែរ', 'Khmer'], ['rw', 'Kinyarwanda', 'Kinyarwanda', 'Latin'], ['ko', 'Korean', '한국어', 'Hangul'], ['ku', 'Kurdish', 'Kurdî', 'Latin+Latin Extended'],
  ['ky', 'Kyrgyz', 'Кыргызча', 'Cyrillic+Cyrillic Extended'], ['lo', 'Lao', 'ລາວ', 'Lao'], ['lv', 'Latvian', 'Latviešu', 'Latin+Latin Extended'],
  ['lep', 'Lepcha', 'ᰛᰩᰴ', 'Lepcha'], ['lif', 'Limbu', 'ᤕᤠᤰᤌᤢᤱ', 'Limbu'], ['ln', 'Lingala', 'Lingála', 'Latin+African Latin'],
  ['lis', 'Lisu', 'ꓡꓲꓢꓴ', 'Lisu'], ['lt', 'Lithuanian', 'Lietuvių', 'Latin+Latin Extended'], ['mk', 'Macedonian', 'Македонски', 'Cyrillic'],
  ['mg', 'Malagasy', 'Malagasy', 'Latin'], ['ms', 'Malay', 'Melayu', 'Latin'], ['ml', 'Malayalam', 'മലയാളം', 'Malayalam'],
  ['mni', 'Manipuri', 'ꯃꯩꯇꯩꯂꯣꯟ', 'Meetei Mayek'], ['mi', 'Māori', 'Te Reo Māori', 'Latin+Latin Extended'], ['mr', 'Marathi', 'मराठी', 'Devanagari'],
  ['mn', 'Mongolian (Cyrillic)', 'Монгол', 'Cyrillic+Cyrillic Extended'], ['mn-Mong', 'Mongolian (traditional)', 'ᠮᠣᠩᠭᠣᠯ', 'Mongolian'],
  ['nqo', "N'Ko", 'ߒߞߏ', "N'Ko"], ['ne', 'Nepali', 'नेपाली', 'Devanagari'], ['no', 'Norwegian', 'Norsk', 'Latin'], ['or', 'Odia', 'ଓଡ଼ିଆ', 'Oriya'],
  ['osa', 'Osage', '𐓏𐓘𐓻𐓘𐓻𐓟', 'Osage'], ['ps', 'Pashto', 'پښتو', 'Arabic+Arabic Extended'], ['fa', 'Persian', 'فارسی', 'Arabic+Arabic Extended'],
  ['pl', 'Polish', 'Polski', 'Latin+Latin Extended'], ['pt', 'Portuguese', 'Português', 'Latin'], ['pa', 'Punjabi', 'ਪੰਜਾਬੀ', 'Gurmukhi'],
  ['rhg', 'Rohingya', '𐴌𐴗𐴥𐴝𐴙𐴚', 'Hanifi Rohingya'], ['ro', 'Romanian', 'Română', 'Latin+Latin Extended'], ['ru', 'Russian', 'Русский', 'Cyrillic'],
  ['sm', 'Samoan', 'Gagana Sāmoa', 'Latin+Latin Extended'], ['sa', 'Sanskrit', 'संस्कृतम्', 'Devanagari'], ['sat', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ', 'Ol Chiki'],
  ['sr', 'Serbian', 'Српски', 'Cyrillic'], ['si', 'Sinhala', 'සිංහල', 'Sinhala'], ['sk', 'Slovak', 'Slovenčina', 'Latin+Latin Extended'],
  ['sl', 'Slovenian', 'Slovenščina', 'Latin+Latin Extended'], ['so', 'Somali', 'Soomaali', 'Latin'], ['es', 'Spanish', 'Español', 'Latin'],
  ['su-Sund', 'Sundanese', 'ᮘᮞ ᮞᮥᮔ᮪ᮓ', 'Sundanese'], ['sw', 'Swahili', 'Kiswahili', 'Latin'], ['sv', 'Swedish', 'Svenska', 'Latin'], ['syr', 'Syriac', 'ܣܘܪܝܝܐ', 'Syriac'],
  ['khb', 'Tai Lü', 'ᦅᧄᦺᦑᦟᦹᧉ', 'New Tai Lue'], ['tdd', 'Tai Nüa', 'ᥖᥭᥰᥘᥫᥴ', 'Tai Le'], ['nod', 'Northern Thai', 'ᨣᩤᩴᨾᩮᩬᩥᨦ', 'Tai Tham'],
  ['zgh', 'Tamazight', 'ⵜⴰⵎⴰⵣⵉⵖⵜ', 'Tifinagh'], ['ta', 'Tamil', 'தமிழ்', 'Tamil'], ['te', 'Telugu', 'తెలుగు', 'Telugu'], ['th', 'Thai', 'ไทย', 'Thai'],
  ['ti', 'Tigrinya', 'ትግርኛ', 'Ethiopic'], ['tr', 'Turkish', 'Türkçe', 'Latin+Latin Extended'], ['uk', 'Ukrainian', 'Українська', 'Cyrillic'],
  ['ur', 'Urdu', 'اردو', 'Arabic+Arabic Extended'], ['uz', 'Uzbek', 'Oʻzbekcha', 'Latin'], ['vai', 'Vai', 'ꕙꔤ', 'Vai'],
  ['vi', 'Vietnamese', 'Tiếng Việt', 'Latin+Vietnamese'], ['cy', 'Welsh', 'Cymraeg', 'Latin'], ['yi', 'Yiddish', 'ייִדיש', 'Hebrew'],
  ['yo', 'Yoruba', 'Yorùbá', 'Latin+African Latin'], ['ii', 'Yi', 'ꆈꌠꉙ', 'Yi'], ['zu', 'Zulu', 'isiZulu', 'Latin']
].map(([tag, name, nativeName, systems]) => Object.freeze({ tag, name, nativeName, writingSystems: Object.freeze(systems.split('+')) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export const listLanguages = () => LANGUAGES.map(language => ({ ...language, writingSystems: [...language.writingSystems] }));
