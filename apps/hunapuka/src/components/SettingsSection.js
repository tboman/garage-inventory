import React from 'react';
import ConnectedAgents from './ConnectedAgents';
import ProfileGroup from './ProfileGroup';
import ProGroup from './ProGroup';
import DeleteAccountGroup from './DeleteAccountGroup';
import { NavBar, Group, Segmented, IconTile } from './ui';
import { THEME_OPTIONS } from '../useTheme';
import { isNativeApp } from '../native';

/**
 * Your profile, Pro, your data (insurance list, spreadsheet), how the app looks, the AI agents
 * connected to it, signing out, and deleting the account. The data rows are left out while someone
 * else's inventory is on screen or yours is still loading.
 */
const SettingsSection = ({
  user, onError, onSignOut, onProfileChanged, banners, themePreference, onThemeChange,
  onExportCsv, onInsuranceList,
}) => (
  <div className="settings-section">
    <NavBar title="Settings" />
    {banners}

    <div className="hp-settings">
      <div className="hp-settings-col">
        <ProfileGroup user={user} onChanged={onProfileChanged} onError={onError} />

        {/* Google Play requires its own billing for subscriptions sold in apps, so the
            app does not offer Pro; the website does. */}
        {!isNativeApp() && <ProGroup />}

        {onExportCsv && onInsuranceList && (
          <Group
            header="Your Data"
            footer="The spreadsheet has every item with its place, details, tags and notes. The insurance list prints things with a value, with photos and a total."
          >
            <button type="button" className="hp-row is-link" onClick={onInsuranceList}>
              <IconTile icon="fas fa-file-shield" tint="blue" size="sm" />
              <span className="hp-row-text"><span className="hp-row-title">Insurance List</span></span>
              <i className="fas fa-chevron-right hp-row-chevron" aria-hidden="true"></i>
            </button>
            <button type="button" className="hp-row is-link" onClick={onExportCsv}>
              <IconTile icon="fas fa-file-csv" tint="green" size="sm" />
              <span className="hp-row-text">
                <span className="hp-row-title">Export Spreadsheet</span>
                <span className="hp-row-subtitle">CSV, opens in Excel, Numbers or Google Sheets</span>
              </span>
              <i className="fas fa-arrow-down hp-row-chevron" aria-hidden="true"></i>
            </button>
          </Group>
        )}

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

        <DeleteAccountGroup onDeleted={onSignOut} />
      </div>

      <div className="hp-settings-col">
        {isNativeApp() ? (
          // The agent endpoints live on hunapuka.com and only answer the website.
          <Group header="Connected AI Agents" footer="Connect and manage AI agents on the website, in Settings.">
            <div className="hp-row">
              <span className="hp-row-text"><span className="hp-row-title">On hunapuka.com</span></span>
            </div>
          </Group>
        ) : (
          <ConnectedAgents onError={onError} />
        )}
      </div>
    </div>
  </div>
);

export default SettingsSection;
