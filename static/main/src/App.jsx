import React, { useEffect, useState } from 'react';
import { invoke, router, view } from '@forge/bridge';

function getBadgeClass(classification) {
  if (classification === 'OUTDATED') return 'pill pill-red';
  if (classification === 'LEGACY_DEPENDENCY') return 'pill pill-amber';
  if (classification === 'DONE') return 'pill pill-blue';
  return 'pill pill-green';
}

function getClassificationLabel(classification) {
  if (classification === 'OUTDATED') return 'Outdated';
  if (classification === 'LEGACY_DEPENDENCY') return 'Legacy Dependency';
  if (classification === 'DONE') return 'Done';
  return 'Aligned';
}

function getNodeColors(classification) {
  if (classification === 'OUTDATED') return { fill: '#ffebe6', stroke: '#de350b', text: '#bf2600' };
  if (classification === 'LEGACY_DEPENDENCY') return { fill: '#fffae6', stroke: '#ff8b00', text: '#974f0c' };
  if (classification === 'DONE') return { fill: '#deebff', stroke: '#0052cc', text: '#0747a6' };
  return { fill: '#e3fcef', stroke: '#00875a', text: '#006644' };
}

function ScoreRing({ score }) {
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const color = score >= 50 ? '#de350b' : score >= 20 ? '#ff8b00' : '#00875a';

  return (
    <svg width="60" height="60" viewBox="0 0 60 60">
      <circle cx="30" cy="30" r={radius} fill="none" stroke="#ebecf0" strokeWidth="6" />
      <circle
        cx="30"
        cy="30"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="6"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 30 30)"
      />
    </svg>
  );
}

