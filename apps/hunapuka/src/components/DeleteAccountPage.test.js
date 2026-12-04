import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DeleteAccountPage from './DeleteAccountPage';
import { requestAccountDeletion } from '../accountApi';
import { useAuth } from '../contexts/AuthContext';

jest.mock('../accountApi', () => ({ requestAccountDeletion: jest.fn() }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: jest.fn(() => ({ user: null })) }));

test('the account deletion page says how, by email too, and what is kept', () => {
  render(<DeleteAccountPage />);
  expect(screen.getByRole('heading', { level: 1, name: 'Delete your HunaPuka account' })).toBeTruthy();
  expect(screen.getByText(/type DELETE, and confirm/)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Ask us to delete it' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'hunapuka@xentranet.com' }).getAttribute('href'))
    .toBe('mailto:hunapuka@xentranet.com?subject=Delete%20my%20HunaPuka%20account');
  expect(screen.getByRole('heading', { name: 'What is kept' })).toBeTruthy();
  expect(screen.getByText(/run by XentraNET Solutions/)).toBeTruthy();
  expect(document.title).toBe('Delete Your Account · HunaPuka');
});

test('anyone can ask for their account to be deleted from the page', async () => {
  requestAccountDeletion.mockResolvedValue({ verified: false });
  render(<DeleteAccountPage />);
  const send = screen.getByRole('button', { name: 'Ask Us to Delete My Account' });
  expect(send.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Email address you use with HunaPuka'), { target: { value: ' Kim@Example.com ' } });
  fireEvent.change(screen.getByLabelText('Anything we should know (optional)'), { target: { value: 'lost my phone' } });
  fireEvent.click(send);
  await waitFor(() => expect(requestAccountDeletion).toHaveBeenCalledWith('Kim@Example.com', 'lost my phone'));
  const status = await screen.findByRole('status');
  expect(status.textContent).toMatch(/delete the account for kim@example.com/);
  expect(status.textContent).toMatch(/email that address to confirm it was you/);
});

test('signed in, the address is filled in and the request needs no further check', async () => {
  useAuth.mockReturnValue({ user: { email: 'kim@example.com', emailVerified: true } });
  requestAccountDeletion.mockResolvedValue({ verified: true });
  render(<DeleteAccountPage />);
  expect(screen.getByLabelText('Email address you use with HunaPuka').value).toBe('kim@example.com');
  expect(screen.getByText(/signed in as kim@example.com/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Ask Us to Delete My Account' }));
  expect((await screen.findByRole('status')).textContent).toMatch(/We’ll delete it and email that address/);
});

test('a refused request says why', async () => {
  useAuth.mockReturnValue({ user: null });
  requestAccountDeletion.mockRejectedValue(new Error('Too many requests from here. Try again in an hour.'));
  render(<DeleteAccountPage />);
  fireEvent.change(screen.getByLabelText('Email address you use with HunaPuka'), { target: { value: 'kim@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ask Us to Delete My Account' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Too many requests/);
});
