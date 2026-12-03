import { createPhotoSync } from './photoSync';
import {
  addLocalPhoto, discardLocalPhoto, getLocalPhoto, listJobs, finishJob, updateJob,
  queueDriveDelete, setLocalPhotoNaming, countWaitingPhotos, setOutboxBackend, memoryBackend, isLocalPhoto,
} from './photoOutbox';

jest.mock('./firebase', () => ({ auth: {}, db: {}, functions: {}, googleProvider: {} }));

const photo = (name = 'shelf.jpg') => new File(['jpeg-bytes'], name, { type: 'image/jpeg' });

// An inventory of items with photo lists, standing in for Firestore.
function fakeItems(items) {
  return {
    items,
    async findItemsWithPhoto(uid, ref) {
      return items
        .filter(i => i.uid === uid && i.photos.includes(ref))
        .map(i => ({ photos: i.photos, setPhotos: (next) => { i.photos = next; } }));
    },
  };
}

function setup({ online = true, token = true, items = [] } = {}) {
  const inventory = fakeItems(items);
  const state = { online, token, uploads: [], deletes: [], remembered: [], signInLost: 0 };
  const sync = createPhotoSync({
    getUid: () => 'u1',
    isOnline: () => state.online,
    hasToken: () => state.token,
    waitForWrites: async () => {},
    listJobs,
    finishJob,
    updateJob,
    findItemsWithPhoto: inventory.findItemsWithPhoto,
    upload: async (file) => {
      if (state.failUpload) throw state.failUpload;
      state.uploads.push(file.name);
      const fileId = `drive-${state.uploads.length}`;
      return { fileId, viewUrl: `https://drive.google.com/uc?export=view&id=${fileId}` };
    },
    deleteFromDrive: async (fileId) => {
      if (state.failDelete) throw state.failDelete;
      state.deletes.push(fileId);
    },
    rememberBlob: (fileId) => state.remembered.push(fileId),
    signInLost: () => { state.signInLost += 1; },
  });
  return { sync, state, inventory };
}

beforeEach(() => setOutboxBackend(memoryBackend()));

test('a photo is kept on the device under a local: path', async () => {
  const path = await addLocalPhoto(photo(), 'u1');
  expect(isLocalPhoto(path)).toBe(true);
  expect(await getLocalPhoto(path)).toBeInstanceOf(Blob);
  expect(await countWaitingPhotos('u1')).toBe(1);
  expect(await countWaitingPhotos('u2')).toBe(0);
  await discardLocalPhoto(path);
  expect(await getLocalPhoto(path)).toBeNull();
});

test('offline, nothing is sent and the photo waits', async () => {
  const path = await addLocalPhoto(photo(), 'u1');
  const { sync, state, inventory } = setup({ online: false, items: [{ uid: 'u1', photos: [path] }] });
  await sync.syncPhotos();
  expect(state.uploads).toEqual([]);
  expect(inventory.items[0].photos).toEqual([path]);
  expect(await countWaitingPhotos('u1')).toBe(1);
});

test('without a Google token, the photo waits too', async () => {
  const path = await addLocalPhoto(photo(), 'u1');
  const { sync, state } = setup({ token: false, items: [{ uid: 'u1', photos: [path] }] });
  await sync.syncPhotos();
  expect(state.uploads).toEqual([]);
  expect(await countWaitingPhotos('u1')).toBe(1);
});

test('back online, the photo goes to Drive and takes its place in the item', async () => {
  const path = await addLocalPhoto(photo('box.jpg'), 'u1');
  const first = 'https://drive.google.com/uc?export=view&id=old';
  const { sync, state, inventory } = setup({ items: [{ uid: 'u1', photos: [first, path, 'x'] }] });
  await sync.syncPhotos();
  expect(state.uploads).toEqual(['box.jpg']);
  expect(inventory.items[0].photos).toEqual([first, 'https://drive.google.com/uc?export=view&id=drive-1', 'x']);
  expect(state.remembered).toEqual(['drive-1']);
  expect(await countWaitingPhotos('u1')).toBe(0);
});

test('a photo no item uses any more is dropped without uploading', async () => {
  await addLocalPhoto(photo(), 'u1');
  const { sync, state } = setup({ items: [] });
  await sync.syncPhotos();
  expect(state.uploads).toEqual([]);
  expect(await listJobs('u1')).toEqual([]);
});

test('another account’s photos stay put', async () => {
  const path = await addLocalPhoto(photo(), 'u2');
  const { sync, state } = setup({ items: [{ uid: 'u2', photos: [path] }] });
  await sync.syncPhotos();
  expect(state.uploads).toEqual([]);
  expect(await countWaitingPhotos('u2')).toBe(1);
});

test('Drive deletions made offline happen once online; a file already gone counts as done', async () => {
  await queueDriveDelete('f1', 'u1');
  await queueDriveDelete('f2', 'u1');
  const { sync, state } = setup();
  state.online = false;
  await sync.syncPhotos();
  expect(state.deletes).toEqual([]);
  state.online = true;
  await sync.syncPhotos();
  expect(state.deletes).toEqual(['f1', 'f2']);
  expect(await listJobs('u1')).toEqual([]);

  await queueDriveDelete('f3', 'u1');
  state.failDelete = new Error('Drive API 404: not found');
  await sync.syncPhotos();
  expect(await listJobs('u1')).toEqual([]);
});

test('an expired Google token stops the sync and asks to sign in again', async () => {
  const path = await addLocalPhoto(photo(), 'u1');
  const { sync, state } = setup({ items: [{ uid: 'u1', photos: [path] }] });
  state.failUpload = new Error('Drive upload 401: invalid credentials');
  await sync.syncPhotos();
  expect(state.signInLost).toBe(1);
  expect(await countWaitingPhotos('u1')).toBe(1);
});

test('a photo that keeps failing is retried, then left alone after five tries', async () => {
  const path = await addLocalPhoto(photo(), 'u1');
  const { sync, state } = setup({ items: [{ uid: 'u1', photos: [path] }] });
  state.failUpload = new Error('Drive upload 400: bad request');
  for (let k = 0; k < 7; k++) {
    // eslint-disable-next-line no-await-in-loop
    await sync.syncPhotos();
  }
  const [job] = await listJobs('u1');
  expect(job.attempts).toBe(5);
});

test('photos added offline are named after they upload', async () => {
  const path = await addLocalPhoto(photo(), 'u1');
  await setLocalPhotoNaming(path, { itemId: 'i1', autoName: 'Photo 1', locationId: null });
  const { sync } = setup({ items: [{ uid: 'u1', photos: [path] }] });
  const named = jest.fn();
  sync.setNamingHandler(named);
  await sync.syncPhotos();
  expect(named).toHaveBeenCalledWith({ itemId: 'i1', autoName: 'Photo 1', locationId: null }, expect.any(Blob));
});
