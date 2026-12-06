'use strict';

/**
 * ============================================================================
 * CustomImageStore: IndexedDB + localStorage 폴백 기반 커스텀 스프라이트 영구 저장소
 * ============================================================================
 */
class CustomImageStore {
  constructor() {
    this.dbPromise = null;
  }

  openDb() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve) => {
      try {
        if (!window.indexedDB) {
          resolve(null);
          return;
        }
        const req = window.indexedDB.open(CUSTOM_IMAGE_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(CUSTOM_IMAGE_STORE_NAME)) {
            db.createObjectStore(CUSTOM_IMAGE_STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  readFallbackMap() {
    try {
      if (!window.localStorage) return {};
      const raw = window.localStorage.getItem(CUSTOM_IMAGE_FALLBACK_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  writeFallbackMap(map) {
    try {
      if (!window.localStorage) return;
      if (!map || Object.keys(map).length === 0) {
        window.localStorage.removeItem(CUSTOM_IMAGE_FALLBACK_KEY);
      } else {
        window.localStorage.setItem(CUSTOM_IMAGE_FALLBACK_KEY, JSON.stringify(map));
      }
    } catch (_) {}
  }

  async getAll() {
    const db = await this.openDb();
    if (!db) return this.readFallbackMap();
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(CUSTOM_IMAGE_STORE_NAME, 'readonly');
        const store = tx.objectStore(CUSTOM_IMAGE_STORE_NAME);
        const result = {};
        const req = store.openCursor();
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (typeof cursor.value === 'string') {
              result[String(cursor.key)] = cursor.value;
            }
            cursor.continue();
          } else {
            resolve(result);
          }
        };
        req.onerror = () => resolve(this.readFallbackMap());
      } catch (_) {
        resolve(this.readFallbackMap());
      }
    });
  }

  async set(key, dataUrl) {
    const db = await this.openDb();
    if (!db) {
      const map = this.readFallbackMap();
      map[key] = dataUrl;
      this.writeFallbackMap(map);
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(CUSTOM_IMAGE_STORE_NAME, 'readwrite');
        tx.objectStore(CUSTOM_IMAGE_STORE_NAME).put(dataUrl, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async remove(key) {
    const db = await this.openDb();
    if (!db) {
      const map = this.readFallbackMap();
      delete map[key];
      this.writeFallbackMap(map);
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(CUSTOM_IMAGE_STORE_NAME, 'readwrite');
        tx.objectStore(CUSTOM_IMAGE_STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async clearByPrefix(prefix) {
    const all = await this.getAll();
    const keys = Object.keys(all).filter((k) => k.startsWith(prefix));
    for (const k of keys) {
      await this.remove(k);
    }
  }
}

/**
 * ============================================================================
 * CharacterCustomizer: 아군 병과(4종) + 적군 병기/보스(13종) 커스텀 편집기
 * - 투명 PNG 저장/불러오기 · 자동 누끼 · 원형 프레임 · 클릭 지우개 · AI 정밀 누끼
 * - 이름/아이콘/테마색/외형모델/장식오라/스탯 실시간 전장 반영 및 영구 저장
 * ============================================================================
 */
class CharacterCustomizer {
  constructor(game) {
    this.game = game;
    this.imageStore = new CustomImageStore();
    this.customEnemies = {};
    this.customHeroes = {};
    this.imageUrls = {}; // key: 'enemy:mbt' | 'hero:vanguard'
    this.images = {}; // decoded HTMLImageElement map
    this.editingTarget = null; // { kind: 'hero'|'enemy', id: string } | null
    this._aiBgRemoverFn = null;
  }

  imgKey(kind, id) {
    return `${kind}:${id}`;
  }

  hasCustomImage(kind, id) {
    return Boolean(this.imageUrls[this.imgKey(kind, id)]);
  }

  getCustomImage(kind, id) {
    return this.images[this.imgKey(kind, id)] || null;
  }

  isCustomized(kind, id) {
    const map = kind === 'hero' ? this.customHeroes : this.customEnemies;
    return Boolean(map[id] || this.hasCustomImage(kind, id));
  }

  init() {
    this.loadCustomHeroes();
    this.loadCustomEnemies();
    this.loadAllCustomImages();
  }

  decodeImageElement(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof Image === 'undefined') {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  async loadAllCustomImages() {
    try {
      const savedMap = await this.imageStore.getAll();
      let loadedAny = false;
      for (const [key, dataUrl] of Object.entries(savedMap || {})) {
        if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
        this.imageUrls[key] = dataUrl;
        const imgEl = await this.decodeImageElement(dataUrl);
        if (imgEl) {
          this.images[key] = imgEl;
          loadedAny = true;
        }
      }
      if (loadedAny && !this.game.dom.gameMenuModal.classList.contains('hidden') && !this.editingTarget) {
        if (this.game.menuActiveTab === 'heroes' || this.game.menuActiveTab === 'enemies') {
          this.game.renderMenuTab(this.game.menuActiveTab);
        }
      }
    } catch (_) {}
  }

  async setCustomImage(kind, id, dataUrl) {
    const key = this.imgKey(kind, id);
    if (!dataUrl) {
      delete this.imageUrls[key];
      delete this.images[key];
      await this.imageStore.remove(key);
      return;
    }
    this.imageUrls[key] = dataUrl;
    const imgEl = await this.decodeImageElement(dataUrl);
    if (imgEl) this.images[key] = imgEl;
    await this.imageStore.set(key, dataUrl);
  }

  /**
   * ============================================================================
   * 이미지 전처리 · 자동 누끼 · 클릭 지우개 · 원형 토큰 · AI 누끼 · PNG 내보내기
   * ============================================================================
   */
  dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(parts[1] || '');
    const arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) arr[i] = bstr.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  normalizeImageElementToPngDataUrl(img) {
    const target = CUSTOM_IMAGE_EXPORT_SIZE;
    const origW = img.naturalWidth || img.width || target;
    const origH = img.naturalHeight || img.height || target;
    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { canvas, dataUrl: '', origW, origH, resized: false };

    ctx.clearRect(0, 0, target, target);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

    if (origW === target && origH === target) {
      ctx.drawImage(img, 0, 0, target, target);
    } else {
      const scale = Math.min(target / origW, target / origH);
      const drawW = Math.max(1, Math.round(origW * scale));
      const drawH = Math.max(1, Math.round(origH * scale));
      const dx = Math.round((target - drawW) * 0.5);
      const dy = Math.round((target - drawH) * 0.5);
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }

    return {
      canvas,
      dataUrl: canvas.toDataURL('image/png'),
      origW,
      origH,
      resized: origW !== target || origH !== target
    };
  }

  hasMeaningfulTransparency(canvas) {
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof ctx.getImageData !== 'function') return false;
      const { width, height } = canvas;
      const data = ctx.getImageData(0, 0, width, height).data;
      if (!data || data.length < 4) return false;
      let transparentCount = 0;
      const total = width * height;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 240) transparentCount++;
      }
      return transparentCount / total >= 0.04;
    } catch (_) {
      return false;
    }
  }

  cloneCanvas(srcCanvas) {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const octx = out.getContext('2d');
    if (octx) {
      octx.clearRect(0, 0, out.width, out.height);
      octx.drawImage(srcCanvas, 0, 0);
    }
    return out;
  }

  trimAndCenterCanvas(srcCanvas, margin = 10) {
    const target = CUSTOM_IMAGE_EXPORT_SIZE;
    try {
      const sctx = srcCanvas.getContext('2d');
      if (!sctx || typeof sctx.getImageData !== 'function') return this.cloneCanvas(srcCanvas);
      const w = srcCanvas.width;
      const h = srcCanvas.height;
      const data = sctx.getImageData(0, 0, w, h).data;
      if (!data || data.length < 4) return this.cloneCanvas(srcCanvas);

      let minX = w;
      let minY = h;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 18) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      if (maxX < minX || cropW < 6 || cropH < 6) return this.cloneCanvas(srcCanvas);

      const out = document.createElement('canvas');
      out.width = target;
      out.height = target;
      const octx = out.getContext('2d');
      if (!octx) return this.cloneCanvas(srcCanvas);

      octx.clearRect(0, 0, target, target);
      octx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in octx) octx.imageSmoothingQuality = 'high';

      const avail = target - margin * 2;
      const scale = Math.min(avail / cropW, avail / cropH);
      const drawW = Math.max(1, Math.round(cropW * scale));
      const drawH = Math.max(1, Math.round(cropH * scale));
      const dx = Math.round((target - drawW) * 0.5);
      const dy = Math.round((target - drawH) * 0.5);
      octx.drawImage(srcCanvas, minX, minY, cropW, cropH, dx, dy, drawW, drawH);
      return out;
    } catch (_) {
      return this.cloneCanvas(srcCanvas);
    }
  }

  applyAutoBgRemovalCanvas(srcCanvas, tolerance = 38) {
    const work = this.cloneCanvas(srcCanvas);
    try {
      const ctx = work.getContext('2d');
      if (!ctx || typeof ctx.getImageData !== 'function') return work;
      const w = work.width;
      const h = work.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      if (!data || data.length < 4) return work;

      const total = w * h;
      const tol = clamp(Number(tolerance) || 38, 6, 110);
      const colorDist = (r1, g1, b1, r2, g2, b2) =>
        Math.sqrt((r1 - r2) * (r1 - r2) + (g1 - g2) * (g1 - g2) + (b1 - b2) * (b1 - b2));

      const borderIndices = [];
      for (let x = 0; x < w; x++) {
        borderIndices.push(x);
        borderIndices.push((h - 1) * w + x);
      }
      for (let y = 1; y < h - 1; y++) {
        borderIndices.push(y * w);
        borderIndices.push(y * w + (w - 1));
      }

      const buckets = new Map();
      let opaqueBorderCount = 0;
      for (const pIdx of borderIndices) {
        const off = pIdx * 4;
        if (data[off + 3] < 20) continue;
        opaqueBorderCount++;
        const key = ((data[off] >> 4) << 8) | ((data[off + 1] >> 4) << 4) | (data[off + 2] >> 4);
        let b = buckets.get(key);
        if (!b) {
          b = { count: 0, r: 0, g: 0, b: 0 };
          buckets.set(key, b);
        }
        b.count++;
        b.r += data[off];
        b.g += data[off + 1];
        b.b += data[off + 2];
      }

      const palette = [];
      if (opaqueBorderCount > 0) {
        const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
        for (const item of sorted.slice(0, 4)) {
          if (palette.length === 0 || item.count / opaqueBorderCount >= 0.08) {
            palette.push([item.r / item.count, item.g / item.count, item.b / item.count]);
          }
        }
      }
      for (const cornerIdx of [0, w - 1]) {
        const off = cornerIdx * 4;
        if (data[off + 3] >= 20) {
          const cr = data[off];
          const cg = data[off + 1];
          const cb = data[off + 2];
          if (!palette.some(([pr, pg, pb]) => colorDist(cr, cg, cb, pr, pg, pb) < 22)) {
            palette.push([cr, cg, cb]);
          }
        }
      }
      if (palette.length === 0) return work;

      const minPaletteDist = (r, g, b) => {
        let best = 999;
        for (let i = 0; i < palette.length; i++) {
          const d = colorDist(r, g, b, palette[i][0], palette[i][1], palette[i][2]);
          if (d < best) best = d;
        }
        return best;
      };

      const visited = new Uint8Array(total);
      const removed = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;

      for (const pIdx of borderIndices) {
        if (visited[pIdx]) continue;
        const off = pIdx * 4;
        if (data[off + 3] < 20 || minPaletteDist(data[off], data[off + 1], data[off + 2]) <= tol * 1.15) {
          visited[pIdx] = 1;
          removed[pIdx] = 1;
          queue[tail++] = pIdx;
        }
      }

      const maxGlobalDist = tol * 1.38;
      const maxStepDist = Math.max(14, tol * 0.72);
      let removedCount = tail;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        const cOff = cur * 4;
        const cr = data[cOff];
        const cg = data[cOff + 1];
        const cb = data[cOff + 2];
        const cTransparent = data[cOff + 3] < 20;

        const neighbors = [];
        if (cx > 0) neighbors.push(cur - 1);
        if (cx < w - 1) neighbors.push(cur + 1);
        if (cy > 0) neighbors.push(cur - w);
        if (cy < h - 1) neighbors.push(cur + w);

        for (let i = 0; i < neighbors.length; i++) {
          const nxt = neighbors[i];
          if (visited[nxt]) continue;
          const nOff = nxt * 4;
          if (data[nOff + 3] < 20) {
            visited[nxt] = 1;
            removed[nxt] = 1;
            queue[tail++] = nxt;
            removedCount++;
            continue;
          }
          const nr = data[nOff];
          const ng = data[nOff + 1];
          const nb = data[nOff + 2];
          const pDist = minPaletteDist(nr, ng, nb);
          const sDist = cTransparent ? pDist : colorDist(cr, cg, cb, nr, ng, nb);
          if (pDist <= maxGlobalDist && sDist <= maxStepDist) {
            visited[nxt] = 1;
            removed[nxt] = 1;
            queue[tail++] = nxt;
            removedCount++;
          }
        }
      }

      if (removedCount >= total * 0.96) return work;

      for (let i = 0; i < total; i++) {
        if (removed[i]) data[i * 4 + 3] = 0;
      }

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          if (removed[idx]) continue;
          const off = idx * 4;
          if (data[off + 3] < 20) continue;
          if (removed[idx - 1] || removed[idx + 1] || removed[idx - w] || removed[idx + w]) {
            const d = minPaletteDist(data[off], data[off + 1], data[off + 2]);
            if (d < tol * 1.65) {
              const factor = clamp((d - tol * 0.55) / Math.max(1, tol * 1.1), 0.12, 0.92);
              data[off + 3] = Math.round(data[off + 3] * factor);
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      return this.trimAndCenterCanvas(work, 10);
    } catch (_) {
      return work;
    }
  }

  applyMagicWandAtCanvas(workCanvas, px, py, tolerance = 42) {
    try {
      const ctx = workCanvas.getContext('2d');
      if (!ctx || typeof ctx.getImageData !== 'function') return { erased: 0 };
      const w = workCanvas.width;
      const h = workCanvas.height;
      const sx = clamp(Math.floor(px), 0, w - 1);
      const sy = clamp(Math.floor(py), 0, h - 1);

      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      if (!data || data.length < 4) return { erased: 0 };

      const startIdx = sy * w + sx;
      const sOff = startIdx * 4;
      if (data[sOff + 3] < 18) return { erased: 0 };

      const sr = data[sOff];
      const sg = data[sOff + 1];
      const sb = data[sOff + 2];
      const tol = clamp(Number(tolerance) || 42, 8, 120);
      const stepTol = Math.max(16, tol * 0.85);
      const colorDist = (r1, g1, b1, r2, g2, b2) =>
        Math.sqrt((r1 - r2) * (r1 - r2) + (g1 - g2) * (g1 - g2) + (b1 - b2) * (b1 - b2));

      const total = w * h;
      const visited = new Uint8Array(total);
      const removed = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;

      visited[startIdx] = 1;
      removed[startIdx] = 1;
      queue[tail++] = startIdx;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        const cOff = cur * 4;
        const cr = data[cOff];
        const cg = data[cOff + 1];
        const cb = data[cOff + 2];

        const neighbors = [];
        if (cx > 0) neighbors.push(cur - 1);
        if (cx < w - 1) neighbors.push(cur + 1);
        if (cy > 0) neighbors.push(cur - w);
        if (cy < h - 1) neighbors.push(cur + w);

        for (let i = 0; i < neighbors.length; i++) {
          const nxt = neighbors[i];
          if (visited[nxt]) continue;
          const nOff = nxt * 4;
          if (data[nOff + 3] < 18) continue;
          const nr = data[nOff];
          const ng = data[nOff + 1];
          const nb = data[nOff + 2];
          if (colorDist(sr, sg, sb, nr, ng, nb) <= tol && colorDist(cr, cg, cb, nr, ng, nb) <= stepTol) {
            visited[nxt] = 1;
            removed[nxt] = 1;
            queue[tail++] = nxt;
          }
        }
      }

      for (let i = 0; i < total; i++) {
        if (removed[i]) data[i * 4 + 3] = 0;
      }

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          if (removed[idx]) continue;
          const off = idx * 4;
          if (data[off + 3] < 18) continue;
          if (removed[idx - 1] || removed[idx + 1] || removed[idx - w] || removed[idx + w]) {
            const d = colorDist(sr, sg, sb, data[off], data[off + 1], data[off + 2]);
            if (d < tol * 1.45) {
              data[off + 3] = Math.round(data[off + 3] * 0.45);
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      return { erased: tail };
    } catch (_) {
      return { erased: 0 };
    }
  }

  applyCircleTokenCanvas(srcCanvas, borderColor = '#38bdf8') {
    const size = CUSTOM_IMAGE_EXPORT_SIZE;
    const out = document.createElement('canvas');
    out.width = size;
    out.height = size;
    const ctx = out.getContext('2d');
    if (!ctx) return out;

    const cx = size * 0.5;
    const cy = size * 0.5;
    const radius = size * 0.43;
    const trimmed = this.trimAndCenterCanvas(srcCanvas, 0);

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    const pad = size * 0.06;
    ctx.drawImage(trimmed, pad, pad, size - pad * 2, size - pad * 2);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isValidHexColor(borderColor) ? borderColor : '#38bdf8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    return out;
  }

  async loadAiBgRemoverModule() {
    if (this._aiBgRemoverFn) return this._aiBgRemoverFn;
    const dynamicImport = new Function('u', 'return import(u)');
    const endpoints = [
      'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm',
      'https://esm.sh/@imgly/background-removal@1.5.5'
    ];
    let lastError = null;
    for (const url of endpoints) {
      try {
        const mod = await dynamicImport(url);
        const fn = mod && (mod.removeBackground || mod.default);
        if (typeof fn === 'function') {
          this._aiBgRemoverFn = fn;
          return fn;
        }
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('AI 누끼 모듈을 불러올 수 없습니다. 인터넷 연결을 확인해 주세요.');
  }

  async runAiBackgroundRemoval(sourceCanvas, onProgress) {
    const notify = (msg) => {
      if (typeof onProgress === 'function') onProgress(msg);
    };
    notify('🤖 무료 AI 모델 연결 중...');
    const removeBackground = await this.loadAiBgRemoverModule();
    const inputBlob = this.dataUrlToBlob(sourceCanvas.toDataURL('image/png'));

    const resultBlob = await removeBackground(inputBlob, {
      model: 'isnet_quint8',
      device: 'cpu',
      progress: (key, current, total) => {
        if (total > 0) {
          const pct = Math.min(100, Math.round((current / total) * 100));
          notify(`🤖 AI 모델 다운로드/분석 중... ${pct}%`);
        } else {
          notify('🤖 AI가 캐릭터와 배경을 분리하는 중...');
        }
      }
    });

    const blobUrl = URL.createObjectURL(resultBlob);
    try {
      const img = await this.decodeImageElement(blobUrl);
      if (!img) throw new Error('AI 결과 이미지를 해석하지 못했습니다.');
      const normalized = this.normalizeImageElementToPngDataUrl(img);
      const trimmedCanvas = this.trimAndCenterCanvas(normalized.canvas, 10);
      const dataUrl = trimmedCanvas.toDataURL('image/png');
      const finalImg = (await this.decodeImageElement(dataUrl)) || img;
      notify('✅ AI 정밀 누끼 완료!');
      return { canvas: trimmedCanvas, dataUrl, imageEl: finalImg };
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }

  importImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('파일이 선택되지 않았습니다.'));
        return;
      }
      const isImageType =
        (file.type && file.type.startsWith('image/')) ||
        /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name || '');
      if (!isImageType) {
        reject(new Error('PNG, JPG, WebP 등 그림 파일만 불러올 수 있습니다.'));
        return;
      }
      if (file.size > CUSTOM_IMAGE_MAX_RAW_BYTES) {
        reject(new Error('파일 용량이 20MB를 초과합니다. 20MB 이하의 파일을 선택해 주세요.'));
        return;
      }

      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const rawUrl = String(reader.result || '');
          const img = await this.decodeImageElement(rawUrl);
          if (!img) {
            reject(new Error('그림 파일을 읽을 수 없습니다. 손상되지 않은 이미지인지 확인해 주세요.'));
            return;
          }
          const normalized = this.normalizeImageElementToPngDataUrl(img);
          if (!normalized || !normalized.dataUrl) {
            reject(new Error('이미지 변환 중 오류가 발생했습니다.'));
            return;
          }
          const alreadyTransparent = this.hasMeaningfulTransparency(normalized.canvas);
          let processedCanvas = normalized.canvas;
          let autoBgRemoved = false;
          if (!alreadyTransparent) {
            processedCanvas = this.applyAutoBgRemovalCanvas(normalized.canvas, 38);
            autoBgRemoved = true;
          }
          const finalDataUrl = processedCanvas.toDataURL('image/png');
          const finalImg = (await this.decodeImageElement(finalDataUrl)) || img;
          resolve({
            sourceCanvas: normalized.canvas,
            workCanvas: processedCanvas,
            dataUrl: finalDataUrl,
            imageEl: finalImg,
            origW: normalized.origW,
            origH: normalized.origH,
            resized: normalized.resized,
            alreadyTransparent,
            autoBgRemoved
          });
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
      reader.readAsDataURL(file);
    });
  }

  exportCharacterPng(kind, id, cfg, customImgEl = null) {
    const size = CUSTOM_IMAGE_EXPORT_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    if (kind === 'hero') {
      this.game.renderer.renderHeroPortrait(canvas, id, {
        ...cfg,
        overrideImageEl: customImgEl || null,
        useNoCustomImage: !customImgEl
      });
    } else {
      this.game.renderer.renderEnemyPortrait(canvas, {
        ...cfg,
        id,
        overrideImageEl: customImgEl || null,
        useNoCustomImage: !customImgEl
      });
    }

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `defenders3_${kind}_${id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    this.game.showToast(`🖼️ defenders3_${kind}_${id}.png 투명 그림 파일로 저장했습니다!`);
  }

  /**
   * ============================================================================
   * 적군 병기 (13종) 커스텀 저장 · 적용 · 복원
   * ============================================================================
   */
  sanitizeEnemyDraft(enemyId, raw) {
    const def = DEFAULT_ENEMIES[enemyId];
    const defGuide = DEFAULT_ENEMY_GUIDES[enemyId] || { role: '적군', desc: '' };
    const src = raw && typeof raw === 'object' ? raw : {};

    const name = String(src.name == null ? def.name : src.name).trim().slice(0, 20) || def.name;
    const emoji = String(src.emoji == null ? def.emoji : src.emoji).trim().slice(0, 4) || def.emoji;
    const color = isValidHexColor(src.color) ? src.color.trim().toLowerCase() : def.color.toLowerCase();
    const radius = Math.round(clamp(Number.isFinite(Number(src.radius)) ? Number(src.radius) : def.radius, 12, 48));
    const visualType = DEFAULT_ENEMIES[src.visualType] ? src.visualType : def.id;
    const validAcc = CHARACTER_ACCESSORY_OPTIONS.some((o) => o.id === src.accessory);
    const accessory = validAcc ? src.accessory : 'none';

    const maxHp = Math.round(clamp(Number.isFinite(Number(src.maxHp)) ? Number(src.maxHp) : def.maxHp, 10, 999999));
    const atk = Math.round(clamp(Number.isFinite(Number(src.atk)) ? Number(src.atk) : def.atk, 1, 99999));
    const defStat = Math.round(clamp(Number.isFinite(Number(src.def)) ? Number(src.def) : def.def, 0, 9999));
    const speed = Math.round(clamp(Number.isFinite(Number(src.speed)) ? Number(src.speed) : def.speed, 8, 220));
    const range = Math.round(clamp(Number.isFinite(Number(src.range)) ? Number(src.range) : def.range, 20, 420));

    let resistVal = Number.isFinite(Number(src.rangedResist)) ? Number(src.rangedResist) : def.rangedResist;
    if (resistVal > 1) resistVal = resistVal / 100;
    const rangedResist = Number(clamp(resistVal, 0, 0.9).toFixed(2));
    const blockWeight = Math.round(
      clamp(Number.isFinite(Number(src.blockWeight)) ? Number(src.blockWeight) : def.blockWeight, 1, 5)
    );
    const goldReward = Math.round(
      clamp(Number.isFinite(Number(src.goldReward)) ? Number(src.goldReward) : def.goldReward, 1, 99999)
    );
    const desc = String(src.desc == null ? defGuide.desc : src.desc).trim().slice(0, 160) || defGuide.desc;

    return {
      name,
      emoji,
      color,
      radius,
      visualType,
      accessory,
      maxHp,
      atk,
      def: defStat,
      speed,
      range,
      rangedResist,
      blockWeight,
      goldReward,
      desc
    };
  }

  applyEnemyOverride(enemyId, override) {
    const cfg = CONFIG.ENEMIES[enemyId];
    const def = DEFAULT_ENEMIES[enemyId];
    if (!cfg || !def || !override) return;

    cfg.name = override.name;
    cfg.emoji = override.emoji;
    cfg.color = override.color;
    cfg.customColor = override.color.toLowerCase() !== def.color.toLowerCase();
    cfg.radius = override.radius;
    cfg.visualType = override.visualType;
    cfg.accessory = override.accessory;
    cfg.maxHp = override.maxHp;
    cfg.atk = override.atk;
    cfg.def = override.def;
    cfg.speed = override.speed;
    cfg.range = override.range;
    cfg.rangedResist = override.rangedResist;
    cfg.blockWeight = override.blockWeight;
    cfg.goldReward = override.goldReward;

    if (CONFIG.LORE.enemyGuides[enemyId]) {
      CONFIG.LORE.enemyGuides[enemyId].desc = override.desc;
    }
    this.syncActiveEnemiesWithConfig(enemyId);
  }

  syncActiveEnemiesWithConfig(enemyId) {
    const cfg = CONFIG.ENEMIES[enemyId];
    if (!cfg || !Array.isArray(this.game.enemies)) return;
    for (const enemy of this.game.enemies) {
      if (enemy.type !== enemyId) continue;
      const hpScale = enemy.hpScale || 1;
      const atkScale = enemy.atkScale || 1;
      const goldScale = enemy.goldScale || 1;
      const defBonus = enemy.defBonus || 0;
      const hpRatio = enemy.maxHp > 0 ? clamp(enemy.hp / enemy.maxHp, 0.05, 1) : 1;
      const nextMaxHp = Math.max(10, Math.round(cfg.maxHp * hpScale));

      enemy.name = cfg.name;
      enemy.color = cfg.color;
      enemy.customColor = Boolean(cfg.customColor);
      enemy.radius = cfg.radius;
      enemy.visualType = cfg.visualType || enemy.type;
      enemy.accessory = cfg.accessory || 'none';
      enemy.maxHp = nextMaxHp;
      enemy.hp = Math.max(1, Math.round(nextMaxHp * hpRatio));
      enemy.atk = Math.max(1, Math.round(cfg.atk * atkScale));
      enemy.def = cfg.def + defBonus;
      enemy.speed = cfg.speed;
      enemy.range = cfg.range;
      enemy.rangedResist = cfg.rangedResist || 0;
      enemy.blockWeight = cfg.blockWeight;
      enemy.goldReward = Math.max(1, Math.round(cfg.goldReward * goldScale));
    }
  }

  loadCustomEnemies() {
    this.customEnemies = {};
    try {
      const raw = window.localStorage && window.localStorage.getItem(ENEMY_CUSTOM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      for (const [enemyId, entry] of Object.entries(parsed)) {
        if (!DEFAULT_ENEMIES[enemyId]) continue;
        const clean = this.sanitizeEnemyDraft(enemyId, entry);
        this.customEnemies[enemyId] = clean;
        this.applyEnemyOverride(enemyId, clean);
      }
    } catch (_) {
      this.customEnemies = {};
    }
  }

  saveCustomEnemiesStorage() {
    try {
      if (!window.localStorage) return;
      if (Object.keys(this.customEnemies).length === 0) {
        window.localStorage.removeItem(ENEMY_CUSTOM_STORAGE_KEY);
      } else {
        window.localStorage.setItem(ENEMY_CUSTOM_STORAGE_KEY, JSON.stringify(this.customEnemies));
      }
    } catch (_) {}
  }

  async saveSingleCustomEnemy(enemyId, rawDraft, imageDataUrl = undefined) {
    if (!DEFAULT_ENEMIES[enemyId]) return null;
    const clean = this.sanitizeEnemyDraft(enemyId, rawDraft);
    this.customEnemies[enemyId] = clean;
    this.applyEnemyOverride(enemyId, clean);
    this.saveCustomEnemiesStorage();
    if (imageDataUrl !== undefined) {
      await this.setCustomImage('enemy', enemyId, imageDataUrl);
    }
    this.game.sound.playUpgrade();
    this.game.showToast(`💾 ${clean.emoji} ${clean.name} 저장 완료! 게임에 즉시 적용됩니다.`);
    return clean;
  }

  async resetSingleCustomEnemy(enemyId) {
    const def = DEFAULT_ENEMIES[enemyId];
    if (!def) return;
    delete this.customEnemies[enemyId];
    await this.setCustomImage('enemy', enemyId, null);
    Object.assign(CONFIG.ENEMIES[enemyId], JSON.parse(JSON.stringify(def)), {
      visualType: enemyId,
      accessory: 'none',
      customColor: false
    });
    if (DEFAULT_ENEMY_GUIDES[enemyId]) {
      CONFIG.LORE.enemyGuides[enemyId] = JSON.parse(JSON.stringify(DEFAULT_ENEMY_GUIDES[enemyId]));
    }
    this.syncActiveEnemiesWithConfig(enemyId);
    this.saveCustomEnemiesStorage();
    this.game.showToast(`↺ ${def.emoji} ${def.name} 기본값(그림 포함)으로 복원되었습니다.`);
  }

  async resetAllCustomEnemies() {
    for (const enemyId of Object.keys(DEFAULT_ENEMIES)) {
      const def = DEFAULT_ENEMIES[enemyId];
      Object.assign(CONFIG.ENEMIES[enemyId], JSON.parse(JSON.stringify(def)), {
        visualType: enemyId,
        accessory: 'none',
        customColor: false
      });
      if (DEFAULT_ENEMY_GUIDES[enemyId]) {
        CONFIG.LORE.enemyGuides[enemyId] = JSON.parse(JSON.stringify(DEFAULT_ENEMY_GUIDES[enemyId]));
      }
      this.syncActiveEnemiesWithConfig(enemyId);
      delete this.imageUrls[this.imgKey('enemy', enemyId)];
      delete this.images[this.imgKey('enemy', enemyId)];
    }
    this.customEnemies = {};
    await this.imageStore.clearByPrefix('enemy:');
    this.saveCustomEnemiesStorage();
    this.game.showToast('🔄 모든 적군 병기·보스(커스텀 그림 포함)가 기본값으로 초기화되었습니다.');
  }

  /**
   * ============================================================================
   * 아군 현대 병과 (4종) 커스텀 저장 · 적용 · 복원
   * ============================================================================
   */
  sanitizeHeroDraft(heroId, raw) {
    const def = DEFAULT_HEROES[heroId];
    const defGuide = DEFAULT_HERO_GUIDES[heroId] || { title: def.name, bio: '' };
    const src = raw && typeof raw === 'object' ? raw : {};

    const name = String(src.name == null ? def.name : src.name).trim().slice(0, 16) || def.name;
    const emoji = String(src.emoji == null ? def.emoji : src.emoji).trim().slice(0, 4) || def.emoji;
    const color = isValidHexColor(src.color) ? src.color.trim().toLowerCase() : def.color.toLowerCase();
    const visualType = DEFAULT_HEROES[src.visualType] ? src.visualType : def.id;
    const validAcc = CHARACTER_ACCESSORY_OPTIONS.some((o) => o.id === src.accessory);
    const accessory = validAcc ? src.accessory : 'none';

    const cost = Math.round(clamp(Number.isFinite(Number(src.cost)) ? Number(src.cost) : def.cost, 1, 50));
    const maxHp = Math.round(clamp(Number.isFinite(Number(src.maxHp)) ? Number(src.maxHp) : def.maxHp, 30, 99999));
    const atk = Math.round(clamp(Number.isFinite(Number(src.atk)) ? Number(src.atk) : def.atk, 1, 9999));
    const defStat = Math.round(clamp(Number.isFinite(Number(src.def)) ? Number(src.def) : def.def, 0, 999));
    const heal = Math.round(clamp(Number.isFinite(Number(src.heal)) ? Number(src.heal) : def.heal, 0, 9999));
    const range = Math.round(clamp(Number.isFinite(Number(src.range)) ? Number(src.range) : def.range, 50, 560));
    const blockCount = Math.round(clamp(Number.isFinite(Number(src.blockCount)) ? Number(src.blockCount) : def.blockCount, 1, 9));
    const bio = String(src.bio == null ? defGuide.bio : src.bio).trim().slice(0, 160) || defGuide.bio;

    return { name, emoji, color, visualType, accessory, cost, maxHp, atk, def: defStat, heal, range, blockCount, bio };
  }

  applyHeroOverride(heroId, override) {
    const cfg = CONFIG.HEROES[heroId];
    const def = DEFAULT_HEROES[heroId];
    if (!cfg || !def || !override) return;

    cfg.name = override.name;
    cfg.emoji = override.emoji;
    cfg.color = override.color;
    cfg.customColor = override.color.toLowerCase() !== def.color.toLowerCase();
    cfg.visualType = override.visualType;
    cfg.accessory = override.accessory;
    cfg.cost = override.cost;
    cfg.maxHp = override.maxHp;
    cfg.atk = override.atk;
    cfg.def = override.def;
    cfg.heal = override.heal;
    cfg.range = override.range;
    cfg.blockCount = override.blockCount;

    if (CONFIG.LORE.heroGuides[heroId]) {
      CONFIG.LORE.heroGuides[heroId].bio = override.bio;
    }

    for (const h of this.game.heroes || []) {
      if (h.type === heroId) {
        h.name = cfg.name;
        h.color = cfg.color;
        h.cost = cfg.cost;
        h.visualType = cfg.visualType;
        h.accessory = cfg.accessory;
      }
    }
    this.game.refreshAllHeroStats(true);
    this.game.renderStaticUI();
    this.game.updateDynamicUI();
  }

  loadCustomHeroes() {
    this.customHeroes = {};
    try {
      const raw = window.localStorage && window.localStorage.getItem(HERO_CUSTOM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      for (const [heroId, entry] of Object.entries(parsed)) {
        if (!DEFAULT_HEROES[heroId]) continue;
        const clean = this.sanitizeHeroDraft(heroId, entry);
        this.customHeroes[heroId] = clean;
        this.applyHeroOverride(heroId, clean);
      }
    } catch (_) {
      this.customHeroes = {};
    }
  }

  saveCustomHeroesStorage() {
    try {
      if (!window.localStorage) return;
      if (Object.keys(this.customHeroes).length === 0) {
        window.localStorage.removeItem(HERO_CUSTOM_STORAGE_KEY);
      } else {
        window.localStorage.setItem(HERO_CUSTOM_STORAGE_KEY, JSON.stringify(this.customHeroes));
      }
    } catch (_) {}
  }

  async saveSingleCustomHero(heroId, rawDraft, imageDataUrl = undefined) {
    if (!DEFAULT_HEROES[heroId]) return null;
    const clean = this.sanitizeHeroDraft(heroId, rawDraft);
    this.customHeroes[heroId] = clean;
    this.applyHeroOverride(heroId, clean);
    this.saveCustomHeroesStorage();
    if (imageDataUrl !== undefined) {
      await this.setCustomImage('hero', heroId, imageDataUrl);
    }
    this.game.sound.playUpgrade();
    this.game.showToast(`💾 아군 [${clean.emoji} ${clean.name}] 저장 완료! 전장에 즉시 반영됩니다.`);
    return clean;
  }

  async resetSingleCustomHero(heroId) {
    const def = DEFAULT_HEROES[heroId];
    if (!def) return;
    delete this.customHeroes[heroId];
    await this.setCustomImage('hero', heroId, null);
    Object.assign(CONFIG.HEROES[heroId], JSON.parse(JSON.stringify(def)), {
      visualType: heroId,
      accessory: 'none',
      customColor: false
    });
    if (DEFAULT_HERO_GUIDES[heroId]) {
      CONFIG.LORE.heroGuides[heroId] = JSON.parse(JSON.stringify(DEFAULT_HERO_GUIDES[heroId]));
    }
    this.applyHeroOverride(heroId, this.sanitizeHeroDraft(heroId, def));
    this.saveCustomHeroesStorage();
    this.game.showToast(`↺ ${def.emoji} ${def.name} 기본값(그림 포함)으로 복원되었습니다.`);
  }

  async resetAllCustomHeroes() {
    for (const heroId of HERO_ORDER) {
      const def = DEFAULT_HEROES[heroId];
      Object.assign(CONFIG.HEROES[heroId], JSON.parse(JSON.stringify(def)), {
        visualType: heroId,
        accessory: 'none',
        customColor: false
      });
      if (DEFAULT_HERO_GUIDES[heroId]) {
        CONFIG.LORE.heroGuides[heroId] = JSON.parse(JSON.stringify(DEFAULT_HERO_GUIDES[heroId]));
      }
      delete this.imageUrls[this.imgKey('hero', heroId)];
      delete this.images[this.imgKey('hero', heroId)];
    }
    this.customHeroes = {};
    await this.imageStore.clearByPrefix('hero:');
    this.saveCustomHeroesStorage();
    this.game.refreshAllHeroStats(false);
    this.game.renderStaticUI();
    this.game.updateDynamicUI();
    this.game.showToast('🔄 모든 아군 병과(커스텀 그림 포함)가 기본값으로 초기화되었습니다.');
  }

  /**
   * ============================================================================
   * 통합 캐릭터 편집기 UI (아군 병과 / 적군 병기 공용)
   * ============================================================================
   */
  renderEditor(container, kind, id) {
    const isHero = kind === 'hero';
    const cfg = isHero ? CONFIG.HEROES[id] : CONFIG.ENEMIES[id];
    if (!cfg) return;

    const guide = isHero
      ? CONFIG.LORE.heroGuides[id] || { bio: '' }
      : CONFIG.LORE.enemyGuides[id] || { desc: '' };

    const key = this.imgKey(kind, id);
    let pendingImageDataUrl = this.imageUrls[key] || null;
    let pendingImageEl = this.images[key] || null;
    let sourceCanvas = pendingImageEl ? this.normalizeImageElementToPngDataUrl(pendingImageEl).canvas : null;
    let workCanvas = sourceCanvas ? this.cloneCanvas(sourceCanvas) : null;
    let bgMode = 'original';
    let bgTolerance = 38;
    let wandMode = false;
    let wandUndoStack = [];
    let aiBusy = false;

    const visualList = isHero ? HERO_VISUAL_OPTIONS : ENEMY_VISUAL_OPTIONS;
    const visualOptionsHtml = visualList
      .map(
        (opt) =>
          `<option value="${opt.id}"${(cfg.visualType || cfg.id) === opt.id ? ' selected' : ''}>${escapeHtml(opt.label)}</option>`
      )
      .join('');
    const accOptionsHtml = CHARACTER_ACCESSORY_OPTIONS.map(
      (opt) =>
        `<option value="${opt.id}"${(cfg.accessory || 'none') === opt.id ? ' selected' : ''}>${escapeHtml(opt.label)}</option>`
    ).join('');

    const extraFieldsHtml = isHero
      ? `
          <div class="editor-field">
            <label for="edCost">소환 보급 비용 (1~50)</label>
            <input id="edCost" type="number" min="1" max="50" step="1" value="${cfg.cost}" />
          </div>
          <div class="editor-field">
            <label for="edMaxHp">기본 체력 HP</label>
            <input id="edMaxHp" type="number" min="30" max="99999" step="10" value="${cfg.maxHp}" />
          </div>
          <div class="editor-field">
            <label for="edAtk">기본 공격력 ATK</label>
            <input id="edAtk" type="number" min="1" max="9999" step="1" value="${cfg.atk}" />
          </div>
          <div class="editor-field">
            <label for="edDef">기본 방어력 DEF</label>
            <input id="edDef" type="number" min="0" max="999" step="1" value="${cfg.def}" />
          </div>
          <div class="editor-field">
            <label for="edHeal">기본 치료력 HEAL</label>
            <input id="edHeal" type="number" min="0" max="9999" step="2" value="${cfg.heal}" />
          </div>
          <div class="editor-field">
            <label for="edRange">사거리 (50~560)</label>
            <input id="edRange" type="number" min="50" max="560" step="10" value="${cfg.range}" />
          </div>
          <div class="editor-field">
            <label for="edBlockCount">기본 저지 수 (1~9)</label>
            <input id="edBlockCount" type="number" min="1" max="9" step="1" value="${cfg.blockCount}" />
          </div>
          <div class="editor-field">
            <label>병과 ID</label>
            <input type="text" value="${escapeHtml(id)}" disabled />
          </div>
          <div class="editor-field full-span">
            <label for="edDesc">병과 소개</label>
            <input id="edDesc" type="text" maxlength="160" value="${escapeHtml(guide.bio || '')}" />
          </div>
        `
      : `
          <div class="editor-field">
            <label for="edRadius">캐릭터 크기 (12~48)</label>
            <input id="edRadius" type="number" min="12" max="48" step="1" value="${cfg.radius}" />
          </div>
          <div class="editor-field">
            <label for="edMaxHp">기본 체력 HP</label>
            <input id="edMaxHp" type="number" min="10" max="999999" step="10" value="${cfg.maxHp}" />
          </div>
          <div class="editor-field">
            <label for="edAtk">기본 공격력 ATK</label>
            <input id="edAtk" type="number" min="1" max="99999" step="1" value="${cfg.atk}" />
          </div>
          <div class="editor-field">
            <label for="edDef">기본 방어력 DEF</label>
            <input id="edDef" type="number" min="0" max="9999" step="1" value="${cfg.def}" />
          </div>
          <div class="editor-field">
            <label for="edSpeed">이동 속도 (8~220)</label>
            <input id="edSpeed" type="number" min="8" max="220" step="2" value="${cfg.speed}" />
          </div>
          <div class="editor-field">
            <label for="edRange">사거리 (20~420)</label>
            <input id="edRange" type="number" min="20" max="420" step="5" value="${cfg.range}" />
          </div>
          <div class="editor-field">
            <label for="edRangedResist">원거리 저항 % (0~90)</label>
            <input id="edRangedResist" type="number" min="0" max="90" step="5" value="${Math.round((cfg.rangedResist || 0) * 100)}" />
          </div>
          <div class="editor-field">
            <label for="edBlockWeight">저지 소모 (1~5)</label>
            <input id="edBlockWeight" type="number" min="1" max="5" step="1" value="${cfg.blockWeight}" />
          </div>
          <div class="editor-field">
            <label for="edGoldReward">기본 자금 보상 ($)</label>
            <input id="edGoldReward" type="number" min="1" max="99999" step="5" value="${cfg.goldReward}" />
          </div>
          <div class="editor-field full-span">
            <label for="edDesc">도감 설명</label>
            <input id="edDesc" type="text" maxlength="160" value="${escapeHtml(guide.desc || '')}" />
          </div>
        `;

    const panel = document.createElement('div');
    panel.className = 'enemy-editor-panel';
    panel.innerHTML = `
      <div class="editor-header">
        <div class="editor-title">✏️ 캐릭터 커스텀 편집 — ${escapeHtml(cfg.emoji)} ${escapeHtml(cfg.name)} (${isHero ? '아군 현대 병과' : cfg.isBoss ? '적군 보스 병기' : '적군 병기'})</div>
        <button type="button" class="mini-action-btn" id="editorBackTopBtn">← 도감 목록</button>
      </div>

      <div class="editor-layout">
        <div class="editor-preview-box">
          <canvas class="editor-preview-canvas" id="editorPreviewCanvas" width="132" height="132"></canvas>
          <div class="editor-preview-name" id="editorPreviewName">${escapeHtml(cfg.emoji)} ${escapeHtml(cfg.name)}</div>
          <div class="bestiary-toolbar-note" id="editorPreviewMeta"></div>
          <div class="editor-image-status" id="editorImageStatus"></div>

          <div class="editor-bg-tools${pendingImageDataUrl ? '' : ' hidden'}" id="editorBgTools">
            <div class="bg-mode-row">
              <button type="button" class="bg-mode-btn" data-bg-mode="autoCutout">✂️ 누끼</button>
              <button type="button" class="bg-mode-btn" data-bg-mode="circle">⭕ 원형</button>
              <button type="button" class="bg-mode-btn active" data-bg-mode="original">🖼️ 원본</button>
            </div>
            <div class="bg-slider-row">
              <label for="edBgTolerance"><span>배경 제거 민감도</span><span id="edBgTolVal">38</span></label>
              <input id="edBgTolerance" type="range" min="10" max="90" step="2" value="38" />
            </div>
            <div class="bg-extra-row">
              <button type="button" class="mini-action-btn" id="edWandToggleBtn">🪄 클릭 지우개</button>
              <button type="button" class="mini-action-btn" id="edWandUndoBtn" disabled>↩️ 되돌리기</button>
            </div>
            <button type="button" class="mini-action-btn ai-btn" id="edAiCutoutBtn">🤖 AI 정밀 누끼 (복잡한 사진)</button>
            <div class="ai-progress-text" id="edAiProgress"></div>
          </div>

          <div class="editor-image-tip">외부 사진·그림 불러올 시 바탕 자동 제거<br />남은 바탕은 클릭 지우개·AI 누끼로 정리</div>
        </div>

        <div class="editor-form-grid">
          <div class="editor-field">
            <label for="edName">캐릭터 이름</label>
            <input id="edName" type="text" maxlength="20" value="${escapeHtml(cfg.name)}" />
          </div>
          <div class="editor-field">
            <label for="edEmoji">아이콘 (이모지)</label>
            <input id="edEmoji" type="text" maxlength="4" value="${escapeHtml(cfg.emoji)}" />
          </div>
          <div class="editor-field">
            <label for="edColor">테마 색상</label>
            <input id="edColor" type="color" value="${escapeHtml(isValidHexColor(cfg.color) ? cfg.color : '#38bdf8')}" />
          </div>
          <div class="editor-field">
            <label for="edVisualType">기본 외형 모델</label>
            <select id="edVisualType">${visualOptionsHtml}</select>
          </div>
          <div class="editor-field">
            <label for="edAccessory">특수 장식 · 오라</label>
            <select id="edAccessory">${accOptionsHtml}</select>
          </div>
          ${extraFieldsHtml}
        </div>
      </div>

      <div class="editor-actions">
        <div class="editor-actions-left">
          <button type="button" class="mini-action-btn" id="editorExportPngBtn">🖼️ 그림 파일로 저장 (.png)</button>
          <button type="button" class="mini-action-btn edit-btn" id="editorImportImgBtn">📂 수정한 그림/사진 불러오기</button>
          <input type="file" id="editorImportImgInput" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml,image/*" style="display:none;" />
          <button type="button" class="mini-action-btn" id="editorClearImgBtn">🧹 기본 그림으로</button>
          <button type="button" class="mini-action-btn danger-btn" id="editorResetOneBtn">↺ 전체 기본값 복원</button>
        </div>
        <div class="editor-actions-right">
          <button type="button" class="mini-action-btn" id="editorCancelBtn">← 취소</button>
          <button type="button" class="mini-action-btn edit-btn" id="editorSaveBtn">💾 이 캐릭터 저장 · 게임 적용</button>
        </div>
      </div>
    `;

    container.innerHTML = '';
    container.appendChild(panel);

    const q = (sel) => panel.querySelector(sel);
    const previewCanvas = q('#editorPreviewCanvas');
    const previewName = q('#editorPreviewName');
    const previewMeta = q('#editorPreviewMeta');
    const imageStatus = q('#editorImageStatus');
    const bgToolsBox = q('#editorBgTools');
    const bgTolInput = q('#edBgTolerance');
    const bgTolVal = q('#edBgTolVal');
    const wandToggleBtn = q('#edWandToggleBtn');
    const wandUndoBtn = q('#edWandUndoBtn');
    const aiCutoutBtn = q('#edAiCutoutBtn');
    const aiProgressEl = q('#edAiProgress');
    const bgModeBtns = Array.from(panel.querySelectorAll('[data-bg-mode]'));

    const readDraft = () => {
      if (isHero) {
        return this.sanitizeHeroDraft(id, {
          name: q('#edName').value,
          emoji: q('#edEmoji').value,
          color: q('#edColor').value,
          visualType: q('#edVisualType').value,
          accessory: q('#edAccessory').value,
          cost: Number(q('#edCost').value),
          maxHp: Number(q('#edMaxHp').value),
          atk: Number(q('#edAtk').value),
          def: Number(q('#edDef').value),
          heal: Number(q('#edHeal').value),
          range: Number(q('#edRange').value),
          blockCount: Number(q('#edBlockCount').value),
          bio: q('#edDesc').value
        });
      }
      return this.sanitizeEnemyDraft(id, {
        name: q('#edName').value,
        emoji: q('#edEmoji').value,
        color: q('#edColor').value,
        visualType: q('#edVisualType').value,
        accessory: q('#edAccessory').value,
        radius: Number(q('#edRadius').value),
        maxHp: Number(q('#edMaxHp').value),
        atk: Number(q('#edAtk').value),
        def: Number(q('#edDef').value),
        speed: Number(q('#edSpeed').value),
        range: Number(q('#edRange').value),
        rangedResist: Number(q('#edRangedResist').value) / 100,
        blockWeight: Number(q('#edBlockWeight').value),
        goldReward: Number(q('#edGoldReward').value),
        desc: q('#edDesc').value
      });
    };

    const syncBgToolsUi = () => {
      bgToolsBox.classList.toggle('hidden', !pendingImageDataUrl);
      bgModeBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.bgMode === bgMode));
      wandToggleBtn.classList.toggle('wand-on', wandMode);
      wandToggleBtn.textContent = wandMode ? '🪄 지우개 ON (클릭)' : '🪄 클릭 지우개';
      wandUndoBtn.disabled = wandUndoStack.length === 0;
      previewCanvas.classList.toggle('wand-active', Boolean(wandMode && pendingImageDataUrl));
    };

    const updatePreview = () => {
      const draft = readDraft();
      previewName.textContent = `${draft.emoji} ${draft.name}`;
      previewMeta.textContent = isHero
        ? `보급 ${draft.cost} · HP ${draft.maxHp} · ATK ${draft.atk} · 저지 ${draft.blockCount}`
        : `크기 ${draft.radius} · HP ${draft.maxHp} · ATK ${draft.atk} · 저항 ${Math.round(draft.rangedResist * 100)}%`;

      if (!pendingImageDataUrl) {
        imageStatus.textContent = '🎨 기본 일러스트 사용 중';
      } else if (bgMode === 'ai') {
        imageStatus.textContent = '🤖 AI 정밀 누끼 적용됨';
      } else if (bgMode === 'circle') {
        imageStatus.textContent = '⭕ 원형 프레임 적용됨';
      } else if (bgMode === 'autoCutout') {
        imageStatus.textContent = '✂️ 자동 누끼 적용됨';
      } else {
        imageStatus.textContent = '🖼️ 커스텀 그림 적용됨';
      }
      imageStatus.classList.toggle('has-image', Boolean(pendingImageDataUrl));
      syncBgToolsUi();

      if (wandMode && workCanvas) {
        const pctx = previewCanvas.getContext('2d');
        if (pctx) {
          pctx.setTransform(1, 0, 0, 1, 0, 0);
          pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
          pctx.drawImage(workCanvas, 0, 0, previewCanvas.width, previewCanvas.height);
        }
        return;
      }

      if (isHero) {
        this.game.renderer.renderHeroPortrait(previewCanvas, id, {
          ...draft,
          overrideImageEl: pendingImageEl || null,
          useNoCustomImage: !pendingImageDataUrl
        });
      } else {
        this.game.renderer.renderEnemyPortrait(previewCanvas, {
          ...draft,
          id,
          isBoss: Boolean(cfg.isBoss),
          overrideImageEl: pendingImageEl || null,
          useNoCustomImage: !pendingImageDataUrl
        });
      }
    };

    const commitWorkCanvas = async (nextCanvas) => {
      workCanvas = nextCanvas;
      pendingImageDataUrl = workCanvas.toDataURL('image/png');
      pendingImageEl = (await this.decodeImageElement(pendingImageDataUrl)) || pendingImageEl;
      updatePreview();
    };

    const rebuildFromSourceByMode = async (mode) => {
      if (!sourceCanvas) return;
      bgMode = mode;
      wandUndoStack = [];
      let nextCanvas;
      if (mode === 'autoCutout') {
        nextCanvas = this.applyAutoBgRemovalCanvas(sourceCanvas, bgTolerance);
      } else if (mode === 'circle') {
        nextCanvas = this.applyCircleTokenCanvas(sourceCanvas, q('#edColor').value);
      } else {
        nextCanvas = this.cloneCanvas(sourceCanvas);
      }
      await commitWorkCanvas(nextCanvas);
    };

    panel.querySelectorAll('.editor-form-grid input, .editor-form-grid select').forEach((el) => {
      el.addEventListener('input', () => {
        if (el.id === 'edColor' && bgMode === 'circle' && sourceCanvas) {
          rebuildFromSourceByMode('circle');
          return;
        }
        updatePreview();
      });
      el.addEventListener('change', updatePreview);
    });

    bgModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (aiBusy || !sourceCanvas) return;
        aiProgressEl.textContent = '';
        rebuildFromSourceByMode(btn.dataset.bgMode);
      });
    });

    bgTolInput.addEventListener('input', () => {
      bgTolerance = Number(bgTolInput.value) || 38;
      bgTolVal.textContent = String(bgTolerance);
      if (bgMode === 'autoCutout' && sourceCanvas && !aiBusy) {
        rebuildFromSourceByMode('autoCutout');
      }
    });

    wandToggleBtn.addEventListener('click', () => {
      if (!workCanvas || aiBusy) return;
      wandMode = !wandMode;
      updatePreview();
      if (wandMode) this.game.showToast('🪄 미리보기에서 지울 배경 부분을 클릭하세요!');
    });

    wandUndoBtn.addEventListener('click', async () => {
      if (wandUndoStack.length === 0 || aiBusy) return;
      await commitWorkCanvas(wandUndoStack.pop());
      this.game.showToast('↩️ 클릭 지우개 직전 단계로 되돌렸습니다.');
    });

    previewCanvas.addEventListener('click', async (e) => {
      if (!wandMode || !workCanvas || aiBusy) return;
      const rect = previewCanvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const px = ((e.clientX - rect.left) / rect.width) * workCanvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * workCanvas.height;
      const snapshot = this.cloneCanvas(workCanvas);
      const res = this.applyMagicWandAtCanvas(workCanvas, px, py, bgTolerance);
      if (res.erased > 0) {
        wandUndoStack.push(snapshot);
        if (wandUndoStack.length > 15) wandUndoStack.shift();
        await commitWorkCanvas(workCanvas);
      } else {
        this.game.showToast('이미 투명한 영역입니다. 지울 배경 색상을 클릭해 주세요.');
      }
    });

    aiCutoutBtn.addEventListener('click', async () => {
      if (!sourceCanvas || aiBusy) return;
      aiBusy = true;
      aiCutoutBtn.disabled = true;
      wandMode = false;
      updatePreview();
      try {
        const aiRes = await this.runAiBackgroundRemoval(sourceCanvas, (msg) => {
          aiProgressEl.textContent = msg;
        });
        bgMode = 'ai';
        wandUndoStack = [];
        workCanvas = aiRes.canvas;
        pendingImageDataUrl = aiRes.dataUrl;
        pendingImageEl = aiRes.imageEl;
        this.game.sound.playUpgrade();
        this.game.showToast('🤖 AI 정밀 누끼 완료! 저장 버튼을 눌러 적용하세요.');
      } catch (err) {
        const msg = err && err.message ? err.message : 'AI 누끼 처리에 실패했습니다.';
        aiProgressEl.textContent = `⚠️ ${msg}`;
        this.game.showToast(`⚠️ ${msg}`);
      } finally {
        aiBusy = false;
        aiCutoutBtn.disabled = false;
        updatePreview();
      }
    });

    const backToList = () => {
      this.editingTarget = null;
      this.game.renderMenuTab(isHero ? 'heroes' : 'enemies');
    };
    q('#editorBackTopBtn').addEventListener('click', backToList);
    q('#editorCancelBtn').addEventListener('click', backToList);

    q('#editorSaveBtn').addEventListener('click', async () => {
      if (aiBusy) return;
      if (isHero) {
        await this.saveSingleCustomHero(id, readDraft(), pendingImageDataUrl);
      } else {
        await this.saveSingleCustomEnemy(id, readDraft(), pendingImageDataUrl);
      }
      backToList();
    });

    q('#editorClearImgBtn').addEventListener('click', () => {
      if (aiBusy) return;
      pendingImageDataUrl = null;
      pendingImageEl = null;
      sourceCanvas = null;
      workCanvas = null;
      wandMode = false;
      wandUndoStack = [];
      bgMode = 'original';
      aiProgressEl.textContent = '';
      updatePreview();
      this.game.showToast('🧹 기본 일러스트로 되돌렸습니다. 저장 버튼을 눌러 적용하세요.');
    });

    q('#editorResetOneBtn').addEventListener('click', async () => {
      if (aiBusy) return;
      if (isHero) {
        await this.resetSingleCustomHero(id);
      } else {
        await this.resetSingleCustomEnemy(id);
      }
      this.renderEditor(container, kind, id);
    });

    q('#editorExportPngBtn').addEventListener('click', () => {
      this.exportCharacterPng(kind, id, readDraft(), pendingImageEl);
    });

    const importInput = q('#editorImportImgInput');
    q('#editorImportImgBtn').addEventListener('click', () => {
      if (aiBusy) return;
      importInput.value = '';
      importInput.click();
    });
    importInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const res = await this.importImageFile(file);
        sourceCanvas = res.sourceCanvas;
        workCanvas = res.workCanvas;
        pendingImageDataUrl = res.dataUrl;
        pendingImageEl = res.imageEl;
        wandMode = false;
        wandUndoStack = [];
        bgMode = res.autoBgRemoved ? 'autoCutout' : 'original';
        aiProgressEl.textContent = '';
        updatePreview();
        if (res.autoBgRemoved) {
          this.game.showToast('✂️ 사각형 배경을 자동 제거했습니다! 남은 배경은 클릭 지우개·AI 누끼로 정리하세요.');
        } else {
          this.game.showToast('🖼️ 투명 PNG 불러오기 완료! 저장 버튼을 눌러 전장에 적용하세요.');
        }
      } catch (err) {
        this.game.showToast(`⚠️ ${err && err.message ? err.message : '그림 파일을 불러올 수 없습니다.'}`);
      }
    });

    updatePreview();
  }
}
