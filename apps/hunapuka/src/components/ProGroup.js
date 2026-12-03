import React, { useState } from 'react';
import { Group, IconTile } from './ui';
import { PRO_PRICE, PRO_CONTACT_EMAIL } from '../proApi';

/** Settings → Pro. No payment yet: it says whom to email about upgrading. */
const ProGroup = () => {
  const [asked, setAsked] = useState(false);

  return (
    <Group
      header="Pro"
      footer={asked ? (
        <span role="status">
          To upgrade, email <a href={`mailto:${PRO_CONTACT_EMAIL}?subject=${encodeURIComponent('HunaPuka Pro')}`}>{PRO_CONTACT_EMAIL}</a> for more information.
        </span>
      ) : 'Photos stored on HunaPuka so shared views include them, chat with your inventory, insurance estimates and one-click classified ads.'}
    >
      <button type="button" className="hp-row is-link" onClick={() => setAsked(true)} aria-expanded={asked}>
        <IconTile icon="fas fa-star" tint="purple" size="sm" />
        <span className="hp-row-text">
          <span className="hp-row-title">Upgrade to Pro</span>
          <span className="hp-row-subtitle">{PRO_PRICE} a month</span>
        </span>
        <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
      </button>
    </Group>
  );
};

export default ProGroup;
