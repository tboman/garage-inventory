import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Sheet, BarButton } from './ui';
import { pathOf } from './ItemInspector';
import { formatLabelCode } from '../labelCodes';
import { BRAND } from '../brands';

// The link a label points at. Opening it signs you in if needed and selects
// the item, so scanning a box with the phone camera shows what is in it.
export const itemLink = (item) => `${window.location.origin}/?id=${encodeURIComponent(item.id)}`;

/**
 * A printable QR label for a box or shelf. Only the label itself prints; the
 * print stylesheet hides everything else on the page.
 */
const LabelSheet = ({ open, item, items, onClose, onRemoveLabel, onPrintBlanks }) => {
  const [svg, setSvg] = useState('');
  const [copied, setCopied] = useState(false);
  const link = item ? itemLink(item) : '';

  useEffect(() => {
    if (!open || !link) return undefined;
    let cancelled = false;
    setCopied(false);
    QRCode.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })
      .then(markup => { if (!cancelled) setSvg(markup); })
      .catch(() => { if (!cancelled) setSvg(''); });
    return () => { cancelled = true; };
  }, [open, link]);

  if (!item) return null;

  const path = pathOf(item, items);
  const contents = items.filter(i => i.locationId === item.id).length;
  const stuckOn = item.labelCodes || [];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { /* clipboard blocked; the link is on screen to copy by hand */ }
  };

  const share = () => {
    navigator.share({ title: item.name, url: link }).catch(() => {});
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Label"
      leading={<BarButton label="Close" onClick={onClose} />}
      trailing={<BarButton label="Print" prominent onClick={() => window.print()} />}
    >
      <div className="hp-label-stage">
        <div className="hp-label hp-label-print">
          <div
            className="hp-label-qr"
            role="img"
            aria-label={`QR code linking to ${item.name}`}
            // The markup comes from the qrcode library, built from our own URL.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="hp-label-text">
            <div className="hp-label-name">{item.name}</div>
            {path.length > 0 && <div className="hp-label-path">{path.map(p => p.name).join(' › ')}</div>}
            <div className="hp-label-foot">Scan to see what’s inside · #{item.id}</div>
          </div>
        </div>
      </div>

      <div className="hp-group">
        <div className="hp-group-body">
          <button type="button" className="hp-row is-link" onClick={copy}>
            <i className="fas fa-link hp-row-icon" aria-hidden="true"></i>
            <span className="hp-row-text">
              <span className="hp-row-title">{copied ? 'Link Copied' : 'Copy Link'}</span>
              <span className="hp-row-subtitle">{link}</span>
            </span>
          </button>
          {typeof navigator !== 'undefined' && navigator.share && (
            <button type="button" className="hp-row is-link" onClick={share}>
              <i className="fas fa-arrow-up-from-bracket hp-row-icon" aria-hidden="true"></i>
              <span className="hp-row-text"><span className="hp-row-title">Share</span></span>
            </button>
          )}
        </div>
        <p className="hp-group-footer">
          Stick it on the {contents > 0 ? 'box' : 'item'}. Scanning it with a phone camera opens it in
          {BRAND.name} once you are signed in. The code holds only a link, never the contents.
        </p>
      </div>

      {stuckOn.length > 0 && (
        <div className="hp-group">
          <h2 className="hp-group-header">Blank Labels on It</h2>
          <div className="hp-group-body">
            {stuckOn.map(code => (
              <div key={code} className="hp-row">
                <i className="fas fa-qrcode hp-row-icon" aria-hidden="true"></i>
                <span className="hp-row-text"><span className="hp-row-title hp-mono">{formatLabelCode(code)}</span></span>
                <button type="button" className="hp-btn is-plain is-danger" onClick={() => onRemoveLabel(code)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
          <p className="hp-group-footer">
            Removing one frees it: scanning it next asks what it’s on. Deleting this item frees them all.
          </p>
        </div>
      )}

      {onPrintBlanks && (
        <div className="hp-group">
          <div className="hp-group-body">
            <button type="button" className="hp-row is-link" onClick={onPrintBlanks}>
              <i className="fas fa-table-cells hp-row-icon" aria-hidden="true"></i>
              <span className="hp-row-text">
                <span className="hp-row-title">Print Blank Labels</span>
                <span className="hp-row-subtitle">Sheets to stick on boxes now and name later</span>
              </span>
              <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
};

export default LabelSheet;
