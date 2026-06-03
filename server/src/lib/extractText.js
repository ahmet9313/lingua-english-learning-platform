'use strict';
// Extract plain text from uploaded novel files (pdf / epub / txt).
const fs = require('fs');

async function extractPdf(filePath) {
  const pdfParse = require('pdf-parse');
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);
  return data.text || '';
}

async function extractEpub(filePath) {
  const { EPub } = require('epub2');
  const epub = await EPub.createAsync(filePath);
  const chapters = epub.flow || [];
  let out = '';
  for (const ch of chapters) {
    try {
      const html = await new Promise((resolve, reject) => {
        epub.getChapter(ch.id, (err, text) => (err ? reject(err) : resolve(text)));
      });
      out += htmlToText(html) + '\n\n';
    } catch (e) {
      /* skip bad chapter */
    }
  }
  return out.trim();
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractText(filePath, format) {
  if (format === 'pdf') return extractPdf(filePath);
  if (format === 'epub') return extractEpub(filePath);
  if (format === 'txt') return fs.readFileSync(filePath, 'utf8');
  return '';
}

module.exports = { extractText, extractPdf, extractEpub, htmlToText };
