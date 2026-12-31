/*
 * X GIF Extractor - local MP4 -> GIF conversion.
 *
 * Runs only in the extension's offscreen document.  Chrome decodes frames
 * from the original X MP4 with a <video> element; the bundled MIT-licensed
 * modern-gif encoder then quantises and encodes them entirely on this
 * machine.  No network request is made here beyond the caller's fetch of the
 * allow-listed video.twimg.com original.
 */
(function (root) {
  'use strict';

  const shared = root.XGifShared;
  const GIF_FPS = 15;
  const MAX_FRAMES = 1800; // 120 s at 15 fps; protects memory on pathological input
  const SEEK_TIMEOUT_MS = 15000;

  function waitForEvent(target, eventName, errorNames, timeoutMs) {
    return new Promise((resolve, reject) => {
      let timer = 0;
      const cleanup = () => {
        window.clearTimeout(timer);
        target.removeEventListener(eventName, onSuccess);
        for (const name of errorNames) target.removeEventListener(name, onError);
      };
      const onSuccess = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('VIDEO_DECODE_FAILED'));
      };
      target.addEventListener(eventName, onSuccess);
      for (const name of errorNames) target.addEventListener(name, onError);
      timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('VIDEO_TIMEOUT'));
      }, timeoutMs || SEEK_TIMEOUT_MS);
    });
  }

  async function ensureFrame(video) {
    if (video.readyState >= 2) return;
    await waitForEvent(video, 'loadeddata', ['error'], SEEK_TIMEOUT_MS);
  }

  async function seekTo(video, time) {
    await ensureFrame(video);
    if (Math.abs(video.currentTime - time) < 0.0005) return;
    const seeked = waitForEvent(video, 'seeked', ['error'], SEEK_TIMEOUT_MS);
    video.currentTime = time;
    await seeked;
    await ensureFrame(video);
  }

  /**
   * Convert an MP4 Blob into an animated GIF.
   *
   * @param {Blob} blob original MP4 bytes
   * @param {{onProgress?: (ratio: number) => void}} [options]
   * @returns {Promise<Uint8Array>} GIF89a bytes
   */
  async function convertMp4BlobToGif(blob, options) {
    const opts = options || {};
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const modernGif = root.modernGif;
    if (!modernGif || typeof modernGif.Encoder !== 'function') {
      throw new Error('ENCODER_UNAVAILABLE');
    }
    if (typeof Blob !== 'function' || !(blob instanceof Blob) || blob.size === 0) {
      throw new Error('INVALID_INPUT');
    }

    const objectUrl = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.style.position = 'fixed';
    video.style.left = '-10000px';
    video.style.top = '0';
    video.style.width = '1px';
    video.style.height = '1px';
    video.style.opacity = '0';
    document.body.appendChild(video);

    try {
      video.src = objectUrl;
      video.load();
      await waitForEvent(video, 'loadedmetadata', ['error'], SEEK_TIMEOUT_MS);

      const duration = Number(video.duration);
      const width = Number(video.videoWidth);
      const height = Number(video.videoHeight);
      if (!Number.isFinite(duration) || duration <= 0 ||
          !Number.isInteger(width) || !Number.isInteger(height) ||
          width <= 0 || height <= 0 || width > 65535 || height > 65535) {
        throw new Error('INVALID_VIDEO');
      }

      let frameCount = Math.max(1, Math.round(duration * GIF_FPS));
      if (frameCount > MAX_FRAMES) throw new Error('VIDEO_TOO_LONG');
      frameCount = Math.min(frameCount, MAX_FRAMES);
      const delays = shared.computeGifFrameDelays(frameCount, GIF_FPS);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
      if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

      const encoder = new modernGif.Encoder({
        width,
        height,
        maxColors: 255,
        colorTableSize: 256,
        looped: true,
        loopCount: 0
      });

      if (onProgress) onProgress(0);
      await seekTo(video, 0);
      for (let i = 0; i < frameCount; i += 1) {
        const time = Math.min(i / GIF_FPS, Math.max(0, duration - 0.001));
        if (i > 0) await seekTo(video, time);
        ctx.drawImage(video, 0, 0, width, height);
        const image = ctx.getImageData(0, 0, width, height);
        await encoder.encode({ data: image.data, delay: delays[i] });
        if (onProgress) onProgress((i + 1) / frameCount);
      }

      const buffer = await encoder.flush('arrayBuffer');
      return new Uint8Array(buffer);
    } finally {
      try {
        video.pause();
      } catch (_) {
        // ignore
      }
      video.removeAttribute('src');
      try {
        video.load();
      } catch (_) {
        // ignore
      }
      if (video.parentNode) video.parentNode.removeChild(video);
      URL.revokeObjectURL(objectUrl);
    }
  }

  root.XGifConverter = {
    GIF_FPS,
    MAX_FRAMES,
    convertMp4BlobToGif
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
