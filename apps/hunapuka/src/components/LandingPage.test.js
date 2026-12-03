import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import LandingPage from './LandingPage';

const mockSignIn = jest.fn();
let mockError = null;
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ signInWithGoogle: mockSignIn, signInError: mockError }),
}));

beforeEach(() => { mockError = null; });

test('the landing page leads with free Google sign-up and sells Pro at $2.99 a month', () => {
  render(<LandingPage />);
  expect(screen.getByRole('heading', { name: 'Start your inventory free' })).toBeTruthy();
  expect(screen.getByText('Photos stay in your Drive')).toBeTruthy();
  expect(screen.getByRole('heading', { name: /^Pro:/ })).toBeTruthy();
  expect(screen.getByText('Chat with your inventory', { selector: 'h3' })).toBeTruthy();
  expect(screen.getByText('Classified ads in one click')).toBeTruthy();
  expect(screen.getByText('$2.99 a month', { exact: false })).toBeTruthy();
  expect(screen.queryByText(/coming soon|isn’t available/i)).toBeNull();
  expect(screen.getByText('Upgrade to Pro from Settings in the app.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Get Pro' })).toBeNull();

  const buttons = screen.getAllByRole('button', { name: /Continue with Google|Sign In|Sign Up Free/ });
  expect(buttons.length).toBe(4);
  buttons.forEach(b => fireEvent.click(b));
  expect(mockSignIn).toHaveBeenCalledTimes(4);
});

test('a sign-in error is shown by the sign-up buttons', () => {
  mockError = 'Sign-in was cancelled.';
  render(<LandingPage />);
  expect(screen.getAllByRole('alert')[0].textContent).toBe('Sign-in was cancelled.');
});

test('the landing page switches between system, light and dark', () => {
  const onThemeChange = jest.fn();
  render(<LandingPage themePreference="system" onThemeChange={onThemeChange} />);
  const group = screen.getByRole('radiogroup', { name: 'Appearance' });
  expect(screen.getByRole('radio', { name: 'System' }).getAttribute('aria-checked')).toBe('true');
  fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
  expect(onThemeChange).toHaveBeenCalledWith('dark');
  expect(group).toBeTruthy();
});

test('the home page says what HunaPuka uses Google for and that it never makes NCII', () => {
  render(<LandingPage />);
  expect(screen.getByRole('heading', { name: 'How HunaPuka uses Google services' })).toBeTruthy();
  ['Google Sign-In', 'Google Drive', 'Google Cloud Vision'].forEach(name =>
    expect(screen.getByRole('heading', { name })).toBeTruthy());
  expect(screen.getByText(/non-consensual intimate imagery \(NCII\)/)).toBeTruthy();
  expect(screen.getAllByRole('link', { name: 'Privacy Policy' }).length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: 'hunapuka@xentranet.com' }).getAttribute('href'))
    .toBe('mailto:hunapuka@xentranet.com');
});
