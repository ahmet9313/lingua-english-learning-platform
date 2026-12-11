// Plain text from uploaded novel files. Heavy parsers are imported lazily so they
// don't slow down server start-up.
import fs from 'node:fs/promises';
import { htmlToText, reflowPdfText } from './text.js';

async function extractPdf(filePath) {
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: await fs.readFile(filePath) });
  try {
    const result = await parser.getText({ pageJoiner: '' });
    return reflowPdfText(result.text || '');
  } finally {
    await parser.destroy().catch(() => {});
  }
}

async function extractEpub(filePath) {
  const { EPub } = (await import('epub2')).default;
  const epub = await EPub.createAsync(filePath);
  const chapters = [];
  for (const chapter of epub.flow || []) {
    try {
      const html = await new Promise((resolve, reject) => {
        epub.getChapter(chapter.id, (err, text) => (err ? reject(err) : resolve(text)));
      });
      const text = htmlToText(html);
      if (text) chapters.push(text);
    } catch {
      /* skip unreadable chapter */
    }
  }
  return chapters.join('\n\n');
}

export async function extractText(filePath, format) {
  if (format === 'pdf') return extractPdf(filePath);
  if (format === 'epub') return extractEpub(filePath);
  if (format === 'txt') return (await fs.readFile(filePath, 'utf8')).replace(/^﻿/, '');
  return '';
}
