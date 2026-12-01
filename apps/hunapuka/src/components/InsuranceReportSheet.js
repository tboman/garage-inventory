import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import DriveImage from './DriveImage';
import { Sheet, BarButton, Switch } from './ui';
import { indentedOptions } from './NewItemSheet';
import { BRAND } from '../brands';
import {
  outlineOf, hasValue, quantityOf, totalValueOf, formatMoney, formatDay, cleanDate, warrantyText,
} from '../itemFields';

/**
 * What goes in the list: everything under `rootId` (or everything), in
 * outline order, grouped by the place each thing sits in. Exported for tests.
 */
export function buildReport(items, { rootId = null, onlyValued = true } = {}) {
  let scope = items;
  let prefix = [];
  if (rootId) {
    const keep = new Set([rootId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const i of items) {
        if (i.locationId != null && keep.has(i.locationId) && !keep.has(i.id)) {
          keep.add(i.id);
          grew = true;
        }
      }
    }
    const root = items.find(i => i.id === rootId);
    // The root itself is listed too, as the top of its own section.
    scope = items.filter(i => keep.has(i.id)).map(i => (i.id === rootId ? { ...i, locationId: null } : i));
    let up = root ? root.locationId : null;
    while (up != null) {
      // eslint-disable-next-line no-loop-func
      const parent = items.find(i => i.id === up);
      if (!parent) break;
      prefix.unshift(parent.name);
      up = parent.locationId;
    }
  }

  const sections = [];
  const byPlace = new Map();
  let unvalued = 0;
  for (const { item, path } of outlineOf(scope)) {
    if (!hasValue(item)) unvalued += 1;
    if (onlyValued && !hasValue(item)) continue;
    const place = [...prefix, ...path].join(' › ') || 'Top level';
    if (!byPlace.has(place)) {
      const section = { place, rows: [], total: 0 };
      byPlace.set(place, section);
      sections.push(section);
    }
    const section = byPlace.get(place);
    section.rows.push(item);
    section.total += totalValueOf(item);
  }
  const total = sections.reduce((sum, s) => sum + s.total, 0);
  const count = sections.reduce((sum, s) => sum + s.rows.reduce((n, i) => n + quantityOf(i), 0), 0);
  return { sections, total, count, unvalued };
}

