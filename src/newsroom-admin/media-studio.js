import Uppy from '@uppy/core';
import Dashboard from '@uppy/dashboard';
import XHRUpload from '@uppy/xhr-upload';
import '@uppy/core/css/style.min.css';
import '@uppy/dashboard/css/style.min.css';
import Cropper from 'cropperjs';
import imageCompression from 'browser-image-compression';
import * as fabric from 'fabric';

export const COVER_PRESETS = [
  { id: 'og', label: 'Open Graph / Social (1200×630)', width: 1200, height: 630 },
  { id: 'discover-16x9', label: 'Google Discover / X (1200×675)', width: 1200, height: 675 },
  { id: 'hd-16x9', label: 'Editorial Wide (1600×900)', width: 1600, height: 900 },
  { id: 'full-hd', label: 'Full HD (1920×1080)', width: 1920, height: 1080 },
  { id: 'square', label: 'Instagram / LinkedIn Square (1080×1080)', width: 1080, height: 1080 },
  { id: 'portrait', label: 'Instagram Portrait (1080×1350)', width: 1080, height: 1350 },
  { id: 'story', label: 'Vertical Story / Reel (1080×1920)', width: 1080, height: 1920 },
];

export function measureImageDimensions(fileOrUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const isBlob = typeof fileOrUrl !== 'string';
    const src = isBlob ? URL.createObjectURL(fileOrUrl) : fileOrUrl;
    img.onload = () => {
      if (isBlob) URL.revokeObjectURL(src);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      if (isBlob) URL.revokeObjectURL(src);
      reject(new Error('Could not measure image dimensions.'));
    };
    img.src = src;
  });
}

export async function compressEditorialImage(file, { maxWidthOrHeight = 1920, fileType = 'image/webp', maxSizeMB = 1.5 } = {}) {
  return imageCompression(file, {
    maxSizeMB,
    maxWidthOrHeight,
    useWebWorker: true,
    fileType,
    preserveExif: false,
  });
}

export function createMediaUploader(targetEl, { endpoint = '/api/newsroom/media', onComplete } = {}) {
  const uppy = new Uppy({
    autoProceed: false,
    restrictions: {
      maxFileSize: 25 * 1024 * 1024,
      allowedFileTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'],
    },
  });
  uppy.use(Dashboard, {
    target: targetEl,
    inline: true,
    height: 320,
    proudlyDisplayPoweredByUppy: false,
    note: 'Images up to 25 MB. Dimensions measured automatically.',
  });
  uppy.use(XHRUpload, {
    endpoint,
    fieldName: 'file',
    formData: true,
    withCredentials: true,
  });
  if (onComplete) {
    uppy.on('complete', onComplete);
  }
  return uppy;
}

export function createCropper(imgEl, { aspectRatio = 16 / 9 } = {}) {
  return new Cropper(imgEl, {
    aspectRatio,
    viewMode: 1,
    autoCropArea: 0.9,
    responsive: true,
  });
}

export function createImageStudio(canvasEl, { width = 1200, height = 675 } = {}) {
  const canvas = new fabric.Canvas(canvasEl, {
    width,
    height,
    backgroundColor: '#0d1b2f',
    preserveObjectStacking: true,
  });

  function addBrandBar(label = 'THENITISHKR · INVESTIGATION') {
    const bar = new fabric.Rect({
      left: 0,
      top: 0,
      width: canvas.getWidth(),
      height: 54,
      fill: 'rgba(13,27,47,0.92)',
      selectable: false,
    });
    const text = new fabric.IText(label, {
      left: 28,
      top: 15,
      fontSize: 18,
      fontFamily: 'Inter, system-ui, sans-serif',
      fontWeight: 'bold',
      fill: '#f0c678',
    });
    canvas.add(bar, text);
    canvas.renderAll();
  }

  function addHeadline(text = 'Headline in English or हिन्दी', { top = 120, color = '#ffffff', fontSize = 46 } = {}) {
    const tb = new fabric.Textbox(text, {
      left: 40,
      top,
      width: canvas.getWidth() - 80,
      fontSize,
      fontFamily: 'Noto Sans Devanagari, Inter, Georgia, serif',
      fontWeight: 'bold',
      fill: color,
      lineHeight: 1.2,
    });
    canvas.add(tb);
    canvas.setActiveObject(tb);
    canvas.renderAll();
    return tb;
  }

  function addRedactionBox() {
    const rect = new fabric.Rect({
      left: 100,
      top: 100,
      width: 240,
      height: 44,
      fill: '#000000',
      stroke: '#c98f3f',
      strokeWidth: 1,
    });
    canvas.add(rect);
    canvas.setActiveObject(rect);
    canvas.renderAll();
    return rect;
  }

  function addWatermark(label = 'THENITISHKR.IN') {
    const wm = new fabric.IText(label, {
      left: canvas.getWidth() - 260,
      top: canvas.getHeight() - 44,
      fontSize: 16,
      fontFamily: 'Inter, sans-serif',
      fill: 'rgba(255,255,255,0.65)',
    });
    canvas.add(wm);
    canvas.renderAll();
    return wm;
  }

  function applyTemplate(kind) {
    canvas.clear();
    if (kind === 'breaking') {
      canvas.set('backgroundColor', '#7f1d1d');
      addBrandBar('THENITISHKR · BREAKING NEWS');
      addHeadline('BREAKING: Key verified development', { top: 140, color: '#ffffff', fontSize: 52 });
      addWatermark('thenitishkr.in');
    } else if (kind === 'social') {
      canvas.set('backgroundColor', '#10243d');
      addBrandBar('THENITISHKR · PUBLIC INTEREST');
      addHeadline('What the official record actually shows', { top: 140, color: '#f8fafc', fontSize: 46 });
      addWatermark('thenitishkr.in');
    } else if (kind === 'timeline') {
      canvas.set('backgroundColor', '#f5f0e6');
      addBrandBar('THENITISHKR · EVIDENCE TIMELINE');
      addHeadline('Key Dates & Official Filings', { top: 84, color: '#0d1b2f', fontSize: 38 });
      const line = new fabric.Rect({ left: 80, top: 200, width: canvas.getWidth() - 160, height: 4, fill: '#c98f3f' });
      canvas.add(line);
      canvas.renderAll();
    } else {
      canvas.set('backgroundColor', '#0d1b2f');
      addBrandBar('THENITISHKR · INVESTIGATION');
      addHeadline('Investigative Report Cover', { top: 160, color: '#ffffff', fontSize: 48 });
      addWatermark('thenitishkr.in');
    }
  }

  async function addImageFromFile(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await fabric.FabricImage.fromURL(url, { crossOrigin: 'anonymous' });
      const scale = Math.min(canvas.getWidth() / (img.width || 1), canvas.getHeight() / (img.height || 1), 1);
      img.scale(scale);
      canvas.add(img);
      canvas.sendObjectToBack(img);
      canvas.renderAll();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return {
    canvas,
    addBrandBar,
    addHeadline,
    addRedactionBox,
    addWatermark,
    applyTemplate,
    addImageFromFile,
    setBackgroundColor(color) {
      canvas.set('backgroundColor', color);
      canvas.renderAll();
    },
    exportDataUrl(format = 'png') {
      return canvas.toDataURL({ format, quality: 0.92, multiplier: 1 });
    },
    toBlob(type = 'image/webp') {
      return new Promise(resolve => canvasEl.toBlob(resolve, type, 0.92));
    },
  };
}
