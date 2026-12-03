import React from 'react';
import { render, screen } from '@testing-library/react';
import DeleteAccountPage from './DeleteAccountPage';

test('the account deletion page says how, by email too, and what is kept', () => {
  render(<DeleteAccountPage />);
  expect(screen.getByRole('heading', { level: 1, name: 'Delete your HunaPuka account' })).toBeTruthy();
  expect(screen.getByText(/type DELETE, and confirm/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'hunapuka@xentranet.com' }).getAttribute('href'))
    .toBe('mailto:hunapuka@xentranet.com?subject=Delete%20my%20HunaPuka%20account');
  expect(screen.getByRole('heading', { name: 'What is kept' })).toBeTruthy();
  expect(screen.getByText(/run by XentraNET Solutions/)).toBeTruthy();
  expect(document.title).toBe('Delete Your Account · HunaPuka');
});
