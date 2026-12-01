import React from 'react';
import ConnectedAgents from './ConnectedAgents';
import { NavBar, Group, Segmented } from './ui';
import { THEME_OPTIONS } from '../useTheme';

/** How the app looks, the AI agents connected to it, and signing out. */
const SettingsSection = ({ user, onError, onSignOut, banners, themePreference, onThemeChange }) => (
  <div className="settings-section">
    <NavBar title="Settings" />
    {banners}

    <div className="hp-settings">
      <div className="hp-settings-col">
        <Group header="Appearance" footer="System follows your device’s light or dark setting.">
          <div className="hp-row hp-row-segmented">
            <Segmented
              label="Appearance"
              value={themePreference}
              onChange={onThemeChange}
              options={THEME_OPTIONS}
              labels="always"
              block
            />
          </div>
        </Group>

        <Group footer={user.email ? `Signed in as ${user.email}.` : undefined}>
          <button type="button" className="hp-row is-link is-danger is-centered" onClick={onSignOut}>
            <span className="hp-row-title">Sign Out</span>
          </button>
        </Group>
      </div>

      <div className="hp-settings-col">
        <ConnectedAgents onError={onError} />
      </div>
    </div>
  </div>
);

export default SettingsSection;
