import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Sheet, BarButton, Segmented, Switch } from './ui';
import { LAYOUTS, newLabelCodes, formatLabelCode, labelLink } from '../labelCodes';
import { BRAND } from '../brands';

// Lengths are in inches. Printed pages use real inches; the preview uses the
// same numbers as a share of its own width, so it is the page scaled down.
const PAGE_WIDTH = 8.5;
const inches = (v) => `${v}in`;
const preview = (v) => `${(v * 100) / PAGE_WIDTH}cqw`;

const Label = ({ layout, code, svg, cutLines, u }) => {
  const large = layout.height >= 2;
  const pad = large ? 0.16 : 0.07;
  const qr = layout.height - pad * 2;
  return (
    <div
      className={`hp-blank-label${cutLines ? ' has-cut-lines' : ''}`}
      style={{ width: u(layout.width), height: u(layout.height), padding: u(pad), gap: u(pad) }}
    >
      <div
        className="hp-blank-qr"
        style={{ width: u(qr), height: u(qr) }}
        // The markup comes from the qrcode library, built from our own URL.
        dangerouslySetInnerHTML={{ __html: svg || '' }}
      />
      <div className="hp-blank-text">
        <div className="hp-blank-brand" style={{ fontSize: u(large ? 0.13 : 0.085) }}>{BRAND.name}</div>
        <div className="hp-blank-code" style={{ fontSize: u(large ? 0.26 : 0.15) }}>{formatLabelCode(code)}</div>
        {large && (
          <div className="hp-blank-lines" aria-hidden="true">
            <span style={{ height: u(0.3) }} />
            <span style={{ height: u(0.3) }} />
          </div>
        )}
        <div className="hp-blank-hint" style={{ fontSize: u(large ? 0.11 : 0.075) }}>Scan to see what’s inside</div>
      </div>
    </div>
  );
};

const Page = ({ layout, codes, svgs, cutLines, u, className }) => (
  <div className={className} style={{ width: u(PAGE_WIDTH), height: u(11) }}>
    {codes.map((code, k) => {
      const col = k % layout.cols;
      const row = Math.floor(k / layout.cols);
      return (
        <div
          key={code}
          className="hp-blank-slot"
          style={{
            left: u(layout.left + col * (layout.width + layout.colGap)),
            top: u(layout.top + row * (layout.height + layout.rowGap)),
          }}
        >
          <Label layout={layout} code={code} svg={svgs[code]} cutLines={cutLines} u={u} />
        </div>
      );
    })}
  </div>
);

/**
 * Sheets of QR labels that do not belong to anything yet, for packing day:
 * stick one on each box as you go, then scan it to say what the box is. Codes
 * are made fresh for every print, so printing twice never repeats a label.
 */
const BlankLabelsSheet = ({ open, onClose }) => {
  const [size, setSize] = useState('small');
  const [sheets, setSheets] = useState(1);
  const [cutLines, setCutLines] = useState(false);
  const [codes, setCodes] = useState([]);
  const [svgs, setSvgs] = useState({});

  const layout = LAYOUTS[size];
  const perSheet = layout.cols * layout.rows;
  const count = perSheet * sheets;

  const renew = useCallback(() => setCodes(newLabelCodes(count)), [count]);

  useEffect(() => { if (open) renew(); }, [open, renew]);

  useEffect(() => {
    if (!open || codes.length === 0) return undefined;
    let cancelled = false;
    Promise.all(codes.map(code =>
      QRCode.toString(labelLink(code), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })
        .then(svg => [code, svg])
        .catch(() => [code, ''])))
      .then(pairs => { if (!cancelled) setSvgs(Object.fromEntries(pairs)); });
    return () => { cancelled = true; };
  }, [open, codes]);

  // Only the pages print while this is open, and a printed set is never
  // printed again.
  useEffect(() => {
    if (!open) return undefined;
    document.body.classList.add('hp-printing-blank');
    window.addEventListener('afterprint', renew);
    return () => {
      document.body.classList.remove('hp-printing-blank');
      window.removeEventListener('afterprint', renew);
    };
  }, [open, renew]);

  if (!open) return null;

  const pages = [];
  for (let p = 0; p < sheets; p += 1) pages.push(codes.slice(p * perSheet, (p + 1) * perSheet));
  const ready = codes.length === count && codes.every(c => svgs[c]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Blank Labels"
      leading={<BarButton label="Close" onClick={onClose} />}
      trailing={<BarButton label="Print" prominent onClick={() => window.print()} disabled={!ready} />}
      size="lg"
    >
      <div className="hp-group">
        <div className="hp-group-body">
          <div className="hp-row">
            <span className="hp-row-text">
              <span className="hp-row-title">Size</span>
              <span className="hp-row-subtitle">{layout.detail}</span>
            </span>
            <Segmented
              label="Label size"
              labels="always"
              value={size}
              onChange={setSize}
              options={Object.entries(LAYOUTS).map(([value, l]) => ({ value, label: l.name }))}
            />
          </div>
          <label className="hp-row hp-row-select">
            <span className="hp-row-title">Sheets</span>
            <select value={sheets} onChange={e => setSheets(Number(e.target.value))} aria-label="Sheets">
              {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} ({n * perSheet} labels)</option>)}
            </select>
            <i className="fas fa-chevron-down hp-row-chevron" aria-hidden="true"></i>
          </label>
          <label className="hp-row">
            <span className="hp-row-text">
              <span className="hp-row-title">Cut Lines</span>
              <span className="hp-row-subtitle">For plain paper and scissors</span>
            </span>
            <Switch checked={cutLines} onChange={setCutLines} label="Print cut lines" />
          </label>
        </div>
        <p className="hp-group-footer">
          Stick one on each box as you pack, then scan it with your phone’s camera to name the box and
          list what’s in it. Print at 100% (“Actual size”) on US Letter. Every print gets new codes.
        </p>
      </div>

      <div className="hp-blank-preview" aria-label={`Preview of sheet 1 of ${sheets}`} role="img">
        <Page layout={layout} codes={pages[0] || []} svgs={svgs} cutLines={cutLines} u={preview} className="hp-blank-page is-preview" />
      </div>

      {createPortal(
        <div className="hp-blank-print" aria-hidden="true">
          {pages.map((pageCodes, p) => (
            // eslint-disable-next-line react/no-array-index-key
            <Page key={p} layout={layout} codes={pageCodes} svgs={svgs} cutLines={cutLines} u={inches} className="hp-blank-page" />
          ))}
        </div>,
        document.body,
      )}
    </Sheet>
  );
};

export default BlankLabelsSheet;
