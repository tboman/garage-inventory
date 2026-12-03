import React, { useState, useEffect } from 'react';
import { extractFileIdFromUrl } from '../driveApi';
import { getCachedGoogleToken, subscribeGoogleToken, getGoogleAccessToken, clearGoogleToken } from '../googleToken';
import { isLocalPhoto, getLocalPhoto, subscribeOutbox } from '../photoOutbox';

const blobCache = new Map();
// Object URLs for photos still waiting on this device, by local: path.
const localCache = new Map();

/** Shows a just-uploaded photo from the bytes already here, without fetching it back. */
export function rememberPhotoBlob(fileId, blob) {
  if (!blobCache.has(fileId)) blobCache.set(fileId, URL.createObjectURL(blob));
}

/**
 * The bytes of a photo, for sending a copy elsewhere (photo naming). Uses the
 * copy already loaded on screen when there is one. Throws when the photo is in
 * Drive and there is no Google token; it never opens a sign-in popup.
 */
export async function getPhotoBlob(src) {
  if (isLocalPhoto(src)) {
    const local = await getLocalPhoto(src);
    if (!local) throw new Error('That photo is not on this device.');
    return local;
  }
  const fileId = src ? extractFileIdFromUrl(src) : null;
  if (!fileId) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(String(res.status));
    return res.blob();
  }
  if (blobCache.has(fileId)) return (await fetch(blobCache.get(fileId))).blob();
  const token = getCachedGoogleToken();
  if (!token) throw new Error('Sign in with Google to use this photo.');
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(String(res.status));
  const blob = await res.blob();
  blobCache.set(fileId, URL.createObjectURL(blob));
  return blob;
}

/**
 * Stands in for a photo while there is no Google token. Tapping it signs in;
 * the new token then reloads every photo on screen at once. It sits inside
 * cards and tiles that open things when clicked, so it keeps the click to
 * itself.
 */
const SignInPlaceholder = ({ className, style }) => {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const signIn = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      // Called straight from the click, so the browser lets the popup open.
      // On phones this goes to Google and back instead.
      await getGoogleAccessToken({ mayLeavePage: true });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`hp-photo-signin${className ? ` ${className}` : ''}`}
      style={style}
      role="button"
      tabIndex={0}
      onClick={signIn}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') signIn(e); }}
      title="Sign in with Google to show photos"
      aria-label="Sign in with Google to show photos"
    >
      <i className={busy ? 'fas fa-circle-notch fa-spin' : 'fab fa-google'} aria-hidden="true"></i>
      <span className="hp-photo-signin-label">
        {busy ? 'Signing in…' : failed ? 'Try again' : 'Tap to show photo'}
      </span>
    </div>
  );
};

const DrivePhoto = ({ src, alt, ...props }) => {
  const [blobUrl, setBlobUrl] = useState(null);
  // null while loading or loaded, 'signin' without a usable token, 'error' otherwise.
  const [problem, setProblem] = useState(null);
  // Bumped whenever the Drive token changes, so signing in retries every image.
  const [tokenEpoch, setTokenEpoch] = useState(0);

  const fileId = src ? extractFileIdFromUrl(src) : null;

  useEffect(() => subscribeGoogleToken(() => setTokenEpoch(n => n + 1)), []);

  useEffect(() => {
    if (!fileId) return;

    if (blobCache.has(fileId)) {
      setBlobUrl(blobCache.get(fileId));
      setProblem(null);
      return;
    }

    // Rendering must never open a sign-in popup: a screen full of photos mounts
    // many of these at once, and a popup with no user gesture behind it is
    // blocked anyway. Show a placeholder the user can tap instead.
    const token = getCachedGoogleToken();
    if (!token) {
      setProblem('signin');
      return;
    }

    let cancelled = false;
    setProblem(null);

    (async () => {
      try {
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.status === 401) {
          // Google ended the token early. Dropping it turns every photo into
          // the sign-in placeholder and the banner back on.
          clearGoogleToken();
          return;
        }
        if (!res.ok) throw new Error(res.status);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        blobCache.set(fileId, url);
        if (!cancelled) setBlobUrl(url);
      } catch {
        if (!cancelled) setProblem('error');
      }
    })();

    return () => { cancelled = true; };
  }, [fileId, tokenEpoch]);

  // Non-Drive URL (legacy Firebase Storage) — use directly
  if (!fileId) {
    return <img src={src} alt={alt} {...props} />;
  }

  if (problem === 'signin') {
    return <SignInPlaceholder className={props.className} style={props.style} />;
  }

  if (problem === 'error') {
    return (
      <div className={`hp-photo-missing${props.className ? ` ${props.className}` : ''}`} style={props.style} title="This photo could not be loaded">
        <i className="fas fa-image" aria-hidden="true"></i>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className={`hp-photo-missing${props.className ? ` ${props.className}` : ''}`} style={props.style}>
        <i className="fas fa-circle-notch fa-spin" aria-hidden="true"></i>
      </div>
    );
  }

  return <img src={blobUrl} alt={alt} {...props} />;
};

/**
 * A photo taken on this device that is not in Drive yet. On other devices the
 * same path has nothing behind it until this one uploads it, so it says so.
 */
const LocalPhoto = ({ src, alt, ...props }) => {
  const [url, setUrl] = useState(() => localCache.get(src) || null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (localCache.has(src)) {
        setUrl(localCache.get(src));
        return;
      }
      const blob = await getLocalPhoto(src).catch(() => null);
      if (cancelled) return;
      if (!blob) {
        setMissing(true);
        return;
      }
      const next = URL.createObjectURL(blob);
      localCache.set(src, next);
      setUrl(next);
      setMissing(false);
    };
    load();
    // Keeps showing the copy it has after the upload removes the job; the
    // item's path changes to the Drive one moments later.
    const unsubscribe = subscribeOutbox(() => { if (!localCache.has(src)) load(); });
    return () => { cancelled = true; unsubscribe(); };
  }, [src]);

  if (url) return <img src={url} alt={alt} {...props} />;
  return (
    <div
      className={`hp-photo-missing${props.className ? ` ${props.className}` : ''}`}
      style={props.style}
      title={missing ? 'Not uploaded yet from the device that took it' : undefined}
    >
      <i className={missing ? 'fas fa-cloud-arrow-up' : 'fas fa-circle-notch fa-spin'} aria-hidden="true"></i>
    </div>
  );
};

const DriveImage = (props) => (isLocalPhoto(props.src) ? <LocalPhoto {...props} /> : <DrivePhoto {...props} />);

export default DriveImage;
