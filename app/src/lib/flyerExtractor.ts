/**
 * KrownCF In-App Flyer Studio Engine
 * Unpacks .zip, .rar (RAR4/RAR5 via WASM), .psd, and image files directly in the browser,
 * loads bundled .ttf/.otf fonts via FontFace API, parses all real Photoshop layers with ag-psd,
 * and exports high-resolution PNG, JPG, and print-ready PDF.
 */

import { readPsd, type Layer as PsdLayer, type Color } from 'ag-psd';
import { unzipSync } from 'fflate';
import { createExtractorFromData } from 'node-unrar-js';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

export type LayerType = 'image' | 'text' | 'shape';

export type ShapeKind = 'rect' | 'circle' | 'pill' | 'line';

export type MaskShape = 'none' | 'circle' | 'rounded' | 'arch' | 'hexagon' | 'diamond' | 'star' | 'heart';

export type LayerAnimation = 'none' | 'fade' | 'pop' | 'slideUp' | 'slideLeft' | 'zoom' | 'pulse';

export type ColorMood = 'none' | 'gold' | 'purple' | 'neon' | 'emerald' | 'cinema';

export interface CropRect {
  /** Normalized 0..1 coordinates inside the image layer */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface StudioLayer {
  id: string;
  name: string;
  type: LayerType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
  blendMode: GlobalCompositeOperation;
  // Image properties (also holds original PSD raster snapshot for untouched text layers)
  imageUrl?: string;
  imageEl?: HTMLImageElement | null;
  flipX?: boolean;
  flipY?: boolean;
  borderRadius?: number;
  brightness?: number; // 100 = normal
  contrast?: number; // 100 = normal
  saturation?: number; // 100 = normal
  /** How replacement photos fit inside the layer frame ('cover' prevents face stretching) */
  imageFit?: 'stretch' | 'contain' | 'cover';
  /** Soft bottom fade percentage (0..60) for blending portraits into flyer backgrounds */
  bottomFade?: number;
  /** Decorative clipping mask shape (Circle, Arch, Hexagon, Star, Heart, etc.) */
  maskShape?: MaskShape;
  /** Per-layer Motion Reel animation preset */
  animation?: LayerAnimation;
  /** True for full-canvas background/lighting layers */
  isFullCanvasBg?: boolean;
  // Text properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold' | '900';
  fontStyle?: 'normal' | 'italic';
  textAlign?: 'left' | 'center' | 'right';
  color?: string;
  gradientEnabled?: boolean;
  gradientColor2?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  letterSpacing?: number;
  lineHeight?: number;
  uppercase?: boolean;
  textBgColor?: string;
  textBgOpacity?: number;
  /** True once user edits a PSD text layer so we switch from PSD raster preview to live text rendering */
  textModified?: boolean;
  /** Sibling decorative raster/path layers in the same tight PSD text group to auto-hide on text edit */
  linkedEffectIds?: string[];
  // Shape properties
  shapeKind?: ShapeKind;
  fillColor?: string;
  borderColor?: string;
  borderWidth?: number;
}

export interface StudioDocument {
  title: string;
  width: number;
  height: number;
  backgroundColor: string;
  colorMood?: ColorMood;
  layers: StudioLayer[];
  loadedFonts: string[];
  sourceFormat: 'psd' | 'image' | 'blank';
  sourceBlob?: Blob;
  sourceFileName?: string;
}

export const BUILTIN_FONTS = [
  'Impact',
  'Arial Black',
  'Montserrat',
  'Poppins',
  'Oswald',
  'Playfair Display',
  'Bebas Neue',
  'Anton',
  'Georgia',
  'Verdana',
  'Trebuchet MS',
  'Courier New',
];

let cachedUnrarWasm: ArrayBuffer | null = null;

async function getUnrarWasm(): Promise<ArrayBuffer> {
  if (cachedUnrarWasm) return cachedUnrarWasm;
  const res = await fetch('/unrar.wasm');
  if (!res.ok) throw new Error('Unable to load RAR extractor engine (/unrar.wasm)');
  cachedUnrarWasm = await res.arrayBuffer();
  return cachedUnrarWasm;
}

function rgbColorToHex(c?: Color): string {
  if (!c) return '#ffffff';
  if ('r' in c && 'g' in c && 'b' in c) {
    const r = Math.max(0, Math.min(255, Math.round(c.r)));
    const g = Math.max(0, Math.min(255, Math.round(c.g)));
    const b = Math.max(0, Math.min(255, Math.round(c.b)));
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  return '#ffffff';
}

function mapPsdBlendMode(mode?: string): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'darken':
      return 'darken';
    case 'lighten':
      return 'lighten';
    case 'color dodge':
      return 'color-dodge';
    case 'color burn':
      return 'color-burn';
    case 'hard light':
      return 'hard-light';
    case 'soft light':
      return 'soft-light';
    case 'difference':
      return 'difference';
    case 'exclusion':
      return 'exclusion';
    default:
      return 'source-over';
  }
}

function normalizeFontKey(name: string): string {
  return name
    .replace(/\.(ttf|otf|woff2?)$/i, '')
    .replace(/[-_+ ]+/g, '')
    .toLowerCase();
}

function cleanFontDisplayName(filename: string): string {
  const base = filename.split(/[\\/]/).pop() || filename;
  return base
    .replace(/\.(ttf|otf|woff2?)$/i, '')
    .replace(/\+.*$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

/**
 * Loads an image cleanly for Canvas editing. In local dev, rewrites live krowncf.com URLs
 * through Vite's same-origin `/kcf-proxy` so pixel operations (crop, BG cutout, export) work
 * with zero CORS errors on every live catalog flyer!
 */
export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  const resolvedSrc =
    import.meta.env.DEV && /^https?:\/\/(www\.)?krowncf\.com\//i.test(src)
      ? src.replace(/^https?:\/\/(www\.)?krowncf\.com/i, '/kcf-proxy')
      : src;

  const tryLoad = (url: string, withCors: boolean) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (withCors) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = url;
    });

  try {
    return await tryLoad(resolvedSrc, true);
  } catch {
    return await tryLoad(src, false);
  }
}

function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL('image/png'));
        }
      },
      'image/png',
    );
  });
}

interface ExtractedFiles {
  psd?: { name: string; data: Uint8Array };
  fonts: { name: string; data: Uint8Array }[];
  images: { name: string; data: Uint8Array }[];
}

function detectFormat(bytes: Uint8Array): 'rar' | 'zip' | 'psd' | 'image' | 'unknown' {
  if (bytes.length >= 4) {
    // RAR4/RAR5: Rar!
    if (bytes[0] === 0x52 && bytes[1] === 0x61 && bytes[2] === 0x72 && bytes[3] === 0x21) return 'rar';
    // ZIP: PK\x03\x04
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return 'zip';
    // PSD: 8BPS
    if (bytes[0] === 0x38 && bytes[1] === 0x42 && bytes[2] === 0x50 && bytes[3] === 0x53) return 'psd';
    // PNG
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image';
    // JPEG
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image';
    // WEBP (RIFF....WEBP)
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'image';
  }
  return 'unknown';
}

async function unpackArchive(bytes: Uint8Array, kind: 'zip' | 'rar'): Promise<ExtractedFiles> {
  const result: ExtractedFiles = { fonts: [], images: [] };

  const classify = (name: string, data: Uint8Array) => {
    if (!data || data.length === 0) return;
    const lower = name.toLowerCase();
    if (lower.includes('__macosx/') || lower.split(/[\\/]/).pop()?.startsWith('._')) return;
    if (lower.endsWith('.psd')) {
      // Pick the largest PSD if multiple exist
      if (!result.psd || data.length > result.psd.data.length) {
        result.psd = { name, data };
      }
    } else if (lower.endsWith('.ttf') || lower.endsWith('.otf') || lower.endsWith('.woff') || lower.endsWith('.woff2')) {
      result.fonts.push({ name, data });
    } else if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp')) {
      result.images.push({ name, data });
    }
  };

  if (kind === 'zip') {
    const entries = unzipSync(bytes);
    for (const [name, data] of Object.entries(entries)) {
      classify(name, data);
    }
    return result;
  }

  // RAR4 / RAR5 via WASM
  const wasmBinary = await getUnrarWasm();
  const dataBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const extractor = await createExtractorFromData({ wasmBinary, data: dataBuf });
  const extracted = extractor.extract();
  for (const file of extracted.files) {
    if (!file.fileHeader.flags.directory && file.extraction) {
      classify(file.fileHeader.name, file.extraction);
    }
  }
  return result;
}

