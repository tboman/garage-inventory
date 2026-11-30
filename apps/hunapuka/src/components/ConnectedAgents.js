import React, { useEffect, useState } from 'react';
import { fetchConnectedAgents, disconnectAgent } from '../poppyApi';
import { Group, IconTile } from './ui';

// AI agents the owner has connected to their inventory through the Personal Agent
// Protocol sign-in. Disconnecting revokes the agent's tokens straight away.
const ConnectedAgents = ({ onError }) => {
  const [agents, setAgents] = useState(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchConnectedAgents()
      .then(list => { if (!cancelled) setAgents(list); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);

  const disconnect = async (agent) => {
    setSaving(true);
    try {
      await disconnectAgent(agent.id);
      setAgents(list => list.filter(a => a.id !== agent.id));
    } catch (err) {
      onError(`Failed to disconnect ${agent.name}: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Group
      header="Connected AI Agents"
      footer="Personal AI agents you have connected to your inventory. They work with item names, descriptions and structure, never photos."
    >
      {failed ? (
        <div className="hp-row hp-row-muted">Could not load connected agents.</div>
      ) : agents === null ? (
        <div className="hp-row hp-row-muted">Loading…</div>
      ) : agents.length === 0 ? (
        <div className="hp-row hp-row-muted">No agents are connected.</div>
      ) : (
        agents.map(agent => (
          <div key={agent.id} className="hp-row">
            <IconTile icon="fas fa-robot" tint="indigo" size="sm" />
            <span className="hp-row-text">
              <span className="hp-row-title">{agent.name}</span>
              <span className="hp-row-subtitle">
                {agent.domain ? `${agent.domain} · ` : ''}connected {new Date(agent.connected_at).toLocaleDateString()}
              </span>
              <span className="hp-chips">
                <span className={`hp-chip${agent.can_write ? ' is-orange' : ''}`}>
                  {agent.can_write && agent.can_read
                    ? 'Can read and change'
                    : agent.can_write ? 'Can add and change' : agent.can_read ? 'Read only' : 'No reading'}
                </span>
                {agent.can_delete && <span className="hp-chip is-red">Can delete</span>}
                {agent.verified === false && (
                  <span className="hp-chip is-dark" title="This agent did not prove who it is">Unverified</span>
                )}
              </span>
            </span>
            <button
              type="button"
              className="hp-btn is-plain is-danger"
              onClick={() => disconnect(agent)}
              disabled={saving}
            >
              Disconnect
            </button>
          </div>
        ))
      )}
    </Group>
  );
};

export default ConnectedAgents;
