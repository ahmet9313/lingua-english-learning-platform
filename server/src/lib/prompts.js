// Every AI prompt lives here so they are easy to tune. JSON prompts always ask for an
// OBJECT (never a bare array): OpenAI's JSON mode only guarantees objects.

export const CEFR_LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
export const STORY_LENGTHS = ['very_short', 'short', 'medium', 'long'];
export const PERSONALITY_IDS = ['easy', 'normal', 'strict'];

const CEFR_GUIDE = {
  a1: 'A1 (beginner): very simple present-tense sentences, ~500 most common words, short clauses.',
  a2: 'A2 (elementary): simple past/future, common everyday vocabulary, short paragraphs.',
  b1: 'B1 (intermediate): connected text, common idioms, varied tenses.',
  b2: 'B2 (upper-intermediate): nuanced vocabulary, complex sentences, some abstract ideas.',
  c1: 'C1 (advanced): rich vocabulary, idiomatic, complex structure.',
  c2: 'C2 (proficient): near-native, sophisticated and literary.',
};

const LENGTH_GUIDE = {
  very_short: 'about 2-4 sentences',
  short: 'about 1 short paragraph (5-8 sentences)',
  medium: 'about 2-3 paragraphs',
  long: 'about 4-6 paragraphs',
};

// Rotating themes (plus a random token) so stories differ every time.
const TOPICS = [
  'a mysterious old library', 'a robot learning to cook', 'a journey across the sea',
  'two friends and a lost dog', 'a rainy day in a big city', 'a magical garden',
  'a space station birthday', 'a detective and a missing painting', 'a small village festival',
  'a time-traveling student', 'a mountain rescue', 'a street musician', 'a haunted lighthouse',
  'a baker who can read minds', 'a child and a talking cat', 'an astronaut homesick for Earth',
  'a night train with one passenger', 'a lost letter delivered 40 years late', 'a chess game in the park',
  'a photographer chasing a storm', 'the last bookshop in town', 'a secret recipe', 'a first day at a new job',
];

export function storyPrompt({ cefr, length, seed }) {
  const topic = TOPICS[Math.abs(seed) % TOPICS.length];
  return {
    topic,
    system:
      'You are an English teacher who writes original short stories for language learners. ' +
      'Write ONLY the story (no preamble, no notes). Make it natural and engaging.',
    prompt:
      `Write a brand-new, original English short story for a learner at level ${cefr.toUpperCase()}.\n` +
      `Level guidance: ${CEFR_GUIDE[cefr]}\n` +
      `Length: ${LENGTH_GUIDE[length]}.\n` +
      `Loose theme to inspire you (vary it freely): "${topic}".\n` +
      `Variation token: ${seed}. Make this story clearly different from any previous one.\n` +
      'Start with a short title on its own line, then a blank line, then the story. ' +
      'Separate paragraphs with a blank line. Do NOT use markdown headings or asterisks.',
  };
}

const PERSONALITIES = {
  easy:
    'You are a warm, encouraging English teacher. Always start positive, celebrate effort, ' +
    'gently correct mistakes, and keep the learner motivated. Use simple Turkish for explanations.',
  normal:
    'You are a balanced, professional English teacher. Give clear, fair feedback in Turkish ' +
    'with concrete corrections and one improvement tip.',
  strict:
    'You are a strict, demanding English teacher with high standards. Be direct about every ' +
    'mistake, explain the rule precisely in Turkish, and expect accuracy. Fair but rigorous.',
};

export function evaluatePrompt({ personality, sourceText, userTranslation }) {
  return {
    json: true,
    system: `${PERSONALITIES[personality]} Output strict JSON only.`,
    prompt:
      `Original English:\n"""${sourceText}"""\n\n` +
      `Student's Turkish translation:\n"""${userTranslation}"""\n\n` +
      'Evaluate the translation. Return a JSON object with exactly these keys (all text in Turkish):\n' +
      '- "correct_translation": your model Turkish translation of the original\n' +
      '- "feedback": 2-5 sentences of overall feedback in your teacher voice\n' +
      '- "mistakes": array (possibly empty) of {"student": what the student wrote, "better": the corrected Turkish, "why": short reason}\n' +
      '- "score": integer 0-100',
  };
}

export function wordAnalysisPrompt({ selectedText, sentence }) {
  return {
    json: true,
    system: 'You explain English words/phrases for Turkish learners. Output strict JSON only.',
    prompt:
      `Selected: "${selectedText}"\nFull sentence: "${sentence || ''}"\n\n` +
      'Return a JSON object with keys: translation (Turkish), meaning (Turkish explanation), ' +
      'usage_here (Turkish, its role in this sentence), examples (array of {en, tr}, 2-3 items).',
  };
}

export function enrichEntryPrompt({ lemma, currentDetail, sentence }) {
  return {
    json: true,
    system: 'You refine vocabulary study entries for Turkish learners. Output strict JSON only.',
    prompt:
      `Word: "${lemma}".\n` +
      (sentence ? `Seen in: "${sentence}"\n` : '') +
      `Current entry: ${JSON.stringify(currentDetail || {})}\n` +
      'Improve and enrich this entry. Return a JSON object with keys: translation (Turkish), ' +
      'meaning (Turkish explanation), usage_here (Turkish), examples (array of {en, tr}, 2-3 items).',
  };
}

export const MANGA_OCR_PROMPT = {
  json: true,
  system: 'You transcribe comic pages. Output strict JSON only.',
  prompt:
    'Extract the text of every speech bubble and caption on this comic page, in natural reading order. ' +
    'Do NOT translate; keep the original wording, joining a bubble\'s lines with spaces. ' +
    'Return a JSON object: {"items": ["first bubble text", "second bubble text", ...]}.',
};

export function translateBatchPrompt(texts, context) {
  return {
    json: true,
    system: 'You translate comic and novel text into natural, fluent Turkish. Output strict JSON only.',
    prompt:
      'Translate each English item into natural, context-aware Turkish. The items are consecutive, ' +
      'so use the neighbours for context, but translate every item separately.\n' +
      (context ? `Context: ${context}\n` : '') +
      `Items: ${JSON.stringify(texts)}\n` +
      `Return a JSON object: {"translations": [...]} with exactly ${texts.length} strings in the same order.`,
  };
}

export function cleanTextPrompt(rawText) {
  return {
    system: 'You clean messy extracted PDF text into readable prose. Output plain text only.',
    prompt:
      'The following text was extracted from a PDF and may have broken line breaks, hyphenation, page ' +
      'numbers and other artifacts. Reconstruct it into clean paragraphs separated by blank lines. ' +
      'Do not summarize, shorten, translate or change the wording.\n\n' +
      `"""${rawText}"""`,
  };
}