async function registerBundledFonts(
  fonts: { name: string; data: Uint8Array }[],
): Promise<{ loadedNames: string[]; lookupMap: Map<string, string> }> {
  const loadedNames: string[] = [];
  const lookupMap = new Map<string, string>();

  for (const fontFile of fonts) {
    const displayName = cleanFontDisplayName(fontFile.name);
    if (!displayName) continue;
    try {
      const buf = fontFile.data.buffer.slice(
        fontFile.data.byteOffset,
        fontFile.data.byteOffset + fontFile.data.byteLength,
      ) as ArrayBuffer;
      const face = new FontFace(displayName, buf);
      const loaded = await face.load();
      document.fonts.add(loaded);
      loadedNames.push(displayName);

      // Register fuzzy lookup keys so Photoshop PostScript names match cleanly
      const baseNoExt = (fontFile.name.split(/[\\/]/).pop() || displayName).replace(/\.(ttf|otf|woff2?)$/i, '');
      lookupMap.set(normalizeFontKey(baseNoExt), displayName);
      lookupMap.set(normalizeFontKey(displayName), displayName);
      const firstToken = displayName.split(/\s+/)[0];
      if (firstToken && firstToken.length >= 4) {
        lookupMap.set(normalizeFontKey(firstToken), displayName);
      }
    } catch (err) {
      console.warn('Skipping invalid font:', fontFile.name, err);
    }
  }

  return { loadedNames, lookupMap };
}

function matchPsdFont(psdFontName: string | undefined, lookupMap: Map<string, string>, fallbackFont: string): string {
  if (!psdFontName) return fallbackFont;
  const key = normalizeFontKey(psdFontName);
  if (lookupMap.has(key)) return lookupMap.get(key)!;
  for (const [k, v] of lookupMap.entries()) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return psdFontName.replace(/-(Regular|Bold|Italic|Medium|Light|Black)$/i, '').replace(/[-_]/g, ' ') || fallbackFont;
}

async function parsePsdToDocument(
  psdBytes: Uint8Array,
  title: string,
  fontLookup: Map<string, string>,
  loadedFonts: string[],
  sourceBlob?: Blob,
  sourceFileName?: string,
): Promise<StudioDocument> {
  const psd = readPsd(psdBytes);
  let docWidth = psd.width || 1080;
  let docHeight = psd.height || 1080;
  const layers: StudioLayer[] = [];
  let seq = 0;

  type Rect = { left: number; top: number; right: number; bottom: number };
  const intersectRect = (a: Rect | null, b: Rect | null): Rect | null => {
    if (!a) return b;
    if (!b) return a;
    return {
      left: Math.max(a.left, b.left),
      top: Math.max(a.top, b.top),
      right: Math.min(a.right, b.right),
      bottom: Math.min(a.bottom, b.bottom),
    };
  };

  const clipBox: { rect: Rect | null } = { rect: null };
  let groupSeq = 0;
  const groupBuckets = new Map<string, string[]>();

  async function walk(
    psdLayers: PsdLayer[] | undefined,
    parentHidden: boolean,
    parentOpacity: number,
    parentMask: Rect | null,
    parentGroupKey: string,
  ) {
    if (!psdLayers) return;
    for (const l of psdLayers) {
      const effectiveHidden = parentHidden || Boolean(l.hidden);
      const layerOpacity = (typeof l.opacity === 'number' ? l.opacity : 1) * parentOpacity;

      if (l.children && l.children.length > 0) {
        let groupMask = parentMask;
        if (
          l.mask &&
          typeof l.mask.left === 'number' &&
          typeof l.mask.right === 'number' &&
          typeof l.mask.top === 'number' &&
          typeof l.mask.bottom === 'number' &&
          l.mask.right > l.mask.left &&
          l.mask.bottom > l.mask.top
        ) {
          const rect: Rect = {
            left: l.mask.left,
            top: l.mask.top,
            right: l.mask.right,
            bottom: l.mask.bottom,
          };
          if (!clipBox.rect && rect.right - rect.left >= docWidth * 0.8) {
            clipBox.rect = rect;
          }
          groupMask = intersectRect(parentMask, rect);
        }
        groupSeq += 1;
        await walk(l.children, effectiveHidden, layerOpacity, groupMask, `grp_${groupSeq}`);
        continue;
      }

      const left = typeof l.left === 'number' ? l.left : 0;
      const top = typeof l.top === 'number' ? l.top : 0;
      const right = typeof l.right === 'number' ? l.right : left;
      const bottom = typeof l.bottom === 'number' ? l.bottom : top;
      const width = Math.max(1, right - left);
      const height = Math.max(1, bottom - top);

      // Skip layers completely clipped outside their ancestor group's clip mask (e.g. Illustrator scratchpad objects)
      if (parentMask) {
        const overlaps =
          right > parentMask.left &&
          left < parentMask.right &&
          bottom > parentMask.top &&
          top < parentMask.bottom;
        if (!overlaps) continue;
      }

      // Skip empty layers without text or canvas pixels
      if (!l.text && !l.canvas) continue;

      let imageUrl: string | undefined;
      let imageEl: HTMLImageElement | null = null;
      if (l.canvas) {
        imageUrl = await canvasToObjectUrl(l.canvas);
        try {
          imageEl = await loadImageElement(imageUrl);
        } catch {
          imageEl = null;
        }
      }

      seq += 1;
      const id = `layer_${seq}_${Date.now().toString(36)}`;
      if (parentGroupKey) {
        const arr = groupBuckets.get(parentGroupKey) || [];
        arr.push(id);
        groupBuckets.set(parentGroupKey, arr);
      }

      if (l.text && l.text.text && l.text.text.trim().length > 0) {
        const cleanText = l.text.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const lines = cleanText.split('\n');
        const firstRunStyle = l.text.styleRuns?.[0]?.style || l.text.style;
        const psdFont = firstRunStyle?.font?.name || l.text.style?.font?.name;
        const matchedFont = matchPsdFont(psdFont, fontLookup, loadedFonts[0] || 'Montserrat');
        const fillColor = rgbColorToHex(firstRunStyle?.fillColor || l.text.style?.fillColor);

        // Estimate accurate pixel font size from bounding box height & line count
        const estimatedSize = Math.max(14, Math.round((height / Math.max(1, lines.length)) * 0.88));
        const alignRaw = l.text.paragraphStyle?.justification || 'left';
        const textAlign: 'left' | 'center' | 'right' =
          alignRaw.includes('center') ? 'center' : alignRaw.includes('right') ? 'right' : 'left';

        layers.push({
          id,
          name: (l.name || cleanText.slice(0, 24)).replace(/[\r\n]+/g, ' ').trim(),
          type: 'text',
          x: left,
          y: top,
          width,
          height,
          rotation: 0,
          opacity: Math.max(0, Math.min(1, layerOpacity)),
          visible: !effectiveHidden,
          locked: false,
          blendMode: mapPsdBlendMode(l.blendMode),
          imageUrl,
          imageEl,
          text: cleanText,
          fontFamily: matchedFont,
          fontSize: estimatedSize,
          fontWeight: /bold|black|heavy/i.test(psdFont || '') ? 'bold' : 'normal',
          fontStyle: /italic|oblique/i.test(psdFont || '') ? 'italic' : 'normal',
          textAlign,
          color: fillColor,
          gradientEnabled: false,
          gradientColor2: '#FF6B00',
          strokeColor: '#000000',
          strokeWidth: 0,
          shadowColor: 'rgba(0,0,0,0.45)',
          shadowBlur: 0,
          letterSpacing: 0,
          lineHeight: 1.12,
          uppercase: false,
          textModified: false,
        });
      } else if (imageUrl && imageEl) {
        const isFullBg = width >= docWidth * 0.9 && height >= Math.min(docHeight, docWidth) * 0.75;
        layers.push({
          id,
          name: (l.name || `Image ${seq}`).replace(/[\r\n]+/g, ' ').trim(),
          type: 'image',
          x: left,
          y: top,
          width,
          height,
          rotation: 0,
          opacity: Math.max(0, Math.min(1, layerOpacity)),
          visible: !effectiveHidden,
          locked: false,
          blendMode: mapPsdBlendMode(l.blendMode),
          imageUrl,
          imageEl,
          imageFit: 'stretch',
          bottomFade: 0,
          isFullCanvasBg: isFullBg,
          flipX: false,
          flipY: false,
          borderRadius: 0,
          brightness: 100,
          contrast: 100,
          saturation: 100,
        });
      }
    }
  }

  await walk(psd.children, false, 1, null, 'root');

  // Auto-link decorative raster/vector text-effect siblings inside tight PSD text groups
  // (e.g. Illustrator-exported gradient title artwork paired with a live text layer in the same <Group>)
  const layerMap = new Map(layers.map((l) => [l.id, l]));
  for (const [grpKey, memberIds] of groupBuckets.entries()) {
    if (grpKey === 'root' || memberIds.length < 2 || memberIds.length > 5) continue;
    const members = memberIds.map((mid) => layerMap.get(mid)).filter((m): m is StudioLayer => Boolean(m));
    const textMembers = members.filter((m) => m.type === 'text');
    const imgMembers = members.filter((m) => m.type === 'image' && !m.isFullCanvasBg);
    if (textMembers.length === 1 && imgMembers.length > 0) {
      const txt = textMembers[0];
      const paired = imgMembers.filter((im) => {
        const horizOverlap = Math.min(txt.x + txt.width, im.x + im.width) - Math.max(txt.x, im.x);
        const vertNear = Math.abs(im.y - txt.y) < Math.max(txt.height, im.height) * 1.4;
        return horizOverlap > Math.min(txt.width, im.width) * 0.5 && vertNear;
      });
      if (paired.length > 0) {
        txt.linkedEffectIds = paired.map((p) => p.id);
        // Pre-configure rich fire-gradient styling for when the user edits this title,
        // WITHOUT stretching the untouched PSD raster preview height before editing!
        const maxBottom = Math.max(txt.y + txt.height, ...paired.map((p) => p.y + p.height));
        const combinedH = maxBottom - txt.y;
        const lines = (txt.text || '').split('\n').length;
        if (combinedH > txt.height * 1.15 && lines >= 2) {
          txt.fontSize = Math.max(txt.fontSize || 48, Math.round((combinedH / lines) * 0.85));
          txt.color = '#FF6B00';
          txt.gradientEnabled = true;
          txt.gradientColor2 = '#B81D13';
          txt.shadowBlur = 12;
          txt.textAlign = 'center';
        }
      }
    }
  }

  // If an Illustrator-exported PSD had off-canvas scratchpad objects clipped by a top-level <Clip Group> mask,
  // trim empty top/left/bottom/right canvas void down to the real visible artboard!
  if (clipBox.rect && layers.length > 0) {
    const visibleLayers = layers.filter((l) => l.visible);
    if (visibleLayers.length > 0) {
      const minTop = visibleLayers.reduce((m, l) => Math.min(m, l.y), Infinity);
      const minLeft = visibleLayers.reduce((m, l) => Math.min(m, l.x), Infinity);
      const maxBottom = visibleLayers.reduce((m, l) => Math.max(m, l.y + l.height), 0);
      const maxRight = visibleLayers.reduce((m, l) => Math.max(m, l.x + l.width), 0);

      const trimTop = Math.max(0, Math.min(clipBox.rect.top, minTop));
      const trimLeft = Math.max(0, Math.min(clipBox.rect.left, minLeft));
      const clipBottom = Math.min(docHeight, Math.max(clipBox.rect.bottom, maxBottom));
      const clipRight = Math.min(docWidth, Math.max(clipBox.rect.right, maxRight));

      const shiftY = trimTop > docHeight * 0.05 ? Math.round(trimTop) : 0;
      const shiftX = trimLeft > docWidth * 0.05 ? Math.round(trimLeft) : 0;

      if (shiftY > 0 || shiftX > 0) {
        for (const l of layers) {
          l.x -= shiftX;
          l.y -= shiftY;
        }
        docHeight = Math.max(200, Math.round(clipBottom - shiftY));
        docWidth = Math.max(200, Math.round(clipRight - shiftX));
      } else {
        if (clipBottom > 200 && docHeight - clipBottom > docHeight * 0.08) {
          docHeight = Math.round(clipBottom);
        }
        if (clipRight > 200 && docWidth - clipRight > docWidth * 0.08) {
          docWidth = Math.round(clipRight);
        }
      }
    }
  }

  // Re-evaluate full-canvas flag against final trimmed docWidth/docHeight, and auto-hide
  // Illustrator/CorelDraw transparency-flattened opaque full-canvas composites sitting ABOVE
  // live editable layers (otherwise they bake in & occlude editable titles & portraits below them!).
  const measureOpaqueRatio = (img: HTMLImageElement): number => {
    try {
      const s = 32;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const cx = c.getContext('2d', { willReadFrequently: true });
      if (!cx) return 0;
      cx.drawImage(img, 0, 0, s, s);
      const px = cx.getImageData(0, 0, s, s).data;
      let opaque = 0;
      const total = s * s;
      for (let i = 3; i < px.length; i += 4) {
        if (px[i] > 235) opaque++;
      }
      return opaque / total;
    } catch {
      return 0;
    }
  };

  let seenEditableForeground = false;
  for (const l of layers) {
    if (l.type === 'image') {
      l.isFullCanvasBg = l.width >= docWidth * 0.9 && l.height >= docHeight * 0.85;
    }
    if (l.visible && (l.type === 'text' || (l.type === 'image' && !l.isFullCanvasBg))) {
      seenEditableForeground = true;
      continue;
    }
    if (
      seenEditableForeground &&
      l.visible &&
      l.type === 'image' &&
      l.isFullCanvasBg &&
      l.blendMode === 'source-over' &&
      l.opacity >= 0.95 &&
      l.imageEl
    ) {
      const opaqueRatio = measureOpaqueRatio(l.imageEl);
      if (opaqueRatio > 0.85) {
        // This is a 100%-opaque flattened composite sitting on top of live editable layers below it!
        l.visible = false;
        l.name = 'Flattened Overlay (Auto-Hidden)';
      }
    }
  }

  // Fallback to composite PSD canvas if layer list was empty (e.g. flattened PSD)
  if (layers.length === 0 && psd.canvas) {
    const url = await canvasToObjectUrl(psd.canvas);
    const img = await loadImageElement(url);
    layers.push({
      id: 'layer_composite',
      name: 'Flyer Background',
      type: 'image',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      imageUrl: url,
      imageEl: img,
      brightness: 100,
      contrast: 100,
      saturation: 100,
    });
  }

  return {
    title,
    width: docWidth,
    height: docHeight,
    backgroundColor: '#111111',
    layers,
    loadedFonts,
    sourceFormat: 'psd',
    sourceBlob,
    sourceFileName,
  };
}