function ExecutionGraphSVG({ decision, nodes, edges, selectedKey, onSelectNode }) {
  const displayNodes = nodes.slice(0, 8);
  const width = 880;
  const rowHeight = 70;
  const height = Math.max(230, displayNodes.length * rowHeight + 40);

  const rootX = 20;
  const rootY = height / 2 - 32;
  const nodeX = 330;
  const depX = 640;

  const dependentKeys = new Set(edges.map((e) => e.to));
  const primaryNodes = displayNodes.filter((n) => !dependentKeys.has(n.key));
  const secondaryNodes = displayNodes.filter((n) => dependentKeys.has(n.key));

  const positions = new Map();
  primaryNodes.forEach((n, idx) => {
    positions.set(n.key, { x: nodeX, y: 24 + idx * rowHeight });
  });
  secondaryNodes.forEach((n, idx) => {
    positions.set(n.key, { x: depX, y: 24 + idx * rowHeight });
  });

  const bezierPath = (x1, y1, x2, y2) => {
    const cx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
  };

  return (
    <div className="graph-wrapper">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#8993a4" />
          </marker>
          <marker id="arrow-amber" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#ff8b00" />
          </marker>
        </defs>

        {primaryNodes.map((n) => {
          const pos = positions.get(n.key);
          return (
            <path
              key={`root-${n.key}`}
              d={bezierPath(rootX + 220, rootY + 32, pos.x, pos.y + 25)}
              fill="none"
              stroke="#c1c7d0"
              strokeWidth="2"
              markerEnd="url(#arrow)"
            />
          );
        })}

        {edges.map((e, idx) => {
          const from = positions.get(e.from);
          const to = positions.get(e.to);
          if (!from || !to) return null;
          return (
            <g key={`edge-${idx}`}>
              <path
                d={bezierPath(from.x + 215, from.y + 25, to.x, to.y + 25)}
                fill="none"
                stroke="#ff8b00"
                strokeWidth="2.2"
                strokeDasharray="5 3"
                markerEnd="url(#arrow-amber)"
              />
              <rect
                x={(from.x + 215 + to.x) / 2 - 26}
                y={(from.y + to.y) / 2 + 12}
                width="52"
                height="16"
                rx="4"
                fill="#fff"
                stroke="#ffe380"
              />
              <text
                x={(from.x + 215 + to.x) / 2}
                y={(from.y + to.y) / 2 + 23}
                fontSize="10"
                fontWeight="600"
                fill="#974f0c"
                textAnchor="middle"
              >
                {e.relation}
              </text>
            </g>
          );
        })}

        <g>
          <rect
            x={rootX}
            y={rootY}
            width="220"
            height="64"
            rx="10"
            fill="#deebff"
            stroke="#0052cc"
            strokeWidth="2"
          />
          <text x={rootX + 12} y={rootY + 23} fontSize="10" fontWeight="700" fill="#0747a6">
            CONFLUENCE DECISION (v{decision.currentVersion})
          </text>
          <text x={rootX + 12} y={rootY + 44} fontSize="12" fontWeight="700" fill="#172b4d">
            {(decision.title || '').slice(0, 27)}
          </text>
        </g>

        {displayNodes.map((n) => {
          const pos = positions.get(n.key);
          if (!pos) return null;
          const colors = getNodeColors(n.classification);
          const isSelected = selectedKey === n.key;
          return (
            <g
              key={n.key}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectNode(n.key === selectedKey ? null : n.key)}
            >
              <rect
                x={pos.x}
                y={pos.y}
                width="215"
                height="50"
                rx="8"
                fill={colors.fill}
                stroke={isSelected ? '#0052cc' : colors.stroke}
                strokeWidth={isSelected ? '3' : '1.8'}
              />
              <text x={pos.x + 11} y={pos.y + 20} fontSize="11" fontWeight="700" fill={colors.text}>
                {n.key} · {getClassificationLabel(n.classification)}
              </text>
              <text x={pos.x + 11} y={pos.y + 38} fontSize="11" fill="#172b4d">
                {(n.summary || '').slice(0, 28)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ProjectPageRadar() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageIdInput, setPageIdInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [flaggingKey, setFlaggingKey] = useState('');
  const [flaggedKeys, setFlaggedKeys] = useState([]);
  const [realigningKey, setRealigningKey] = useState('');
  const [flaggingAll, setFlaggingAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [selectedKey, setSelectedKey] = useState(null);

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const res = await invoke('getDashboardData');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleScanPage(e, overrideId) {
    if (e) e.preventDefault();
    const targetId = (overrideId || pageIdInput).trim();
    if (!targetId) return;
    setScanning(true);
    setError('');
    setStatusMessage('');
    try {
      const res = await invoke('scanConfluencePage', { pageId: targetId });
      setData((prev) => ({ ...(prev || {}), hasData: true, report: res.report }));
      setStatusMessage(`Scanned Confluence page ${targetId} successfully.`);
    } catch (err) {
      setError(err.message || 'Failed to scan Confluence page.');
    } finally {
      setScanning(false);
    }
  }

  async function handleSelectDecision(pageId) {
    setScanning(true);
    setError('');
    try {
      const res = await invoke('selectDecisionEvent', { pageId });
      setData((prev) => ({ ...(prev || {}), hasData: true, report: res.report, events: res.events }));
    } catch (err) {
      setError(err.message || 'Failed to switch decision.');
    } finally {
      setScanning(false);
    }
  }

  async function handleCopySummary() {
    if (!report) return;
    const lines = [
      `## Decision Drift Report: ${decision.title} (v${decision.previousVersion || 1} -> v${decision.currentVersion})`,
      `- **Decision Drift Score:** ${metrics.driftScore}% (${metrics.outdatedCount} outdated, ${metrics.legacyDepCount} legacy dependencies)`,
      `- **Implementation Coverage:** ${metrics.implementationCoverage}% (${metrics.alignedCount}/${metrics.activeTotal} aligned)`,
      `- **Original:** ${decision.originalSummary}`,
      `- **Changed:** ${decision.changedSummary}`,
      '',
      '### Tasks Requiring Attention',
      ...atRiskNodes.map((n) => `- **${n.key}** (${n.classification}): ${n.summary} — ${n.evidence.join('; ')}`)
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setStatusMessage('Copied Markdown Drift Summary to clipboard.');
    } catch {
      setError('Clipboard permission blocked in browser.');
    }
  }

  async function handleFlagAll(atRiskNodes) {
    if (!atRiskNodes.length) return;
    setFlaggingAll(true);
    setError('');
    setStatusMessage('');
    try {
      const res = await invoke('flagAllAtRisk', {
        tickets: atRiskNodes.map((n) => ({ key: n.key, reason: n.evidence.join('; ') }))
      });
      if (res.success) {
        setFlaggedKeys((prev) => (prev.includes(node.key) ? prev : [...prev, node.key]));
        setStatusMessage(res.message);
      } else {
        setError(res.error || 'Could not flag tickets.');
      }
    } catch (err) {
      setError(err.message || 'Batch flag failed.');
    } finally {
      setFlaggingAll(false);
    }
  }

  async function handleFlagTicket(node) {
    setFlaggingKey(node.key);
    setError('');
    setStatusMessage('');
    try {
      const res = await invoke('flagTicket', {
        issueKey: node.key,
        reason: node.evidence.join('; ')
      });
      if (res.success) {
        setFlaggedKeys((prev) => (prev.includes(node.key) ? prev : [...prev, node.key]));
        setStatusMessage(res.message);
      } else {
        setError(res.error || `Could not flag ${node.key}.`);
      }
    } catch (err) {
      setError(err.message || `Failed to flag ${node.key}.`);
    } finally {
      setFlaggingKey('');
    }
  }

  async function handleRealignTicket(node) {
    setRealigningKey(node.key);
    setError('');
    setStatusMessage('');
    try {
      const res = await invoke('realignTicket', {
        issueKey: node.key,
        currentSummary: node.summary
      });
      if (res.success) {
        setStatusMessage(res.message);
        await loadDashboard();
      } else {
        setError(res.error || `Could not realign ${node.key}.`);
      }
    } catch (err) {
      setError(err.message || `Failed to realign ${node.key}.`);
    } finally {
      setRealigningKey('');
    }
  }

  const report = data?.report;
  const metrics = report?.metrics;
  const decision = report?.decision;
  const nodes = report?.nodes || [];
  const pages = data?.pages || [];
  const events = data?.events || [];

  const atRiskNodes = nodes.filter(
    (n) => n.classification === 'OUTDATED' || n.classification === 'LEGACY_DEPENDENCY'
  );

  const ownerMap = new Map();
  for (const n of atRiskNodes) {
    const name = n.assignee || 'Unassigned';
    ownerMap.set(name, (ownerMap.get(name) || 0) + 1);
  }
  const affectedOwners = [...ownerMap.entries()];

  const scoreClass =
    !metrics ? '' : metrics.driftScore >= 50 ? 'score-high' : metrics.driftScore >= 20 ? 'score-med' : 'score-low';

  const filteredNodes = nodes.filter((n) => {
    if (filter === 'ATTENTION') return n.classification === 'OUTDATED' || n.classification === 'LEGACY_DEPENDENCY';
    if (filter === 'ALL') return true;
    return n.classification === filter;
  });

  const selectedNode = nodes.find((n) => n.key === selectedKey) || null;

  return (
    <div className="container">
      <div className="hero-header">
        <div>
          <h1 className="hero-title">
            Decision Consequence Engine
            <span className="hero-badge">Confluence → Jira Graph</span>
          </h1>
          <div className="hero-subtitle">
            Detects changed decisions in Confluence and traces incomplete implementation across Jira tasks & dependencies.
          </div>
        </div>

        <form className="scan-bar" onSubmit={handleScanPage}>
          {pages.length > 0 && (
            <select
              className="select-input"
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  setPageIdInput(e.target.value);
                  handleScanPage(null, e.target.value);
                }
              }}
            >
              <option value="">Pick Confluence page...</option>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} (v{p.version})
                </option>
              ))}
            </select>
          )}
          <input
            className="input"
            type="text"
            placeholder="or Page ID (e.g. 393219)"
            value={pageIdInput}
            onChange={(e) => setPageIdInput(e.target.value)}
          />
          <button className="btn btn-primary" type="submit" disabled={scanning}>
            {scanning ? 'Scanning...' : 'Scan Page'}
          </button>
          <button className="btn btn-hero-secondary" type="button" onClick={loadDashboard} disabled={loading}>
            Refresh
          </button>
        </form>
      </div>

      {events.length > 1 && (
        <div className="history-strip">
          <span className="metric-label">Recent Decisions:</span>
          {events.map((ev) => (
            <button
              key={ev.decision.pageId}
              type="button"
              className={`filter-tab ${decision?.pageId === ev.decision.pageId ? 'active' : ''}`}
              onClick={() => handleSelectDecision(ev.decision.pageId)}
            >
              {ev.decision.title} ({ev.metrics.driftScore}% drift)
            </button>
          ))}
        </div>
      )}

      {error && <div className="banner-error">{error}</div>}
      {statusMessage && <div className="banner-success">{statusMessage}</div>}

      {loading && !report ? (
        <div className="card empty-state">Loading Decision-to-Execution Graph...</div>
      ) : !report ? (
        <div className="card empty-state">
          <h3>No Confluence decision changes scanned yet</h3>
          <p className="subtitle">
            Edit any Confluence decision page (or enter a Confluence Page ID above and click <strong>Scan Page</strong>) to build the Decision-to-Execution Graph.
          </p>
        </div>
      ) : (
        <>
          <div className="metrics-grid">
            <div className="card metric-card">
              <div>
                <div className="metric-label">Decision Drift Score</div>
                <div className={`metric-value ${scoreClass}`}>{metrics.driftScore}%</div>
                <div className="subtitle">
                  {metrics.outdatedCount} outdated · {metrics.legacyDepCount} legacy deps
                </div>
              </div>
              <ScoreRing score={metrics.driftScore} />
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className="metric-label">Implementation Coverage</div>
              <div className="metric-value score-low">{metrics.implementationCoverage}%</div>
              <div className="subtitle">
                {metrics.alignedCount} of {metrics.activeTotal} active tasks aligned
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${metrics.implementationCoverage}%` }} />
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className="metric-label">Confluence Decision</div>
              <div className="metric-value">v{decision.currentVersion}</div>
              <div className="subtitle">Page #{decision.pageId}</div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className="metric-label">Execution Graph</div>
              <div className="metric-value">{nodes.length} tasks</div>
              <div className="subtitle">{report.edges.length} dependency link(s)</div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <div className="section-header">
              <h2 className="section-title">Side-by-Side Decision Change: {decision.title}</h2>
              <span className="pill pill-blue">
                v{decision.previousVersion || 1} → v{decision.currentVersion}
              </span>
            </div>
            <div className="diff-grid">
              <div className="diff-box diff-old">
                <div className="diff-label" style={{ color: '#bf2600' }}>
                  <span className="diff-marker diff-marker-old">−</span>
                  Original Decision (v{decision.previousVersion || 1})
                </div>
                <div>{decision.originalSummary}</div>
                <div className="pill-row">
                  {(decision.exclusiveOldTerms || []).map((t) => (
                    <span key={t} className="pill pill-red">
                      Old: {t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="diff-box diff-new">
                <div className="diff-label" style={{ color: '#006644' }}>
                  <span className="diff-marker diff-marker-new">+</span>
                  Changed Decision (v{decision.currentVersion})
                </div>
                <div>{decision.changedSummary}</div>
                <div className="pill-row">
                  {(decision.exclusiveNewTerms || []).map((t) => (
                    <span key={t} className="pill pill-green">
                      New: {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <div className="section-header">
              <h2 className="section-title">Decision-to-Execution Graph</h2>
              <div className="legend">
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: '#00875a' }} /> Aligned
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: '#de350b' }} /> Outdated
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: '#ff8b00' }} /> Legacy Dependency
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: '#0052cc' }} /> Done
                </span>
              </div>
            </div>

            {nodes.length === 0 ? (
              <div className="subtitle">
                No matching Jira tasks found yet. Link or mention Jira keys in the Confluence page, or create tasks in this project.
              </div>
            ) : (
              <>
                <ExecutionGraphSVG
                  decision={decision}
                  nodes={nodes}
                  edges={report.edges}
                  selectedKey={selectedKey}
                  onSelectNode={setSelectedKey}
                />
                {selectedNode && (
                  <div className="inspector-box">
                    <div>
                      <span className="ticket-key">{selectedNode.key}</span>
                      <strong>{selectedNode.summary}</strong>
                      <span className={getBadgeClass(selectedNode.classification)} style={{ marginLeft: 8 }}>
                        {getClassificationLabel(selectedNode.classification)}
                      </span>
                      <div className="subtitle" style={{ marginTop: 4 }}>
                        {selectedNode.evidence.join(' · ')}
                      </div>
                    </div>
                    {(selectedNode.classification === 'OUTDATED' ||
                      selectedNode.classification === 'LEGACY_DEPENDENCY') && (
                      <button
                        className="btn btn-danger-outline"
                        onClick={() => handleFlagTicket(selectedNode)}
                        disabled={flaggingKey === selectedNode.key || flaggedKeys.includes(selectedNode.key)}
                      >
                        {flaggedKeys.includes(selectedNode.key)
                          ? 'Flagged ✓'
                          : flaggingKey === selectedNode.key
                          ? 'Flagging...'
                          : 'Flag in Jira'}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="card">
            <div className="section-header">
              <div>
                <h2 className="section-title">Tasks & Execution Status</h2>
                {affectedOwners.length > 0 && (
                  <div className="owners-strip">
                    <span className="subtitle" style={{ alignSelf: 'center' }}>
                      Owners impacted:
                    </span>
                    {affectedOwners.map(([owner, count]) => (
                      <span key={owner} className="owner-chip">
                        {owner} · <span style={{ color: '#de350b' }}>{count} at risk</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleCopySummary}
                >
                  Copy Summary
                </button>
                {atRiskNodes.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    onClick={() => handleFlagAll(atRiskNodes)}
                    disabled={flaggingAll}
                  >
                    {flaggingAll ? 'Flagging All...' : `Flag All At-Risk (${atRiskNodes.length})`}
                  </button>
                )}
                <div className="filter-tabs">
                  {[
                    { id: 'ALL', label: `All (${nodes.length})` },
                    {
                      id: 'ATTENTION',
                      label: `Needs Attention (${metrics.outdatedCount + metrics.legacyDepCount})`
                    },
                    { id: 'OUTDATED', label: `Outdated (${metrics.outdatedCount})` },
                    { id: 'LEGACY_DEPENDENCY', label: `Legacy Dep (${metrics.legacyDepCount})` },
                    { id: 'ALIGNED', label: `Aligned (${metrics.alignedCount})` }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`filter-tab ${filter === tab.id ? 'active' : ''}`}
                      onClick={() => setFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="ticket-list">
              {filteredNodes.map((node) => (
                <div
                  key={node.key}
                  className={`ticket-row ${selectedKey === node.key ? 'ticket-row-selected' : ''}`}
                >
                  <div>
                    <div>
                      <button
                        type="button"
                        className="ticket-key"
                        onClick={() => router.open(`/browse/${node.key}`)}
                        title={`Open ${node.key} in Jira`}
                      >
                        {node.key} ↗
                      </button>
                      <strong>{node.summary}</strong>
                      <span className={getBadgeClass(node.classification)} style={{ marginLeft: 8 }}>
                        {getClassificationLabel(node.classification)}
                      </span>
                      {flaggedKeys.includes(node.key) && (
                        <span className="pill pill-blue" style={{ marginLeft: 6 }}>
                          Flagged in Jira ✓
                        </span>
                      )}
                    </div>
                    <div className="subtitle" style={{ marginTop: 4 }}>
                      Status: {node.status} · Assignee: {node.assignee}
                    </div>
                    <ul className="evidence-list">
                      {node.evidence.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                  </div>

                  {(node.classification === 'OUTDATED' || node.classification === 'LEGACY_DEPENDENCY') && (
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {node.classification === 'OUTDATED' && (
                        <button
                          className="btn btn-success-outline"
                          onClick={() => handleRealignTicket(node)}
                          disabled={realigningKey === node.key}
                        >
                          {realigningKey === node.key ? 'Realigning...' : 'Realign'}
                        </button>
                      )}
                      <button
                        className={flaggedKeys.includes(node.key) ? 'btn btn-flagged' : 'btn btn-danger-outline'}
                        onClick={() => handleFlagTicket(node)}
                        disabled={flaggingKey === node.key || flaggedKeys.includes(node.key)}
                      >
                        {flaggedKeys.includes(node.key)
                          ? 'Flagged ✓'
                          : flaggingKey === node.key
                          ? 'Flagging...'
                          : 'Flag in Jira'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function IssuePanelAlert() {
  const [state, setState] = useState({ loading: true, data: null });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function loadIssue() {
    try {
      const res = await invoke('getIssueDriftStatus');
      setState({ loading: false, data: res });
    } catch {
      setState({ loading: false, data: null });
    }
  }

  useEffect(() => {
    loadIssue();
  }, []);

  async function handlePanelFlag(node) {
    setBusy(true);
    setFeedback('');
    try {
      const res = await invoke('flagTicket', {
        issueKey: node.key,
        reason: node.evidence.join('; ')
      });
      setFeedback(res.success ? res.message : res.error || 'Flag failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePanelRealign(node) {
    setBusy(true);
    setFeedback('');
    try {
      const res = await invoke('realignTicket', {
        issueKey: node.key,
        currentSummary: node.summary
      });
      setFeedback(res.success ? res.message : res.error || 'Realign failed.');
      if (res.success) await loadIssue();
    } finally {
      setBusy(false);
    }
  }

  if (state.loading) return <div className="compact-container">Checking decision alignment...</div>;
  if (!state.data?.hasData) {
    return (
      <div className="compact-container subtitle">
        No Confluence decision changes tracked yet.
      </div>
    );
  }

  const { decision, node } = state.data;
  if (!node) {
    return (
      <div className="compact-container">
        <span className="pill pill-green">No Drift Detected</span>
        <p className="subtitle" style={{ marginTop: 6 }}>
          Latest decision: <strong>{decision.title}</strong> (v{decision.currentVersion})
        </p>
      </div>
    );
  }

  return (
    <div className="compact-container">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span className={getBadgeClass(node.classification)}>
          {getClassificationLabel(node.classification)}
        </span>
        <strong>{decision.title}</strong>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
        <div className="diff-box diff-old" style={{ padding: 8, fontSize: 12 }}>
          <div style={{ fontWeight: 700, color: '#bf2600', marginBottom: 2 }}>
            Original (v{decision.previousVersion || 1})
          </div>
          <div>{decision.originalSummary}</div>
        </div>
        <div className="diff-box diff-new" style={{ padding: 8, fontSize: 12 }}>
          <div style={{ fontWeight: 700, color: '#006644', marginBottom: 2 }}>
            Changed (v{decision.currentVersion})
          </div>
          <div>{decision.changedSummary}</div>
        </div>
      </div>

      <ul className="evidence-list" style={{ marginBottom: 8 }}>
        {node.evidence.map((ev, i) => (
          <li key={i}>{ev}</li>
        ))}
      </ul>

      {(node.classification === 'OUTDATED' || node.classification === 'LEGACY_DEPENDENCY') && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          {node.classification === 'OUTDATED' && (
            <button
              className="btn btn-success-outline"
              disabled={busy}
              onClick={() => handlePanelRealign(node)}
            >
              {busy ? 'Working...' : 'Realign Ticket'}
            </button>
          )}
          <button
            className="btn btn-danger-outline"
            disabled={busy}
            onClick={() => handlePanelFlag(node)}
          >
            {busy ? 'Working...' : 'Flag in Jira'}
          </button>
        </div>
      )}
      {feedback && (
        <div className="subtitle" style={{ marginTop: 6, color: '#006644', fontWeight: 600 }}>
          {feedback}
        </div>
      )}
    </div>
  );
}

function ConfluenceBylineImpact() {
  const [state, setState] = useState({ loading: true, data: null });

  useEffect(() => {
    invoke('getConfluencePageImpact')
      .then((res) => setState({ loading: false, data: res }))
      .catch(() => setState({ loading: false, data: null }));
  }, []);

  if (state.loading) return <div className="compact-container">Checking Jira impact...</div>;
  const report = state.data?.report;
  if (!report) return <div className="compact-container">No Jira impact data yet.</div>;

  return (
    <div className="compact-container">
      <div style={{ marginBottom: 6 }}>
        <strong>Decision Drift Score: </strong>
        <span className={report.metrics.driftScore >= 50 ? 'pill pill-red' : 'pill pill-green'}>
          {report.metrics.driftScore}%
        </span>
      </div>
      <div className="subtitle">
        {report.metrics.outdatedCount} outdated Jira task(s), {report.metrics.legacyDepCount} legacy dependency risk(s).
      </div>
    </div>
  );
}

export default function App() {
  const [moduleKey, setModuleKey] = useState('decision-consequence-radar');

  useEffect(() => {
    view.getContext().then((ctx) => {
      if (ctx?.moduleKey) {
        setModuleKey(ctx.moduleKey);
      }
    });
  }, []);

  if (moduleKey === 'decision-drift-issue-panel') {
    return <IssuePanelAlert />;
  }
  if (moduleKey === 'decision-impact-byline') {
    return <ConfluenceBylineImpact />;
  }
  return <ProjectPageRadar />;
}
