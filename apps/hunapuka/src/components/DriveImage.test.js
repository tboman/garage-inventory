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