/**
 * Loads ANY flyer source (Blob / File / ArrayBuffer — .zip, .rar, .psd, .png, .jpg)
 * into a fully editable StudioDocument.
 */
export async function loadFlyerIntoStudio(
  data: Blob | ArrayBuffer,
  title: string,
  fileName?: string,
  onProgress?: (stage: string) => void,
): Promise<StudioDocument> {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
  const bytes = new Uint8Array(buffer);
  const format = detectFormat(bytes);

  if (format === 'zip' || format === 'rar') {
    onProgress?.(format === 'rar' ? 'Unpacking RAR5 flyer package...' : 'Unpacking ZIP flyer package...');
    const extracted = await unpackArchive(bytes, format);

    onProgress?.(
      extracted.fonts.length > 0
        ? `Loading ${extracted.fonts.length} custom flyer font(s)...`
        : 'Preparing flyer layers...',
    );
    const { loadedNames, lookupMap } = await registerBundledFonts(extracted.fonts);

    if (extracted.psd) {
      onProgress?.('Parsing Photoshop (.psd) layers & text...');
      return parsePsdToDocument(
        extracted.psd.data,
        title,
        lookupMap,
        loadedNames,
        blob,
        fileName || `${title}.${format}`,
      );
    }

    // Archive had no PSD — fall back to largest extracted preview image so user can still edit & overlay text/logos!
    if (extracted.images.length > 0) {
      const best = [...extracted.images].sort((a, b) => b.data.length - a.data.length)[0];
      const imgBlob = new Blob([best.data as BlobPart]);
      const url = URL.createObjectURL(imgBlob);
      const img = await loadImageElement(url);
      return {
        title,
        width: img.naturalWidth || 1080,
        height: img.naturalHeight || 1080,
        backgroundColor: '#111111',
        layers: [
          {
            id: 'layer_bg_image',
            name: 'Base Flyer Image',
            type: 'image',
            x: 0,
            y: 0,
            width: img.naturalWidth || 1080,
            height: img.naturalHeight || 1080,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            imageUrl: url,
            imageEl: img,
            brightness: 100,
            contrast: 100,
            saturation: 100,
          },
        ],
        loadedFonts: loadedNames,
        sourceFormat: 'image',
        sourceBlob: blob,
        sourceFileName: fileName,
      };
    }

    throw new Error('No editable .psd or image file was found inside this archive.');
  }

  if (format === 'psd') {
    onProgress?.('Parsing Photoshop (.psd) layers...');
    return parsePsdToDocument(bytes, title, new Map(), [], blob, fileName || `${title}.psd`);
  }

  if (format === 'image') {
    onProgress?.('Loading image into Studio...');
    const url = URL.createObjectURL(blob);
    const img = await loadImageElement(url);
    return {
      title,
      width: img.naturalWidth || 1080,
      height: img.naturalHeight || 1080,
      backgroundColor: '#111111',
      layers: [
        {
          id: 'layer_base_img',
          name: 'Flyer Background',
          type: 'image',
          x: 0,
          y: 0,
          width: img.naturalWidth || 1080,
          height: img.naturalHeight || 1080,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          imageUrl: url,
          imageEl: img,
          brightness: 100,
          contrast: 100,
          saturation: 100,
        },
      ],
      loadedFonts: [],
      sourceFormat: 'image',
      sourceBlob: blob,
      sourceFileName: fileName,
    };
  }

  throw new Error('Unsupported file format. Please open a .zip, .rar, .psd, .png, or .jpg flyer.');
}

