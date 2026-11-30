import React from 'react';

// A floating banner, so an error never pushes the content around.
const ErrorAlert = ({ message, onDismiss }) => {
  if (!message) return null;

  return (
    <div className="hp-toast" role="alert">
      <i className="fas fa-circle-exclamation" aria-hidden="true"></i>
      <span className="hp-toast-text">{message}</span>
      <button type="button" className="hp-rowbtn" onClick={onDismiss} aria-label="Dismiss">
        <i className="fas fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  );
};

export default ErrorAlert;
