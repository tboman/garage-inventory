import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import 'bootstrap/dist/css/bootstrap.min.css';
import './App.css';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { watchItems, onWriteError, fetchSharedWithMe, createItem, createItems, updateItems as apiUpdateItems, uploadPhoto, movePhotoToNewItem, updateItem as apiUpdateItem, moveItem as apiMoveItem, deleteItem as apiDeleteItem, placeItem as apiPlaceItem, unplaceItem as apiUnplaceItem } from './api';
import ErrorAlert from './components/ErrorAlert';
import LoginScreen from './components/LoginScreen';
import { STATIC_HOME_SHOWN } from './staticHome';
import BrowseMode from './components/BrowseMode';
import ManageView from './components/ManageView';
import SharingSection from './components/SharingSection';
import SettingsSection from './components/SettingsSection';
import OperationsSection from './components/OperationsSection';
import { isModerator } from './moderationApi';
import InsuranceReportSheet from './components/InsuranceReportSheet';
import { downloadCsv } from './itemFields';
import { Sidebar, TabBar } from './components/Shell';
import { titleOf } from './components/ui';
import { hasValidGoogleToken, subscribeGoogleToken, getGoogleAccessToken } from './googleToken';
import { autoNameEnabled, suggestFromPhoto } from './photoSuggest';
import { getPhotoBlob } from './components/DriveImage';
import { useAuth } from './contexts/AuthContext';
import { readLabelParam, clearLabelParam, itemWithLabel } from './labelCodes';
import useMediaQuery, { WIDE, XWIDE } from './useMediaQuery';
import useTheme from './useTheme';
import useOnline from './useOnline';
import { syncPhotos, setNamingHandler } from './photoSync';
import { subscribeOutbox, countWaitingPhotos, setLocalPhotoNaming } from './photoOutbox';

// Adds items unless they are already there: the live listener can deliver a
// new item before the code that made it adds it.
const withItems = (prev, added) => {
  const have = new Set(prev.map(i => i.id));
  const fresh = added.filter(i => !have.has(i.id));
  return fresh.length ? [...prev, ...fresh] : prev;
};

// The modes live in the URL so a browse position survives a refresh and the
// browser back button walks back up the containers you drilled into.
function readView() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  return {
    // 'moderation' is the old name of Operations, in addresses saved before.
    view: view === 'moderation' ? 'operations' : ['browse', 'sharing', 'settings', 'operations'].includes(view) ? view : 'manage',
    at: params.get('at') || null,
  };
}

function writeView(view, at, { replace = false } = {}) {
  const params = new URLSearchParams(window.location.search);
  params.delete('id');
  params.delete('label');
  if (view === 'browse') {
    params.set('view', 'browse');
    if (at) params.set('at', at);
    else params.delete('at');
  } else if (view === 'sharing' || view === 'settings') {
    params.set('view', view);
    params.delete('at');
  } else {
    params.delete('view');
    params.delete('at');
  }
  const qs = params.toString();
  const url = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', url);
}

const Spinner = ({ label }) => (
  <div className="hp-loading">
    <span className="spinner-border" role="status" aria-label={label || 'Loading'}></span>
    {label && <p>{label}</p>}
  </div>
);