/**
 * Loads an image URL (e.g. a flyer preview when creating a quick remix) into a StudioDocument.
 */
export async function loadImageUrlIntoStudio(imageUrl: string, title: string): Promise<StudioDocument> {
  const img = await loadImageElement(imageUrl);
  return {
    title,
    width: img.naturalWidth || 1080,
    height: img.naturalHeight || 1080,
    backgroundColor: '#111111',
    layers: [
      {
        id: 'layer_base_preview',
        name: 'Base Artwork',
        type: 'image',
        x: 0,
        y: 0,
        width: img.naturalWidth || 1080,
        height: img.naturalHeight || 1080,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        blendMode: 'source-over',
        imageUrl,
        imageEl: img,
        brightness: 100,
        contrast: 100,
        saturation: 100,
      },
    ],
    loadedFonts: [],
    sourceFormat: 'image',
  };
}

export const COLOR_MOOD_PRESETS: { id: ColorMood; label: string; filter: string; swatch: string }[] = [
  { id: 'none', label: 'Original', filter: 'none', swatch: 'linear-gradient(135deg,#333,#666)' },
  { id: 'gold', label: 'Royal Gold', filter: 'sepia(0.38) saturate(1.45) contrast(1.08)', swatch: 'linear-gradient(135deg,#FFD700,#B45309)' },
  { id: 'purple', label: 'Church Purple', filter: 'hue-rotate(255deg) saturate(1.35) contrast(1.06)', swatch: 'linear-gradient(135deg,#A855F7,#4C1D95)' },
  { id: 'neon', label: 'Afro Neon', filter: 'hue-rotate(155deg) saturate(1.65) contrast(1.12)', swatch: 'linear-gradient(135deg,#06B6D4,#EC4899)' },
  { id: 'emerald', label: 'Emerald Luxe', filter: 'hue-rotate(95deg) saturate(1.25) contrast(1.06)', swatch: 'linear-gradient(135deg,#10B981,#065F46)' },
  { id: 'cinema', label: 'B&W Cinema', filter: 'grayscale(1) contrast(1.22)', swatch: 'linear-gradient(135deg,#E5E7EB,#111827)' },
];

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Renders the full StudioDocument onto a target 2D canvas context at full resolution.
 * Supports live Motion Graphics Reel playback when `options.animProgress` (0..1) is supplied!
 */
