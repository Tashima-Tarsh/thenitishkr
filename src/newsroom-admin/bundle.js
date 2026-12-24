import { newsroomDb, saveLocalDraft, listLocalDrafts, saveLocalRevision } from './db.js';
import { transliterateHindi, slugifyMultilingual } from './transliterate.js';
import { mountLexicalEditor, sanitizeHtml, diffTextWords } from './editor.js';
import { extractDocument, extractPdfPages, extractDocxText, runImageOcr } from './research-ocr.js';
import {
  COVER_PRESETS,
  measureImageDimensions,
  compressEditorialImage,
  createMediaUploader,
  createCropper,
  createImageStudio,
} from './media-studio.js';
import { renderAnalyticsChart } from './charts.js';

window.NewsroomLibs = {
  newsroomDb,
  saveLocalDraft,
  listLocalDrafts,
  saveLocalRevision,
  transliterateHindi,
  slugifyMultilingual,
  mountLexicalEditor,
  sanitizeHtml,
  diffTextWords,
  extractDocument,
  extractPdfPages,
  extractDocxText,
  runImageOcr,
  COVER_PRESETS,
  measureImageDimensions,
  compressEditorialImage,
  createMediaUploader,
  createCropper,
  createImageStudio,
  renderAnalyticsChart,
};
