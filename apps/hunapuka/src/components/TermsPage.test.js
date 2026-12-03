import React from 'react';
import { render, screen } from '@testing-library/react';
import TermsPage from './TermsPage';

test('the terms say what HunaPuka is, ban NCII, and cover Google APIs and the disclaimer', () => {
  render(<TermsPage />);
  expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeTruthy();
  expect(document.title).toBe('Terms of Service · HunaPuka');
  ['1. What HunaPuka is', '3. How HunaPuka uses Google services', '4. Acceptable use', '9. Disclaimer',
    '10. Limitation of liability', '12. Governing law'].forEach(name =>
    expect(screen.getByRole('heading', { name })).toBeTruthy());
  expect(screen.getByText(/Non-consensual intimate imagery of anyone/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /Google APIs\s+Terms of Service/ }).getAttribute('href'))
    .toBe('https://developers.google.com/terms');
  expect(screen.getAllByText(/XentraNET Solutions/).length).toBeGreaterThan(0);
});