export function renderDocumentToCanvas(
  doc: StudioDocument,
  targetCanvas: HTMLCanvasElement,
  options?: {
    selectedId?: string | null;
    snapGuides?: { x?: number | null; y?: number | null };
    watermarked?: boolean;
    /** Optional preloaded logo image for the centered free-download watermark */
    watermarkLogo?: HTMLImageElement | null;
    /** 0..1 motion animation timeline progress for Motion Flyer Reel playback/export */
    animProgress?: number;
  },
) {
  targetCanvas.width = doc.width;
  targetCanvas.height = doc.height;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, doc.width, doc.height);
  ctx.fillStyle = doc.backgroundColor || '#111111';
  ctx.fillRect(0, 0, doc.width, doc.height);

  const moodDef = COLOR_MOOD_PRESETS.find((m) => m.id === (doc.colorMood || 'none'));
  const moodFilter = moodDef && moodDef.filter !== 'none' ? moodDef.filter : '';
  const animT = typeof options?.animProgress === 'number' ? Math.max(0, Math.min(1, options.animProgress)) : null;

  const visibleLayers = doc.layers.filter((l) => l.visible && l.opacity > 0);
  let fgIndex = 0;

  for (const layer of visibleLayers) {
    ctx.save();

    // Motion Flyer Reel per-layer choreography (respects per-layer animation preset!)
    let animAlpha = 1;
    let animScale = 1;
    let animDx = 0;
    let animDy = 0;

    if (animT !== null) {
      if (layer.isFullCanvasBg) {
        animScale = 1 + animT * 0.065; // Cinematic slow Ken Burns zoom
      } else {
        const start = Math.min(0.55, 0.06 + fgIndex * 0.065);
        const dur = 0.22;
        const localT = Math.max(0, Math.min(1, (animT - start) / dur));
        fgIndex += 1;

        const mode: LayerAnimation =
          layer.animation || (layer.type === 'text' ? 'pop' : 'slideUp');

        if (mode !== 'none') {
          if (localT <= 0) {
            ctx.restore();
            continue;
          }
          animAlpha = Math.min(1, localT * 1.4);
          if (mode === 'pop') {
            const eased = easeOutBack(localT);
            animScale = 0.72 + 0.28 * eased;
            animDy = (1 - easeOutCubic(localT)) * 24;
          } else if (mode === 'slideUp') {
            const eased = easeOutCubic(localT);
            animDy = (1 - eased) * Math.min(140, doc.height * 0.12);
          } else if (mode === 'slideLeft') {
            const eased = easeOutCubic(localT);
            animDx = (1 - eased) * Math.min(160, doc.width * 0.14);
          } else if (mode === 'zoom') {
            const eased = easeOutCubic(localT);
            animScale = 0.45 + 0.55 * eased;
          } else if (mode === 'pulse') {
            const eased = easeOutCubic(localT);
            animScale = eased < 1 ? 0.85 + 0.15 * eased : 1 + Math.sin(animT * Math.PI * 6) * 0.04;
          }
        }
      }
    }

    ctx.globalAlpha = layer.opacity * animAlpha;
    ctx.globalCompositeOperation = layer.blendMode || 'source-over';

    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    if (layer.rotation || animScale !== 1 || animDx !== 0 || animDy !== 0) {
      ctx.translate(cx + animDx, cy + animDy);
      if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
      if (animScale !== 1) ctx.scale(animScale, animScale);
      ctx.translate(-cx, -cy);
    }

    if (layer.type === 'image' || (layer.type === 'text' && !layer.textModified && layer.imageEl)) {
      if (layer.imageEl) {
        const b = layer.brightness ?? 100;
        const c = layer.contrast ?? 100;
        const s = layer.saturation ?? 100;
        const filters: string[] = [];
        if (moodFilter) filters.push(moodFilter);
        if (b !== 100) filters.push(`brightness(${b}%)`);
        if (c !== 100) filters.push(`contrast(${c}%)`);
        if (s !== 100) filters.push(`saturate(${s}%)`);
        if (filters.length > 0) {
          ctx.filter = filters.join(' ');
        }

        if (layer.maskShape && layer.maskShape !== 'none') {
          drawMaskClipPath(ctx, layer.maskShape, layer.x, layer.y, layer.width, layer.height);
          ctx.clip();
        } else if (layer.borderRadius && layer.borderRadius > 0) {
          drawRoundedRectPath(ctx, layer.x, layer.y, layer.width, layer.height, layer.borderRadius);
          ctx.clip();
        }

        if (layer.flipX || layer.flipY) {
          ctx.translate(cx, cy);
          ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
          ctx.translate(-cx, -cy);
        }

        const drawTarget = (targetCtx: CanvasRenderingContext2D, dx: number, dy: number, dw: number, dh: number) => {
          const img = layer.imageEl!;
          const fit = layer.imageFit || 'stretch';
          if (fit === 'stretch' || !img.naturalWidth || !img.naturalHeight) {
            targetCtx.drawImage(img, dx, dy, dw, dh);
            return;
          }
          const imgRatio = img.naturalWidth / img.naturalHeight;
          const boxRatio = dw / Math.max(1, dh);
          if (fit === 'contain') {
            let rw = dw;
            let rh = dh;
            if (imgRatio > boxRatio) {
              rh = dw / imgRatio;
            } else {
              rw = dh * imgRatio;
            }
            targetCtx.drawImage(img, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
          } else {
            // cover (crop cleanly centered, biased slightly toward top for portraits)
            let sx = 0;
            let sy = 0;
            let sw = img.naturalWidth;
            let sh = img.naturalHeight;
            if (imgRatio > boxRatio) {
              sw = img.naturalHeight * boxRatio;
              sx = (img.naturalWidth - sw) / 2;
            } else {
              sh = img.naturalWidth / boxRatio;
              sy = (img.naturalHeight - sh) * 0.2;
            }
            targetCtx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
          }
        };

        if (layer.bottomFade && layer.bottomFade > 0) {
          // Render image onto temporary offscreen canvas to apply smooth vertical alpha fade
          const tmp = document.createElement('canvas');
          tmp.width = Math.max(1, Math.round(layer.width));
          tmp.height = Math.max(1, Math.round(layer.height));
          const tctx = tmp.getContext('2d');
          if (tctx) {
            drawTarget(tctx, 0, 0, tmp.width, tmp.height);
            tctx.globalCompositeOperation = 'destination-in';
            const fadePct = Math.min(0.75, Math.max(0.05, layer.bottomFade / 100));
            const grad = tctx.createLinearGradient(0, tmp.height * (1 - fadePct), 0, tmp.height);
            grad.addColorStop(0, 'rgba(0,0,0,1)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            tctx.fillStyle = 'rgba(0,0,0,1)';
            tctx.fillRect(0, 0, tmp.width, tmp.height * (1 - fadePct));
            tctx.fillStyle = grad;
            tctx.fillRect(0, tmp.height * (1 - fadePct), tmp.width, tmp.height * fadePct);
            ctx.drawImage(tmp, layer.x, layer.y, layer.width, layer.height);
          }
        } else {
          drawTarget(ctx, layer.x, layer.y, layer.width, layer.height);
        }
      }
    } else if (layer.type === 'shape') {
      ctx.fillStyle = layer.fillColor || '#E33127';
      const bw = layer.borderWidth || 0;
      if (layer.shapeKind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.abs(layer.width / 2), Math.abs(layer.height / 2), 0, 0, Math.PI * 2);
        ctx.fill();
        if (bw > 0) {
          ctx.lineWidth = bw;
          ctx.strokeStyle = layer.borderColor || '#ffffff';
          ctx.stroke();
        }
      } else if (layer.shapeKind === 'line') {
        ctx.strokeStyle = layer.fillColor || '#ffffff';
        ctx.lineWidth = Math.max(2, layer.height);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(layer.x, cy);
        ctx.lineTo(layer.x + layer.width, cy);
        ctx.stroke();
      } else {
        const radius =
          layer.shapeKind === 'pill' ? Math.min(layer.width, layer.height) / 2 : layer.borderRadius || 0;
        drawRoundedRectPath(ctx, layer.x, layer.y, layer.width, layer.height, radius);
        ctx.fill();
        if (bw > 0) {
          ctx.lineWidth = bw;
          ctx.strokeStyle = layer.borderColor || '#ffffff';
          ctx.stroke();
        }
      }
    } else if (layer.type === 'text') {
      const rawText = layer.uppercase ? (layer.text || '').toUpperCase() : layer.text || '';
      const fontSize = Math.max(8, layer.fontSize || 48);
      const fontWeight = layer.fontWeight || 'normal';
      const fontStyle = layer.fontStyle || 'normal';
      const fontFamily = layer.fontFamily || 'Montserrat';
      const lineHeightPx = fontSize * (layer.lineHeight || 1.15);
      const lines = rawText.split('\n');

      // Optional text pill/box background behind text
      if (layer.textBgColor && (layer.textBgOpacity ?? 0) > 0) {
        ctx.save();
        ctx.globalAlpha = layer.opacity * (layer.textBgOpacity ?? 0.85);
        ctx.fillStyle = layer.textBgColor;
        drawRoundedRectPath(
          ctx,
          layer.x - 10,
          layer.y - 6,
          layer.width + 20,
          Math.max(layer.height + 12, lines.length * lineHeightPx + 12),
          12,
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
      ctx.textBaseline = 'top';
      ctx.textAlign = layer.textAlign || 'left';

      if (layer.gradientEnabled && layer.gradientColor2) {
        const totalH = Math.max(fontSize, lines.length * lineHeightPx);
        const grad = ctx.createLinearGradient(layer.x, layer.y, layer.x, layer.y + totalH);
        grad.addColorStop(0, layer.color || '#FF8C00');
        grad.addColorStop(1, layer.gradientColor2);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = layer.color || '#ffffff';
      }

      if (layer.shadowBlur && layer.shadowBlur > 0) {
        ctx.shadowColor = layer.shadowColor || 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = layer.shadowBlur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.round(layer.shadowBlur * 0.3);
      }

      const anchorX =
        layer.textAlign === 'center'
          ? layer.x + layer.width / 2
          : layer.textAlign === 'right'
            ? layer.x + layer.width
            : layer.x;

      lines.forEach((line, idx) => {
        const ly = layer.y + idx * lineHeightPx;
        if (layer.strokeWidth && layer.strokeWidth > 0) {
          ctx.lineWidth = layer.strokeWidth * 2;
          ctx.strokeStyle = layer.strokeColor || '#000000';
          ctx.lineJoin = 'round';
          ctx.strokeText(line, anchorX, ly);
        }
        ctx.fillText(line, anchorX, ly);
      });
    }

    ctx.restore();
  }

  // Draw snap alignment guides (only in interactive preview, never in export)
  if (options?.snapGuides) {
    ctx.save();
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = Math.max(2, Math.round(doc.width / 600));
    ctx.setLineDash([10, 8]);
    if (typeof options.snapGuides.x === 'number') {
      ctx.beginPath();
      ctx.moveTo(options.snapGuides.x, 0);
      ctx.lineTo(options.snapGuides.x, doc.height);
      ctx.stroke();
    }
    if (typeof options.snapGuides.y === 'number') {
      ctx.beginPath();
      ctx.moveTo(0, options.snapGuides.y);
      ctx.lineTo(doc.width, options.snapGuides.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw centered KrownCF Logo + Name watermark ONLY on free watermarked exports (never on the editing UI!)
  if (options?.watermarked) {
    drawCenteredBrandWatermark(ctx, doc.width, doc.height, options.watermarkLogo || null);
  }
}

function drawCenteredBrandWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  logoEl: HTMLImageElement | null,
) {
  const shortSide = Math.min(width, height);
  const cx = width / 2;
  const cy = height / 2;
  const fontSize = Math.max(20, Math.round(shortSide * 0.036));
  const subSize = Math.max(12, Math.round(shortSide * 0.02));

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.max(6, shortSide * 0.014);

  if (logoEl && logoEl.naturalWidth > 0) {
    const ratio = logoEl.naturalHeight / logoEl.naturalWidth;
    const markW = Math.min(width * 0.36, (height * 0.24) / ratio);
    const markH = markW * ratio;
    const logoY = cy - markH / 2 - fontSize * 0.7;

    ctx.globalAlpha = 0.38;
    ctx.drawImage(logoEl, cx - markW / 2, logoY, markW, markH);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `900 ${fontSize}px Montserrat, Arial, sans-serif`;
    ctx.fillText('KROWN CREATIVE FACTORY', cx, logoY + markH + fontSize * 0.25, width * 0.86);

    ctx.globalAlpha = 0.32;
    ctx.font = `600 ${subSize}px Montserrat, Arial, sans-serif`;
    ctx.fillText('krowncf.com', cx, logoY + markH + fontSize * 1.45, width * 0.8);
  } else {
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${fontSize * 1.2}px Montserrat, Arial, sans-serif`;
    ctx.fillText('KROWN CREATIVE FACTORY', cx, cy - subSize * 0.6, width * 0.86);
    ctx.font = `600 ${subSize}px Montserrat, Arial, sans-serif`;
    ctx.fillText('krowncf.com', cx, cy + fontSize * 0.65, width * 0.8);
  }
  ctx.restore();
}

function drawMaskClipPath(
  ctx: CanvasRenderingContext2D,
  shape: MaskShape,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.abs(w / 2);
  const ry = Math.abs(h / 2);
  ctx.beginPath();

  if (shape === 'circle') {
    const r = Math.min(rx, ry);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    drawRoundedRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.16);
    return;
  } else if (shape === 'arch') {
    const archR = w / 2;
    const archCenterY = y + Math.min(archR, h * 0.55);
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, archCenterY);
    ctx.ellipse(cx, archCenterY, archR, Math.min(archR, h * 0.55), 0, Math.PI, 0, false);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else if (shape === 'diamond') {
    ctx.moveTo(cx, y);
    ctx.lineTo(x + w, cy);
    ctx.lineTo(cx, y + h);
    ctx.lineTo(x, cy);
    ctx.closePath();
  } else if (shape === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = cx + rx * Math.cos(a);
      const py = cy + ry * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'star') {
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const rFactor = i % 2 === 0 ? 1 : 0.46;
      const a = (Math.PI / spikes) * i - Math.PI / 2;
      const px = cx + rx * rFactor * Math.cos(a);
      const py = cy + ry * rFactor * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'heart') {
    ctx.moveTo(cx, y + h * 0.88);
    ctx.bezierCurveTo(x - w * 0.12, y + h * 0.52, x + w * 0.04, y + h * 0.05, cx, y + h * 0.28);
    ctx.bezierCurveTo(x + w * 0.96, y + h * 0.05, x + w * 1.12, y + h * 0.52, cx, y + h * 0.88);
    ctx.closePath();
  } else {
    ctx.rect(x, y, w, h);
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Exports the edited flyer cleanly as PNG, JPG, or Print-Ready PDF.
 * When `options.watermarked` is true (Free Download), burns the centered KrownCF Logo + Name
 * watermark into the exported artwork (while keeping the editing UI 100% clean).
 */
export async function exportStudioDocument(
  doc: StudioDocument,
  format: 'png' | 'jpg' | 'pdf',
  options?: { watermarked?: boolean },
): Promise<void> {
  const canvas = document.createElement('canvas');
  let watermarkLogo: HTMLImageElement | null = null;
  if (options?.watermarked) {
    try {
      watermarkLogo = await loadImageElement('/assets/watermark-white.png');
    } catch {
      try {
        watermarkLogo = await loadImageElement('/assets/logo.png');
      } catch {
        watermarkLogo = null;
      }
    }
  }
  renderDocumentToCanvas(doc, canvas, {
    watermarked: Boolean(options?.watermarked),
    watermarkLogo,
  });
  const safeBase = (doc.title || 'krown-flyer').replace(/[\\/:*?"<>|]+/g, '-').trim();
  const suffix = options?.watermarked ? '-krowncf-free' : '-edited';

  if (format === 'pdf') {
    const orientation = doc.width >= doc.height ? 'landscape' : 'portrait';
    const pdf = new jsPDF({
      orientation,
      unit: 'px',
      format: [doc.width, doc.height],
      compress: true,
    });
    const imgData = canvas.toDataURL('image/jpeg', 0.96);
    pdf.addImage(imgData, 'JPEG', 0, 0, doc.width, doc.height);
    pdf.save(`${safeBase}${suffix}.pdf`);
    return;
  }

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpg' ? 0.95 : 1.0;

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!blob) throw new Error('Failed to generate export file');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase}${suffix}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Alpha-aware pixel hit test so clicking directly on a subject/portrait/logo
 * ignores transparent pixels of overlapping full-canvas smoke/glow layers!
 */
const alphaHitCache = new WeakMap<HTMLImageElement, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }>();

export function isPointOpaqueOnLayer(layer: StudioLayer, px: number, py: number): boolean {
  if (px < layer.x || px > layer.x + layer.width || py < layer.y || py > layer.y + layer.height) {
    return false;
  }
  if (layer.type !== 'image' || !layer.imageEl) {
    return true;
  }

  const img = layer.imageEl;
  if (!img.naturalWidth || !img.naturalHeight) return true;

  let entry = alphaHitCache.get(img);
  if (!entry) {
    const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
    const cw = Math.max(1, Math.round(img.naturalWidth * scale));
    const ch = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return true;
    ctx.drawImage(img, 0, 0, cw, ch);
    entry = { canvas: c, ctx };
    alphaHitCache.set(img, entry);
  }

  const relX = (px - layer.x) / Math.max(1, layer.width);
  const relY = (py - layer.y) / Math.max(1, layer.height);
  const sx = Math.max(0, Math.min(entry.canvas.width - 1, Math.floor((layer.flipX ? 1 - relX : relX) * entry.canvas.width)));
  const sy = Math.max(0, Math.min(entry.canvas.height - 1, Math.floor((layer.flipY ? 1 - relY : relY) * entry.canvas.height)));

  try {
    const pixel = entry.ctx.getImageData(sx, sy, 1, 1).data;
    return pixel[3] > 22;
  } catch {
    return true;
  }
}

/**
 * 1-Click browser Background Cutout for uploaded photos (flood-fills from all 4 image edges
 * matching corner background colors with soft anti-aliased feathering).
 */
export async function removeImageBackground(
  img: HTMLImageElement,
  tolerance = 38,
): Promise<{ url: string; el: HTMLImageElement }> {
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 512) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample border seed colors (corners + top/left/right edges)
  const samplePoints = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [0, Math.floor(h / 2)],
    [w - 1, Math.floor(h / 2)],
  ];
  const bgColors = samplePoints.map(([x, y]) => {
    const idx = (y * w + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  });

  const colorDist = (r: number, g: number, b: number) => {
    let best = 999;
    for (const [br, bg, bb] of bgColors) {
      const d = Math.hypot(r - br, g - bg, b - bb);
      if (d < best) best = d;
    }
    return best;
  };

  // Flood-fill from outer border so we only remove background connected to edges (keeps teeth/eyes/shirts safe!)
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (data[idx + 3] === 0 || colorDist(data[idx], data[idx + 1], data[idx + 2]) <= tolerance + 16) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    const d = colorDist(data[idx], data[idx + 1], data[idx + 2]);
    if (d <= tolerance) {
      data[idx + 3] = 0;
    } else {
      // Soft edge feathering
      const alphaFactor = Math.max(0, Math.min(1, (d - tolerance) / 16));
      data[idx + 3] = Math.round(data[idx + 3] * alphaFactor);
    }

    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x < w - 1) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y < h - 1) enqueue(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Background cutout failed');
  const url = URL.createObjectURL(blob);
  const el = await loadImageElement(url);
  return { url, el };
}

/**
 * Helper to draw an image layer into an offscreen canvas matching its exact visible fit & orientation.
 */
export function renderImageLayerToTempCanvas(layer: StudioLayer): HTMLCanvasElement {
  const w = Math.max(2, Math.round(layer.width));
  const h = Math.max(2, Math.round(layer.height));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx || !layer.imageEl) return c;

  if (layer.flipX || layer.flipY) {
    ctx.translate(w / 2, h / 2);
    ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
    ctx.translate(-w / 2, -h / 2);
  }

  const img = layer.imageEl;
  const fit = layer.imageFit || 'stretch';
  if (fit === 'stretch' || !img.naturalWidth || !img.naturalHeight) {
    ctx.drawImage(img, 0, 0, w, h);
  } else {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = w / Math.max(1, h);
    if (fit === 'contain') {
      let rw = w;
      let rh = h;
      if (imgRatio > boxRatio) rh = w / imgRatio;
      else rw = h * imgRatio;
      ctx.drawImage(img, (w - rw) / 2, (h - rh) / 2, rw, rh);
    } else {
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / boxRatio;
        sy = (img.naturalHeight - sh) * 0.2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    }
  }
  return c;
}

/**
 * Crops an image layer OR replicates/extracts a sub-region as an independent editable layer
 * (while keeping the original image 100% intact!).
 */
export async function cropOrExtractLayerRegion(
  layer: StudioLayer,
  crop: CropRect,
): Promise<{
  url: string;
  el: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
}> {
  if (!layer.imageEl) throw new Error('No image to crop');
  const full = renderImageLayerToTempCanvas(layer);
  const sx = Math.max(0, Math.round(crop.left * full.width));
  const sy = Math.max(0, Math.round(crop.top * full.height));
  const sw = Math.max(8, Math.round((crop.right - crop.left) * full.width));
  const sh = Math.max(8, Math.round((crop.bottom - crop.top) * full.height));

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Crop failed');
  const url = URL.createObjectURL(blob);
  const el = await loadImageElement(url);

  return {
    url,
    el,
    x: Math.round(layer.x + sx),
    y: Math.round(layer.y + sy),
    width: sw,
    height: sh,
  };
}

/**
 * Converts ANY selected region on an image (even flattened JPG/PNG flyers!) into:
 * 1) A smooth edge-interpolated background cover patch (keeping original image untouched underneath!)
 * 2) A matching color-sampled live editable text layer placed right on top!
 */
export async function convertRegionToEditableText(
  layer: StudioLayer,
  crop: CropRect,
  defaultFont = 'Montserrat',
): Promise<{ patchLayer: StudioLayer; textLayer: StudioLayer }> {
  const full = renderImageLayerToTempCanvas(layer);
  const sx = Math.max(0, Math.round(crop.left * full.width));
  const sy = Math.max(0, Math.round(crop.top * full.height));
  const sw = Math.max(20, Math.round((crop.right - crop.left) * full.width));
  const sh = Math.max(16, Math.round((crop.bottom - crop.top) * full.height));

  const fctx = full.getContext('2d', { willReadFrequently: true });
  let topColor = '#111111';
  let bottomColor = '#111111';
  let textColor = '#ffffff';

  if (fctx) {
    const sampleStripAvg = (yPos: number) => {
      const yClamped = Math.max(0, Math.min(full.height - 1, yPos));
      const row = fctx.getImageData(sx, yClamped, sw, 1).data;
      let r = 0, g = 0, b = 0, count = 0;
      for (let i = 0; i < row.length; i += 4) {
        if (row[i + 3] > 20) {
          r += row[i];
          g += row[i + 1];
          b += row[i + 2];
          count++;
        }
      }
      if (count === 0) return [18, 18, 18];
      return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
    };

    const topRgb = sampleStripAvg(Math.max(0, sy - 2));
    const botRgb = sampleStripAvg(Math.min(full.height - 1, sy + sh + 2));
    const toHex = (rgb: number[]) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
    topColor = toHex(topRgb);
    bottomColor = toHex(botRgb);

    // Pick contrasting text color from interior pixels furthest in brightness from average border color
    const bgLuma = ((topRgb[0] + botRgb[0]) * 0.299 + (topRgb[1] + botRgb[1]) * 0.587 + (topRgb[2] + botRgb[2]) * 0.114) / 2;
    const inner = fctx.getImageData(sx, sy, sw, sh).data;
    let bestDiff = 0;
    let bestRgb = bgLuma > 130 ? [15, 15, 15] : [255, 255, 255];
    const step = Math.max(4, Math.floor(inner.length / 4000) * 4);
    for (let i = 0; i < inner.length; i += step) {
      if (inner[i + 3] < 128) continue;
      const lum = inner[i] * 0.299 + inner[i + 1] * 0.587 + inner[i + 2] * 0.114;
      const diff = Math.abs(lum - bgLuma);
      if (diff > bestDiff) {
        bestDiff = diff;
        bestRgb = [inner[i], inner[i + 1], inner[i + 2]];
      }
    }
    textColor = toHex(bestRgb);
  }

  // Render feathered vertical-gradient patch matching surrounding top/bottom flyer texture
  const pad = 4;
  const pw = sw + pad * 2;
  const ph = sh + pad * 2;
  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = pw;
  patchCanvas.height = ph;
  const pctx = patchCanvas.getContext('2d');
  if (pctx) {
    const grad = pctx.createLinearGradient(0, 0, 0, ph);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    pctx.fillStyle = grad;
    drawRoundedRectPath(pctx, 0, 0, pw, ph, Math.min(10, ph / 4));
    pctx.fill();
  }
  const patchUrl = await canvasToObjectUrl(patchCanvas);
  const patchEl = await loadImageElement(patchUrl);

  const stamp = Date.now().toString(36);
  const patchLayer: StudioLayer = {
    id: `patch_${stamp}`,
    name: 'Smart BG Patch',
    type: 'image',
    x: Math.round(layer.x + sx - pad),
    y: Math.round(layer.y + sy - pad),
    width: pw,
    height: ph,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    imageUrl: patchUrl,
    imageEl: patchEl,
    imageFit: 'stretch',
    brightness: 100,
    contrast: 100,
    saturation: 100,
  };

  const estFontSize = Math.max(16, Math.min(180, Math.round(sh * 0.72)));
  const textLayer: StudioLayer = {
    id: `text_region_${stamp}`,
    name: 'Converted Editable Text',
    type: 'text',
    x: Math.round(layer.x + sx),
    y: Math.round(layer.y + sy),
    width: sw,
    height: sh,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    text: 'YOUR NEW TEXT',
    fontFamily: defaultFont,
    fontSize: estFontSize,
    fontWeight: 'bold',
    fontStyle: 'normal',
    textAlign: 'center',
    color: textColor,
    gradientEnabled: false,
    gradientColor2: '#FF6B00',
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowColor: 'rgba(0,0,0,0.45)',
    shadowBlur: 4,
    lineHeight: 1.1,
    uppercase: true,
    textModified: true,
  };

  return { patchLayer, textLayer };
}

/**
 * Generates a crisp scannable QR Code Sticker layer directly in the browser
 * (for WhatsApp RSVP, Event Tickets, Location Maps, or Instagram handles).
 */
export async function createQrStickerLayer(
  content: string,
  docWidth: number,
  docHeight: number,
  fgColor = '#111111',
  bgColor = '#ffffff',
): Promise<StudioLayer> {
  const size = Math.max(160, Math.round(Math.min(docWidth, docHeight) * 0.22));
  const dataUrl = await QRCode.toDataURL(content.trim(), {
    width: Math.max(400, size * 2),
    margin: 2,
    color: { dark: fgColor, light: bgColor },
    errorCorrectionLevel: 'M',
  });
  const img = await loadImageElement(dataUrl);
  return {
    id: `qr_${Date.now().toString(36)}`,
    name: 'QR Code Sticker',
    type: 'image',
    x: Math.round(docWidth - size - docWidth * 0.05),
    y: Math.round(docHeight - size - docHeight * 0.05),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    imageUrl: dataUrl,
    imageEl: img,
    imageFit: 'contain',
    borderRadius: 18,
    brightness: 100,
    contrast: 100,
    saturation: 100,
  };
}

/**
 * 1-Click Smart Social Resize (Square 1:1, WhatsApp Status/Story 9:16, IG Portrait 4:5, Banner 16:9).
 * Scales and centers all foreground layers cleanly while stretching backgrounds edge-to-edge.
 */
export function resizeDocumentAspect(doc: StudioDocument, targetW: number, targetH: number): StudioDocument {
  if (doc.width === targetW && doc.height === targetH) return doc;
  const scale = Math.min(targetW / doc.width, targetH / doc.height);
  const offsetX = (targetW - doc.width * scale) / 2;
  const offsetY = (targetH - doc.height * scale) / 2;

  const resizedLayers = doc.layers.map((l) => {
    if (l.isFullCanvasBg) {
      return {
        ...l,
        x: 0,
        y: 0,
        width: targetW,
        height: targetH,
        imageFit: 'cover' as const,
      };
    }
    return {
      ...l,
      x: Math.round(l.x * scale + offsetX),
      y: Math.round(l.y * scale + offsetY),
      width: Math.max(12, Math.round(l.width * scale)),
      height: Math.max(12, Math.round(l.height * scale)),
      fontSize: l.fontSize ? Math.max(10, Math.round(l.fontSize * scale)) : l.fontSize,
      borderRadius: l.borderRadius ? Math.round(l.borderRadius * scale) : l.borderRadius,
    };
  });

  return {
    ...doc,
    width: targetW,
    height: targetH,
    layers: resizedLayers,
  };
}

/**
 * Exports a 5-second animated Motion Promo Video (.webm) directly from the real layered flyer!
 */
export async function exportFlyerMotionVideo(
  doc: StudioDocument,
  onProgress?: (pct: number) => void,
): Promise<void> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  // Cap export video resolution around 1080p for fast smooth 30fps encoding
  const maxDim = 1080;
  const scale = Math.min(1, maxDim / Math.max(doc.width, doc.height));
  const vw = Math.max(320, Math.round((doc.width * scale) / 2) * 2);
  const vh = Math.max(320, Math.round((doc.height * scale) / 2) * 2);

  const exportDoc: StudioDocument =
    scale < 0.99
      ? {
          ...doc,
          width: vw,
          height: vh,
          layers: doc.layers.map((l) => ({
            ...l,
            x: l.x * scale,
            y: l.y * scale,
            width: l.width * scale,
            height: l.height * scale,
            fontSize: l.fontSize ? l.fontSize * scale : l.fontSize,
          })),
        }
      : doc;

  const canvas = document.createElement('canvas');
  canvas.width = exportDoc.width;
  canvas.height = exportDoc.height;

  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const durationMs = 4500;
  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start();
  const startTs = performance.now();

  await new Promise<void>((resolve) => {
    const step = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / durationMs);
      renderDocumentToCanvas(exportDoc, canvas, { animProgress: progress });
      onProgress?.(Math.round(progress * 100));
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        setTimeout(() => {
          recorder.stop();
          resolve();
        }, 400);
      }
    };
    requestAnimationFrame(step);
  });

  const videoBlob = await donePromise;
  const safeBase = (doc.title || 'krown-flyer').replace(/[\\/:*?"<>|]+/g, '-').trim();
  const url = URL.createObjectURL(videoBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase}-motion-reel.webm`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Applies soft-brush alpha erasing directly onto an image layer (real PosterMyWall Eraser tool!).
 * Points are normalized (0..1) inside the layer's bounding box.
 */
export async function applyBrushEraserToLayer(
  layer: StudioLayer,
  strokes: { x: number; y: number }[],
  brushRadiusPx: number,
): Promise<{ url: string; el: HTMLImageElement }> {
  const full = renderImageLayerToTempCanvas(layer);
  const ctx = full.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, brushRadiusPx * 2);
  ctx.strokeStyle = 'rgba(0,0,0,1)';
  ctx.fillStyle = 'rgba(0,0,0,1)';
  ctx.shadowColor = 'rgba(0,0,0,1)';
  ctx.shadowBlur = Math.max(2, Math.round(brushRadiusPx * 0.35));

  if (strokes.length === 1) {
    ctx.beginPath();
    ctx.arc(strokes[0].x * full.width, strokes[0].y * full.height, Math.max(2, brushRadiusPx), 0, Math.PI * 2);
    ctx.fill();
  } else if (strokes.length > 1) {
    ctx.beginPath();
    ctx.moveTo(strokes[0].x * full.width, strokes[0].y * full.height);
    for (let i = 1; i < strokes.length; i++) {
      ctx.lineTo(strokes[i].x * full.width, strokes[i].y * full.height);
    }
    ctx.stroke();
  }
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) => full.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Erase failed');
  const url = URL.createObjectURL(blob);
  const el = await loadImageElement(url);
  return { url, el };
}

/**
 * 1-Click HD Upscale & Clarity Sharpen (2x high-quality bicubic scale + unsharp mask convolution)
 * for crisp portraits and logos!
 */
export async function upscaleSharpenImage(
  img: HTMLImageElement,
): Promise<{ url: string; el: HTMLImageElement }> {
  const maxOut = 2200;
  const origW = img.naturalWidth || 512;
  const origH = img.naturalHeight || 512;
  const factor = Math.min(2, maxOut / Math.max(origW, origH));
  const w = Math.max(16, Math.round(origW * Math.max(1, factor)));
  const h = Math.max(16, Math.round(origH * Math.max(1, factor)));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  // Subtle unsharp-mask convolution kernel (0,-0.35,0 / -0.35,2.4,-0.35 / 0,-0.35,0)
  const srcData = ctx.getImageData(0, 0, w, h);
  const outData = ctx.createImageData(w, h);
  const src = srcData.data;
  const dst = outData.data;
  const side = -0.32;
  const center = 1 - 4 * side;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const val =
          src[idx + c] * center +
          src[((y - 1) * w + x) * 4 + c] * side +
          src[((y + 1) * w + x) * 4 + c] * side +
          src[(y * w + (x - 1)) * 4 + c] * side +
          src[(y * w + (x + 1)) * 4 + c] * side;
        dst[idx + c] = Math.max(0, Math.min(255, Math.round(val)));
      }
      dst[idx + 3] = src[idx + 3];
    }
  }
  ctx.putImageData(outData, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Upscale failed');
  const url = URL.createObjectURL(blob);
  const el = await loadImageElement(url);
  return { url, el };
}

/**
 * Tight-crops empty transparent borders around a segmented subject so the layer
 * bounding box wraps cleanly around the principal subject ("Magic Crop").
 */
async function tightCropTransparentCanvas(
  img: HTMLImageElement,
  layer: StudioLayer,
): Promise<{
  url: string;
  el: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
}> {
  const w = img.naturalWidth || Math.max(2, Math.round(layer.width));
  const h = img.naturalHeight || Math.max(2, Math.round(layer.height));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { url: img.src, el: img, x: layer.x, y: layer.y, width: layer.width, height: layer.height };
  }
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  if (!found || maxX <= minX || maxY <= minY) {
    return { url: img.src, el: img, x: layer.x, y: layer.y, width: layer.width, height: layer.height };
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);

  const cw = Math.max(8, maxX - minX + 1);
  const ch = Math.max(8, maxY - minY + 1);

  const trimmed = document.createElement('canvas');
  trimmed.width = cw;
  trimmed.height = ch;
  const tctx = trimmed.getContext('2d');
  if (tctx) {
    tctx.drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
  }

  const blob = await new Promise<Blob | null>((resolve) => trimmed.toBlob(resolve, 'image/png'));
  if (!blob) {
    return { url: img.src, el: img, x: layer.x, y: layer.y, width: layer.width, height: layer.height };
  }
  const url = URL.createObjectURL(blob);
  const el = await loadImageElement(url);

  // Map trimmed pixel bounds proportionally back into the flyer's coordinate space
  const scaleX = layer.width / Math.max(1, w);
  const scaleY = layer.height / Math.max(1, h);

  return {
    url,
    el,
    x: Math.round(layer.x + minX * scaleX),
    y: Math.round(layer.y + minY * scaleY),
    width: Math.max(16, Math.round(cw * scaleX)),
    height: Math.max(16, Math.round(ch * scaleY)),
  };
}

/**
 * Real Neural Network AI Background Remover + Magic Subject Crop!
 * Uses @imgly/background-removal (ISNet ONNX model in-browser, 0 API key) to localize and
 * separate the principal subject (person, hair, object) from complex backgrounds, then
 * tightly crops the layer around the subject. Falls back cleanly to edge cutout if offline.
 */
export async function aiMagicIsolateSubject(
  layer: StudioLayer,
  onProgress?: (stage: string) => void,
): Promise<{
  url: string;
  el: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
  usedAi: boolean;
}> {
  if (!layer.imageEl) throw new Error('No image on layer');

  // Cap input to 1280px so neural inference finishes in ~2-4s cleanly on any laptop/phone
  const srcCanvas = renderImageLayerToTempCanvas(layer);
  const maxIn = 1280;
  let feedCanvas = srcCanvas;
  if (Math.max(srcCanvas.width, srcCanvas.height) > maxIn) {
    const s = maxIn / Math.max(srcCanvas.width, srcCanvas.height);
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(16, Math.round(srcCanvas.width * s));
    scaled.height = Math.max(16, Math.round(srcCanvas.height * s));
    const sctx = scaled.getContext('2d');
    if (sctx) sctx.drawImage(srcCanvas, 0, 0, scaled.width, scaled.height);
    feedCanvas = scaled;
  }

  const inputBlob = await new Promise<Blob | null>((resolve) => feedCanvas.toBlob(resolve, 'image/png'));
  if (!inputBlob) throw new Error('Could not encode layer for AI');

  try {
    onProgress?.('Loading AI subject model...');
    const { removeBackground } = await import('@imgly/background-removal');
    const resultBlob = await removeBackground(inputBlob, {
      model: 'isnet_quint8',
      output: { format: 'image/png', quality: 0.95 },
      progress: (key: string, current: number, total: number) => {
        if (total > 0) {
          const pct = Math.min(100, Math.round((current / total) * 100));
          if (key.includes('fetch')) {
            onProgress?.(`Downloading AI model (${pct}%)...`);
          } else {
            onProgress?.(`AI isolating subject (${pct}%)...`);
          }
        }
      },
    });
    onProgress?.('Magic-cropping principal subject...');
    const rawUrl = URL.createObjectURL(resultBlob);
    const rawEl = await loadImageElement(rawUrl);
    const cropped = await tightCropTransparentCanvas(rawEl, layer);
    URL.revokeObjectURL(rawUrl);
    return { ...cropped, usedAi: true };
  } catch (aiErr) {
    console.warn('AI background removal unavailable, falling back to fast edge cutout:', aiErr);
    onProgress?.('Using fast edge cutout...');
    const fallback = await removeImageBackground(layer.imageEl, 40);
    const cropped = await tightCropTransparentCanvas(fallback.el, layer);
    return { ...cropped, usedAi: false };
  }
}
