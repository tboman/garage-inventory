import React from 'react';
import { render, screen } from '@testing-library/react';
import PrivacyPage from './PrivacyPage';

test('the privacy policy covers Drive photos, deletion and contact', () => {
  render(<PrivacyPage />);
  expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeTruthy();
  expect(screen.getByText(/Effective/)).toBeTruthy();
  ['Google user data', 'How we protect it', 'How long we keep it', 'Who can see it'].forEach(name =>
    expect(screen.getByRole('heading', { name })).toBeTruthy());
  expect(screen.getByText(/develop, improve or train generalized or non-personalized AI/)).toBeTruthy();
  expect(screen.getAllByText(/Delete Account/).length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: /Google\s+API Services User Data Policy/ })).toBeTruthy();
  const mail = screen.getAllByRole('link', { name: 'hunapuka@xentranet.com' });
  expect(mail[0].getAttribute('href')).toBe('mailto:hunapuka@xentranet.com');
  expect(document.title).toBe('Privacy Policy · HunaPuka');
  expect(screen.getByText(/It is run by\s+XentraNET Solutions/)).toBeTruthy();
  expect(document.querySelector('address').textContent).toBe('XentraNET Solutions362 3rd AveSan Francisco, CA 94118');
});
