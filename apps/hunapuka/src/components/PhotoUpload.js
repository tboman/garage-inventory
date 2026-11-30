import React, { useState, useRef } from 'react';
import { uploadPhoto, addPhotoToItem } from '../api';

/**
 * Two hidden file inputs (camera and library) behind either a single camera
 * button (`variant="quick"`, for tree rows) or a pair of labelled action
 * buttons (`variant="actions"`, for the inspector).
 */
const PhotoUpload = ({ item, onPhotoAdded, onError, variant = 'actions' }) => {
  const [uploading, setUploading] = useState(false);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      const { path } = await uploadPhoto(file);
      await addPhotoToItem(item.id, item.photos || [], path);
      onPhotoAdded(item.id, path);
    } catch (err) {
      onError(err.message);
    } finally {
      setUploading(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const spinner = <span className="spinner-border spinner-border-sm" role="status" aria-label="Uploading"></span>;

  const inputs = (
    <>
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleUpload} hidden />
      <input ref={galleryInputRef} type="file" accept="image/*" onChange={handleUpload} hidden />
    </>
  );

  if (variant === 'quick') {
    return (
      <>
        {inputs}
        <button
          type="button"
          className="hp-rowbtn"
          onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }}
          disabled={uploading}
          title="Take photo"
          aria-label={`Take photo of ${item.name}`}
        >
          {uploading ? spinner : <i className="fas fa-camera" aria-hidden="true"></i>}
        </button>
      </>
    );
  }

  return (
    <>
      {inputs}
      <button
        type="button"
        className="hp-action"
        onClick={() => cameraInputRef.current?.click()}
        disabled={uploading}
      >
        <span className="hp-action-icon">{uploading ? spinner : <i className="fas fa-camera" aria-hidden="true"></i>}</span>
        <span className="hp-action-label">Camera</span>
      </button>
      <button
        type="button"
        className="hp-action"
        onClick={() => galleryInputRef.current?.click()}
        disabled={uploading}
      >
        <span className="hp-action-icon"><i className="fas fa-images" aria-hidden="true"></i></span>
        <span className="hp-action-label">Library</span>
      </button>
    </>
  );
};

export default PhotoUpload;
