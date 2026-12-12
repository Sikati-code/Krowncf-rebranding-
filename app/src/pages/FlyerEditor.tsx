import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
  Type,
  Layers,
  ImagePlus,
  Shapes,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  CaseUpper,
  FlipHorizontal,
  FlipVertical,
  Upload,
  Sparkles,
  Loader2,
  FileImage,
  FileText,
  FileArchive,
  RefreshCw,
  ChevronDown,
  AlertCircle,
  SlidersHorizontal,
  X,
  Coins,
  CheckCircle2,
  ShieldCheck,
  Scissors,
  Wand2,
  Eraser,
  ArrowUpToLine,
  ArrowDownToLine,
  Crop,
  Play,
  Square,
  Film,
  QrCode,
  Palette,
  Maximize,
  Link2,
  Unlink2,
  CopyPlus,
  RotateCw,
  PaintRoller,
  Frame,
  Minus,
  Plus,
  Crown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../contexts/UserContext';
import { useCheckout } from '../contexts/CheckoutContext';
import { useLanguage } from '../contexts/LanguageContext';
import LoginModal from '../components/LoginModal';
import {
  FREE_STUDIO_FONT_UPLOADS,
  FREE_STUDIO_PHOTO_UPLOADS,
  STUDIO_PLANS,
  formatNaira,
  formatXaf,
} from '../data/pricing';
import {
  GOOGLE_FONTS,
  ensureGoogleFontLoaded,
  preloadFeaturedGoogleFonts,
} from '../lib/googleFonts';
import {
  fetchLiveItemDetail,
  fetchLiveMediaBlob,
  fetchStudioTemplateBlob,
  spendLiveCredit,
  type LiveMediaItemDetail,
} from '../lib/liveApi';
import {
  aiMagicIsolateSubject,
  BUILTIN_FONTS,
  COLOR_MOOD_PRESETS,
  convertRegionToEditableText,
  createQrStickerLayer,
  cropOrExtractLayerRegion,
  exportFlyerMotionVideo,
  exportStudioDocument,
  isPointOpaqueOnLayer,
  loadFlyerIntoStudio,
  loadImageElement,
  loadImageUrlIntoStudio,
  renderDocumentToCanvas,
  renderImageLayerToTempCanvas,
  resizeDocumentAspect,
  upscaleSharpenImage,
  type ColorMood,
  type CropRect,
  type LayerAnimation,
  type MaskShape,
  type ShapeKind,
  type StudioDocument,
  type StudioLayer,
} from '../lib/flyerExtractor';

type LeftTab = 'text' | 'layers' | 'photos' | 'shapes' | 'magic';

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

type DragMode =
  | { kind: 'move'; layerId: string; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: 'resize';
      corner: ResizeHandle;
      layerId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      origFontSize?: number;
      keepAspect: boolean;
    }
  | {
      kind: 'rotate';
      layerId: string;
      cx: number;
      cy: number;
      startAngle: number;
      origRotation: number;
    }
  | {
      kind: 'crop';
      handle: 'nw' | 'ne' | 'sw' | 'se' | 'move';
      layerId: string;
      startX: number;
      startY: number;
      origCrop: CropRect;
    };

const QUICK_COLORS = [
  '#ffffff',
  '#000000',
  '#E33127',
  '#FF6B00',
  '#FFD700',
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
];

const BLEND_MODES: { value: GlobalCompositeOperation; label: string }[] = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'hard-light', label: 'Hard Light' },
];

const STUDIO_TEMPLATE_BLOB_CACHE = new Map<string, Blob>();

function loadStudioUploadCounts(uid: string): { photos: number; fonts: number } {
  try {
    const raw = localStorage.getItem(`kcf_studio_uploads_${uid || 'guest'}`);
    if (!raw) return { photos: 0, fonts: 0 };
    const parsed = JSON.parse(raw) as { photos?: number; fonts?: number };
    return {
      photos: Number.isFinite(parsed.photos) ? Math.max(0, Number(parsed.photos)) : 0,
      fonts: Number.isFinite(parsed.fonts) ? Math.max(0, Number(parsed.fonts)) : 0,
    };
  } catch {
    return { photos: 0, fonts: 0 };
  }
}

function saveStudioUploadCounts(uid: string, counts: { photos: number; fonts: number }) {
  try {
    localStorage.setItem(`kcf_studio_uploads_${uid || 'guest'}`, JSON.stringify(counts));
  } catch {
    // ignore
  }
}

