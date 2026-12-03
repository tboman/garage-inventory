import { render, screen, fireEvent } from '@testing-library/react';
import DriveImage from './DriveImage';
import { getGoogleAccessToken } from '../googleToken';

jest.mock('../googleToken', () => ({
  getCachedGoogleToken: () => null,
  subscribeGoogleToken: () => () => {},
  getGoogleAccessToken: jest.fn(),
  clearGoogleToken: jest.fn(),
}));

const PHOTO = 'https://drive.google.com/uc?export=view&id=abc123';

test('without a Google token a photo becomes a placeholder that signs in, and keeps the click', () => {
  // The popup stays open for the whole test.
  getGoogleAccessToken.mockImplementation(() => new Promise(() => {}));
  const opened = jest.fn();
  render(<button type="button" onClick={opened}><DriveImage src={PHOTO} alt="Bin" /></button>);

  const placeholder = screen.getByRole('button', { name: 'Sign in with Google to show photos' });
  fireEvent.click(placeholder);

  expect(getGoogleAccessToken).toHaveBeenCalledTimes(1);
  expect(opened).not.toHaveBeenCalled();
  screen.getByText('Signing in…');
});

test('a photo still on this device shows from there, with no Google token', async () => {
  const outbox = require('../photoOutbox');
  outbox.setOutboxBackend(outbox.memoryBackend());
  global.URL.createObjectURL = jest.fn(() => 'blob:local-photo');
  const path = await outbox.addLocalPhoto(new File(['x'], 'p.jpg', { type: 'image/jpeg' }), 'u1');
  render(<DriveImage src={path} alt="Shelf" />);
  expect((await screen.findByAltText('Shelf')).getAttribute('src')).toBe('blob:local-photo');
});

test('a local photo from another device says it is not uploaded yet', async () => {
  const outbox = require('../photoOutbox');
  outbox.setOutboxBackend(outbox.memoryBackend());
  const { container } = render(<DriveImage src="local:elsewhere" alt="Shelf" />);
  await screen.findByTitle('Not uploaded yet from the device that took it');
  expect(container.querySelector('img')).toBeNull();
});
