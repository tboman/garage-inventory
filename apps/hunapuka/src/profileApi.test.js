import { cleanName, googlePhotoOf, isUploadedPhoto } from './profileApi';

jest.mock('./firebase', () => ({ auth: {}, db: {}, storage: {}, functions: {} }));

test('names are tidied and capped', () => {
  expect(cleanName('  Sam   Lee ')).toBe('Sam Lee');
  expect(cleanName('x'.repeat(80))).toHaveLength(60);
  expect(cleanName(null)).toBe('');
});

test('tells uploaded pictures from Google ones', () => {
  expect(isUploadedPhoto('https://firebasestorage.googleapis.com/v0/b/b/o/avatars%2Fu%2F1.jpg?alt=media')).toBe(true);
  expect(isUploadedPhoto('https://firebasestorage.googleapis.com/v0/b/b/o/listings%2Fx.jpg')).toBe(false);
  expect(isUploadedPhoto('https://lh3.googleusercontent.com/a/abc')).toBe(false);
  expect(isUploadedPhoto(null)).toBe(false);
});

test('finds the Google picture to go back to', () => {
  expect(googlePhotoOf({ providerData: [{ providerId: 'google.com', photoURL: 'g.jpg' }] })).toBe('g.jpg');
  expect(googlePhotoOf({ providerData: [] })).toBeNull();
});
