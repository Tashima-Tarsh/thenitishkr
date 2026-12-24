import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import Tesseract from 'tesseract.js';

// Configure PDF.js worker using bundled worker or blob fallback
if (pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/newsroom-admin/pdf.worker.min.mjs';
}

export async function extractPdfPages(file, onProgress) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map(item => item.str || '').join(' ').replace(/\s+/g, ' ').trim();
    pages.push({ pageNumber: i, text, ocrLanguage: 'pdf-text', confidence: 1 });
    if (onProgress) onProgress(i, pdf.numPages);
  }
  return { pageCount: pdf.numPages, pages, method: 'pdfjs-text' };
}

export async function extractDocxText(file) {
  const buffer = await file.arrayBuffer();
  const res = await mammoth.extractRawText({ arrayBuffer: buffer });
  return {
    pageCount: 1,
    pages: [{ pageNumber: 1, text: res.value || '', ocrLanguage: 'docx-text', confidence: 1 }],
    method: 'mammoth-docx',
  };
}

export async function runImageOcr(fileOrBlob, { lang = 'eng+hin', onProgress } = {}) {
  const result = await Tesseract.recognize(fileOrBlob, lang, {
    logger: m => {
      if (onProgress && m.status === 'recognizing text') {
        onProgress(Math.round((m.progress || 0) * 100));
      }
    },
  });
  return {
    pageCount: 1,
    pages: [{
      pageNumber: 1,
      text: (result?.data?.text || '').trim(),
      ocrLanguage: lang,
      confidence: Number(result?.data?.confidence || 0),
    }],
    method: `tesseract-ocr:${lang}`,
  };
}

export async function extractDocument(file, { ocrLang = 'eng+hin', onProgress } = {}) {
  const type = file.type || '';
  const name = (file.name || '').toLowerCase();
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return extractPdfPages(file, onProgress);
  }
  if (type.includes('wordprocessingml') || name.endsWith('.docx')) {
    return extractDocxText(file);
  }
  if (type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(name)) {
    return runImageOcr(file, { lang: ocrLang, onProgress });
  }
  const text = await file.text();
  return {
    pageCount: 1,
    pages: [{ pageNumber: 1, text, ocrLanguage: 'plain', confidence: 1 }],
    method: 'plain-text',
  };
}