export default function FlyerEditor() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, hasPaidStudioPlan, isItemPurchased, recordDownload } = useUser();
  const { openCheckout } = useCheckout();
  const { language, t } = useLanguage();
  const uploadOwnerKey = user.liveUserId || (user.signedIn ? user.id : 'guest');

  const [doc, setDoc] = useState<StudioDocument | null>(null);
  const [history, setHistory] = useState<StudioLayer[][]>([]);
  const [future, setFuture] = useState<StudioLayer[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('text');
  const [zoom, setZoom] = useState(0.5);
  const [snapGuides, setSnapGuides] = useState<{ x?: number | null; y?: number | null }>({});

  const [loadingStage, setLoadingStage] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [bgLoadingStage, setBgLoadingStage] = useState<string | null>(null);
  const [bgLoadingProgress, setBgLoadingProgress] = useState<number>(0);
  const loadSeqRef = useRef(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [itemMeta, setItemMeta] = useState<LiveMediaItemDetail | null>(null);
  const [unlockedInSession, setUnlockedInSession] = useState(false);
  const [unlockingNow, setUnlockingNow] = useState(false);
  const [exportPaywallOpen, setExportPaywallOpen] = useState(false);
  const [uploadLimitModal, setUploadLimitModal] = useState<'photo' | 'font' | null>(null);
  const [uploadCounts, setUploadCounts] = useState<{ photos: number; fonts: number }>(() =>
    loadStudioUploadCounts(uploadOwnerKey),
  );
  const [pendingExportFormat, setPendingExportFormat] = useState<'png' | 'jpg' | 'pdf' | 'video' | 'source'>('png');
  const [loginOpen, setLoginOpen] = useState(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<'tools' | 'inspector' | null>(null);

  // Interactive Crop / Extract Region state + Aspect Lock + Motion Preview + QR input
  const [cropMode, setCropMode] = useState<{ layerId: string; rect: CropRect } | null>(null);
  const [lockAspect, setLockAspect] = useState(true);
  const [isPlayingMotion, setIsPlayingMotion] = useState(false);
  const [videoExportPct, setVideoExportPct] = useState<number | null>(null);
  const [qrInput, setQrInput] = useState('https://wa.me/2348136804699');
  const [qrFgColor, setQrFgColor] = useState('#111111');
  const motionRafRef = useRef<number | null>(null);

  // PosterMyWall-style Live 60fps Paint-to-Erase & Restore Brush, Shape Mask Picker, Copy Style & HD Upscale states
  const [eraserMode, setEraserMode] = useState(false);
  const [eraserTool, setEraserTool] = useState<'erase' | 'restore'>('erase');
  const [eraserSize, setEraserSize] = useState(34);
  const [eraserSoftness, setEraserSoftness] = useState(35);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);
  const eraserWorkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const eraserOrigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const eraserLastPtRef = useRef<{ x: number; y: number } | null>(null);
  const eraserPaintingRef = useRef(false);
  const [showMaskPicker, setShowMaskPicker] = useState(false);
  const [showPositionPanel, setShowPositionPanel] = useState(false);
  const [upscaling, setUpscaling] = useState(false);
  const [copiedStyle, setCopiedStyle] = useState<Partial<StudioLayer> | null>(null);

  // Determine whether the current canvas is unlocked for free watermark-free export
  const isFreeCatalogItem = Boolean(itemMeta && (itemMeta.is_free || itemMeta.credit_cost === 0));
  const isOwnedCatalogItem = Boolean(
    id &&
      id !== 'demo' &&
      id !== 'blank' &&
      user.signedIn &&
      (isItemPurchased(id) || user.ownedDesigns.includes(String(id))),
  );
  // Blank canvases (/editor/blank), uploaded user PSDs (!id), Free designs, and already-owned items export FREE!
  const isUnlocked = !id || id === 'blank' || unlockedInSession || isFreeCatalogItem || isOwnedCatalogItem;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragMode | null>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);
  const addPhotoRef = useRef<HTMLInputElement>(null);
  const replacePhotoRef = useRef<HTMLInputElement>(null);
  const fontUploadRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdRef = useRef<string | null>(null);
  const [cuttingOutBg, setCuttingOutBg] = useState(false);
  const [aiBgStage, setAiBgStage] = useState<string | null>(null);

  useEffect(() => {
    preloadFeaturedGoogleFonts();
  }, []);

  useEffect(() => {
    setUploadCounts(loadStudioUploadCounts(uploadOwnerKey));
  }, [uploadOwnerKey]);

  const selectedLayer = useMemo(
    () => doc?.layers.find((l) => l.id === selectedId) || null,
    [doc, selectedId],
  );

  const textLayers = useMemo(
    () => (doc?.layers || []).filter((l) => l.type === 'text').reverse(),
    [doc],
  );

  const imageLayers = useMemo(() => {
    const imgs = (doc?.layers || []).filter((l) => l.type === 'image').reverse();
    // Show replaceable subjects/portraits/graphics FIRST, full-canvas backgrounds after
    return [...imgs.filter((l) => !l.isFullCanvasBg), ...imgs.filter((l) => l.isFullCanvasBg)];
  }, [doc]);

  const googleFontFamilies = useMemo(() => GOOGLE_FONTS.map((f) => f.family), []);

  const availableFonts = useMemo(() => {
    const set = new Set<string>([...(doc?.loadedFonts || []), ...googleFontFamilies, ...BUILTIN_FONTS]);
    return Array.from(set);
  }, [doc?.loadedFonts, googleFontFamilies]);

  // Fit artboard nicely into the available center viewport
  const fitToScreen = useCallback((targetDoc?: StudioDocument | null) => {
    const active = targetDoc ?? doc;
    const container = workspaceRef.current;
    if (!active || !container) return;
    const padX = 80;
    const padY = 80;
    const availW = Math.max(240, container.clientWidth - padX);
    const availH = Math.max(240, container.clientHeight - padY);
    const ratio = Math.min(availW / active.width, availH / active.height, 1);
    setZoom(Math.max(0.15, Math.min(1.5, Number(ratio.toFixed(2)))));
  }, [doc]);

  // Helper to commit layer changes with undo history
  const updateLayers = useCallback(
    (updater: (prev: StudioLayer[]) => StudioLayer[], recordHistory = true) => {
      setDoc((prevDoc) => {
        if (!prevDoc) return prevDoc;
        if (recordHistory) {
          setHistory((h) => [...h.slice(-39), prevDoc.layers]);
          setFuture([]);
        }
        return { ...prevDoc, layers: updater(prevDoc.layers) };
      });
    },
    [],
  );

  const applyTextEdit = useCallback(
    (layerId: string, patch: Partial<StudioLayer>, recordHistory = true) => {
      updateLayers((layers) => {
        const target = layers.find((l) => l.id === layerId);
        const linkedToHide = new Set<string>(
          target?.type === 'text' && target.linkedEffectIds?.length ? target.linkedEffectIds : [],
        );
        return layers.map((l) => {
          if (l.id === layerId) {
            const next = { ...l, ...patch };
            if (
              l.type === 'text' &&
              (patch.text !== undefined ||
                patch.fontFamily !== undefined ||
                patch.fontSize !== undefined ||
                patch.color !== undefined ||
                patch.gradientEnabled !== undefined ||
                patch.gradientColor2 !== undefined ||
                patch.fontWeight !== undefined ||
                patch.fontStyle !== undefined ||
                patch.textAlign !== undefined ||
                patch.strokeWidth !== undefined ||
                patch.strokeColor !== undefined ||
                patch.shadowBlur !== undefined ||
                patch.uppercase !== undefined ||
                patch.lineHeight !== undefined ||
                patch.textBgColor !== undefined ||
                patch.textBgOpacity !== undefined)
            ) {
              next.textModified = true;
            }
            return next;
          }
          // Auto-hide paired rasterized PSD text-effect siblings when user edits the main title text
          if (linkedToHide.has(l.id) && l.visible) {
            return { ...l, visible: false };
          }
          return l;
        });
      }, recordHistory);
    },
    [updateLayers],
  );

  const updateSelectedLayer = useCallback(
    (patch: Partial<StudioLayer>, recordHistory = true) => {
      if (!selectedId) return;
      applyTextEdit(selectedId, patch, recordHistory);
    },
    [selectedId, applyTextEdit],
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0 || !doc) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [doc.layers, ...f.slice(0, 39)]);
      setDoc((d) => (d ? { ...d, layers: previous } : d));
      return h.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0 || !doc) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-39), doc.layers]);
      setDoc((d) => (d ? { ...d, layers: next } : d));
      return f.slice(1);
    });
  }, [doc]);

  // Instant-UI Architecture: Show the full Studio UI + preview canvas immediately (~300ms),
  // while downloading & unpacking the full layered .PSD + bundled fonts in the background!
  const loadItemFromBackend = useCallback(
    async (itemId: string) => {
      const seq = ++loadSeqRef.current;
      setLoadError(null);
      setUnlockedInSession(false);
      setBgLoadingStage(null);
      setBgLoadingProgress(0);
      setLoadingStage(
        language === 'fr' ? 'Ouverture du Studio...' : 'Opening Krown Design Studio...',
      );
      setLoadProgress(15);

      try {
        const detailRes = await fetchLiveItemDetail(itemId);
        if (seq !== loadSeqRef.current) return;
        if (!detailRes?.item) {
          throw new Error('Flyer not found.');
        }
        const item = detailRes.item;
        setItemMeta(item);
        const isFree = Boolean(item.is_free) || item.credit_cost === 0;
        const owned =
          user.signedIn && (isItemPurchased(item.id) || user.ownedDesigns.includes(String(item.id)));
        if (isFree || owned) {
          setUnlockedInSession(true);
        }

        // STEP 1 (INSTANT UI): Immediately render the preview canvas so the user sees the full
        // Studio UI, tools, Google Fonts, and flyer artwork within ~300ms instead of waiting!
        const previewUrl = item.images?.[0];
        let instantLoaded = false;
        if (previewUrl) {
          try {
            const previewDoc = await loadImageUrlIntoStudio(previewUrl, item.name);
            if (seq !== loadSeqRef.current) return;
            setDoc(previewDoc);
            setHistory([]);
            setFuture([]);
            setSelectedId(previewDoc.layers[0]?.id || null);
            setLoadingStage(null);
            instantLoaded = true;
            setTimeout(() => fitToScreen(previewDoc), 60);
          } catch (previewErr) {
            console.warn('Instant preview canvas failed, continuing to full PSD:', previewErr);
          }
        }

        // STEP 2 (BACKGROUND): Download & unpack full layered PSD + fonts without blocking the UI!
        const cacheKey = `${item.id}:${isFree || owned ? 'full' : 'tpl'}`;
        const setStage = (msg: string, pct?: number) => {
          if (seq !== loadSeqRef.current) return;
          if (instantLoaded) {
            setBgLoadingStage(msg);
            if (typeof pct === 'number') setBgLoadingProgress(pct);
          } else {
            setLoadingStage(msg);
            if (typeof pct === 'number') setLoadProgress(pct);
          }
        };

        setStage(
          language === 'fr'
            ? 'Chargement des calques PSD & polices en arrière-plan...'
            : 'Loading editable PSD layers & fonts in background...',
          20,
        );

        let archiveBlob: Blob | null = STUDIO_TEMPLATE_BLOB_CACHE.get(cacheKey) || null;
        let exposeSourceBlob = Boolean(user.signedIn && (isFree || owned));

        if (!archiveBlob && user.signedIn && (isFree || owned)) {
          try {
            const dl = await fetchLiveMediaBlob({
              userId: user.liveUserId || user.id || 'none',
              itemId: item.id,
              onProgress: (pct) => setStage(
                language === 'fr'
                  ? `Téléchargement des calques PSD en arrière-plan (${pct}%)...`
                  : `Loading editable PSD layers in background (${pct}%)...`,
                pct,
              ),
            });
            archiveBlob = dl.blob;
            STUDIO_TEMPLATE_BLOB_CACHE.set(cacheKey, dl.blob);
          } catch (err) {
            console.warn('Owned/free source fetch failed, trying template endpoint:', err);
          }
        }

        if (!archiveBlob) {
          try {
            const templateBlob = await fetchStudioTemplateBlob({
              itemId: item.id,
              studioToken: item.studio_token,
              onProgress: (pct) => setStage(
                language === 'fr'
                  ? `Préparation des calques PSD en arrière-plan (${pct}%)...`
                  : `Unpacking editable PSD layers in background (${pct}%)...`,
                pct,
              ),
            });
            archiveBlob = templateBlob;
            exposeSourceBlob = isFree;
            STUDIO_TEMPLATE_BLOB_CACHE.set(cacheKey, templateBlob);
          } catch (templateErr) {
            console.warn('Background Studio template fetch failed:', templateErr);
            if (!instantLoaded) {
              throw new Error('Could not load flyer artwork for editing.');
            }
            if (seq === loadSeqRef.current) {
              setBgLoadingStage(null);
            }
            return;
          }
        }

        if (seq !== loadSeqRef.current) return;
        setStage(
          language === 'fr'
            ? 'Extraction des calques PSD et polices...'
            : 'Extracting editable PSD layers & fonts...',
          92,
        );

        const fullDoc = await loadFlyerIntoStudio(
          archiveBlob,
          item.name,
          `${item.name}.${(item.fileType || 'zip').replace(/^\./, '')}`,
          (stage) => setStage(stage, 96),
        );
        if (seq !== loadSeqRef.current) return;
        if (!exposeSourceBlob) {
          fullDoc.sourceBlob = undefined;
        }

        // Preserve any text/shape/photo layers the user already added while waiting!
        setDoc((prevDoc) => {
          const userAdded = prevDoc
            ? prevDoc.layers.filter(
                (l) =>
                  l.id.startsWith('txt_') ||
                  l.id.startsWith('shp_') ||
                  l.id.startsWith('img_') ||
                  l.id.startsWith('qr_'),
              )
            : [];
          return userAdded.length > 0
            ? { ...fullDoc, layers: [...fullDoc.layers, ...userAdded] }
            : fullDoc;
        });
        setHistory([]);
        setFuture([]);
        const firstText = [...fullDoc.layers].reverse().find((l) => l.type === 'text');
        setSelectedId(firstText?.id || fullDoc.layers[fullDoc.layers.length - 1]?.id || null);
        setLoadingStage(null);
        setBgLoadingStage(null);
        setBgLoadingProgress(100);
        setTimeout(() => fitToScreen(fullDoc), 60);
        toast.success(
          isFree || owned
            ? language === 'fr'
              ? `Tous les ${fullDoc.layers.length} calques PSD & ${fullDoc.loadedFonts.length} polices prêts — Export Gratuit !`
              : `All ${fullDoc.layers.length} editable PSD layers & ${fullDoc.loadedFonts.length} fonts ready — Free Export!`
            : language === 'fr'
              ? `${fullDoc.layers.length} calques PSD & ${fullDoc.loadedFonts.length} polices chargés ! Modifiez librement.`
              : `All ${fullDoc.layers.length} editable PSD layers & ${fullDoc.loadedFonts.length} fonts ready!`,
        );
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setLoadingStage(null);
        setBgLoadingStage(null);
        setLoadError(err instanceof Error ? err.message : 'Unable to load flyer into studio.');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, fitToScreen],
  );

  // Load local demo flyer (real PTY32 RAR5 + PSD + 3 TTF fonts) in Free-Edit -> Pay-on-Export mode
  const loadLocalDemoFlyer = useCallback(async () => {
    setLoadError(null);
    setItemMeta(null);
    setUnlockedInSession(false);
    setLoadingStage('Loading real KrownCF sample flyer (PTY32.psd + Fonts)...');
    setLoadProgress(25);
    try {
      const res = await fetch('/dev-sample-flyer.rar');
      if (!res.ok) throw new Error('Local demo flyer not available.');
      const blob = await res.blob();
      setLoadProgress(65);
      const studioDoc = await loadFlyerIntoStudio(blob, 'PTY32 Party Flyer (Demo)', 'PTY32.rar', (stage) =>
        setLoadingStage(stage),
      );
      setDoc(studioDoc);
      setHistory([]);
      setFuture([]);
      const firstText = [...studioDoc.layers].reverse().find((l) => l.type === 'text');
      setSelectedId(firstText?.id || studioDoc.layers[studioDoc.layers.length - 1]?.id || null);
      setLoadingStage(null);
      setTimeout(() => fitToScreen(studioDoc), 60);
      toast.success(
        `Loaded real PSD (${studioDoc.layers.length} layers & ${studioDoc.loadedFonts.length} fonts)! Edit freely, then click Export to test unlocking.`,
      );
    } catch (err) {
      setLoadingStage(null);
      setLoadError(err instanceof Error ? err.message : 'Could not load demo flyer');
    }
  }, [fitToScreen]);

  // Load flyer ONLY when route `:id` changes (never reload & wipe edits when user signs in!)
  useEffect(() => {
    if (id === 'blank') {
      const w = Math.max(400, Math.min(3000, Number(searchParams.get('w')) || 1080));
      const h = Math.max(400, Math.min(3000, Number(searchParams.get('h')) || 1080));
      const title = searchParams.get('title') || 'Custom Krown Design';
      handleCreateBlank(w, h, title);
      if (searchParams.get('upload') === '1') {
        setTimeout(() => fileUploadRef.current?.click(), 180);
      }
    } else if (id && id !== 'demo') {
      void loadItemFromBackend(id);
    } else if (id === 'demo') {
      if (import.meta.env.DEV) {
        void loadLocalDemoFlyer();
      } else {
        void loadItemFromBackend('f61742e0c0724bc9d087bfb804b67b10');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Redraw canvas cleanly with NO watermark obstructing the workspace while editing
  // (Exporting high-res PNG/JPG/PDF/Video/Source remains strictly gated behind 1 credit)
  useEffect(() => {
    if (!doc || !canvasRef.current || isPlayingMotion) return;
    renderDocumentToCanvas(doc, canvasRef.current, {
      selectedId,
      snapGuides,
      watermarked: false,
    });
  }, [doc, selectedId, snapGuides, isUnlocked, isPlayingMotion]);

  // Live 4.5-second Motion Flyer Reel animation loop right on the canvas
  useEffect(() => {
    if (!isPlayingMotion || !doc || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const startTs = performance.now();
    const durationMs = 4200;

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / durationMs);
      renderDocumentToCanvas(doc, canvas, {
        watermarked: false,
        animProgress: progress,
      });
      if (progress < 1) {
        motionRafRef.current = requestAnimationFrame(tick);
      } else {
        setTimeout(() => setIsPlayingMotion(false), 600);
      }
    };
    motionRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (motionRafRef.current !== null) {
        cancelAnimationFrame(motionRafRef.current);
        motionRafRef.current = null;
      }
    };
  }, [isPlayingMotion, doc, isUnlocked]);

  // Keyboard shortcuts (Undo, Redo, Delete, Nudge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        updateLayers((ls) => ls.filter((l) => l.id !== selectedId));
        setSelectedId(null);
        return;
      }
      if (selectedId && (e.key === ']' || e.key === '[')) {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          moveLayer(selectedId, e.key === ']' ? 'front' : 'back');
        } else {
          moveLayer(selectedId, e.key === ']' ? 'up' : 'down');
        }
        return;
      }
      if (selectedId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateLayers((ls) =>
          ls.map((l) => (l.id === selectedId && !l.locked ? { ...l, x: l.x + dx, y: l.y + dy } : l)),
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selectedId, updateLayers]);

  // Convert client pointer position to PSD canvas coordinates
  const clientToCanvas = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !doc) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * doc.width,
      y: ((clientY - rect.top) / rect.height) * doc.height,
    };
  };

  // Alpha-aware smart hit-test: clicking directly on a subject/portrait/text ignores
  // transparent pixels of full-canvas smoke/lighting overlays so you always grab what you clicked!
  const hitTestLayer = (px: number, py: number): StudioLayer | null => {
    if (!doc) return null;
    const visibleUnlocked = [...doc.layers].reverse().filter((l) => l.visible && !l.locked);
    const opaqueHits = visibleUnlocked.filter((l) => isPointOpaqueOnLayer(l, px, py));
    if (opaqueHits.length === 0) return null;

    // 1. Prefer direct text layer hits first
    const textHit = opaqueHits.find((h) => h.type === 'text');
    if (textHit) return textHit;

    // 2. Prefer foreground objects (portraits, logos, badges, shapes) over full-canvas backgrounds/smoke
    const foregroundHit = opaqueHits.find(
      (h) => !h.isFullCanvasBg && (h.type === 'shape' || h.blendMode === 'source-over'),
    );
    if (foregroundHit) return foregroundHit;

    const nonBgHit = opaqueHits.find((h) => !h.isFullCanvasBg);
    return nonBgHit || opaqueHits[0];
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    setInlineEditId(null);
    const pt = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestLayer(pt.x, pt.y);
    if (!hit) {
      setSelectedId(null);
      return;
    }
    setSelectedId(hit.id);
    if (hit.locked) return;

    // Save undo snapshot once at drag start
    setHistory((h) => [...h.slice(-39), doc.layers]);
    setFuture([]);
    dragRef.current = {
      kind: 'move',
      layerId: hit.id,
      startX: pt.x,
      startY: pt.y,
      origX: hit.x,
      origY: hit.y,
    };
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestLayer(pt.x, pt.y);
    if (hit && hit.type === 'text' && !hit.locked) {
      setSelectedId(hit.id);
      setInlineEditId(hit.id);
    }
  };

  const startResize = (corner: ResizeHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    if (!doc || !selectedLayer || selectedLayer.locked) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    setHistory((h) => [...h.slice(-39), doc.layers]);
    setFuture([]);
    dragRef.current = {
      kind: 'resize',
      corner,
      layerId: selectedLayer.id,
      startX: pt.x,
      startY: pt.y,
      origX: selectedLayer.x,
      origY: selectedLayer.y,
      origW: selectedLayer.width,
      origH: selectedLayer.height,
      origFontSize: selectedLayer.fontSize,
      keepAspect: lockAspect && (corner === 'nw' || corner === 'ne' || corner === 'sw' || corner === 'se'),
    };
  };

  const startRotate = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!doc || !selectedLayer || selectedLayer.locked) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    const cx = selectedLayer.x + selectedLayer.width / 2;
    const cy = selectedLayer.y + selectedLayer.height / 2;
    setHistory((h) => [...h.slice(-39), doc.layers]);
    setFuture([]);
    dragRef.current = {
      kind: 'rotate',
      layerId: selectedLayer.id,
      cx,
      cy,
      startAngle: Math.atan2(pt.y - cy, pt.x - cx),
      origRotation: selectedLayer.rotation || 0,
    };
  };

  const startCropDrag = (handle: 'nw' | 'ne' | 'sw' | 'se' | 'move', e: React.PointerEvent) => {
    e.stopPropagation();
    if (!cropMode || !doc) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    dragRef.current = {
      kind: 'crop',
      handle,
      layerId: cropMode.layerId,
      startX: pt.x,
      startY: pt.y,
      origCrop: { ...cropMode.rect },
    };
  };

  // Global pointer move & up for smooth drag / 8-point resize / interactive crop
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !doc) return;
      const pt = clientToCanvas(e.clientX, e.clientY);

      if (drag.kind === 'rotate') {
        const curAngle = Math.atan2(pt.y - drag.cy, pt.x - drag.cx);
        let deg = Math.round(drag.origRotation + ((curAngle - drag.startAngle) * 180) / Math.PI);
        // Normalize to -180..180 and gently snap to cardinal angles (0, ±90, ±180)
        while (deg > 180) deg -= 360;
        while (deg < -180) deg += 360;
        for (const snap of [-180, -90, 0, 90, 180]) {
          if (Math.abs(deg - snap) <= 4) {
            deg = snap;
            break;
          }
        }
        updateLayers((ls) => ls.map((l) => (l.id === drag.layerId ? { ...l, rotation: deg } : l)), false);
        return;
      }

      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;

      if (drag.kind === 'crop') {
        const layer = doc.layers.find((l) => l.id === drag.layerId);
        if (!layer) return;
        const dnx = dx / Math.max(1, layer.width);
        const dny = dy / Math.max(1, layer.height);
        const minSpan = 0.06;
        let { left, top, right, bottom } = drag.origCrop;

        if (drag.handle === 'move') {
          const w = right - left;
          const h = bottom - top;
          left = Math.max(0, Math.min(1 - w, left + dnx));
          top = Math.max(0, Math.min(1 - h, top + dny));
          right = left + w;
          bottom = top + h;
        } else {
          if (drag.handle === 'nw' || drag.handle === 'sw') {
            left = Math.max(0, Math.min(right - minSpan, left + dnx));
          }
          if (drag.handle === 'ne' || drag.handle === 'se') {
            right = Math.min(1, Math.max(left + minSpan, right + dnx));
          }
          if (drag.handle === 'nw' || drag.handle === 'ne') {
            top = Math.max(0, Math.min(bottom - minSpan, top + dny));
          }
          if (drag.handle === 'sw' || drag.handle === 'se') {
            bottom = Math.min(1, Math.max(top + minSpan, bottom + dny));
          }
        }
        setCropMode({ layerId: drag.layerId, rect: { left, top, right, bottom } });
        return;
      }

      if (drag.kind === 'move') {
        let nx = Math.round(drag.origX + dx);
        let ny = Math.round(drag.origY + dy);
        const layer = doc.layers.find((l) => l.id === drag.layerId);
        let snapX: number | null = null;
        let snapY: number | null = null;

        if (layer) {
          const threshold = Math.max(10, doc.width * 0.012);
          const centerX = nx + layer.width / 2;
          const centerY = ny + layer.height / 2;
          if (Math.abs(centerX - doc.width / 2) < threshold) {
            nx = Math.round(doc.width / 2 - layer.width / 2);
            snapX = doc.width / 2;
          }
          if (Math.abs(centerY - doc.height / 2) < threshold) {
            ny = Math.round(doc.height / 2 - layer.height / 2);
            snapY = doc.height / 2;
          }
        }

        setSnapGuides({ x: snapX, y: snapY });
        updateLayers(
          (ls) => ls.map((l) => (l.id === drag.layerId ? { ...l, x: nx, y: ny } : l)),
          false,
        );
      } else if (drag.kind === 'resize') {
        let nx = drag.origX;
        let ny = drag.origY;
        let nw = drag.origW;
        let nh = drag.origH;
        const aspect = drag.origW / Math.max(1, drag.origH);

        if (drag.corner === 'e') {
          nw = Math.max(24, drag.origW + dx);
        } else if (drag.corner === 'w') {
          nw = Math.max(24, drag.origW - dx);
          nx = drag.origX + (drag.origW - nw);
        } else if (drag.corner === 's') {
          nh = Math.max(20, drag.origH + dy);
        } else if (drag.corner === 'n') {
          nh = Math.max(20, drag.origH - dy);
          ny = drag.origY + (drag.origH - nh);
        } else if (drag.corner === 'se') {
          nw = Math.max(24, drag.origW + dx);
          nh = drag.keepAspect ? Math.max(20, nw / aspect) : Math.max(20, drag.origH + dy);
        } else if (drag.corner === 'sw') {
          nw = Math.max(24, drag.origW - dx);
          nh = drag.keepAspect ? Math.max(20, nw / aspect) : Math.max(20, drag.origH + dy);
          nx = drag.origX + (drag.origW - nw);
        } else if (drag.corner === 'ne') {
          nw = Math.max(24, drag.origW + dx);
          nh = drag.keepAspect ? Math.max(20, nw / aspect) : Math.max(20, drag.origH - dy);
          ny = drag.origY + (drag.origH - nh);
        } else if (drag.corner === 'nw') {
          nw = Math.max(24, drag.origW - dx);
          nh = drag.keepAspect ? Math.max(20, nw / aspect) : Math.max(20, drag.origH - dy);
          nx = drag.origX + (drag.origW - nw);
          ny = drag.origY + (drag.origH - nh);
        }

        const scaleH = nh / Math.max(1, drag.origH);
        updateLayers(
          (ls) =>
            ls.map((l) => {
              if (l.id !== drag.layerId) return l;
              return {
                ...l,
                x: Math.round(nx),
                y: Math.round(ny),
                width: Math.round(nw),
                height: Math.round(nh),
                fontSize:
                  l.type === 'text' && drag.origFontSize
                    ? Math.max(10, Math.round(drag.origFontSize * scaleH))
                    : l.fontSize,
              };
            }),
          false,
        );
      }
    };

    const onUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setSnapGuides({});
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, updateLayers]);

  // Add new text layer
  const addTextLayer = (preset: 'heading' | 'subheading' | 'body') => {
    if (!doc) return;
    const baseSize =
      preset === 'heading'
        ? Math.round(doc.width * 0.085)
        : preset === 'subheading'
          ? Math.round(doc.width * 0.05)
          : Math.round(doc.width * 0.032);
    const w = Math.round(doc.width * 0.72);
    const h = Math.round(baseSize * 1.6);
    const newLayer: StudioLayer = {
      id: `text_${Date.now().toString(36)}`,
      name: preset === 'heading' ? 'Heading Text' : preset === 'subheading' ? 'Subheading' : 'Event Details',
      type: 'text',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      text:
        preset === 'heading'
          ? 'YOUR EVENT TITLE'
          : preset === 'subheading'
            ? 'SATURDAY • 8:00 PM'
            : 'Venue Address • RSVP: +237 680 20 07 04',
      fontFamily: doc.loadedFonts[0] || 'Montserrat',
      fontSize: baseSize,
      fontWeight: preset === 'body' ? 'normal' : 'bold',
      fontStyle: 'normal',
      textAlign: 'center',
      color: preset === 'subheading' ? '#FFD700' : '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 0,
      shadowColor: 'rgba(0,0,0,0.65)',
      shadowBlur: 8,
      lineHeight: 1.15,
      uppercase: preset === 'heading',
      textModified: true,
    };
    updateLayers((ls) => [...ls, newLayer]);
    setSelectedId(newLayer.id);
    setInlineEditId(newLayer.id);
  };

  // Add shape layer
  const addShapeLayer = (shapeKind: ShapeKind) => {
    if (!doc) return;
    const w = shapeKind === 'circle' ? Math.round(doc.width * 0.25) : Math.round(doc.width * 0.45);
    const h =
      shapeKind === 'line'
        ? Math.max(8, Math.round(doc.height * 0.008))
        : shapeKind === 'circle'
          ? w
          : shapeKind === 'pill'
            ? Math.round(doc.height * 0.08)
            : Math.round(doc.height * 0.16);
    const newLayer: StudioLayer = {
      id: `shape_${Date.now().toString(36)}`,
      name: shapeKind === 'pill' ? 'Badge Pill' : shapeKind === 'circle' ? 'Circle' : shapeKind === 'line' ? 'Divider Line' : 'Rectangle',
      type: 'shape',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      shapeKind,
      fillColor: '#E33127',
      borderColor: '#ffffff',
      borderWidth: 0,
      borderRadius: shapeKind === 'rect' ? 16 : 0,
    };
    updateLayers((ls) => [...ls, newLayer]);
    setSelectedId(newLayer.id);
  };

  const checkPhotoUploadAllowed = () => {
    if (hasPaidStudioPlan) return true;
    if (uploadCounts.photos >= FREE_STUDIO_PHOTO_UPLOADS) {
      setUploadLimitModal('photo');
      return false;
    }
    return true;
  };

  const incrementUploadCount = (kind: 'photos' | 'fonts') => {
    if (hasPaidStudioPlan) return;
    setUploadCounts((prev) => {
      const next = { ...prev, [kind]: prev[kind] + 1 };
      saveStudioUploadCounts(uploadOwnerKey, next);
      return next;
    });
  };

  const requestAddPhoto = () => {
    if (!checkPhotoUploadAllowed()) return;
    addPhotoRef.current?.click();
  };

  const requestCustomFontUpload = () => {
    if (!hasPaidStudioPlan && uploadCounts.fonts >= FREE_STUDIO_FONT_UPLOADS) {
      setUploadLimitModal('font');
      return;
    }
    fontUploadRef.current?.click();
  };

  // Upload user's custom font (.ttf / .otf / .woff / .woff2) — 3 Free, Unlimited on Monthly Plan
  const handleUploadCustomFont = async (file: File) => {
    if (!doc) return;
    if (!hasPaidStudioPlan && uploadCounts.fonts >= FREE_STUDIO_FONT_UPLOADS) {
      setUploadLimitModal('font');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const rawName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Custom Font';
      const face = new FontFace(rawName, buf);
      await face.load();
      document.fonts.add(face);
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              loadedFonts: prev.loadedFonts.includes(rawName)
                ? prev.loadedFonts
                : [rawName, ...prev.loadedFonts],
            }
          : prev,
      );
      if (selectedLayer?.type === 'text') {
        updateSelectedLayer({ fontFamily: rawName });
      }
      incrementUploadCount('fonts');
      toast.success(`Custom font "${rawName}" uploaded & ready!`);
    } catch {
      toast.error('Could not load font file. Please upload a valid .ttf, .otf, or .woff font.');
    }
  };

  // Add image/logo from user's device (3 free uploads; unlimited on paid monthly plan)
  const handleAddPhotoFile = async (file: File) => {
    if (!doc) return;
    if (!checkPhotoUploadAllowed()) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url);
      const maxDim = Math.round(doc.width * 0.45);
      const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight, 1);
      const w = Math.max(40, Math.round(img.naturalWidth * scale));
      const h = Math.max(40, Math.round(img.naturalHeight * scale));
      const newLayer: StudioLayer = {
        id: `img_${Date.now().toString(36)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        type: 'image',
        x: Math.round((doc.width - w) / 2),
        y: Math.round((doc.height - h) / 2),
        width: w,
        height: h,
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
      };
      updateLayers((ls) => [...ls, newLayer]);
      setSelectedId(newLayer.id);
      incrementUploadCount('photos');
      toast.success('Photo added to flyer!');
    } catch {
      toast.error('Could not load image file.');
    }
  };

  // Trigger photo replacement for either the currently selected layer or a specific layer ID
  const triggerReplacePhoto = (targetLayerId?: string) => {
    if (!checkPhotoUploadAllowed()) return;
    const idToUse = targetLayerId || selectedId;
    if (!idToUse) return;
    replaceTargetIdRef.current = idToUse;
    setSelectedId(idToUse);
    replacePhotoRef.current?.click();
  };

  // Replace an image layer in 1 click (auto-uses 'cover' fit so portraits never stretch!)
  const handleReplacePhotoFile = async (file: File) => {
    if (!checkPhotoUploadAllowed()) return;
    const targetId = replaceTargetIdRef.current || selectedId;
    const target = doc?.layers.find((l) => l.id === targetId);
    if (!target || target.type !== 'image') return;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url);
      updateLayers((ls) =>
        ls.map((l) =>
          l.id === target.id
            ? {
                ...l,
                name: file.name.replace(/\.[^.]+$/, ''),
                imageUrl: url,
                imageEl: img,
                imageFit: 'cover',
                visible: true,
              }
            : l,
        ),
      );
      setSelectedId(target.id);
      incrementUploadCount('photos');
      toast.success('Photo replaced! Use Fit Mode or Bottom Fade in the right panel to blend perfectly.');
    } catch {
      toast.error('Could not load replacement image.');
    } finally {
      replaceTargetIdRef.current = null;
    }
  };

  // Real AI Neural Background Remover + Auto Magic Crop around the principal subject!
  // If keepOriginal=true, extracts ONLY the principal subject as a brand-new editable layer above the original!
  const handleCutoutSelectedBg = async (keepOriginal = false) => {
    if (!doc || !selectedLayer || selectedLayer.type !== 'image' || !selectedLayer.imageEl || cuttingOutBg) return;
    setCuttingOutBg(true);
    setAiBgStage('Starting AI subject detector...');
    try {
      const res = await aiMagicIsolateSubject(selectedLayer, (stage) => setAiBgStage(stage));
      if (keepOriginal) {
        const subjectLayer: StudioLayer = {
          id: `subject_${Date.now().toString(36)}`,
          name: `${selectedLayer.name} (AI Subject)`,
          type: 'image',
          x: res.x,
          y: res.y,
          width: res.width,
          height: res.height,
          rotation: selectedLayer.rotation || 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          imageUrl: res.url,
          imageEl: res.el,
          imageFit: 'stretch',
          isFullCanvasBg: false,
          brightness: 100,
          contrast: 100,
          saturation: 100,
        };
        updateLayers((ls) => [...ls, subjectLayer]);
        setSelectedId(subjectLayer.id);
        toast.success(
          res.usedAi
            ? 'AI isolated & magic-cropped the principal subject (original image kept intact)!'
            : 'Subject isolated & cropped (original kept intact)!',
        );
      } else {
        updateSelectedLayer({
          x: res.x,
          y: res.y,
          width: res.width,
          height: res.height,
          imageUrl: res.url,
          imageEl: res.el,
          imageFit: 'stretch',
          flipX: false,
          flipY: false,
          isFullCanvasBg: false,
        });
        toast.success(
          res.usedAi
            ? 'AI removed background & magic-cropped around the main subject! (Ctrl+Z to undo)'
            : 'Background removed & subject cropped! (Ctrl+Z to undo)',
        );
      }
    } catch {
      toast.error('Could not remove background on this image.');
    } finally {
      setCuttingOutBg(false);
      setAiBgStage(null);
    }
  };

  // Convert ANY outlined/rasterized graphic text layer (e.g. "4TH DEC 2022" or "34030") into live editable text!
  const handleConvertImageToEditableText = (layer: StudioLayer) => {
    if (!doc) return;
    const estSize = Math.max(18, Math.min(180, Math.round(layer.height * 0.65)));
    const replacementText: StudioLayer = {
      id: `text_${Date.now().toString(36)}`,
      name: 'Edited Text',
      type: 'text',
      x: layer.x,
      y: layer.y,
      width: Math.max(layer.width, Math.round(doc.width * 0.25)),
      height: Math.max(layer.height, estSize + 10),
      rotation: layer.rotation || 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      text: 'NEW TEXT',
      fontFamily: doc.loadedFonts[0] || 'Montserrat',
      fontSize: estSize,
      fontWeight: 'bold',
      fontStyle: 'normal',
      textAlign: 'center',
      color: '#ffffff',
      gradientEnabled: false,
      gradientColor2: '#FF6B00',
      strokeColor: '#000000',
      strokeWidth: 0,
      shadowColor: 'rgba(0,0,0,0.6)',
      shadowBlur: 6,
      lineHeight: 1.1,
      uppercase: true,
      textModified: true,
    };

    updateLayers((ls) => {
      const idx = ls.findIndex((l) => l.id === layer.id);
      const hiddenCopy = ls.map((l) => (l.id === layer.id ? { ...l, visible: false } : l));
      if (idx === -1) return [...hiddenCopy, replacementText];
      hiddenCopy.splice(idx + 1, 0, replacementText);
      return hiddenCopy;
    });
    setSelectedId(replacementText.id);
    setInlineEditId(replacementText.id);
    toast.success('Replaced graphic with editable text! Type your new text now.');
  };

  // Add a smart background cover patch (for erasing baked-in text/objects on flattened JPG/PNG flyers)
  const handleAddCoverPatch = () => {
    if (!doc) return;
    const w = Math.round(doc.width * 0.32);
    const h = Math.round(doc.height * 0.09);
    const patch: StudioLayer = {
      id: `shape_${Date.now().toString(36)}`,
      name: 'Cover Patch (Hide Area)',
      type: 'shape',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      shapeKind: 'rect',
      fillColor: doc.backgroundColor || '#111111',
      borderColor: '#ffffff',
      borderWidth: 0,
      borderRadius: 8,
    };
    updateLayers((ls) => [...ls, patch]);
    setSelectedId(patch.id);
    toast.info('Drag this cover patch over any baked-in text/logo and pick its Fill Color to match.');
  };

  // 1-Click HD Upscale & Clarity Sharpen on selected image
  const handleUpscaleSelected = async () => {
    if (!selectedLayer || selectedLayer.type !== 'image' || !selectedLayer.imageEl || upscaling) return;
    setUpscaling(true);
    try {
      const { url, el } = await upscaleSharpenImage(selectedLayer.imageEl);
      updateSelectedLayer({ imageUrl: url, imageEl: el });
      toast.success(`Upscaled & sharpened to ${el.naturalWidth}×${el.naturalHeight}px HD!`);
    } catch {
      toast.error('Unable to upscale this image.');
    } finally {
      setUpscaling(false);
    }
  };

  // Copy Style / Paste Style (PosterMyWall paint roller!)
  const handleCopyOrPasteStyle = () => {
    if (!selectedLayer) return;
    if (!copiedStyle) {
      if (selectedLayer.type === 'text') {
        setCopiedStyle({
          fontFamily: selectedLayer.fontFamily,
          fontSize: selectedLayer.fontSize,
          fontWeight: selectedLayer.fontWeight,
          fontStyle: selectedLayer.fontStyle,
          color: selectedLayer.color,
          gradientEnabled: selectedLayer.gradientEnabled,
          gradientColor2: selectedLayer.gradientColor2,
          strokeColor: selectedLayer.strokeColor,
          strokeWidth: selectedLayer.strokeWidth,
          shadowBlur: selectedLayer.shadowBlur,
          uppercase: selectedLayer.uppercase,
          textBgColor: selectedLayer.textBgColor,
          textBgOpacity: selectedLayer.textBgOpacity,
          opacity: selectedLayer.opacity,
          animation: selectedLayer.animation,
        });
      } else {
        setCopiedStyle({
          opacity: selectedLayer.opacity,
          borderRadius: selectedLayer.borderRadius,
          maskShape: selectedLayer.maskShape,
          brightness: selectedLayer.brightness,
          contrast: selectedLayer.contrast,
          bottomFade: selectedLayer.bottomFade,
          blendMode: selectedLayer.blendMode,
          animation: selectedLayer.animation,
        });
      }
      toast.success('Style copied! Select another layer and click Paste Style.');
    } else {
      updateSelectedLayer(copiedStyle);
      setCopiedStyle(null);
      toast.success('Style applied to layer!');
    }
  };

  // Clean up unused import reference if needed & keep live eraser original snapshot synced when entering eraser mode
  const enterEraserMode = () => {
    if (!selectedLayer || selectedLayer.type !== 'image') return;
    setCropMode(null);
    setEraserTool('erase');
    eraserOrigCanvasRef.current = renderImageLayerToTempCanvas(selectedLayer);
    eraserWorkCanvasRef.current = renderImageLayerToTempCanvas(selectedLayer);
    setEraserMode(true);
  };

  // Paint a real-time 60fps erase or restore brush segment onto the live working canvas + redraw main canvas immediately!
  const paintEraserSegment = (
    fromPt: { x: number; y: number },
    toPt: { x: number; y: number },
  ) => {
    if (!doc || !selectedLayer || selectedLayer.type !== 'image' || !canvasRef.current) return;
    const work = eraserWorkCanvasRef.current;
    const orig = eraserOrigCanvasRef.current;
    if (!work) return;
    const wctx = work.getContext('2d');
    if (!wctx) return;

    // Convert canvas coords into layer-local pixel coords (accounting for layer rotation if any)
    const toLocal = (p: { x: number; y: number }) => {
      let px = p.x;
      let py = p.y;
      if (selectedLayer.rotation) {
        const cx = selectedLayer.x + selectedLayer.width / 2;
        const cy = selectedLayer.y + selectedLayer.height / 2;
        const rad = (-selectedLayer.rotation * Math.PI) / 180;
        const dx = px - cx;
        const dy = py - cy;
        px = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
        py = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
      }
      return {
        x: ((px - selectedLayer.x) / Math.max(1, selectedLayer.width)) * work.width,
        y: ((py - selectedLayer.y) / Math.max(1, selectedLayer.height)) * work.height,
      };
    };

    const a = toLocal(fromPt);
    const b = toLocal(toPt);
    const radius = Math.max(3, eraserSize);
    const blur = Math.round((eraserSoftness / 100) * radius * 0.7);

    wctx.save();
    if (eraserTool === 'erase') {
      wctx.globalCompositeOperation = 'destination-out';
      wctx.lineCap = 'round';
      wctx.lineJoin = 'round';
      wctx.lineWidth = radius * 2;
      wctx.strokeStyle = 'rgba(0,0,0,1)';
      wctx.fillStyle = 'rgba(0,0,0,1)';
      if (blur > 0) {
        wctx.shadowColor = 'rgba(0,0,0,1)';
        wctx.shadowBlur = blur;
      }
      wctx.beginPath();
      wctx.moveTo(a.x, a.y);
      wctx.lineTo(b.x, b.y);
      wctx.stroke();
      wctx.beginPath();
      wctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
      wctx.fill();
    } else if (orig) {
      // Restore brush: paint original pixels back along stroke circles
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(2, radius * 0.35)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        wctx.save();
        wctx.beginPath();
        wctx.arc(x, y, radius, 0, Math.PI * 2);
        wctx.clip();
        wctx.drawImage(orig, 0, 0);
        wctx.restore();
      }
    }
    wctx.restore();

    // Live 60fps redraw of the full document with the updated working canvas in place!
    const liveDoc: StudioDocument = {
      ...doc,
      layers: doc.layers.map((l) =>
        l.id === selectedLayer.id
          ? {
              ...l,
              imageEl: work as unknown as HTMLImageElement,
              imageFit: 'stretch',
              flipX: false,
              flipY: false,
            }
          : l,
      ),
    };
    renderDocumentToCanvas(liveDoc, canvasRef.current, { selectedId, watermarked: false });
  };

  // Interactive Live Brush Eraser pointer handlers on selected image layer
  const handleEraserPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!eraserMode || !selectedLayer || selectedLayer.type !== 'image') return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setEraserCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    if (!eraserWorkCanvasRef.current) {
      eraserWorkCanvasRef.current = renderImageLayerToTempCanvas(selectedLayer);
    }
    if (!eraserOrigCanvasRef.current) {
      eraserOrigCanvasRef.current = renderImageLayerToTempCanvas(selectedLayer);
    }
    const pt = clientToCanvas(e.clientX, e.clientY);
    eraserPaintingRef.current = true;
    eraserLastPtRef.current = pt;
    paintEraserSegment(pt, pt);
  };

  const handleEraserPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!eraserMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setEraserCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    if (!eraserPaintingRef.current || !selectedLayer || !eraserLastPtRef.current) return;
    e.stopPropagation();
    const pt = clientToCanvas(e.clientX, e.clientY);
    paintEraserSegment(eraserLastPtRef.current, pt);
    eraserLastPtRef.current = pt;
  };

  const handleEraserPointerUp = async () => {
    if (!eraserPaintingRef.current || !selectedLayer || selectedLayer.type !== 'image') return;
    eraserPaintingRef.current = false;
    eraserLastPtRef.current = null;
    const work = eraserWorkCanvasRef.current;
    if (!work) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) => work.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const el = await loadImageElement(url);
      updateSelectedLayer({ imageUrl: url, imageEl: el, imageFit: 'stretch', flipX: false, flipY: false });
    } catch {
      toast.error('Brush erase failed on this layer.');
    }
  };

  // Start Interactive Crop / Replicate Region mode on an image layer
  const openCropMode = (layerId: string) => {
    setInlineEditId(null);
    setSelectedId(layerId);
    setCropMode({
      layerId,
      rect: { left: 0.12, top: 0.12, right: 0.88, bottom: 0.88 },
    });
  };

  const applyCropPreset = (ratio: number | null) => {
    if (!cropMode || !doc) return;
    const layer = doc.layers.find((l) => l.id === cropMode.layerId);
    if (!layer) return;
    if (!ratio) {
      setCropMode({ layerId: cropMode.layerId, rect: { left: 0.08, top: 0.08, right: 0.92, bottom: 0.92 } });
      return;
    }
    const layerRatio = layer.width / Math.max(1, layer.height);
    let rw = 0.8;
    let rh = 0.8;
    if (ratio > layerRatio) {
      rh = (rw * layerRatio) / ratio;
    } else {
      rw = (rh * ratio) / layerRatio;
    }
    const left = Math.max(0, (1 - rw) / 2);
    const top = Math.max(0, (1 - rh) / 2);
    setCropMode({
      layerId: cropMode.layerId,
      rect: { left, top, right: Math.min(1, left + rw), bottom: Math.min(1, top + rh) },
    });
  };

  // 1) Apply Crop directly to the selected image layer
  const handleApplyCrop = async () => {
    if (!cropMode || !doc) return;
    const layer = doc.layers.find((l) => l.id === cropMode.layerId);
    if (!layer || layer.type !== 'image') return;
    try {
      const res = await cropOrExtractLayerRegion(layer, cropMode.rect);
      updateLayers((ls) =>
        ls.map((l) =>
          l.id === layer.id
            ? {
                ...l,
                x: res.x,
                y: res.y,
                width: res.width,
                height: res.height,
                imageUrl: res.url,
                imageEl: res.el,
                imageFit: 'stretch',
                flipX: false,
                flipY: false,
              }
            : l,
        ),
      );
      setCropMode(null);
      toast.success('Image cropped cleanly! Press Ctrl+Z anytime to undo.');
    } catch {
      toast.error('Could not crop image.');
    }
  };

  // 2) Replicate / Extract selected region as a brand-new editable layer WHILE KEEPING ORIGINAL INTACT!
  const handleExtractCopyKeepOriginal = async () => {
    if (!cropMode || !doc) return;
    const layer = doc.layers.find((l) => l.id === cropMode.layerId);
    if (!layer || layer.type !== 'image') return;
    try {
      const res = await cropOrExtractLayerRegion(layer, cropMode.rect);
      const cloneLayer: StudioLayer = {
        id: `extract_${Date.now().toString(36)}`,
        name: `${layer.name} (Extracted)`,
        type: 'image',
        x: Math.min(doc.width - res.width, res.x + 18),
        y: Math.min(doc.height - res.height, res.y + 18),
        width: res.width,
        height: res.height,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        blendMode: 'source-over',
        imageUrl: res.url,
        imageEl: res.el,
        imageFit: 'stretch',
        isFullCanvasBg: false,
        brightness: 100,
        contrast: 100,
        saturation: 100,
      };
      updateLayers((ls) => [...ls, cloneLayer]);
      setSelectedId(cloneLayer.id);
      setCropMode(null);
      toast.success('Region extracted as an independent editable layer (original kept intact)!');
    } catch {
      toast.error('Could not extract selected region.');
    }
  };

  // 3) Convert selected image region into seamless BG patch + live editable text (keeps original image intact!)
  const handleConvertCropToEditableText = async () => {
    if (!cropMode || !doc) return;
    const layer = doc.layers.find((l) => l.id === cropMode.layerId);
    if (!layer || layer.type !== 'image') return;
    try {
      const { patchLayer, textLayer } = await convertRegionToEditableText(
        layer,
        cropMode.rect,
        doc.loadedFonts[0] || 'Montserrat',
      );
      updateLayers((ls) => [...ls, patchLayer, textLayer]);
      setSelectedId(textLayer.id);
      setInlineEditId(textLayer.id);
      setCropMode(null);
      toast.success('Region converted into editable text (original image preserved underneath)!');
    } catch {
      toast.error('Could not convert selected region to editable text.');
    }
  };

  // Add scannable QR Code Sticker directly onto the flyer
  const handleAddQrSticker = async () => {
    if (!doc || !qrInput.trim()) {
      toast.error('Enter a WhatsApp link, URL, or event text first.');
      return;
    }
    try {
      const qrLayer = await createQrStickerLayer(qrInput, doc.width, doc.height, qrFgColor, '#ffffff');
      updateLayers((ls) => [...ls, qrLayer]);
      setSelectedId(qrLayer.id);
      toast.success('Scannable QR Code sticker added! Drag or resize it anywhere on the flyer.');
    } catch {
      toast.error('Could not generate QR code.');
    }
  };

  // 1-Click Smart Social Aspect Resize
  const handleSocialResize = (w: number, h: number, label: string) => {
    if (!doc) return;
    setHistory((hist) => [...hist.slice(-39), doc.layers]);
    setFuture([]);
    const resized = resizeDocumentAspect(doc, w, h);
    setDoc(resized);
    setTimeout(() => fitToScreen(resized), 40);
    toast.success(`Resized flyer to ${label} (${w}×${h}px)!`);
  };

  // Open any local PSD / ZIP / RAR / PNG / JPG file directly into the Studio
  const handleOpenLocalFlyerFile = async (file: File) => {
    setLoadError(null);
    setItemMeta(null);
    setUnlockedInSession(true);
    setLoadingStage(`Opening ${file.name}...`);
    try {
      const studioDoc = await loadFlyerIntoStudio(
        file,
        file.name.replace(/\.[^.]+$/, ''),
        file.name,
        (stage) => setLoadingStage(stage),
      );
      setDoc(studioDoc);
      setHistory([]);
      setFuture([]);
      const firstText = [...studioDoc.layers].reverse().find((l) => l.type === 'text');
      setSelectedId(firstText?.id || studioDoc.layers[studioDoc.layers.length - 1]?.id || null);
      setLoadingStage(null);
      setTimeout(() => fitToScreen(studioDoc), 60);
      toast.success(`Opened "${file.name}" (${studioDoc.layers.length} layers)!`);
    } catch (err) {
      setLoadingStage(null);
      toast.error(err instanceof Error ? err.message : 'Unable to open file');
    }
  };

  // Layer ordering & duplication (Forward, Backward, Bring to Front, Send to Back)
  const moveLayer = (layerId: string, direction: 'up' | 'down' | 'front' | 'back') => {
    updateLayers((ls) => {
      const idx = ls.findIndex((l) => l.id === layerId);
      if (idx === -1) return ls;
      const copy = [...ls];
      const [item] = copy.splice(idx, 1);

      if (direction === 'front') {
        copy.push(item);
        return copy;
      }
      if (direction === 'back') {
        // Smart Send to Back: keep above the very bottom full-canvas background on first click,
        // or send all the way to index 0 if already right above it.
        const bottomIsBg = copy.length > 0 && copy[0].isFullCanvasBg;
        const target = bottomIsBg && idx > 1 ? 1 : 0;
        copy.splice(target, 0, item);
        return copy;
      }

      const target = direction === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target > copy.length) return ls;
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const duplicateLayer = (layerId: string) => {
    const src = doc?.layers.find((l) => l.id === layerId);
    if (!src) return;
    const clone: StudioLayer = {
      ...src,
      id: `${src.type}_${Date.now().toString(36)}`,
      name: `${src.name} Copy`,
      x: src.x + 24,
      y: src.y + 24,
    };
    updateLayers((ls) => [...ls, clone]);
    setSelectedId(clone.id);
  };

  // Execute clean export (ONLY called once unlocked / free / local)
  const performCleanExport = async (format: 'png' | 'jpg' | 'pdf' | 'video' | 'source') => {
    if (!doc || exporting) return;

    if (format === 'video') {
      setExporting(true);
      setVideoExportPct(1);
      try {
        await exportFlyerMotionVideo(doc, (pct) => setVideoExportPct(pct));
        toast.success('Exported animated 5s Motion Promo Video (.webm)!');
      } catch (err) {
        console.error('Motion video export error:', err);
        toast.error(err instanceof Error ? err.message : 'Motion video export failed.');
      } finally {
        setExporting(false);
        setVideoExportPct(null);
      }
      return;
    }

    if (format === 'source') {
      if (doc.sourceBlob) {
        const url = URL.createObjectURL(doc.sourceBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.sourceFileName || `${doc.title}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        toast.success('Original source file downloaded!');
        return;
      }
      if (itemMeta && user.signedIn) {
        setExporting(true);
        try {
          const dl = await fetchLiveMediaBlob({
            userId: user.liveUserId || user.id || 'none',
            itemId: itemMeta.id,
          });
          const url = URL.createObjectURL(dl.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${itemMeta.name}.${(itemMeta.fileType || 'zip').replace(/^\./, '')}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
          toast.success('Original source pack downloaded!');
        } catch {
          toast.error('Could not download original source pack.');
        } finally {
          setExporting(false);
        }
        return;
      }
      toast.info('No original archive available.');
      return;
    }

    setExporting(true);
    try {
      await exportStudioDocument(doc, format);
      toast.success(`Exported watermark-free high-res ${format.toUpperCase()} flyer!`);
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  // Export button handler: if unpaid preview, open Pay-to-Export Modal!
  const handleExport = async (format: 'png' | 'jpg' | 'pdf' | 'video' | 'source') => {
    if (!doc || exporting) return;
    setExportOpen(false);

    if (!isUnlocked) {
      setPendingExportFormat(format);
      setExportPaywallOpen(true);
      return;
    }

    await performCleanExport(format);
  };

  // Free Watermarked Download (0 credits — burns centered KrownCF Logo + Name into exported PNG/JPG)
  const handleFreeWatermarkedExport = async (format: 'png' | 'jpg' = 'png') => {
    if (!doc || exporting) return;
    setExportOpen(false);
    setExportPaywallOpen(false);
    setExporting(true);
    try {
      await exportStudioDocument(doc, format, { watermarked: true });
      toast.success(
        language === 'fr'
          ? 'Flyer gratuit téléchargé avec le logo Krown Creative Factory au centre !'
          : 'Free flyer downloaded with centered Krown Creative Factory watermark!',
      );
    } catch (err) {
      console.error('Free watermarked export error:', err);
      toast.error('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  // Pay 1 credit on export to remove watermark & download immediately
  const handleUnlockAndExport = async (demoLocalUnlock = false) => {
    if (!doc || unlockingNow) return;

    if (demoLocalUnlock && id === 'demo') {
      setUnlockedInSession(true);
      setExportPaywallOpen(false);
      toast.success('Demo unlocked! Watermark removed — downloading clean flyer...');
      await performCleanExport(pendingExportFormat);
      return;
    }

    if (!user.signedIn) {
      setLoginOpen(true);
      return;
    }

    if (user.credits <= 0) {
      openCheckout({ reason: t('packs.reasonClean'), product: 'single' });
      return;
    }

    setUnlockingNow(true);
    try {
      const targetId = itemMeta?.id || (id === 'demo' ? 'demo-pty32' : id || 'custom');
      const targetName = itemMeta?.name || doc.title;

      if (id === 'demo') {
        // Local demo mode: don't burn real server credits unless it's a real catalog item
        setUnlockedInSession(true);
        setExportPaywallOpen(false);
        toast.success('Demo flyer unlocked! Exporting clean watermark-free file...');
        await performCleanExport(pendingExportFormat);
        return;
      }

      const res = await spendLiveCredit(user.liveUserId || user.id || '', targetId, targetName);
      if (!res.allowed) {
        if (res.reason === 'signin_required') {
          setLoginOpen(true);
        } else if (res.reason === 'insufficient_credits') {
          toast.info(res.message || 'You need 1 credit to export this flyer.');
          openCheckout({ reason: t('packs.reasonClean'), product: 'single' });
        } else {
          toast.error(res.message || 'Unable to unlock flyer.');
        }
        return;
      }

      recordDownload(String(targetId), targetName, false, res.credits);
      setUnlockedInSession(true);
      setExportPaywallOpen(false);
      toast.success(
        language === 'fr'
          ? 'Flyer débloqué (1 crédit utilisé) ! Export sans filigrane en cours...'
          : 'Flyer unlocked (1 credit used)! Exporting watermark-free file...',
      );
      await performCleanExport(pendingExportFormat);
    } catch (err) {
      console.error('Unlock error:', err);
      toast.error('Unable to complete unlock. Please try again.');
    } finally {
      setUnlockingNow(false);
    }
  };

  const handleCreateBlank = (w = 1080, h = 1080, title = 'Custom Krown Flyer') => {
    const blankDoc: StudioDocument = {
      title,
      width: w,
      height: h,
      backgroundColor: '#121212',
      layers: [],
      loadedFonts: [],
      sourceFormat: 'blank',
    };
    setDoc(blankDoc);
    setHistory([]);
    setFuture([]);
    setSelectedId(null);
    setTimeout(() => fitToScreen(blankDoc), 50);
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#0c0c0f] text-white flex flex-col select-none">
      {/* Hidden File Inputs */}
      <input
        ref={fileUploadRef}
        type="file"
        accept=".psd,.zip,.rar,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleOpenLocalFlyerFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={addPhotoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleAddPhotoFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={replacePhotoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleReplacePhotoFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={fontUploadRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadCustomFont(f);
          e.target.value = '';
        }}
      />

      {/* TOP STUDIO TOOLBAR */}
      <header className="h-14 shrink-0 bg-[#141419] border-b border-white/10 px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => (id && id !== 'demo' ? navigate(`/design/${id}`) : navigate('/categories'))}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs sm:text-sm text-white/80 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{language === 'fr' ? 'Retour' : 'Back'}</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-gradient-to-r from-krown-red to-krown-orange text-[10px] font-bold tracking-wider uppercase shrink-0">
              Studio
            </span>
            {doc ? (
              <input
                type="text"
                value={doc.title}
                onChange={(e) => setDoc((d) => (d ? { ...d, title: e.target.value } : d))}
                className="bg-transparent text-xs sm:text-sm font-semibold text-white truncate max-w-[140px] sm:max-w-[260px] focus:outline-none focus:bg-white/5 px-2 py-1 rounded"
              />
            ) : (
              <span className="text-xs sm:text-sm font-semibold text-white/80 truncate">
                KrownCF Flyer Editor
              </span>
            )}
          </div>
        </div>

        {/* Center Undo/Redo + Zoom */}
        {doc && (
          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Undo (Ctrl+Z)"
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 transition-colors"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              title="Redo (Ctrl+Y)"
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 transition-colors"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <div className="w-px h-5 bg-white/10 mx-1" />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.15, Number((z - 0.1).toFixed(2))))}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-white/70 w-11 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => fitToScreen()}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
              title="Fit to Screen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Right Actions: Upload File + Export */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileUploadRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-white/90 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Open PSD / ZIP</span>
          </button>

          {doc && (
            <div className="relative">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportOpen((o) => !o)}
                className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-gradient-to-r from-krown-red to-krown-orange text-xs sm:text-sm font-bold text-white shadow-glow hover:opacity-95 transition-opacity disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{language === 'fr' ? 'Exporter' : 'Export'}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isUnlocked
                      ? 'bg-emerald-400 text-black'
                      : 'bg-black/40 border border-yellow-300/60 text-yellow-300'
                  }`}
                >
                  {isUnlocked
                    ? language === 'fr'
                      ? 'Gratuit'
                      : 'Free'
                    : `${itemMeta?.credit_cost || 1} Coin`}
                </span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {exportOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
                  <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[#1b1b22] border border-white/15 shadow-2xl p-2 z-50 space-y-1">
                    {!isUnlocked && (
                      <button
                        type="button"
                        onClick={() => void handleFreeWatermarkedExport('png')}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-left transition-colors mb-1"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Download className="w-4 h-4 text-white/80 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">
                              {language === 'fr' ? 'Export Gratuit (Filigrane)' : 'Free Download (Watermarked)'}
                            </div>
                            <div className="text-[10px] text-white/55">Centered KrownCF logo</div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                          Free
                        </span>
                      </button>
                    )}
                    {isUnlocked ? (
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] text-emerald-300 font-semibold">
                        {language === 'fr'
                          ? 'Design Gratuit / Débloqué — Export HD sans filigrane à 0 pièce !'
                          : 'Free / Unlocked Design — Export clean HD at 0 Coins!'}
                      </div>
                    ) : (
                      <div className="px-3 py-1.5 rounded-lg bg-krown-orange/15 border border-krown-orange/30 text-[10px] text-krown-orange font-medium">
                        {language === 'fr'
                          ? `Export HD sans filigrane : ${itemMeta?.credit_cost || 1} pièce (PNG, JPG, PDF, Vidéo & PSD).`
                          : `Clean watermark-free export: ${itemMeta?.credit_cost || 1} Coin (PNG, JPG, PDF, Video & PSD).`}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleExport('png')}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg hover:bg-white/10 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileImage className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-white">Export PNG (High-Res)</div>
                          <div className="text-[10px] text-white/50">Watermark-free crisp graphic</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isUnlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-yellow-400/15 text-yellow-300'}`}>
                        {isUnlocked ? 'Free' : `${itemMeta?.credit_cost || 1} Coin`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport('jpg')}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg hover:bg-white/10 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileImage className="w-4 h-4 text-blue-400 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-white">Export JPG (Fast Share)</div>
                          <div className="text-[10px] text-white/50">WhatsApp & Instagram ready</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isUnlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-yellow-400/15 text-yellow-300'}`}>
                        {isUnlocked ? 'Free' : `${itemMeta?.credit_cost || 1} Coin`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport('pdf')}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg hover:bg-white/10 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-krown-orange shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-white">Export PDF (Print Ready)</div>
                          <div className="text-[10px] text-white/50">Full dimensions for printing</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isUnlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-yellow-400/15 text-yellow-300'}`}>
                        {isUnlocked ? 'Free' : `${itemMeta?.credit_cost || 1} Coin`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport('video')}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg hover:bg-white/10 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <Film className="w-4 h-4 text-purple-400 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-white">Export Motion Reel (.webm)</div>
                          <div className="text-[10px] text-white/50">Animated 5s WhatsApp/IG video</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isUnlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-yellow-400/15 text-yellow-300'}`}>
                        {isUnlocked ? 'Free' : `${itemMeta?.credit_cost || 1} Coin`}
                      </span>
                    </button>
                    {(doc.sourceBlob || itemMeta) && (
                      <button
                        type="button"
                        onClick={() => void handleExport('source')}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg hover:bg-white/10 text-left transition-colors border-t border-white/10 mt-1 pt-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <FileArchive className="w-4 h-4 text-yellow-400 shrink-0" />
                          <div>
                            <div className="text-xs font-semibold text-white">Download Original Pack</div>
                            <div className="text-[10px] text-white/50">PSD / CDR / AI / Fonts</div>
                          </div>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isUnlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-yellow-400/15 text-yellow-300'}`}>
                          {isUnlocked ? 'Free' : `${itemMeta?.credit_cost || 1} Coin`}
                        </span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* NON-BLOCKING BACKGROUND PSD LOADING BAR (User already sees & edits Studio UI!) */}
      {bgLoadingStage && (
        <div className="shrink-0 bg-indigo-500/15 border-b border-indigo-400/30 px-4 py-1.5 flex items-center justify-between gap-3 text-xs z-20">
          <div className="flex items-center gap-2 text-indigo-200 min-w-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-krown-orange shrink-0" />
            <span className="truncate font-medium">{bgLoadingStage}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-24 sm:w-36 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-krown-red to-krown-orange transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(8, bgLoadingProgress))}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-krown-orange tabular-nums">
              {Math.min(100, bgLoadingProgress)}%
            </span>
          </div>
        </div>
      )}

      {/* PRICING STATUS BANNER */}
      {doc && isFreeCatalogItem && (
        <div className="shrink-0 bg-emerald-500/15 border-b border-emerald-400/30 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-20">
          <div className="flex items-center gap-2 text-emerald-200 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate font-medium">
              {language === 'fr'
                ? 'Design Gratuit — Personnalisez et exportez en HD sans filigrane pour 0 pièce !'
                : 'Free Design — Customize freely and export clean HD watermark-free for 0 Coins!'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleExport('png')}
            className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-[11px] transition-colors shrink-0 flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            {language === 'fr' ? 'Exporter · Gratuit' : 'Export · Free'}
          </button>
        </div>
      )}
      {doc && !isUnlocked && (
        <div className="shrink-0 bg-gradient-to-r from-krown-red/20 via-krown-orange/15 to-krown-red/20 border-b border-krown-orange/30 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-20">
          <div className="flex items-center gap-2 text-white/90 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-krown-orange shrink-0" />
            <span className="truncate">
              {language === 'fr'
                ? `Édition Gratuite — Export filigrane gratuit ou export HD propre pour ${itemMeta?.credit_cost || 1} pièce.`
                : `Free Editing Mode — Download free with watermark or export clean HD for ${itemMeta?.credit_cost || 1} Coin.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPendingExportFormat('png');
              setExportPaywallOpen(true);
            }}
            className="px-3 py-1 rounded-full bg-krown-orange hover:bg-krown-red text-white font-bold text-[11px] transition-colors shrink-0 flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            {language === 'fr'
              ? `Exporter · ${itemMeta?.credit_cost || 1} Pièce`
              : `Export · ${itemMeta?.credit_cost || 1} Coin`}
          </button>
        </div>
      )}

      {/* MAIN STUDIO WORKSPACE */}
      {loadingStage ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-krown-red/15 border border-krown-red/30 flex items-center justify-center mb-5">
            <Loader2 className="w-8 h-8 text-krown-orange animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">{loadingStage}</h2>
          <p className="text-sm text-white/50 max-w-md mb-4">
            Extracting layered Photoshop artwork & custom typography directly in your browser...
          </p>
          {loadProgress > 0 && (
            <div className="w-64 h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-krown-red to-krown-orange transition-all duration-300"
                style={{ width: `${Math.min(100, loadProgress)}%` }}
              />
            </div>
          )}
        </div>
      ) : !doc ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          {loadError && (
            <div className="mb-6 max-w-md flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-left text-xs text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{loadError}</span>
            </div>
          )}
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-krown-red/30 to-krown-orange/20 border border-krown-red/40 flex items-center justify-center mb-5">
            <Sparkles className="w-8 h-8 text-krown-orange" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mb-2">KrownCF In-App Flyer Studio</h1>
          <p className="text-sm text-white/60 max-w-lg mb-8">
            Edit real layered Photoshop flyers (<code>.psd</code>, <code>.zip</code>, <code>.rar</code>) directly in your browser — customize text, fonts, colors, photos, and export crisp PNG, JPG, or Print-Ready PDF.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            {import.meta.env.DEV ? (
              <button
                type="button"
                onClick={() => void loadLocalDemoFlyer()}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold text-white shadow-glow hover:scale-[1.02] transition-transform flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Test With Real Flyer (PTY32.psd)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loadItemFromBackend('f61742e0c0724bc9d087bfb804b67b10')}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold text-white shadow-glow hover:scale-[1.02] transition-transform flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Try Featured Studio Flyer
              </button>
            )}
            <button
              type="button"
              onClick={() => fileUploadRef.current?.click()}
              className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 font-semibold text-white flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              Open Your PSD / ZIP / RAR
            </button>
            <button
              type="button"
              onClick={() => handleCreateBlank(1080, 1080)}
              className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-white/80"
            >
              Start Blank Canvas
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* LEFT TOOL RAIL + PANEL */}
          <aside className="flex shrink-0 bg-[#141419] border-r border-white/10">
            {/* Vertical Icon Tabs */}
            <div className="w-14 sm:w-16 border-r border-white/10 flex flex-col items-center py-3 gap-2">
              {(
                [
                  { id: 'text', icon: Type, label: 'Text' },
                  { id: 'layers', icon: Layers, label: 'Layers' },
                  { id: 'photos', icon: ImagePlus, label: 'Photos' },
                  { id: 'shapes', icon: Shapes, label: 'Shapes' },
                  { id: 'magic', icon: Sparkles, label: 'Magic' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLeftTab(tab.id);
                    setMobileDrawer('tools');
                  }}
                  className={`w-11 sm:w-12 py-2 rounded-xl flex flex-col items-center gap-1 transition-colors ${
                    leftTab === tab.id
                      ? 'bg-krown-red/20 text-krown-orange border border-krown-red/40'
                      : 'text-white/50 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium">{tab.label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMobileDrawer((cur) => (cur === 'inspector' ? null : 'inspector'))}
                className={`lg:hidden mt-auto w-11 sm:w-12 py-2 rounded-xl flex flex-col items-center gap-1 transition-colors ${
                  mobileDrawer === 'inspector'
                    ? 'bg-krown-orange/25 text-krown-orange border border-krown-orange/50'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="text-[10px] font-medium">Style</span>
              </button>
            </div>

            {/* Active Tool Drawer (desktop inline + mobile overlay) */}
            <div
              className={`${
                mobileDrawer === 'tools'
                  ? 'fixed inset-y-14 left-14 right-0 sm:static sm:inset-auto z-40 flex bg-[#141419]/95 backdrop-blur-md sm:bg-transparent'
                  : 'hidden sm:flex'
              } flex-col sm:w-64 lg:w-72 overflow-y-auto p-4 space-y-4`}
            >
              <div className="flex sm:hidden items-center justify-between border-b border-white/10 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-krown-orange">
                  {leftTab}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawer(null)}
                  className="p-1.5 rounded-lg bg-white/10 text-white"
                  aria-label="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {leftTab === 'text' && (
                <>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white/50 mb-2.5">
                      Add New Text
                    </h3>
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => addTextLayer('heading')}
                        className="w-full px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left font-bold text-base text-white transition-colors"
                      >
                        + Add Heading
                      </button>
                      <button
                        type="button"
                        onClick={() => addTextLayer('subheading')}
                        className="w-full px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left font-semibold text-sm text-white/90 transition-colors"
                      >
                        + Add Subheading / Date
                      </button>
                      <button
                        type="button"
                        onClick={() => addTextLayer('body')}
                        className="w-full px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left text-xs text-white/75 transition-colors"
                      >
                        + Add Venue / Contact Info
                      </button>
                    </div>
                  </div>

                  {/* PosterMyWall-style Quick Edit ALL Flyer Texts */}
                  <div className="pt-3 border-t border-white/10">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-krown-orange mb-2.5">
                      Quick Edit Flyer Text ({textLayers.length})
                    </h3>
                    {textLayers.length === 0 ? (
                      <p className="text-xs text-white/40">
                        No text layers in this file yet. Click &ldquo;Add Heading&rdquo; above to add text!
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {textLayers.map((tl) => (
                          <div
                            key={tl.id}
                            onClick={() => setSelectedId(tl.id)}
                            className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                              selectedId === tl.id
                                ? 'border-krown-orange bg-krown-orange/10'
                                : 'border-white/10 bg-white/5 hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-semibold text-white/50 truncate">
                                {tl.fontFamily}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateLayers((ls) =>
                                    ls.map((l) => (l.id === tl.id ? { ...l, visible: !l.visible } : l)),
                                  );
                                }}
                                className="text-white/40 hover:text-white"
                              >
                                {tl.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                            <textarea
                              value={tl.text || ''}
                              rows={Math.min(3, (tl.text || '').split('\n').length)}
                              onFocus={() => setSelectedId(tl.id)}
                              onChange={(e) => {
                                applyTextEdit(tl.id, { text: e.target.value });
                              }}
                              className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-krown-orange resize-none"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {leftTab === 'layers' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">
                      All Layers ({doc.layers.length})
                    </h3>
                    <span className="text-[10px] text-white/35">Top = Front</span>
                  </div>

                  {selectedLayer && (
                    <div className="grid grid-cols-4 gap-1 p-1.5 rounded-xl bg-white/5 border border-white/10">
                      <button
                        type="button"
                        onClick={() => moveLayer(selectedLayer.id, 'front')}
                        className="py-1.5 rounded-lg hover:bg-white/10 text-[10px] text-white/80 flex flex-col items-center gap-0.5"
                        title="Bring to Front (Ctrl+])"
                      >
                        <ArrowUpToLine className="w-3.5 h-3.5 text-krown-orange" />
                        Front
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayer(selectedLayer.id, 'up')}
                        className="py-1.5 rounded-lg hover:bg-white/10 text-[10px] text-white/80 flex flex-col items-center gap-0.5"
                        title="Bring Forward (])"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        Up
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayer(selectedLayer.id, 'down')}
                        className="py-1.5 rounded-lg hover:bg-white/10 text-[10px] text-white/80 flex flex-col items-center gap-0.5"
                        title="Send Backward ([)"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        Down
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayer(selectedLayer.id, 'back')}
                        className="py-1.5 rounded-lg hover:bg-white/10 text-[10px] text-white/80 flex flex-col items-center gap-0.5"
                        title="Send to Back (Ctrl+[)"
                      >
                        <ArrowDownToLine className="w-3.5 h-3.5 text-blue-400" />
                        Back
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {[...doc.layers].reverse().map((layer) => (
                      <div
                        key={layer.id}
                        onClick={() => setSelectedId(layer.id)}
                        className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                          selectedId === layer.id
                            ? 'border-krown-orange bg-krown-orange/15'
                            : 'border-white/5 bg-white/5 hover:border-white/20'
                        }`}
                      >
                        <div className="w-7 h-7 rounded bg-black/50 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                          {layer.type === 'text' ? (
                            <Type className="w-3.5 h-3.5 text-krown-orange" />
                          ) : layer.type === 'shape' ? (
                            <Shapes className="w-3.5 h-3.5 text-blue-400" />
                          ) : layer.imageUrl ? (
                            <img src={layer.imageUrl} alt="" className="w-full h-full object-contain" />
                          ) : (
                            <ImagePlus className="w-3.5 h-3.5 text-white/50" />
                          )}
                        </div>
                        <span className="flex-1 min-w-0 text-xs text-white/90 truncate">
                          {layer.name}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayer(layer.id, 'up');
                          }}
                          className="p-1 text-white/40 hover:text-white"
                          title="Bring Forward"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayer(layer.id, 'down');
                          }}
                          className="p-1 text-white/40 hover:text-white"
                          title="Send Backward"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayers((ls) =>
                              ls.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)),
                            );
                          }}
                          className="p-1 text-white/40 hover:text-white"
                          title={layer.visible ? 'Hide' : 'Show'}
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayers((ls) =>
                              ls.map((l) => (l.id === layer.id ? { ...l, locked: !l.locked } : l)),
                            );
                          }}
                          className="p-1 text-white/40 hover:text-white"
                          title={layer.locked ? 'Unlock' : 'Lock'}
                        >
                          {layer.locked ? <Lock className="w-3.5 h-3.5 text-yellow-400" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {leftTab === 'photos' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">
                      Add & Replace Photos
                    </h3>
                    <button
                      type="button"
                      onClick={requestAddPhoto}
                      className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange text-white text-xs font-bold flex items-center justify-center gap-2 shadow-glow hover:opacity-95"
                    >
                      <ImagePlus className="w-4 h-4" />
                      Upload New Photo / Logo
                    </button>
                    <div className="flex items-center justify-between text-[11px] px-1">
                      <span className="text-white/55">
                        {hasPaidStudioPlan ? (
                          <span className="text-emerald-300 font-semibold flex items-center gap-1">
                            <Crown className="w-3 h-3" /> Unlimited Photo Uploads (Monthly Plan)
                          </span>
                        ) : (
                          <>
                            Free Photo Uploads:{' '}
                            <strong
                              className={
                                uploadCounts.photos >= FREE_STUDIO_PHOTO_UPLOADS
                                  ? 'text-krown-orange'
                                  : 'text-white'
                              }
                            >
                              {Math.min(uploadCounts.photos, FREE_STUDIO_PHOTO_UPLOADS)}/{FREE_STUDIO_PHOTO_UPLOADS}
                            </strong>
                          </>
                        )}
                      </span>
                      {!hasPaidStudioPlan && (
                        <button
                          type="button"
                          onClick={() => setUploadLimitModal('photo')}
                          className="text-krown-orange hover:underline font-semibold"
                        >
                          Unlimited →
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCoverPatch}
                      className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
                    >
                      <Eraser className="w-3.5 h-3.5 text-krown-orange" />
                      Add Cover / Erase Patch
                    </button>
                  </div>

                  {/* Visual Gallery of All Photos & Graphics Inside the Flyer */}
                  <div className="pt-3 border-t border-white/10">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-krown-orange mb-2.5">
                      Flyer Images & Subjects ({imageLayers.length})
                    </h3>
                    <p className="text-[11px] text-white/45 mb-3">
                      Click any image on the flyer or below to replace, remove, or convert outlined text to live text.
                    </p>
                    <div className="space-y-2">
                      {imageLayers.map((imgLayer) => (
                        <div
                          key={imgLayer.id}
                          onClick={() => setSelectedId(imgLayer.id)}
                          className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                            selectedId === imgLayer.id
                              ? 'border-krown-orange bg-krown-orange/10'
                              : 'border-white/10 bg-white/5 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-12 h-12 rounded-lg bg-[#0d0d12] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                              {imgLayer.imageUrl ? (
                                <img
                                  src={imgLayer.imageUrl}
                                  alt={imgLayer.name}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <ImagePlus className="w-4 h-4 text-white/40" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-white truncate">
                                {imgLayer.isFullCanvasBg ? 'Background / Effect' : imgLayer.name}
                              </p>
                              <p className="text-[10px] text-white/45">
                                {Math.round(imgLayer.width)}×{Math.round(imgLayer.height)}px
                                {!imgLayer.visible ? ' • Hidden' : ''}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    triggerReplacePhoto(imgLayer.id);
                                  }}
                                  className="px-2 py-0.5 rounded bg-krown-orange/20 hover:bg-krown-orange/35 text-krown-orange text-[10px] font-bold flex items-center gap-1"
                                >
                                  <RefreshCw className="w-2.5 h-2.5" /> Replace
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateLayers((ls) =>
                                      ls.map((l) =>
                                        l.id === imgLayer.id ? { ...l, visible: !l.visible } : l,
                                      ),
                                    );
                                  }}
                                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white/80 text-[10px] font-medium"
                                >
                                  {imgLayer.visible ? 'Hide' : 'Show'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateLayers((ls) => ls.filter((l) => l.id !== imgLayer.id));
                                    if (selectedId === imgLayer.id) setSelectedId(null);
                                  }}
                                  className="p-1 rounded bg-red-500/15 hover:bg-red-500/30 text-red-400"
                                  title="Remove Image"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {leftTab === 'shapes' && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">
                    Add Shapes & Badges
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => addShapeLayer('rect')}
                      className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-2 text-xs"
                    >
                      <div className="w-9 h-6 rounded bg-krown-red" />
                      Rectangle
                    </button>
                    <button
                      type="button"
                      onClick={() => addShapeLayer('pill')}
                      className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-2 text-xs"
                    >
                      <div className="w-10 h-5 rounded-full bg-krown-orange" />
                      CTA Badge
                    </button>
                    <button
                      type="button"
                      onClick={() => addShapeLayer('circle')}
                      className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-2 text-xs"
                    >
                      <div className="w-7 h-7 rounded-full bg-yellow-400" />
                      Circle
                    </button>
                    <button
                      type="button"
                      onClick={() => addShapeLayer('line')}
                      className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-2 text-xs"
                    >
                      <div className="w-10 h-1 rounded-full bg-white my-3" />
                      Divider
                    </button>
                  </div>
                </div>
              )}

              {leftTab === 'magic' && (
                <div className="space-y-5">
                  {/* 1. Motion Flyer Reel (Animate Real PSD Layers into Social Video!) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-purple-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-purple-300">
                        Motion Flyer Reel
                      </h3>
                    </div>
                    <p className="text-[11px] text-white/50 leading-relaxed">
                      Turn this static flyer into a 5-second animated WhatsApp Status / Instagram Reel video using your real layers!
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(null);
                          setCropMode(null);
                          setIsPlayingMotion((p) => !p);
                        }}
                        className="py-2.5 px-3 rounded-xl bg-purple-500/25 hover:bg-purple-500/35 border border-purple-400/40 text-purple-200 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        {isPlayingMotion ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {isPlayingMotion ? 'Stop' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => void handleExport('video')}
                        className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-krown-orange text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Film className="w-3.5 h-3.5" />
                        {videoExportPct !== null ? `${videoExportPct}%` : 'Export Video'}
                      </button>
                    </div>
                  </div>

                  {/* 2. 1-Click Smart Social Resize */}
                  <div className="pt-4 border-t border-white/10 space-y-2.5">
                    <div className="flex items-center gap-1.5">
                      <Maximize className="w-3.5 h-3.5 text-krown-orange" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">
                        1-Click Social Resize
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'IG Square', sub: '1080×1080', w: 1080, h: 1080 },
                        { label: 'Status / Reel', sub: '1080×1920', w: 1080, h: 1920 },
                        { label: 'IG Portrait', sub: '1080×1350', w: 1080, h: 1350 },
                        { label: 'Banner 16:9', sub: '1920×1080', w: 1920, h: 1080 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleSocialResize(preset.w, preset.h, preset.label)}
                          className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors"
                        >
                          <div className="text-xs font-semibold text-white">{preset.label}</div>
                          <div className="text-[10px] text-white/45">{preset.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. 1-Click Color Mood Remix */}
                  <div className="pt-4 border-t border-white/10 space-y-2.5">
                    <div className="flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-yellow-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">
                        Color Mood Remix
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {COLOR_MOOD_PRESETS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDoc((d) => (d ? { ...d, colorMood: m.id as ColorMood } : d))}
                          className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                            (doc.colorMood || 'none') === m.id
                              ? 'border-krown-orange bg-krown-orange/15'
                              : 'border-white/10 bg-white/5 hover:bg-white/10'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full shrink-0 border border-white/30"
                            style={{ background: m.swatch }}
                          />
                          <span className="text-[11px] font-semibold text-white truncate">{m.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4. Instant Scannable QR Code Sticker */}
                  <div className="pt-4 border-t border-white/10 space-y-2.5">
                    <div className="flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-emerald-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">
                        WhatsApp / Ticket QR Code
                      </h3>
                    </div>
                    <input
                      type="text"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="https://wa.me/234... or ticket link"
                      className="w-full rounded-lg bg-black/40 border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-krown-orange"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={qrFgColor}
                        onChange={(e) => setQrFgColor(e.target.value)}
                        className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20 shrink-0"
                        title="QR Code Color"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddQrSticker()}
                        className="flex-1 py-2 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Add QR Sticker
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* CENTER INTERACTIVE CANVAS VIEWPORT */}
          <main
            ref={workspaceRef}
            className="flex-1 relative overflow-auto bg-[#0a0a0d] flex items-center justify-center p-6 sm:p-10"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)',
              backgroundSize: '20px 20px',
            }}
          >
            <div
              className="relative shadow-[0_25px_70px_rgba(0,0,0,0.85)] ring-1 ring-white/15 shrink-0"
              style={{
                width: Math.round(doc.width * zoom),
                height: Math.round(doc.height * zoom),
              }}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onDoubleClick={handleCanvasDoubleClick}
                onContextMenu={(e) => e.preventDefault()}
                className="w-full h-full block cursor-crosshair touch-none"
              />

              {/* Live AI Subject Segmentation Progress Pill */}
              {aiBgStage && (
                <div className="absolute inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
                  <div className="px-4 py-3 rounded-2xl bg-[#16161d]/95 border border-krown-orange/50 shadow-2xl flex items-center gap-3 text-xs font-semibold text-white">
                    <Loader2 className="w-4 h-4 animate-spin text-krown-orange shrink-0" />
                    <span>{aiBgStage}</span>
                  </div>
                </div>
              )}

              {/* Interactive Selection Box + Floating Action Pill + 8-Point Resize Handles */}
              {selectedLayer && selectedLayer.visible && !cropMode && !isPlayingMotion && (
                <>
                  {/* Floating PosterMyWall-style quick toolbar anchored cleanly at bottom-center of canvas (never covers rotate handle!) */}
                  <div
                    className="absolute z-30 left-1/2 -translate-x-1/2 -bottom-11 flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#16161d]/95 border border-white/20 shadow-2xl backdrop-blur-md whitespace-nowrap"
                  >
                    {selectedLayer.type === 'text' ? (
                      <button
                        type="button"
                        onClick={() => setInlineEditId(selectedLayer.id)}
                        className="px-2 py-0.5 rounded-full bg-krown-orange/25 hover:bg-krown-orange/40 text-krown-orange text-[11px] font-bold flex items-center gap-1"
                      >
                        <Type className="w-3 h-3" /> Edit Text
                      </button>
                    ) : selectedLayer.type === 'image' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => triggerReplacePhoto(selectedLayer.id)}
                          className="px-2 py-0.5 rounded-full bg-krown-orange/25 hover:bg-krown-orange/40 text-krown-orange text-[11px] font-bold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => openCropMode(selectedLayer.id)}
                          className="px-2 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                          title="Crop image, extract copy (keep original), or convert region to editable text"
                        >
                          <Crop className="w-3 h-3" /> Crop / Extract
                        </button>
                        <button
                          type="button"
                          onClick={enterEraserMode}
                          className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium flex items-center gap-1"
                          title="Paint to erase or restore parts of this image"
                        >
                          <Eraser className="w-3 h-3 text-krown-orange" /> Erase
                        </button>
                        <button
                          type="button"
                          disabled={cuttingOutBg}
                          onClick={() => void handleCutoutSelectedBg(false)}
                          className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium flex items-center gap-1 disabled:opacity-50"
                          title="AI Remove Background & Magic Crop Subject"
                        >
                          <Scissors className="w-3 h-3" /> {cuttingOutBg ? '...' : 'AI Cutout'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConvertImageToEditableText(selectedLayer)}
                          className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium flex items-center gap-1"
                          title="Replace outlined graphic with live editable text"
                        >
                          <Wand2 className="w-3 h-3" /> Edit as Text
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => moveLayer(selectedLayer.id, 'up')}
                      className="p-1 rounded-full hover:bg-white/15 text-white/85"
                      title="Bring Forward (])"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(selectedLayer.id, 'down')}
                      className="p-1 rounded-full hover:bg-white/15 text-white/85"
                      title="Send Backward ([)"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="p-1 rounded-full hover:bg-white/15 text-white/80"
                      title="Duplicate"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateLayers((ls) => ls.filter((l) => l.id !== selectedLayer.id));
                        setSelectedId(null);
                        toast.success('Layer removed (Ctrl+Z to undo)');
                      }}
                      className="p-1 rounded-full bg-red-500/20 hover:bg-red-500/40 text-red-400"
                      title="Remove / Delete"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <div
                    className="pointer-events-none absolute border-2 border-krown-orange shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
                    style={{
                      left: selectedLayer.x * zoom,
                      top: selectedLayer.y * zoom,
                      width: selectedLayer.width * zoom,
                      height: selectedLayer.height * zoom,
                      transform: selectedLayer.rotation ? `rotate(${selectedLayer.rotation}deg)` : undefined,
                    }}
                  >
                    {!selectedLayer.locked && !eraserMode && (
                      <>
                        {/* Direct On-Canvas Rotate Handle (PosterMyWall style!) */}
                        <button
                          type="button"
                          onPointerDown={startRotate}
                          title="Drag to rotate"
                          className="pointer-events-auto absolute -top-9 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white text-black border border-black/30 shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <div className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-krown-orange" />

                        {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                          <div
                            key={corner}
                            onPointerDown={(e) => startResize(corner, e)}
                            className={`pointer-events-auto absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-krown-red shadow ${
                              corner === 'nw' || corner === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                            } ${
                              corner === 'nw'
                                ? '-top-1.5 -left-1.5'
                                : corner === 'ne'
                                  ? '-top-1.5 -right-1.5'
                                  : corner === 'sw'
                                    ? '-bottom-1.5 -left-1.5'
                                    : '-bottom-1.5 -right-1.5'
                            }`}
                          />
                        ))}
                        {/* Edge Handles (only shown when rendered box is large enough so small text stays crisp) */}
                        {selectedLayer.width * zoom > 64 && (
                          <>
                            <div
                              onPointerDown={(e) => startResize('n', e)}
                              className="pointer-events-auto absolute -top-1 left-1/2 -translate-x-1/2 w-4 h-1.5 rounded-full bg-white border border-krown-red cursor-ns-resize shadow"
                            />
                            <div
                              onPointerDown={(e) => startResize('s', e)}
                              className="pointer-events-auto absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-1.5 rounded-full bg-white border border-krown-red cursor-ns-resize shadow"
                            />
                          </>
                        )}
                        {selectedLayer.height * zoom > 56 && (
                          <>
                            <div
                              onPointerDown={(e) => startResize('w', e)}
                              className="pointer-events-auto absolute top-1/2 -left-1 -translate-y-1/2 w-1.5 h-4 rounded-full bg-white border border-krown-red cursor-ew-resize shadow"
                            />
                            <div
                              onPointerDown={(e) => startResize('e', e)}
                              className="pointer-events-auto absolute top-1/2 -right-1 -translate-y-1/2 w-1.5 h-4 rounded-full bg-white border border-krown-red cursor-ew-resize shadow"
                            />
                          </>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}

              {/* INTERACTIVE LIVE 60FPS BRUSH ERASER & RESTORE OVERLAY */}
              {eraserMode && selectedLayer && selectedLayer.type === 'image' && (
                <div
                  onPointerDown={handleEraserPointerDown}
                  onPointerMove={handleEraserPointerMove}
                  onPointerUp={() => void handleEraserPointerUp()}
                  onPointerLeave={() => {
                    setEraserCursor(null);
                    void handleEraserPointerUp();
                  }}
                  className="absolute inset-0 z-40 cursor-none touch-none"
                >
                  {/* Live Glowing Brush Size Circle Cursor */}
                  {eraserCursor && (
                    <div
                      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-[0_0_0_1px_rgba(0,0,0,0.8)] ${
                        eraserTool === 'erase'
                          ? 'border-krown-orange bg-krown-orange/15'
                          : 'border-emerald-400 bg-emerald-400/15'
                      }`}
                      style={{
                        left: eraserCursor.x,
                        top: eraserCursor.y,
                        width: Math.max(10, eraserSize * 2 * zoom),
                        height: Math.max(10, eraserSize * 2 * zoom),
                      }}
                    />
                  )}

                  {/* Floating Erase / Restore / Size / Softness / Undo / Done Pill */}
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute left-1/2 -translate-x-1/2 top-3 flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-2xl bg-[#14141b]/95 border border-krown-orange/60 shadow-2xl backdrop-blur-md text-xs max-w-[96%] cursor-default"
                  >
                    <div className="flex items-center gap-1 bg-white/5 rounded-full p-0.5 border border-white/10">
                      <button
                        type="button"
                        onClick={() => setEraserTool('erase')}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors ${
                          eraserTool === 'erase'
                            ? 'bg-krown-orange text-white'
                            : 'text-white/70 hover:text-white'
                        }`}
                      >
                        <Eraser className="w-3 h-3" /> Erase
                      </button>
                      <button
                        type="button"
                        onClick={() => setEraserTool('restore')}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors ${
                          eraserTool === 'restore'
                            ? 'bg-emerald-500 text-black'
                            : 'text-white/70 hover:text-white'
                        }`}
                      >
                        <RefreshCw className="w-3 h-3" /> Restore
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-white/55">Size</span>
                      <input
                        type="range"
                        min={6}
                        max={120}
                        value={eraserSize}
                        onChange={(e) => setEraserSize(Number(e.target.value))}
                        className="w-20 accent-krown-orange"
                      />
                      <span className="text-[10px] font-mono text-white/70 w-7">{eraserSize}</span>
                    </div>

                    <div className="hidden sm:flex items-center gap-1.5">
                      <span className="text-[10px] text-white/55">Soft</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={eraserSoftness}
                        onChange={(e) => setEraserSoftness(Number(e.target.value))}
                        className="w-16 accent-krown-orange"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleUndo();
                        setTimeout(() => {
                          if (selectedLayer) {
                            eraserWorkCanvasRef.current = renderImageLayerToTempCanvas(selectedLayer);
                          }
                        }, 30);
                      }}
                      disabled={history.length === 0}
                      className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white disabled:opacity-30"
                      title="Undo Last Stroke"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEraserMode(false);
                        setEraserCursor(null);
                      }}
                      className="px-3 py-0.5 rounded-full bg-krown-orange hover:bg-krown-red text-white font-bold text-[11px]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              {/* INTERACTIVE CROP / REPLICATE / REGION-TO-TEXT OVERLAY */}
              {cropMode && (() => {
                const target = doc.layers.find((l) => l.id === cropMode.layerId);
                if (!target) return null;
                const rx = (target.x + cropMode.rect.left * target.width) * zoom;
                const ry = (target.y + cropMode.rect.top * target.height) * zoom;
                const rw = (cropMode.rect.right - cropMode.rect.left) * target.width * zoom;
                const rh = (cropMode.rect.bottom - cropMode.rect.top) * target.height * zoom;
                return (
                  <div className="absolute inset-0 z-40">
                    {/* Dimmed backdrop */}
                    <div className="absolute inset-0 bg-black/55 pointer-events-none" />
                    {/* Draggable crop rectangle */}
                    <div
                      onPointerDown={(e) => startCropDrag('move', e)}
                      className="absolute border-2 border-emerald-400 bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] cursor-move"
                      style={{ left: rx, top: ry, width: Math.max(16, rw), height: Math.max(16, rh) }}
                    >
                      {/* Rule-of-thirds grid */}
                      <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                        <div className="border-r border-b border-white/60" />
                        <div className="border-r border-b border-white/60" />
                        <div className="border-b border-white/60" />
                        <div className="border-r border-b border-white/60" />
                        <div className="border-r border-b border-white/60" />
                        <div className="border-b border-white/60" />
                        <div className="border-r border-white/60" />
                        <div className="border-r border-white/60" />
                        <div />
                      </div>
                      {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                        <div
                          key={h}
                          onPointerDown={(e) => startCropDrag(h, e)}
                          className={`absolute w-4 h-4 rounded-sm bg-emerald-400 border-2 border-black shadow ${
                            h === 'nw' || h === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                          } ${
                            h === 'nw'
                              ? '-top-2 -left-2'
                              : h === 'ne'
                                ? '-top-2 -right-2'
                                : h === 'sw'
                                  ? '-bottom-2 -left-2'
                                  : '-bottom-2 -right-2'
                          }`}
                        />
                      ))}
                    </div>

                    {/* Floating Crop & Extract Action Bar */}
                    <div
                      className="absolute left-1/2 -translate-x-1/2 bottom-3 flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[#14141b]/95 border border-emerald-400/40 shadow-2xl backdrop-blur-md max-w-[96%]"
                    >
                      <div className="flex items-center gap-1 pr-2 border-r border-white/15">
                        {[
                          { label: 'Free', r: null },
                          { label: '1:1', r: 1 },
                          { label: '4:5', r: 0.8 },
                          { label: '16:9', r: 16 / 9 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => applyCropPreset(p.r)}
                            className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white/85"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleApplyCrop()}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-black text-[11px] font-bold flex items-center gap-1"
                      >
                        <Crop className="w-3 h-3" /> Apply Crop
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExtractCopyKeepOriginal()}
                        className="px-2.5 py-1 rounded-lg bg-krown-orange hover:bg-krown-red text-white text-[11px] font-bold flex items-center gap-1"
                        title="Duplicate just this region as its own editable layer while keeping the original image"
                      >
                        <CopyPlus className="w-3 h-3" /> Extract Copy (Keep Original)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConvertCropToEditableText()}
                        className="px-2.5 py-1 rounded-lg bg-blue-500/25 hover:bg-blue-500/40 border border-blue-400/40 text-blue-200 text-[11px] font-bold flex items-center gap-1"
                        title="Cover this region cleanly and place color-matched editable text on top"
                      >
                        <Wand2 className="w-3 h-3" /> Region → Text
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropMode(null)}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Double-Click Inline Floating Text Editor */}
              {inlineEditId && selectedLayer && selectedLayer.id === inlineEditId && selectedLayer.type === 'text' && (
                <div
                  className="absolute z-30"
                  style={{
                    left: Math.max(8, Math.min(selectedLayer.x * zoom, doc.width * zoom - 240)),
                    top: Math.max(8, selectedLayer.y * zoom),
                    minWidth: Math.max(220, selectedLayer.width * zoom),
                  }}
                >
                  <textarea
                    autoFocus
                    value={selectedLayer.text || ''}
                    onChange={(e) => updateSelectedLayer({ text: e.target.value, textModified: true })}
                    onBlur={() => setInlineEditId(null)}
                    rows={Math.max(2, (selectedLayer.text || '').split('\n').length)}
                    className="w-full rounded-lg bg-black/90 border-2 border-krown-orange px-3 py-2 text-sm text-white shadow-2xl focus:outline-none"
                  />
                </div>
              )}
            </div>
          </main>

          {/* RIGHT PROPERTIES INSPECTOR (inline on lg+, slide-over drawer on mobile/tablet) */}
          <aside
            className={`${
              mobileDrawer === 'inspector'
                ? 'fixed inset-y-14 right-0 w-72 max-w-[85vw] z-40 flex shadow-2xl'
                : 'hidden lg:flex'
            } flex-col w-72 shrink-0 bg-[#141419] border-l border-white/10 overflow-y-auto p-4 space-y-5`}
          >
            <div className="flex lg:hidden items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-krown-orange">
                Layer Style & Properties
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                className="p-1.5 rounded-lg bg-white/10 text-white"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selectedLayer ? (
              <>
                {/* POSTERMYWALL-STYLE TOP 4-ICON ACTION BAR: Position | Duplicate | Copy Style | Delete */}
                <div className="border-b border-white/10 pb-3 space-y-2.5">
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() => setShowPositionPanel((v) => !v)}
                      className={`py-2 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium border transition-colors ${
                        showPositionPanel
                          ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                          : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                      Position
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 flex flex-col items-center gap-1 text-[10px] font-medium"
                    >
                      <Copy className="w-4 h-4" />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyOrPasteStyle}
                      className={`py-2 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium border transition-colors ${
                        copiedStyle
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <PaintRoller className="w-4 h-4" />
                      {copiedStyle ? 'Paste' : 'Copy Style'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEraserMode(false);
                        setCropMode(null);
                        updateLayers((ls) => ls.filter((l) => l.id !== selectedLayer.id));
                        setSelectedId(null);
                        toast.success('Layer deleted (Ctrl+Z to undo)');
                      }}
                      className="py-2 rounded-xl bg-red-500/10 hover:bg-red-500/25 border border-red-500/30 text-red-400 flex flex-col items-center gap-1 text-[10px] font-medium"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </div>

                  {/* Quick Layer Order Bar (always 1 click away + expands full Alignment when Position toggled) */}
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() => moveLayer(selectedLayer.id, 'front')}
                      className="py-1.5 px-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80 flex items-center justify-center gap-1"
                      title="Bring to Front (Ctrl+])"
                    >
                      <ArrowUpToLine className="w-3 h-3 text-krown-orange" /> Front
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(selectedLayer.id, 'up')}
                      className="py-1.5 px-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80 flex items-center justify-center gap-1"
                      title="Bring Forward (])"
                    >
                      <ArrowUp className="w-3 h-3" /> Up
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(selectedLayer.id, 'down')}
                      className="py-1.5 px-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80 flex items-center justify-center gap-1"
                      title="Send Backward ([)"
                    >
                      <ArrowDown className="w-3 h-3" /> Back
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(selectedLayer.id, 'back')}
                      className="py-1.5 px-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80 flex items-center justify-center gap-1"
                      title="Send to Back (Ctrl+[)"
                    >
                      <ArrowDownToLine className="w-3 h-3 text-blue-400" /> Bottom
                    </button>
                  </div>

                  {showPositionPanel && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ x: 0 })}
                        className="py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-white/80"
                      >
                        Align Left
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ x: Math.round((doc.width - selectedLayer.width) / 2) })}
                        className="py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-white/80"
                      >
                        Center H
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ x: Math.round(doc.width - selectedLayer.width) })}
                        className="py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-white/80"
                      >
                        Align Right
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ y: 0 })}
                        className="py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-white/80"
                      >
                        Align Top
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ y: Math.round((doc.height - selectedLayer.height) / 2) })}
                        className="py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-white/80"
                      >
                        Middle V
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ y: Math.round(doc.height - selectedLayer.height) })}
                        className="py-1 rounded bg-white/5 hover:bg-white/10 text-[10px] text-white/80"
                      >
                        Align Bottom
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-krown-orange font-bold">
                      {selectedLayer.type} Layer
                    </span>
                    <span className="text-[11px] text-white/70 truncate max-w-[160px]">{selectedLayer.name}</span>
                  </div>
                </div>

                {/* TEXT INSPECTOR */}
                {selectedLayer.type === 'text' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1.5">
                        Text Content
                      </label>
                      <textarea
                        value={selectedLayer.text || ''}
                        rows={3}
                        onChange={(e) => updateSelectedLayer({ text: e.target.value })}
                        className="w-full rounded-lg bg-white/5 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-krown-orange resize-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[11px] font-semibold text-white/60">
                          Font Family (Free Google Fonts)
                        </label>
                        <span className="text-[10px] text-white/50">
                          {hasPaidStudioPlan
                            ? '∞ Custom Fonts'
                            : `Custom: ${Math.min(uploadCounts.fonts, FREE_STUDIO_FONT_UPLOADS)}/${FREE_STUDIO_FONT_UPLOADS} Free`}
                        </span>
                      </div>
                      <select
                        value={selectedLayer.fontFamily || 'Montserrat'}
                        onChange={(e) => {
                          const nextFont = e.target.value;
                          updateSelectedLayer({ fontFamily: nextFont });
                          void ensureGoogleFontLoaded(nextFont).then(() => {
                            setDoc((prev) => (prev ? { ...prev } : prev));
                          });
                        }}
                        className="w-full h-9 px-2.5 rounded-lg bg-white/5 border border-white/15 text-xs text-white focus:outline-none focus:border-krown-orange"
                      >
                        {doc.loadedFonts.length > 0 && (
                          <optgroup label="★ Flyer & Uploaded Fonts" className="bg-[#1b1b22] text-krown-orange">
                            {doc.loadedFonts.map((f) => (
                              <option key={`flyer-${f}`} value={f} className="bg-[#1b1b22] text-white">
                                ★ {f}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Free Google Fonts (38)" className="bg-[#1b1b22] text-emerald-300">
                          {GOOGLE_FONTS.map((gf) => (
                            <option key={`gf-${gf.family}`} value={gf.family} className="bg-[#1b1b22] text-white">
                              {gf.family} · {gf.category}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Classic System Fonts" className="bg-[#1b1b22] text-white/70">
                          {availableFonts
                            .filter((f) => !doc.loadedFonts.includes(f) && !googleFontFamilies.includes(f))
                            .map((f) => (
                              <option key={`sys-${f}`} value={f} className="bg-[#1b1b22] text-white">
                                {f}
                              </option>
                            ))}
                        </optgroup>
                      </select>
                      <button
                        type="button"
                        onClick={requestCustomFontUpload}
                        className="mt-2 w-full py-1.5 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-semibold text-white/85 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-krown-orange" />
                        {hasPaidStudioPlan
                          ? 'Upload Custom Font (.ttf / .otf)'
                          : `Upload Custom Font (${Math.min(uploadCounts.fonts, FREE_STUDIO_FONT_UPLOADS)}/${FREE_STUDIO_FONT_UPLOADS} Free)`}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-white/60 mb-1">
                          Size ({selectedLayer.fontSize}px)
                        </label>
                        <input
                          type="range"
                          min={10}
                          max={320}
                          value={selectedLayer.fontSize || 48}
                          onChange={(e) => updateSelectedLayer({ fontSize: Number(e.target.value) })}
                          className="w-full accent-krown-orange"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-white/60 mb-1">
                          Line Height
                        </label>
                        <input
                          type="range"
                          min={0.8}
                          max={2.2}
                          step={0.05}
                          value={selectedLayer.lineHeight || 1.15}
                          onChange={(e) => updateSelectedLayer({ lineHeight: Number(e.target.value) })}
                          className="w-full accent-krown-orange"
                        />
                      </div>
                    </div>

                    {/* Formatting buttons */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedLayer({
                            fontWeight: selectedLayer.fontWeight === 'bold' ? 'normal' : 'bold',
                          })
                        }
                        className={`flex-1 py-1.5 rounded-lg border flex justify-center ${
                          selectedLayer.fontWeight === 'bold'
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/70'
                        }`}
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedLayer({
                            fontStyle: selectedLayer.fontStyle === 'italic' ? 'normal' : 'italic',
                          })
                        }
                        className={`flex-1 py-1.5 rounded-lg border flex justify-center ${
                          selectedLayer.fontStyle === 'italic'
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/70'
                        }`}
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ uppercase: !selectedLayer.uppercase })}
                        className={`flex-1 py-1.5 rounded-lg border flex justify-center ${
                          selectedLayer.uppercase
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/70'
                        }`}
                      >
                        <CaseUpper className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ textAlign: 'left' })}
                        className={`flex-1 py-1.5 rounded-lg border flex justify-center ${
                          selectedLayer.textAlign === 'left'
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/70'
                        }`}
                      >
                        <AlignLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ textAlign: 'center' })}
                        className={`flex-1 py-1.5 rounded-lg border flex justify-center ${
                          selectedLayer.textAlign === 'center'
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/70'
                        }`}
                      >
                        <AlignCenter className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ textAlign: 'right' })}
                        className={`flex-1 py-1.5 rounded-lg border flex justify-center ${
                          selectedLayer.textAlign === 'right'
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/70'
                        }`}
                      >
                        <AlignRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Text Color + Gradient Fill */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-white/60">
                          Text Color
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedLayer({
                              gradientEnabled: !selectedLayer.gradientEnabled,
                              gradientColor2: selectedLayer.gradientColor2 || '#B81D13',
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                            selectedLayer.gradientEnabled
                              ? 'bg-krown-orange/25 border-krown-orange text-krown-orange'
                              : 'bg-white/5 border-white/15 text-white/60 hover:text-white'
                          }`}
                        >
                          {selectedLayer.gradientEnabled ? '★ Gradient ON' : '+ Gradient Fill'}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <input
                          type="color"
                          value={selectedLayer.color || '#ffffff'}
                          onChange={(e) => updateSelectedLayer({ color: e.target.value })}
                          className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20"
                          title="Primary Color"
                        />
                        {selectedLayer.gradientEnabled && (
                          <input
                            type="color"
                            value={selectedLayer.gradientColor2 || '#B81D13'}
                            onChange={(e) => updateSelectedLayer({ gradientColor2: e.target.value })}
                            className="w-8 h-8 rounded cursor-pointer bg-transparent border border-krown-orange"
                            title="Gradient Bottom Color"
                          />
                        )}
                        {QUICK_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateSelectedLayer({ color: c })}
                            className="w-6 h-6 rounded-full border border-white/25 hover:scale-110 transition-transform"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      {selectedLayer.gradientEnabled && (
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          {[
                            { name: 'Fire', c1: '#FF8C00', c2: '#B81D13' },
                            { name: 'Gold', c1: '#FFF099', c2: '#D97706' },
                            { name: 'Cyber', c1: '#38BDF8', c2: '#6366F1' },
                            { name: 'Neon', c1: '#F472B6', c2: '#9333EA' },
                          ].map((g) => (
                            <button
                              key={g.name}
                              type="button"
                              onClick={() =>
                                updateSelectedLayer({
                                  gradientEnabled: true,
                                  color: g.c1,
                                  gradientColor2: g.c2,
                                })
                              }
                              className="h-6 rounded-md text-[10px] font-bold text-white shadow border border-white/20"
                              style={{ background: `linear-gradient(180deg, ${g.c1}, ${g.c2})` }}
                            >
                              {g.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Outline & Shadow */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-white/60">
                            Outline ({selectedLayer.strokeWidth || 0}px)
                          </label>
                          <input
                            type="color"
                            value={selectedLayer.strokeColor || '#000000'}
                            onChange={(e) => updateSelectedLayer({ strokeColor: e.target.value })}
                            className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
                            title="Outline Color"
                          />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={16}
                          value={selectedLayer.strokeWidth || 0}
                          onChange={(e) => updateSelectedLayer({ strokeWidth: Number(e.target.value) })}
                          className="w-full accent-krown-orange"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-white/60 mb-1">
                          Shadow ({selectedLayer.shadowBlur || 0})
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={40}
                          value={selectedLayer.shadowBlur || 0}
                          onChange={(e) => updateSelectedLayer({ shadowBlur: Number(e.target.value) })}
                          className="w-full accent-krown-orange"
                        />
                      </div>
                    </div>

                    {/* Optional Text Background Pill/Box */}
                    <div className="flex items-center justify-between pt-1">
                      <label className="text-[11px] font-semibold text-white/60">
                        Text Badge Background
                      </label>
                      <div className="flex items-center gap-2">
                        {(selectedLayer.textBgOpacity ?? 0) > 0 && (
                          <input
                            type="color"
                            value={selectedLayer.textBgColor || '#E33127'}
                            onChange={(e) => updateSelectedLayer({ textBgColor: e.target.value })}
                            className="w-6 h-6 rounded bg-transparent border border-white/20 cursor-pointer"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedLayer({
                              textBgColor: selectedLayer.textBgColor || '#E33127',
                              textBgOpacity: (selectedLayer.textBgOpacity ?? 0) > 0 ? 0 : 0.9,
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            (selectedLayer.textBgOpacity ?? 0) > 0
                              ? 'bg-krown-orange/25 border-krown-orange text-krown-orange'
                              : 'bg-white/5 border-white/15 text-white/60'
                          }`}
                        >
                          {(selectedLayer.textBgOpacity ?? 0) > 0 ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* IMAGE INSPECTOR (PosterMyWall 3x2 Visual Tool Grid!) */}
                {selectedLayer.type === 'image' && (
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={cuttingOutBg}
                        onClick={() => void handleCutoutSelectedBg(false)}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-1.5 text-[10px] font-semibold text-white/85 disabled:opacity-50"
                        title="AI neural subject cutout + tight magic crop around the main person/object"
                      >
                        {cuttingOutBg ? (
                          <Loader2 className="w-4 h-4 animate-spin text-krown-orange" />
                        ) : (
                          <Scissors className="w-4 h-4 text-krown-orange" />
                        )}
                        <span className="leading-tight text-center">AI Remove BG</span>
                      </button>

                      <button
                        type="button"
                        disabled={upscaling}
                        onClick={() => void handleUpscaleSelected()}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-1.5 text-[10px] font-semibold text-white/85 disabled:opacity-50"
                      >
                        {upscaling ? (
                          <Loader2 className="w-4 h-4 animate-spin text-yellow-400" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-yellow-400" />
                        )}
                        <span className="leading-tight text-center">Upscale HD</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (eraserMode) setEraserMode(false);
                          else enterEraserMode();
                        }}
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 text-[10px] font-semibold transition-colors ${
                          eraserMode
                            ? 'bg-krown-orange/25 border-krown-orange text-krown-orange'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/85'
                        }`}
                      >
                        <Eraser className="w-4 h-4" />
                        <span>Eraser</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEraserMode(false);
                          openCropMode(selectedLayer.id);
                        }}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center gap-1.5 text-[10px] font-semibold text-emerald-300"
                      >
                        <Crop className="w-4 h-4" />
                        <span>Crop</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowMaskPicker((v) => !v)}
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 text-[10px] font-semibold transition-colors ${
                          showMaskPicker || (selectedLayer.maskShape && selectedLayer.maskShape !== 'none')
                            ? 'bg-blue-500/20 border-blue-400 text-blue-300'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/85'
                        }`}
                      >
                        <Frame className="w-4 h-4" />
                        <span>Mask</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => triggerReplacePhoto(selectedLayer.id)}
                        className="p-2.5 rounded-xl bg-krown-orange/20 hover:bg-krown-orange/35 border border-krown-orange/40 flex flex-col items-center gap-1.5 text-[10px] font-bold text-krown-orange"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Replace</span>
                      </button>
                    </div>

                    {/* Visual Shape Mask Picker (Circle, Rounded, Arch, Hexagon, Diamond, Star, Heart!) */}
                    {showMaskPicker && (
                      <div className="p-2.5 rounded-xl bg-white/5 border border-blue-400/30 space-y-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-300">
                          Shape Mask
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'none', label: 'None' },
                              { id: 'circle', label: 'Circle' },
                              { id: 'rounded', label: 'Round' },
                              { id: 'arch', label: 'Arch' },
                              { id: 'hexagon', label: 'Hex' },
                              { id: 'diamond', label: 'Diamond' },
                              { id: 'star', label: 'Star' },
                              { id: 'heart', label: 'Heart' },
                            ] as { id: MaskShape; label: string }[]
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => updateSelectedLayer({ maskShape: m.id })}
                              className={`py-1.5 px-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                                (selectedLayer.maskShape || 'none') === m.id
                                  ? 'bg-blue-500/30 border-blue-400 text-white'
                                  : 'bg-black/30 border-white/10 text-white/70 hover:bg-white/10'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={cuttingOutBg}
                      onClick={() => void handleCutoutSelectedBg(true)}
                      className="w-full py-2 px-3 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                      title="Use AI to isolate ONLY the principal person/object as a new movable layer while keeping the original image"
                    >
                      <CopyPlus className="w-3.5 h-3.5 text-purple-300" />
                      AI Magic Extract Subject (Keep Original)
                    </button>

                    <button
                      type="button"
                      onClick={() => handleConvertImageToEditableText(selectedLayer)}
                      className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/85 text-[11px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-yellow-300" />
                      Convert Outlined Graphic → Editable Text
                    </button>

                    {/* Photo Fit Mode (prevents stretching portraits!) */}
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1.5">
                        Photo Fit Mode
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['cover', 'contain', 'stretch'] as const).map((fit) => (
                          <button
                            key={fit}
                            type="button"
                            onClick={() => updateSelectedLayer({ imageFit: fit })}
                            className={`py-1.5 rounded-lg text-[11px] font-semibold capitalize border ${
                              (selectedLayer.imageFit || 'stretch') === fit
                                ? 'bg-krown-orange/25 border-krown-orange text-krown-orange'
                                : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                            }`}
                          >
                            {fit}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Soft Bottom Fade (blends replacement speaker photos into flyer background!) */}
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1">
                        Portrait Bottom Fade ({selectedLayer.bottomFade || 0}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={65}
                        value={selectedLayer.bottomFade || 0}
                        onChange={(e) => updateSelectedLayer({ bottomFade: Number(e.target.value) })}
                        className="w-full accent-krown-orange"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ flipX: !selectedLayer.flipX })}
                        className="flex-1 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs flex items-center justify-center gap-1.5"
                      >
                        <FlipHorizontal className="w-3.5 h-3.5" /> Flip H
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedLayer({ flipY: !selectedLayer.flipY })}
                        className="flex-1 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs flex items-center justify-center gap-1.5"
                      >
                        <FlipVertical className="w-3.5 h-3.5" /> Flip V
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1">
                        Brightness ({selectedLayer.brightness ?? 100}%)
                      </label>
                      <input
                        type="range"
                        min={20}
                        max={200}
                        value={selectedLayer.brightness ?? 100}
                        onChange={(e) => updateSelectedLayer({ brightness: Number(e.target.value) })}
                        className="w-full accent-krown-orange"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1">
                        Contrast ({selectedLayer.contrast ?? 100}%)
                      </label>
                      <input
                        type="range"
                        min={20}
                        max={200}
                        value={selectedLayer.contrast ?? 100}
                        onChange={(e) => updateSelectedLayer({ contrast: Number(e.target.value) })}
                        className="w-full accent-krown-orange"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1">
                        Corner Radius ({selectedLayer.borderRadius || 0}px)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={300}
                        value={selectedLayer.borderRadius || 0}
                        onChange={(e) => updateSelectedLayer({ borderRadius: Number(e.target.value) })}
                        className="w-full accent-krown-orange"
                      />
                    </div>
                  </div>
                )}

                {/* SHAPE INSPECTOR */}
                {selectedLayer.type === 'shape' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1.5">
                        Fill Color
                      </label>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <input
                          type="color"
                          value={selectedLayer.fillColor || '#E33127'}
                          onChange={(e) => updateSelectedLayer({ fillColor: e.target.value })}
                          className="w-8 h-8 rounded cursor-pointer bg-transparent border border-white/20"
                        />
                        {QUICK_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateSelectedLayer({ fillColor: c })}
                            className="w-6 h-6 rounded-full border border-white/25"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/60 mb-1">
                        Border Width ({selectedLayer.borderWidth || 0}px)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        value={selectedLayer.borderWidth || 0}
                        onChange={(e) => updateSelectedLayer({ borderWidth: Number(e.target.value) })}
                        className="w-full accent-krown-orange"
                      />
                    </div>
                  </div>
                )}

                {/* SHARED SIZE, ALIGNMENT, TRANSFORM & BLEND CONTROLS */}
                <div className="pt-4 border-t border-white/10 space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold text-white/60">
                        Size (px) & Alignment
                      </label>
                      <button
                        type="button"
                        onClick={() => setLockAspect((v) => !v)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 border ${
                          lockAspect
                            ? 'bg-krown-orange/20 border-krown-orange text-krown-orange'
                            : 'bg-white/5 border-white/10 text-white/50'
                        }`}
                        title="Lock aspect ratio when resizing"
                      >
                        {lockAspect ? <Link2 className="w-3 h-3" /> : <Unlink2 className="w-3 h-3" />}
                        Ratio
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-2">
                      <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
                        <span className="text-[10px] text-white/40 font-bold">W</span>
                        <input
                          type="number"
                          min={16}
                          max={6000}
                          value={Math.round(selectedLayer.width)}
                          onChange={(e) => {
                            const nw = Math.max(16, Number(e.target.value) || 16);
                            if (lockAspect && selectedLayer.width > 0) {
                              const nh = Math.max(16, Math.round((nw / selectedLayer.width) * selectedLayer.height));
                              updateSelectedLayer({ width: nw, height: nh });
                            } else {
                              updateSelectedLayer({ width: nw });
                            }
                          }}
                          className="w-full bg-transparent text-xs text-white focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-lg px-2 py-1">
                        <span className="text-[10px] text-white/40 font-bold">H</span>
                        <input
                          type="number"
                          min={16}
                          max={6000}
                          value={Math.round(selectedLayer.height)}
                          onChange={(e) => {
                            const nh = Math.max(16, Number(e.target.value) || 16);
                            if (lockAspect && selectedLayer.height > 0) {
                              const nw = Math.max(16, Math.round((nh / selectedLayer.height) * selectedLayer.width));
                              updateSelectedLayer({ width: nw, height: nh });
                            } else {
                              updateSelectedLayer({ height: nh });
                            }
                          }}
                          className="w-full bg-transparent text-xs text-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedLayer({ x: Math.round((doc.width - selectedLayer.width) / 2) })
                        }
                        className="py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80"
                      >
                        Center H
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedLayer({ y: Math.round((doc.height - selectedLayer.height) / 2) })
                        }
                        className="py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80"
                      >
                        Center V
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedLayer({ x: 0, y: 0, width: doc.width, height: doc.height })
                        }
                        className="py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-white/80"
                      >
                        Fill Canvas
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold text-white/60">Opacity</label>
                      <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedLayer({
                              opacity: Math.max(0, Number((selectedLayer.opacity - 0.05).toFixed(2))),
                            })
                          }
                          className="p-0.5 text-white/70 hover:text-white"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-[11px] font-mono text-white w-8 text-center">
                          {Math.round(selectedLayer.opacity * 100)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedLayer({
                              opacity: Math.min(1, Number((selectedLayer.opacity + 0.05).toFixed(2))),
                            })
                          }
                          className="p-0.5 text-white/70 hover:text-white"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={selectedLayer.opacity}
                      onChange={(e) => updateSelectedLayer({ opacity: Number(e.target.value) })}
                      className="w-full accent-krown-orange"
                    />
                  </div>

                  {/* Per-Layer Entrance Animation (PosterMyWall Animate section!) */}
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-white/60">Animation</label>
                      <button
                        type="button"
                        onClick={() => {
                          setCropMode(null);
                          setEraserMode(false);
                          setIsPlayingMotion(true);
                        }}
                        className="px-2 py-0.5 rounded-full bg-purple-500/25 hover:bg-purple-500/40 text-purple-200 text-[10px] font-bold flex items-center gap-1"
                      >
                        <Play className="w-2.5 h-2.5" /> Preview
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'none', label: 'None' },
                          { id: 'pop', label: 'Pop' },
                          { id: 'fade', label: 'Fade' },
                          { id: 'slideUp', label: 'Slide' },
                          { id: 'slideLeft', label: 'Swipe' },
                          { id: 'zoom', label: 'Zoom' },
                          { id: 'pulse', label: 'Pulse' },
                        ] as { id: LayerAnimation; label: string }[]
                      ).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => updateSelectedLayer({ animation: a.id })}
                          className={`py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                            (selectedLayer.animation || (selectedLayer.type === 'text' ? 'pop' : 'slideUp')) === a.id
                              ? 'bg-purple-500/30 border-purple-400 text-white'
                              : 'bg-white/5 border-white/10 text-white/65 hover:bg-white/10'
                          }`}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-white/60 mb-1">
                      Rotation ({selectedLayer.rotation}°)
                    </label>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selectedLayer.rotation}
                      onChange={(e) => updateSelectedLayer({ rotation: Number(e.target.value) })}
                      className="w-full accent-krown-orange"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-white/60 mb-1">
                      Blend Mode
                    </label>
                    <select
                      value={selectedLayer.blendMode}
                      onChange={(e) =>
                        updateSelectedLayer({ blendMode: e.target.value as GlobalCompositeOperation })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white/5 border border-white/15 text-xs text-white focus:outline-none focus:border-krown-orange"
                    >
                      {BLEND_MODES.map((m) => (
                        <option key={m.value} value={m.value} className="bg-[#1b1b22]">
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white/50">
                  Canvas Settings
                </h3>
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs space-y-1 text-white/70">
                  <div>
                    Dimensions: <strong className="text-white">{doc.width} × {doc.height} px</strong>
                  </div>
                  <div>
                    Layers: <strong className="text-white">{doc.layers.length}</strong>
                  </div>
                  <div>
                    Loaded Fonts: <strong className="text-white">{doc.loadedFonts.length}</strong>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/60 mb-1.5">
                    Canvas Background Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={doc.backgroundColor}
                      onChange={(e) => setDoc((d) => (d ? { ...d, backgroundColor: e.target.value } : d))}
                      className="w-9 h-9 rounded cursor-pointer bg-transparent border border-white/20"
                    />
                    <span className="text-xs font-mono text-white/60">{doc.backgroundColor}</span>
                  </div>
                </div>
                <p className="text-xs text-white/45 leading-relaxed">
                  Click any text or image directly on the flyer to edit, move, resize, or replace it. Double-click text to type right on the canvas.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* PAY-ON-EXPORT UNLOCK MODAL (PosterMyWall-Style Conversion Gate) */}
      {exportPaywallOpen && doc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl bg-[#16161d] border border-white/15 shadow-2xl p-6 text-white">
            <button
              type="button"
              onClick={() => setExportPaywallOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-krown-red to-krown-orange flex items-center justify-center shrink-0 shadow-glow">
                <Coins className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold leading-tight">
                  {language === 'fr'
                    ? 'Votre flyer est prêt !'
                    : 'Your Customized Flyer Is Ready!'}
                </h2>
                <p className="text-xs text-white/55">
                  {language === 'fr'
                    ? 'Débloquez avec 1 crédit pour exporter sans filigrane'
                    : 'Unlock with 1 credit to remove the watermark & download'}
                </p>
              </div>
            </div>

            {/* Format selector inside paywall */}
            <div className="mb-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-white/50 mb-2">
                {language === 'fr' ? 'Format d’export sélectionné' : 'Selected Export Format'}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'png', label: 'PNG', sub: 'High-Res' },
                    { id: 'jpg', label: 'JPG', sub: 'Share' },
                    { id: 'pdf', label: 'PDF', sub: 'Print' },
                    { id: 'video', label: 'Video', sub: '5s Reel' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setPendingExportFormat(fmt.id)}
                    className={`py-2 px-2 rounded-xl border text-center transition-colors ${
                      pendingExportFormat === fmt.id
                        ? 'bg-krown-orange/20 border-krown-orange text-white'
                        : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold">{fmt.label}</div>
                    <div className="text-[10px] text-white/50">{fmt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Included value points */}
            <ul className="space-y-2 mb-5 text-xs text-white/80 bg-white/5 rounded-xl p-3.5 border border-white/10">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Watermark removed instantly at full resolution ({doc.width}×{doc.height}px)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Unlimited re-edits & exports (PNG, JPG & Print-Ready PDF)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Original editable source files (PSD / CDR / AI / Fonts) included</span>
              </li>
            </ul>

            {/* Action buttons based on sign-in & credit balance */}
            <div className="space-y-2.5">
              {!user.signedIn ? (
                <>
                  <button
                    type="button"
                    onClick={() => setLoginOpen(true)}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold text-sm text-white shadow-glow hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Sign In / Create Account (+5 Free Welcome Coins!)
                  </button>
                  <p className="text-[11px] text-center text-white/50">
                    Your current flyer edits stay safe while you sign in.
                  </p>
                </>
              ) : user.credits >= 1 ? (
                <>
                  <button
                    type="button"
                    disabled={unlockingNow}
                    onClick={() => void handleUnlockAndExport(false)}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold text-sm text-white shadow-glow hover:opacity-95 transition-opacity flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {unlockingNow ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      Unlock with 1 Credit & Export {pendingExportFormat.toUpperCase()}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-white/55">
                    Your balance: <strong className="text-krown-orange">{user.credits} credit(s)</strong> →{' '}
                    {Math.max(0, user.credits - 1)} remaining after unlock
                  </p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openCheckout({ reason: t('packs.reasonClean'), product: 'single' })}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold text-sm text-white shadow-glow hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
                  >
                    <Coins className="w-4 h-4 text-yellow-300" />
                    Buy Credits to Unlock & Export
                  </button>
                  <p className="text-[11px] text-center text-white/50">
                    Current balance: 0 credits. Your edits stay intact while you top up.
                  </p>
                </>
              )}

              {/* Always allow 0-credit Free Download with centered KrownCF Logo + Name watermark */}
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleFreeWatermarkedExport('png')}
                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {language === 'fr'
                  ? 'Télécharger Gratuitement (Logo KrownCF au centre)'
                  : 'Free Download (Centered KrownCF Logo Watermark)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setExportPaywallOpen(false);
                  navigate('/earn');
                }}
                className="w-full py-2 px-4 rounded-xl bg-yellow-400/10 hover:bg-yellow-400/20 border border-yellow-400/30 text-yellow-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Coins className="w-3.5 h-3.5" />
                {language === 'fr'
                  ? 'Gagner des Pièces Gratuites (Partage, Podcast, Musique) →'
                  : 'Earn Free Coins (Share, Podcasts, Music) →'}
              </button>

              {import.meta.env.DEV && id === 'demo' && (
                <button
                  type="button"
                  onClick={() => void handleUnlockAndExport(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Local Dev Test: Simulate 1-Credit Unlock & Clean Export
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STUDIO MONTHLY PLAN UPGRADE MODAL (Shown after 3 Free Photo or 3 Free Custom Font uploads) */}
      {uploadLimitModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setUploadLimitModal(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#16161d] border border-krown-orange/40 shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setUploadLimitModal(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-krown-red to-krown-orange flex items-center justify-center shrink-0 shadow-glow">
                <Crown className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold leading-tight">
                  {uploadLimitModal === 'photo'
                    ? `Free Limit Reached (${FREE_STUDIO_PHOTO_UPLOADS}/${FREE_STUDIO_PHOTO_UPLOADS} Free Photo Uploads Used)`
                    : `Free Limit Reached (${FREE_STUDIO_FONT_UPLOADS}/${FREE_STUDIO_FONT_UPLOADS} Free Font Uploads Used)`}
                </h2>
                <p className="text-xs text-white/60">
                  Upgrade to a Krown Design Studio Monthly Plan for unlimited photo &amp; custom font uploads + monthly coins!
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              {STUDIO_PLANS.filter((pl) => pl.id !== 'free').map((pl) => (
                <div
                  key={pl.id}
                  className={`rounded-xl p-4 border flex flex-col ${
                    pl.highlight
                      ? 'border-krown-orange bg-krown-orange/10'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-sm text-white">{pl.name[language]}</h3>
                    {pl.badge && (
                      <span className="px-2 py-0.5 rounded-full bg-krown-red text-white text-[10px] font-bold">
                        {pl.badge[language]}
                      </span>
                    )}
                  </div>
                  <p className="text-xl font-extrabold text-krown-orange">
                    {language === 'fr' ? formatXaf(pl.xaf) : formatNaira(pl.ngn)}
                    <span className="text-xs font-normal text-white/55"> / mo</span>
                  </p>
                  <p className="text-[11px] text-yellow-300 font-semibold mt-0.5 mb-3">
                    +{pl.creditsPerMonth} Coins every month • Unlimited Photo &amp; Font Uploads
                  </p>
                  <ul className="space-y-1.5 text-[11px] text-white/80 flex-1 mb-4">
                    {pl.perks[language].slice(0, 4).map((perk) => (
                      <li key={perk} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadLimitModal(null);
                      openCheckout({
                        product: pl.id as 'studio_creator' | 'studio_pro',
                        reason: `Unlock unlimited Photo & Font uploads with ${pl.name[language]}`,
                      });
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange text-white text-xs font-bold shadow-glow hover:opacity-95"
                  >
                    Upgrade to {pl.name[language]}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}
