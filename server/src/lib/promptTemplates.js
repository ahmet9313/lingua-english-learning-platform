'use strict';
// Prompt builders for the AI features. Kept in one place so they're easy to tweak.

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

// Rotating themes so stories differ every time (combined with random seed).
const TOPICS = [
  'a mysterious old library', 'a robot learning to cook', 'a journey across the sea',
  'two friends and a lost dog', 'a rainy day in a big city', 'a magical garden',
  'a space station birthday', 'a detective and a missing painting', 'a small village festival',
  'a time-traveling student', 'a mountain rescue', 'a street musician', 'a haunted lighthouse',
  'a baker who can read minds', 'a child and a talking cat', 'an astronaut homesick for Earth',
];

function pickTopic(seed) {
  return TOPICS[Math.abs(seed) % TOPICS.length];
}

function storyPrompt({ cefr, length, seed }) {
  const topic = pickTopic(seed);
  return {
    system:
      'You are an English teacher who writes original short stories for language learners. ' +
      'Write ONLY the story (no preamble, no notes). Make it natural and engaging.',
    prompt:
      `Write a brand-new, original English short story for a learner at level ${cefr.toUpperCase()}.\n` +
      `Level guidance: ${CEFR_GUIDE[cefr] || CEFR_GUIDE.b1}\n` +
      `Length: ${LENGTH_GUIDE[length] || LENGTH_GUIDE.short}.\n` +
      `Loose theme to inspire you (vary it freely): "${topic}".\n` +
      `Variation token: ${seed}. Make this story clearly different from any previous one.\n` +
      `Start with a short title on its own line, then a blank line, then the story. ` +
      `For medium/long stories, separate paragraphs with a blank line for readability. ` +
      `Do NOT use markdown headings or asterisks.`,
    topic,
  };
}

const PERSONALITIES = {
  easy: {
    label: 'Motive Edici',
    system:
      'You are a warm, encouraging English teacher. Always start positive, celebrate effort, ' +
      'gently correct mistakes, and keep the learner motivated. Use simple Turkish for explanations.',
  },
  normal: {
    label: 'Normal',
    system:
      'You are a balanced, professional English teacher. Give clear, fair feedback in Turkish ' +
      'with concrete corrections and one improvement tip.',
  },
  strict: {
    label: 'Disiplinli',
    system:
      'You are a strict, demanding English teacher with high standards. Be direct about every ' +
      'mistake, explain the rule precisely in Turkish, and expect accuracy. Fair but rigorous.',
  },
};

function assistantEvaluatePrompt({ personality, sourceText, userTranslation }) {
  const p = PERSONALITIES[personality] || PERSONALITIES.normal;
  return {
    system: p.system,
    prompt:
      `Original English: "${sourceText}"\n` +
      `Student's Turkish translation: "${userTranslation}"\n\n` +
      `Evaluate the student's translation. Respond in Turkish using this exact markdown shape:\n` +
      `**🎯 Doğru Çeviri:** [your model Turkish translation]\n\n` +
      `**📝 Değerlendirme:** [step-by-step feedback]\n\n` +
      `**⭐ Puan:** [0-100]`,
  };
}

// Word analysis for the WordAnalysisModal "detailed" tab.
function wordAnalysisPrompt({ selectedText, sentence }) {
  return {
    system: 'You explain English words/phrases for Turkish learners. Output strict JSON only.',
    prompt:
      `Selected: "${selectedText}"\nFull sentence: "${sentence || ''}"\n\n` +
      `Return JSON with keys: translation (Turkish), meaning (Turkish explanation), ` +
      `usage_here (Turkish, role in this sentence), examples (array of {en, tr}, 2-3 items).`,
    json: true,
  };
}

// Manga: extract speech-bubble text in reading order (no translation).
const MANGA_OCR_PROMPT =
  "Extract the text from each speech bubble / caption on this comic page, in natural reading order. " +
  "Do NOT translate. Return a JSON array: [{ \"original\": \"text\", \"translated\": \"\" }].";

function blockTranslatePrompt(texts, context) {
  return {
    system: 'You translate comic/novel dialogue into natural Turkish. Output strict JSON only.',
    prompt:
      `Translate each English item into natural, context-aware Turkish.\n` +
      (context ? `Context: ${context}\n` : '') +
      `Items: ${JSON.stringify(texts)}\n` +
      `Return JSON array of strings (Turkish), same order and length.`,
    json: true,
  };
}

function novelSplitPrompt(text) {
  return {
    system: 'You prepare novel text for translation practice. Output strict JSON only.',
    prompt:
      `Split the following novel passage into sensible translation blocks (sentences or short ` +
      `groups). Keep original wording.\n\nText:\n"""${text}"""\n\n` +
      `Return JSON array of strings (the blocks, in order).`,
    json: true,
  };
}

function pdfToFulltextPrompt(rawText) {
  return {
    system: 'You clean messy extracted PDF text into clean readable prose. Output plain text only.',
    prompt:
      `The following text was extracted from a PDF and may have broken line breaks, hyphenation, ` +
      `and artifacts. Reconstruct it into clean, readable paragraphs without changing the content.\n\n` +
      `"""${rawText}"""`,
  };
}

module.exports = {
  CEFR_GUIDE,
  LENGTH_GUIDE,
  TOPICS,
  storyPrompt,
  PERSONALITIES,
  assistantEvaluatePrompt,
  wordAnalysisPrompt,
  MANGA_OCR_PROMPT,
  blockTranslatePrompt,
  novelSplitPrompt,
  pdfToFulltextPrompt,
};
