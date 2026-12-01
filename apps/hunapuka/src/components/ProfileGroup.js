import React, { useEffect, useRef, useState } from 'react';
import { Group, Avatar } from './ui';
import {
  MAX_NAME_LENGTH, cleanName, saveDisplayName, uploadAvatar, removeAvatar, isUploadedPhoto,
} from '../profileApi';

/** Your name and picture, which you can change, and your sign-in address. */
const ProfileGroup = ({ user, onChanged, onError }) => {
  const [name, setName] = useState(user.displayName || '');
  const [busy, setBusy] = useState(null); // 'name' | 'photo' | null
  const fileInput = useRef(null);

  // Show the saved name again whenever it changes elsewhere.
  useEffect(() => { setName(user.displayName || ''); }, [user.displayName]);

  const unchanged = cleanName(name) === (user.displayName || '');

  const submitName = async (e) => {
    e.preventDefault();
    if (unchanged || busy) return;
    setBusy('name');
    try {
      setName(await saveDisplayName(name));
      onChanged();
    } catch (err) {
      onError(`Could not change your name: ${err.message}`);
    } finally {
      setBusy(null);
    }
  };

  const choosePhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy('photo');
    try {
      await uploadAvatar(file);
      onChanged();
    } catch (err) {
      onError(`Could not change your picture: ${err.message}`);
    } finally {
      setBusy(null);
    }
  };

  const clearPhoto = async () => {
    setBusy('photo');
    try {
      await removeAvatar();
      onChanged();
    } catch (err) {
      onError(`Could not remove your picture: ${err.message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Group header="Profile" footer="Your email comes from your Google account. People you share with see your name.">
      <div className="hp-row hp-row-profile">
        <Avatar name={user.displayName || user.email} src={user.photoURL} size="lg" />
        <span className="hp-row-text">
          <span className="hp-row-title">{user.displayName || 'No name yet'}</span>
          <span className="hp-row-subtitle">{user.email}</span>
        </span>
      </div>

      <form className="hp-row hp-row-input" onSubmit={submitName}>
        <span className="hp-row-title hp-row-label">Name</span>
        <input
          type="text"
          className="hp-row-field"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={e => setName(e.target.value)}
          placeholder="Your name"
          aria-label="Name"
          autoComplete="name"
        />
        <button type="submit" className="hp-btn is-plain" disabled={unchanged || !cleanName(name) || busy !== null}>
          {busy === 'name' ? 'Saving…' : 'Save'}
        </button>
      </form>

      <button
        type="button"
        className="hp-row is-link"
        onClick={() => fileInput.current && fileInput.current.click()}
        disabled={busy !== null}
      >
        <span className="hp-row-text">
          <span className="hp-row-title">{busy === 'photo' ? 'Uploading…' : user.photoURL ? 'Change Picture' : 'Add Picture'}</span>
        </span>
        <i className="fas fa-camera hp-row-chevron" aria-hidden="true"></i>
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        onChange={choosePhoto}
        hidden
        aria-label="Choose a picture"
      />

      {isUploadedPhoto(user.photoURL) && (
        <button type="button" className="hp-row is-link is-danger" onClick={clearPhoto} disabled={busy !== null}>
          <span className="hp-row-text"><span className="hp-row-title">Remove Picture</span></span>
        </button>
      )}
    </Group>
  );
};

export default ProfileGroup;
