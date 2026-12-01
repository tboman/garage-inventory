import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

/**
 * Photo naming with Google Cloud Vision, through the suggestItemName function.
 * The photo is shrunk to about 1000px first: enough for Vision, small enough
 * to send quickly from a phone. Nothing here touches Drive.
 */

const SETTING_KEY = 'hp-auto-name';
const MAX_SIDE = 1024;

export const autoNameEnabled = () => {
  try { return localStorage.getItem(SETTING_KEY) !== 'off'; } catch { return true; }
};

export const setAutoNameEnabled = (on) => {
  try { localStorage.setItem(SETTING_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
};

export const loadBitmap = async (blob) => {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
};

// A JPEG no larger than MAX_SIDE on its long side, as base64 without the data: prefix.
export const shrinkToBase64 = async (blob) => {
  const bitmap = await loadBitmap(blob);
  const w = bitmap.width || bitmap.naturalWidth;
  const h = bitmap.height || bitmap.naturalHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
};

const callSuggest = httpsCallable(functions, 'suggestItemName');

// { name, description, tags }; name is null when Vision found nothing useful.
export const suggestFromPhoto = async (blob, placeName = '') => {
  const image = await shrinkToBase64(blob);
  const { data } = await callSuggest({ image, placeName });
  return {
    name: data && data.name ? data.name : null,
    description: (data && data.description) || '',
    tags: Array.isArray(data && data.tags) ? data.tags : [],
  };
};

// Plain words for the errors people can act on.
export const suggestErrorMessage = (err) => {
  const code = err && err.code;
  if (code === 'functions/resource-exhausted') return 'Photo naming has used up this month’s free allowance.';
  if (code === 'functions/unauthenticated') return 'Sign in again to name photos.';
  return 'Could not suggest a name right now.';
};