function App() {
  const { user, authLoading, logOut, signInError, clearSignInError, refreshProfile } = useAuth();
  const isWide = useMediaQuery(WIDE);
  const isXWide = useMediaQuery(XWIDE);
  const { preference: themePreference, setPreference: setThemePreference, theme } = useTheme();
  const isDark = theme === 'dark';

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // A Drive reconnect on a phone goes to Google and back; say so if it failed.
  useEffect(() => {
    if (user && signInError) {
      setError(signInError);
      clearSignInError();
    }
  }, [user, signInError, clearSignInError]);
  const [focusItemId, setFocusItemId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('id') || null;
  });
  const [viewMode, setViewMode] = useState(() => readView().view);
  const [browseAt, setBrowseAt] = useState(() => readView().at);
  // null while looking at your own inventory; otherwise the owner whose
  // inventory is on screen, which is always read only.
  const [activeOwner, setActiveOwner] = useState(null);
  const [sharedWithMe, setSharedWithMe] = useState([]);
  const [loadingShared, setLoadingShared] = useState(true);
  const [driveConnected, setDriveConnected] = useState(() => hasValidGoogleToken());
  // A blank label that was scanned but is not on anything yet; ManageView asks
  // which box it is on.
  const [pendingLabel, setPendingLabel] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const online = useOnline();
  // Changes made on this device that have not reached the server yet, and
  // photos waiting to go to Drive.
  const [pendingWrites, setPendingWrites] = useState(false);
  const [waitingPhotos, setWaitingPhotos] = useState(0);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setPendingWrites(false);
    let first = true;
    // Live, and from the copy on this device when offline.
    const unsubscribe = watchItems(activeOwner ? activeOwner.uid : user.uid, (data, meta) => {
      // Nothing on this device yet (first visit): wait for the server rather
      // than show an empty inventory, unless there is no connection to wait for.
      if (first && meta.fromCache && data.length === 0 && navigator.onLine !== false) return;
      setItems(data);
      setPendingWrites(!activeOwner && meta.pendingWrites);
      if (!first) return;
      first = false;
      setLoading(false);
      // Opened by scanning a blank label: show what it is stuck on, or ask.
      const code = activeOwner ? null : readLabelParam();
      if (!code) return;
      const onItem = itemWithLabel(data, code);
      if (onItem) {
        setFocusItemId(onItem.id);
        clearLabelParam();
      } else {
        setPendingLabel(code);
      }
    }, (err) => {
      setError(`Failed to load items: ${err.message}`);
      setLoading(false);
    });
    return unsubscribe;
  }, [user, activeOwner]);

  // A change the server refused: Firestore has already undone it here.
  useEffect(() => {
    onWriteError(err => setError(`A change could not be saved: ${err.message}`));
  }, []);

  // Photos taken on this device go to Drive whenever there is a connection
  // and a Google token: on opening, on reconnecting, on signing in to Google,
  // and when a photo is added.
  useEffect(() => {
    if (!user) return undefined;
    const refresh = () => {
      countWaitingPhotos(user.uid).then(setWaitingPhotos).catch(() => {});
    };
    const onChange = () => {
      refresh();
      syncPhotos();
    };
    onChange();
    window.addEventListener('online', onChange);
    const offOutbox = subscribeOutbox(refresh);
    const offToken = subscribeGoogleToken(onChange);
    return () => {
      window.removeEventListener('online', onChange);
      offOutbox();
      offToken();
    };
  }, [user]);

  // The sidebar lists shared inventories wherever you are, so load them once.
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    setLoadingShared(true);
    fetchSharedWithMe()
      .then(list => { if (!cancelled) setSharedWithMe(list); })
      .catch(err => {
        // Offline this is expected; the list fills in on the next visit online.
        if (!cancelled && navigator.onLine !== false) setError(`Failed to load inventories shared with you: ${err.message}`);
      })
      .finally(() => { if (!cancelled) setLoadingShared(false); });
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    const onPop = () => {
      const next = readView();
      setViewMode(next.view);
      setBrowseAt(next.at);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // The Drive token lapses on a timer rather than an event, so poll alongside
  // the subscription to catch the moment photos stop being loadable.
  useEffect(() => {
    const check = () => setDriveConnected(hasValidGoogleToken());
    check();
    const timer = setInterval(check, 30000);
    const unsubscribe = subscribeGoogleToken(check);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);

  // Keep the page behind overscroll the same colour as the app (useTheme
  // handles the browser chrome colour).
  useEffect(() => {
    document.body.classList.add('hp-body');
    return () => document.body.classList.remove('hp-body');
  }, []);

  const handleError = useCallback((message) => {
    setError(message);
  }, []);

  const getDescendantIds = useCallback((id, itemsList) => {
    const children = itemsList.filter(item => item.locationId === id);
    return children.reduce((acc, child) => [...acc, child.id, ...getDescendantIds(child.id, itemsList)], []);
  }, []);

  const addItem = async ({ name, locationId, description, tags = [], photos = [], draft = false, labelCodes = [] }) => {
    try {
      // New items go to the top of their location, so the thing you just added
      // is the thing you are looking at. order is only a sort key, so running
      // negative as items are added is fine.
      const siblings = items.filter(i => i.locationId === locationId);
      const newOrder = siblings.length > 0
        ? Math.min(...siblings.map(s => s.order)) - 1
        : 0;

      const created = await createItem({
        name,
        locationId,
        description,
        ...(tags.length > 0 ? { tags } : {}),
        ...(draft ? { draft: true } : {}),
        ...(labelCodes.length > 0 ? { labelCodes } : {}),
        order: newOrder,
        photos,
      });
      setItems(prev => withItems(prev, [created]));
      return created;
    } catch (err) {
      setError(`Failed to add item: ${err.message}`);
      return null;
    }
  };

  // Photo items: one photo each, an automatic name, and draft: true until
  // someone gives them real details. The name is what browsing shows when the
  // photo cannot load (shared inventories, Drive disconnected).
  const nextPhotoNames = (locationId, count) => {
    const container = locationId ? items.find(i => i.id === locationId) : null;
    const base = container ? `${container.name} photo ` : 'Photo ';
    let n = 0;
    for (const i of items) {
      if (i.locationId !== locationId || !i.name.startsWith(base)) continue;
      const rest = i.name.slice(base.length);
      if (/^[0-9]+$/.test(rest)) n = Math.max(n, Number(rest));
    }
    return Array.from({ length: count }, (_, k) => `${base}${n + k + 1}`);
  };

  // The latest items, for work that finishes after the render that started it.
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // A typed or dictated list, one item per entry ({ name, quantity }, or just
  // a name), at the top of the place in the order given. One write, so the
  // list lands whole or not at all.
  const addItems = async (entries, locationId, { tags = [] } = {}) => {
    try {
      const siblings = itemsRef.current.filter(i => i.locationId === locationId);
      const top = siblings.length > 0 ? Math.min(...siblings.map(s => s.order)) : 0;
      const created = await createItems(entries.map((entry, k) => {
        const { name, quantity = 1 } = typeof entry === 'string' ? { name: entry } : entry;
        return {
          name,
          locationId,
          description: '',
          ...(quantity > 1 ? { quantity } : {}),
          ...(tags.length > 0 ? { tags } : {}),
          order: top - entries.length + k,
          photos: [],
        };
      }));
      setItems(prev => withItems(prev, created));
      return created;
    } catch (err) {
      setError(`Failed to add items: ${err.message}`);
      return [];
    }
  };

  const finishLabel = useCallback(() => {
    setPendingLabel(null);
    clearLabelParam();
  }, []);

  // Gives a new photo item the name, notes and tags Cloud Vision suggests,
  // unless it has been renamed or sorted meanwhile. It stays a photo item, so
  // the suggestion is checked when sorting. Any failure keeps "… photo N".
  const nameFromPhoto = async (itemId, autoName, blob, locationId) => {
    try {
      const place = locationId ? itemsRef.current.find(i => i.id === locationId) : null;
      const suggestion = await suggestFromPhoto(blob, place ? place.name : '');
      if (!suggestion.name) return;
      const current = itemsRef.current.find(i => i.id === itemId);
      if (!current || !current.draft || current.name !== autoName) return;
      const fields = { name: suggestion.name };
      if (!current.description && suggestion.description) fields.description = suggestion.description;
      if ((!current.tags || current.tags.length === 0) && suggestion.tags.length > 0) fields.tags = suggestion.tags;
      setItems(prev => prev.map(i => (i.id === itemId ? { ...i, ...fields } : i)));
      await apiUpdateItem(itemId, fields);
    } catch (err) {
      console.warn('Photo naming skipped:', err.code || err.message);
    }
  };

  // Photos added offline are named once they are uploaded (photoSync).
  const nameFromPhotoRef = useRef(nameFromPhoto);
  nameFromPhotoRef.current = nameFromPhoto;
  useEffect(() => {
    setNamingHandler(({ itemId, autoName, locationId }, blob) =>
      nameFromPhotoRef.current(itemId, autoName, blob, locationId));
  }, []);

  // Adds each photo as a photo item. The photo is kept on this device and sent
  // to Drive in the background, one at a time, so this works offline too.
  const addPhotoItems = async (files, locationId, onProgress) => {
    const names = nextPhotoNames(locationId, files.length);
    const created = [];
    for (let k = 0; k < files.length; k++) {
      if (onProgress) onProgress(k, files.length);
      try {
        const { path } = await uploadPhoto(files[k]);
        const item = await addItem({ name: names[k], locationId, description: '', photos: [path], draft: true });
        if (item) {
          created.push(item);
          if (autoNameEnabled()) {
            if (navigator.onLine !== false) {
              // Not awaited: the next photo is added while this one is being named.
              nameFromPhoto(item.id, names[k], files[k], locationId);
            } else {
              setLocalPhotoNaming(path, { itemId: item.id, autoName: names[k], locationId }).catch(() => {});
            }
          }
        }
      } catch (err) {
        setError(`Failed to add photo: ${err.message}`);
        break;
      }
    }
    if (onProgress) onProgress(files.length, files.length);
    return created;
  };

  // Turns one of an item's photos into a photo item inside it.
  const splitPhoto = async (fromId, photoPath) => {
    const [name] = nextPhotoNames(fromId, 1);
    const siblings = items.filter(i => i.locationId === fromId);
    const order = siblings.length > 0 ? Math.min(...siblings.map(s => s.order)) - 1 : 0;
    try {
      const created = await movePhotoToNewItem(fromId, photoPath, {
        name, locationId: fromId, description: '', order, draft: true,
      });
      setItems(prev => withItems(
        prev.map(i => (i.id === fromId ? { ...i, photos: (i.photos || []).filter(ph => ph !== photoPath) } : i)),
        [created],
      ));
      if (autoNameEnabled()) {
        getPhotoBlob(photoPath)
          .then(blob => nameFromPhoto(created.id, name, blob, fromId))
          .catch(err => console.warn('Photo naming skipped:', err.message));
      }
      return created;
    } catch (err) {
      setError(`Failed to make an item from that photo: ${err.message}`);
      return null;
    }
  };

  // fields: any of name, description, tags, draft.
  const updateItem = async (id, fields) => {
    const snapshot = items;
    setItems(prev => prev.map(item => (item.id === id ? { ...item, ...fields } : item)));
    try {
      await apiUpdateItem(id, fields);
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to update item: ${err.message}`);
    }
  };

  // updates: [{ id, fields }], applied together (Select mode's Tag).
  const updateMany = async (updates) => {
    if (updates.length === 0) return;
    const snapshot = items;
    const byId = new Map(updates.map(u => [u.id, u.fields]));
    setItems(prev => prev.map(item => (byId.has(item.id) ? { ...item, ...byId.get(item.id) } : item)));
    try {
      await apiUpdateItems(updates);
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to update items: ${err.message}`);
    }
  };

  // Moves several things into one place, after what is already there. A
  // thing whose box is also being moved goes along inside the box instead.
  const moveMany = async (ids, targetId) => {
    const chosen = new Set(ids);
    const hasChosenAncestor = (item) => {
      let up = item.locationId;
      while (up != null) {
        if (chosen.has(up)) return true;
        // eslint-disable-next-line no-loop-func
        const parent = items.find(i => i.id === up);
        up = parent ? parent.locationId : null;
      }
      return false;
    };
    const blocked = new Set();
    for (const id of ids) {
      blocked.add(id);
      for (const d of getDescendantIds(id, items)) blocked.add(d);
    }
    if (targetId != null && blocked.has(targetId)) {
      setError('Cannot move things into themselves.');
      return;
    }
    const moving = items.filter(i => chosen.has(i.id) && !hasChosenAncestor(i) && i.locationId !== targetId);
    if (moving.length === 0) return;
    const siblings = items.filter(i => i.locationId === targetId && !chosen.has(i.id));
    let next = siblings.length > 0 ? Math.max(...siblings.map(s => s.order)) + 1 : 0;
    const updates = moving.map(i => ({ id: i.id, fields: { locationId: targetId, order: next++, x: null, y: null } }));
    await updateMany(updates);
  };

  // Deletes several things and everything inside them; the caller confirms.
  const deleteMany = async (ids) => {
    const all = new Set();
    for (const id of ids) {
      all.add(id);
      for (const d of getDescendantIds(id, items)) all.add(d);
    }
    const snapshot = items;
    setItems(prev => prev.filter(item => !all.has(item.id)));
    try {
      for (const id of all) {
        const gone = items.find(i => i.id === id);
        // eslint-disable-next-line no-await-in-loop
        await apiDeleteItem(id, gone ? gone.photos : []);
      }
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to delete items: ${err.message}`);
    }
  };

  const setOutOfDate = async (id, outOfDate) => {
    const snapshot = items;
    setItems(prev => prev.map(item => (item.id === id ? { ...item, outOfDate } : item)));
    try {
      await apiUpdateItem(id, { outOfDate });
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to update item: ${err.message}`);
    }
  };

  // who: the borrower's name, or null when it comes back.
  const setLentTo = async (id, who) => {
    const fields = who ? { lentTo: who, lentAt: Date.now() } : { lentTo: null, lentAt: null };
    const snapshot = items;
    setItems(prev => prev.map(item => (item.id === id ? { ...item, ...fields } : item)));
    try {
      await apiUpdateItem(id, fields);
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to update item: ${err.message}`);
    }
  };

  const moveItem = async (draggedItemId, targetLocationId) => {
    if (draggedItemId === targetLocationId) return;
    const descendantIds = getDescendantIds(draggedItemId, items);
    if (descendantIds.includes(targetLocationId)) {
      setError('Cannot move an item into its own descendant');
      return;
    }

    const snapshot = items;

    let newOrder = 0;
    setItems(prev => {
      const siblings = prev.filter(item => item.locationId === targetLocationId && item.id !== draggedItemId);
      newOrder = siblings.length > 0
        ? Math.max(...siblings.map(s => s.order)) + 1
        : 0;
      return prev.map(item =>
        // x/y are relative to the old parent's canvas, so a reparent voids them.
        item.id === draggedItemId
          ? { ...item, locationId: targetLocationId, order: newOrder, x: null, y: null }
          : item
      );
    });

    try {
      await apiMoveItem(draggedItemId, targetLocationId, newOrder);
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to move item: ${err.message}`);
    }
  };

  const placeItem = async (id, x, y) => {
    const snapshot = items;
    setItems(prev => prev.map(item => (item.id === id ? { ...item, x, y } : item)));
    try {
      await apiPlaceItem(id, x, y);
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to place item: ${err.message}`);
    }
  };

  const unplaceItem = async (id) => {
    const snapshot = items;
    setItems(prev => prev.map(item => (item.id === id ? { ...item, x: null, y: null } : item)));
    try {
      await apiUnplaceItem(id);
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to remove placement: ${err.message}`);
    }
  };

  const deleteItem = async (id) => {
    const allDescendantIds = getDescendantIds(id, items);
    const totalDescendants = allDescendantIds.length;

    if (totalDescendants > 0) {
      const ok = window.confirm(`This has ${totalDescendants} item${totalDescendants > 1 ? 's' : ''} inside. Delete all?`);
      if (!ok) return;
    }

    const idsToDelete = [id, ...allDescendantIds];
    const snapshot = items;
    setItems(prev => prev.filter(item => !idsToDelete.includes(item.id)));

    try {
      for (const deleteId of idsToDelete) {
        const gone = items.find(i => i.id === deleteId);
        await apiDeleteItem(deleteId, gone ? gone.photos : []);
      }
    } catch (err) {
      setItems(snapshot);
      setError(`Failed to delete item: ${err.message}`);
    }
  };

  const handlePhotoAdded = (itemId, photoPath) => {
    setItems(prev => prev.map(item =>
      item.id === itemId ? { ...item, photos: [...(item.photos || []), photoPath] } : item
    ));
  };

  const handlePhotoRemoved = (itemId, photoPath) => {
    setItems(prev => prev.map(item =>
      item.id === itemId ? { ...item, photos: (item.photos || []).filter(p => p !== photoPath) } : item
    ));
  };

  const navigateBrowse = useCallback((id) => {
    setBrowseAt(id);
    writeView('browse', id);
  }, []);

  const enterBrowse = () => {
    // Choosing Browse again while already there goes back to the top, the way
    // tapping the current tab does on iOS.
    if (viewMode === 'browse') {
      if (browseAt != null) navigateBrowse(null);
      return;
    }
    setViewMode('browse');
    writeView('browse', browseAt);
  };

  const openPlace = (id) => {
    setViewMode('browse');
    navigateBrowse(id);
  };

  // Interactive re-auth belongs on a real click, never on an image mount.
  const reconnectDrive = async () => {
    setReconnecting(true);
    try {
      await getGoogleAccessToken({ mayLeavePage: true });
      setDriveConnected(hasValidGoogleToken());
    } catch (err) {
      setError(`Could not connect Google Drive: ${err.message}`);
    } finally {
      setReconnecting(false);
    }
  };

  const enterSharing = () => {
    setViewMode('sharing');
    writeView('sharing', null);
  };

  const enterSettings = () => {
    setViewMode('settings');
    writeView('settings', null);
  };

  const enterOperations = () => {
    setViewMode('operations');
    writeView('operations', null);
  };

  // A blocked inventory leaves the list at once, and the screen if it is open.
  const forgetSharedInventory = (owner) => {
    setSharedWithMe(list => list.filter(o => o.uid !== owner.uid));
    if (activeOwner && activeOwner.uid === owner.uid) {
      setActiveOwner(null);
      setBrowseAt(null);
    }
  };

  // A shared inventory is someone else's data, so it opens in Browse and every
  // editing surface stays out of reach until you come back to your own.
  const viewSharedInventory = (owner) => {
    setActiveOwner(owner);
    setBrowseAt(null);
    setViewMode('browse');
    writeView('browse', null);
  };

  const returnToMyInventory = () => {
    setActiveOwner(null);
    setBrowseAt(null);
    setViewMode('manage');
    writeView('manage', null);
  };

  const enterManage = () => {
    // The one place that has to refuse to open the editor on someone else's items.
    if (activeOwner) {
      returnToMyInventory();
      return;
    }
    setViewMode('manage');
    writeView('manage', null);
  };

  const selectSection = (view) => {
    if (view === 'browse') enterBrowse();
    else if (view === 'sharing') enterSharing();
    else if (view === 'settings') enterSettings();
    else if (view === 'operations') enterOperations();
    else enterManage();
  };

  const places = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      if (item.locationId != null) counts.set(item.locationId, (counts.get(item.locationId) || 0) + 1);
    }
    return items
      .filter(item => item.locationId === null)
      .sort((a, b) => a.order - b.order)
      .map(item => ({ id: item.id, name: titleOf(item), count: counts.get(item.id) || 0 }));
  }, [items]);

  // The top-level place the browse position sits under, for the sidebar highlight.
  const activePlaceId = useMemo(() => {
    if (viewMode !== 'browse' || browseAt == null) return null;
    let id = browseAt;
    let last = null;
    while (id != null) {
      // eslint-disable-next-line no-loop-func
      const item = items.find(i => i.id === id);
      if (!item) break;
      last = item.id;
      id = item.locationId;
    }
    return last;
  }, [viewMode, browseAt, items]);

  if (authLoading) {
    if (STATIC_HOME_SHOWN) return <LoginScreen themePreference={themePreference} onThemeChange={setThemePreference} />;
    return <div className="hp-app"><Spinner /></div>;
  }

  if (!user) {
    return <LoginScreen themePreference={themePreference} onThemeChange={setThemePreference} />;
  }

  const ownerName = activeOwner ? (activeOwner.ownerName || activeOwner.ownerEmail) : null;
  const moderator = isModerator(user);
  const ownerFirst = ownerName ? ownerName.split(/[\s@]/)[0] : null;

  // Offline, everything still works on this device; say so instead of asking
  // for Drive. Online, say what is still on its way.
  const photosWaitingForDrive = online && waitingPhotos > 0 && !driveConnected;
  const syncing = online && !activeOwner && (pendingWrites || (waitingPhotos > 0 && driveConnected));
  const showDriveBanner = online && !driveConnected && !photosWaitingForDrive;
  const banners = (activeOwner || !online || syncing || photosWaitingForDrive || showDriveBanner) ? (
    <div className="hp-banners">
      {!online && (
        <div className="hp-banner is-gray" role="status">
          <i className="fas fa-cloud" aria-hidden="true"></i>
          <span className="hp-banner-text">
            Offline. Changes are saved on this device and sync when you’re back online.
            {waitingPhotos > 0 && ` ${waitingPhotos} photo${waitingPhotos === 1 ? '' : 's'} waiting.`}
          </span>
        </div>
      )}
      {syncing && (
        <div className="hp-banner is-blue" role="status">
          <i className="fas fa-arrows-rotate fa-spin" aria-hidden="true"></i>
          <span className="hp-banner-text">
            Syncing{waitingPhotos > 0 ? ` ${waitingPhotos} photo${waitingPhotos === 1 ? '' : 's'}` : ' changes'}…
          </span>
        </div>
      )}
      {photosWaitingForDrive && (
        <div className="hp-banner is-orange">
          <i className="fas fa-cloud-arrow-up" aria-hidden="true"></i>
          <span className="hp-banner-text">
            {waitingPhotos} photo{waitingPhotos === 1 ? ' is' : 's are'} waiting to upload to Google Drive.
          </span>
          <button type="button" className="hp-btn is-plain" onClick={reconnectDrive} disabled={reconnecting}>
            {reconnecting ? 'Connecting…' : 'Connect'}
          </button>
        </div>
      )}
      {activeOwner && (
        <div className="hp-banner is-blue">
          <i className="fas fa-eye" aria-hidden="true"></i>
          <span className="hp-banner-text">
            Viewing <strong>{ownerName}</strong>’s inventory. Read only.
          </span>
          <button type="button" className="hp-btn is-plain" onClick={returnToMyInventory}>Back to Mine</button>
        </div>
      )}
      {showDriveBanner && (
        <div className="hp-banner is-orange">
          <i className="fas fa-image" aria-hidden="true"></i>
          <span className="hp-banner-text">Photos need Google Drive access to load.</span>
          <button type="button" className="hp-btn is-plain" onClick={reconnectDrive} disabled={reconnecting}>
            {reconnecting ? 'Connecting…' : 'Reconnect'}
          </button>
        </div>
      )}
    </div>
  ) : null;

  let content;
  if (viewMode === 'sharing') {
    content = (
      <SharingSection
        user={user}
        onError={handleError}
        onViewShared={viewSharedInventory}
        onBlocked={forgetSharedInventory}
        activeOwnerUid={activeOwner ? activeOwner.uid : null}
        sharedWithMe={sharedWithMe}
        loadingShared={loadingShared}
        banners={banners}
      />
    );
  } else if (viewMode === 'operations' && moderator) {
    content = <OperationsSection onError={handleError} banners={banners} />;
  } else if (viewMode === 'settings') {
    content = (
      <SettingsSection
        user={user}
        onError={handleError}
        onSignOut={logOut}
        onProfileChanged={refreshProfile}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        banners={banners}
        onExportCsv={activeOwner || loading ? null : () => downloadCsv(items)}
        onInsuranceList={activeOwner || loading ? null : () => setReportOpen(true)}
      />
    );
  } else if (loading) {
    content = <Spinner label="Loading inventory…" />;
  } else if (viewMode === 'browse') {
    content = (
      <BrowseMode
        items={items}
        at={browseAt}
        onNavigate={navigateBrowse}
        canShowPhotos={!activeOwner && (driveConnected || !online)}
        photosNeedSignIn={!activeOwner && !driveConnected}
        rootTitle={activeOwner ? `${ownerFirst}’s Things` : 'Browse'}
        banners={banners}
      />
    );
  } else {
    content = (
      <ManageView
        items={items}
        banners={banners}
        inspectorPane={isXWide}
        focusItemId={focusItemId}
        onFocusItem={setFocusItemId}
        moveItem={moveItem}
        updateItem={updateItem}
        setOutOfDate={setOutOfDate}
        setLentTo={setLentTo}
        addPhotoItems={addPhotoItems}
        splitPhoto={splitPhoto}
        deleteItem={deleteItem}
        addItem={addItem}
        addItems={addItems}
        updateMany={updateMany}
        moveMany={moveMany}
        deleteMany={deleteMany}
        pendingLabel={pendingLabel}
        onLabelDone={finishLabel}
        placeItem={placeItem}
        unplaceItem={unplaceItem}
        onPhotoAdded={handlePhotoAdded}
        onPhotoRemoved={handlePhotoRemoved}
        onError={handleError}
      />
    );
  }

  return (
    <DndProvider backend={HTML5Backend}>
      <div className={`hp-app${isWide ? ' is-wide' : ' is-compact'}`} data-bs-theme={isDark ? 'dark' : 'light'}>
        {isWide && (
          <Sidebar
            view={viewMode}
            onSelect={selectSection}
            user={user}
            onSignOut={logOut}
            places={loading ? [] : places}
            placesTitle={activeOwner ? `${ownerFirst}’s Places` : 'Places'}
            activePlaceId={activePlaceId}
            onOpenPlace={openPlace}
            sharedWithMe={sharedWithMe}
            activeOwner={activeOwner}
            onViewShared={viewSharedInventory}
            onViewMine={returnToMyInventory}
            moderator={moderator}
          />
        )}

        <main className="hp-main">
          {content}
        </main>

        {!isWide && (
          <TabBar
            view={viewMode}
            onSelect={selectSection}
            sharedBadge={!!activeOwner}
            moderator={moderator}
          />
        )}

        <InsuranceReportSheet
          open={reportOpen && !activeOwner}
          onClose={() => setReportOpen(false)}
          items={items}
          ownerName={user.displayName || ''}
          photosAvailable={driveConnected}
        />

        <ErrorAlert message={error} onDismiss={() => setError(null)} />
      </div>
    </DndProvider>
  );
}

export default App;
