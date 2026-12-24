const DEVANAGARI_VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'an', 'अः': 'ah',
};
const DEVANAGARI_MATRAS = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ः': 'h',
  'ँ': 'n', '्': '', '़': '',
};
const DEVANAGARI_CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const DEVANAGARI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
const HINDI_WORD_OVERRIDES = {
  'भारत': 'bharat', 'भारतीय': 'bharatiya', 'डिजिटल': 'digital', 'सुरक्षा': 'suraksha',
  'असली': 'asli', 'सच': 'sach', 'सरकार': 'sarkar', 'सुप्रीम': 'supreme', 'कोर्ट': 'court',
  'न्यायालय': 'nyayalay', 'संविधान': 'samvidhan', 'अधिकार': 'adhikar', 'रिपोर्ट': 'report',
  'जांच': 'janch', 'की': 'ki', 'का': 'ka', 'के': 'ke', 'में': 'mein', 'और': 'aur',
  'है': 'hai', 'हैं': 'hain', 'नहीं': 'nahin', 'पर': 'par', 'से': 'se', 'को': 'ko', 'ने': 'ne',
};

function transliterateWord(word) {
  if (HINDI_WORD_OVERRIDES[word]) return HINDI_WORD_OVERRIDES[word];
  let out = '';
  const chars = Array.from(word);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (next === '़' && DEVANAGARI_CONSONANTS[ch + next]) {
      out += DEVANAGARI_CONSONANTS[ch + next];
      const after = chars[i + 2];
      if (after && !DEVANAGARI_MATRAS[after] && after !== '्' && i + 2 < chars.length) out += 'a';
      i++;
      continue;
    }
    if (DEVANAGARI_VOWELS[ch]) out += DEVANAGARI_VOWELS[ch];
    else if (DEVANAGARI_MATRAS[ch] !== undefined) out += DEVANAGARI_MATRAS[ch];
    else if (DEVANAGARI_CONSONANTS[ch]) {
      out += DEVANAGARI_CONSONANTS[ch];
      if (next && DEVANAGARI_CONSONANTS[next]) out += 'a';
    } else if (DEVANAGARI_DIGITS[ch]) out += DEVANAGARI_DIGITS[ch];
    else out += ch;
  }
  return out;
}

export function transliterateHindi(input) {
  return String(input || '')
    .normalize('NFC')
    .split(/(\s+)/)
    .map(token => (/[\u0900-\u097F]/.test(token) ? transliterateWord(token) : token))
    .join('');
}

export function slugifyMultilingual(input, maxLen = 85) {
  return transliterateHindi(input)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen)
    .replace(/-$/g, '');
}