const Report = ({ report, title, ownerName, withPhotos, asOf }) => (
  <article className="hp-report">
    <header className="hp-report-head">
      <h1>{title}</h1>
      <p>{[ownerName, `As of ${asOf}`].filter(Boolean).join(' · ')}</p>
      <dl className="hp-report-summary">
        <div><dt>Things</dt><dd>{report.count}</dd></div>
        <div><dt>Total value</dt><dd>{formatMoney(report.total)}</dd></div>
      </dl>
    </header>

    {report.sections.length === 0 && <p className="hp-report-empty">Nothing to list yet. Add values to items under Details.</p>}

    {report.sections.map(section => (
      <section key={section.place} className="hp-report-section">
        <h2>
          <span>{section.place}</span>
          {section.total > 0 && <span className="hp-report-subtotal">{formatMoney(section.total)}</span>}
        </h2>
        <table>
          <thead>
            <tr>
              {withPhotos && <th className="is-photo" scope="col"><span className="hp-visually-hidden">Photo</span></th>}
              <th scope="col">Item</th>
              <th scope="col" className="is-num">Qty</th>
              <th scope="col">Purchased</th>
              <th scope="col" className="is-num">Value</th>
            </tr>
          </thead>
          <tbody>
            {section.rows.map(item => {
              const qty = quantityOf(item);
              const warranty = warrantyText(item);
              return (
                <tr key={item.id}>
                  {withPhotos && (
                    <td className="is-photo">
                      {item.photos && item.photos[0]
                        ? <DriveImage src={item.photos[0]} alt="" className="hp-report-photo" />
                        : <span className="hp-report-nophoto" aria-hidden="true" />}
                    </td>
                  )}
                  <td>
                    <div className="hp-report-name">{item.name}</div>
                    {item.serial && <div className="hp-report-sub">S/N {item.serial}</div>}
                    {item.description && <div className="hp-report-sub">{item.description}</div>}
                    {warranty && <div className="hp-report-sub">Warranty: {warranty}</div>}
                  </td>
                  <td className="is-num">{qty}</td>
                  <td>{cleanDate(item.purchasedOn) ? formatDay(item.purchasedOn) : '—'}</td>
                  <td className="is-num">
                    {hasValue(item) ? (
                      <>
                        {formatMoney(totalValueOf(item))}
                        {qty > 1 && <div className="hp-report-sub">{formatMoney(item.value)} each</div>}
                      </>
                    ) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    ))}

    <footer className="hp-report-foot">
      Values are the owner’s own records. Made with {BRAND.name}.
    </footer>
  </article>
);

/**
 * A printable list for insurance: every thing with a value (or everything),
 * grouped by where it is, with photos, serial numbers and a total.
 */
const InsuranceReportSheet = ({ open, onClose, items, ownerName, photosAvailable }) => {
  const [rootId, setRootId] = useState('');
  const [onlyValued, setOnlyValued] = useState(true);
  const [withPhotos, setWithPhotos] = useState(true);

  useEffect(() => {
    if (!open) return undefined;
    document.body.classList.add('hp-printing-report');
    return () => document.body.classList.remove('hp-printing-report');
  }, [open]);

  const options = useMemo(() => (open ? indentedOptions(items) : []), [open, items]);
  const report = useMemo(
    () => (open ? buildReport(items, { rootId: rootId || null, onlyValued }) : null),
    [open, items, rootId, onlyValued],
  );

  if (!open) return null;

  const root = rootId ? items.find(i => i.id === rootId) : null;
  const title = root ? `Inventory: ${root.name}` : 'Home Inventory';
  const asOf = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const doc = <Report report={report} title={title} ownerName={ownerName} withPhotos={withPhotos} asOf={asOf} />;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Insurance List"
      leading={<BarButton label="Close" onClick={onClose} />}
      trailing={<BarButton label="Print" prominent onClick={() => window.print()} />}
      size="lg"
    >
      <div className="hp-group">
        <div className="hp-group-body">
          <label className="hp-row hp-row-select">
            <span className="hp-row-title">Place</span>
            <select value={rootId} onChange={e => setRootId(e.target.value)} aria-label="Place">
              <option value="">Everything</option>
              {options.map(opt => <option key={opt.id} value={opt.id}>{opt.name}</option>)}
            </select>
            <i className="fas fa-chevron-down hp-row-chevron" aria-hidden="true"></i>
          </label>
          <label className="hp-row">
            <span className="hp-row-text"><span className="hp-row-title">Only Things with a Value</span></span>
            <Switch checked={onlyValued} onChange={setOnlyValued} label="Only things with a value" />
          </label>
          <label className="hp-row">
            <span className="hp-row-text">
              <span className="hp-row-title">Photos</span>
              {!photosAvailable && <span className="hp-row-subtitle">Reconnect Google Drive to show them</span>}
            </span>
            <Switch checked={withPhotos} onChange={setWithPhotos} label="Include photos" />
          </label>
        </div>
        <p className="hp-group-footer">
          {onlyValued && report.unvalued > 0
            ? `${report.unvalued} thing${report.unvalued > 1 ? 's have' : ' has'} no value yet and ${report.unvalued > 1 ? 'are' : 'is'} left out. `
            : ''}
          Add values under Details on each item. To save a PDF, choose “Save as PDF” as the printer.
        </p>
      </div>

      <div className="hp-report-preview">{doc}</div>

      {createPortal(<div className="hp-report-print" aria-hidden="true">{doc}</div>, document.body)}
    </Sheet>
  );
};

export default InsuranceReportSheet;
