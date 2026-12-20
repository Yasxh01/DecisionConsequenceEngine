import React, { useEffect, useState } from 'react';
import { invoke, view } from '@forge/bridge';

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

function ExecutionGraphSVG({ decision, nodes, edges }) {
  const displayNodes = nodes.slice(0, 8);
  const width = 860;
  const rowHeight = 66;
  const height = Math.max(220, displayNodes.length * rowHeight + 40);

  const rootX = 24;
  const rootY = height / 2 - 28;
  const nodeX = 330;
  const depX = 630;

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

  return (
    <div className="graph-wrapper">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#8993a4" />
          </marker>
        </defs>

        {/* Edges from Confluence Decision to primary Jira tasks */}
        {primaryNodes.map((n) => {
          const pos = positions.get(n.key);
          return (
            <line
              key={`root-${n.key}`}
              x1={rootX + 210}
              y1={rootY + 28}
              x2={pos.x}
              y2={pos.y + 24}
              stroke="#b3bac5"
              strokeWidth="1.8"
              markerEnd="url(#arrow)"
            />
          );
        })}

        {/* Edges between Jira tasks (dependencies) */}
        {edges.map((e, idx) => {
          const from = positions.get(e.from);
          const to = positions.get(e.to);
          if (!from || !to) return null;
          return (
            <g key={`edge-${idx}`}>
              <line
                x1={from.x + 210}
                y1={from.y + 24}
                x2={to.x}
                y2={to.y + 24}
                stroke="#ff8b00"
                strokeWidth="2"
                strokeDasharray="4 2"
                markerEnd="url(#arrow)"
              />
              <text
                x={(from.x + 210 + to.x) / 2}
                y={(from.y + to.y) / 2 + 18}
                fontSize="10"
                fill="#5e6c84"
                textAnchor="middle"
              >
                {e.relation}
              </text>
            </g>
          );
        })}

        {/* Root Confluence Decision Node */}
        <g>
          <rect
            x={rootX}
            y={rootY}
            width="210"
            height="56"
            rx="8"
            fill="#deebff"
            stroke="#0052cc"
            strokeWidth="2"
          />
          <text x={rootX + 12} y={rootY + 22} fontSize="11" fontWeight="700" fill="#0747a6">
            CONFLUENCE DECISION (v{decision.currentVersion})
          </text>
          <text x={rootX + 12} y={rootY + 40} fontSize="12" fontWeight="600" fill="#172b4d">
            {(decision.title || '').slice(0, 26)}
          </text>
        </g>

        {/* Jira Task Nodes */}
        {displayNodes.map((n) => {
          const pos = positions.get(n.key);
          if (!pos) return null;
          const colors = getNodeColors(n.classification);
          return (
            <g key={n.key}>
              <rect
                x={pos.x}
                y={pos.y}
                width="210"
                height="48"
                rx="6"
                fill={colors.fill}
                stroke={colors.stroke}
                strokeWidth="1.8"
              />
              <text x={pos.x + 10} y={pos.y + 19} fontSize="11" fontWeight="700" fill={colors.text}>
                {n.key} · {getClassificationLabel(n.classification)}
              </text>
              <text x={pos.x + 10} y={pos.y + 36} fontSize="11" fill="#172b4d">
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
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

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

  async function handleScanPage(e) {
    e.preventDefault();
    if (!pageIdInput.trim()) return;
    setScanning(true);
    setError('');
    setStatusMessage('');
    try {
      const res = await invoke('scanConfluencePage', { pageId: pageIdInput.trim() });
      setData((prev) => ({ ...(prev || {}), hasData: true, report: res.report }));
      setStatusMessage(`Scanned Confluence page ${pageIdInput.trim()} successfully.`);
    } catch (err) {
      setError(err.message || 'Failed to scan Confluence page.');
    } finally {
      setScanning(false);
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

  const report = data?.report;
  const metrics = report?.metrics;
  const decision = report?.decision;

  const scoreClass =
    !metrics ? '' : metrics.driftScore >= 50 ? 'score-high' : metrics.driftScore >= 20 ? 'score-med' : 'score-low';

  return (
    <div className="container">
      <div className="header">
        <div className="title-group">
          <h1>Decision Consequence Engine</h1>
          <div className="subtitle">
            Detects changed decisions in Confluence and traces incomplete implementation across Jira tasks & dependencies.
          </div>
        </div>

        <form className="scan-bar" onSubmit={handleScanPage}>
          <input
            className="input"
            type="text"
            placeholder="Confluence Page ID (e.g. 327682)"
            value={pageIdInput}
            onChange={(e) => setPageIdInput(e.target.value)}
          />
          <button className="btn btn-primary" type="submit" disabled={scanning}>
            {scanning ? 'Scanning...' : 'Scan Page'}
          </button>
          <button className="btn btn-secondary" type="button" onClick={loadDashboard} disabled={loading}>
            Refresh
          </button>
        </form>
      </div>

      {error && <div className="banner-error">{error}</div>}
      {statusMessage && (
        <div className="card" style={{ marginBottom: 14, background: '#e3fcef', borderColor: '#abf5d1' }}>
          {statusMessage}
        </div>
      )}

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
              <span className="metric-label">Decision Drift Score</span>
              <span className={`metric-value ${scoreClass}`}>{metrics.driftScore}%</span>
              <span className="subtitle">
                {metrics.outdatedCount} outdated · {metrics.legacyDepCount} legacy deps
              </span>
            </div>
            <div className="card metric-card">
              <span className="metric-label">Implementation Coverage</span>
              <span className="metric-value score-low">{metrics.implementationCoverage}%</span>
              <span className="subtitle">
                {metrics.alignedCount} of {metrics.activeTotal} active tasks aligned
              </span>
            </div>
            <div className="card metric-card">
              <span className="metric-label">Decision Version</span>
              <span className="metric-value">v{decision.currentVersion}</span>
              <span className="subtitle">Updated by {decision.updatedBy}</span>
            </div>
            <div className="card metric-card">
              <span className="metric-label">Tracked Jira Tasks</span>
              <span className="metric-value">{report.nodes.length}</span>
              <span className="subtitle">{report.edges.length} dependency links</span>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <h2 className="section-title">
              Side-by-Side Decision Change: {decision.title}
            </h2>
            <div className="diff-grid">
              <div className="diff-box diff-old">
                <div className="diff-label" style={{ color: '#bf2600' }}>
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
            <h2 className="section-title">Decision-to-Execution Graph</h2>
            {report.nodes.length === 0 ? (
              <div className="subtitle">
                No matching Jira tasks found yet. Link or mention Jira keys (e.g. <code>PAY-1</code>) in the Confluence page, or create tasks in this project.
              </div>
            ) : (
              <ExecutionGraphSVG decision={decision} nodes={report.nodes} edges={report.edges} />
            )}
          </div>

          <div className="card">
            <h2 className="section-title">Tasks Requiring Attention & Execution Status</h2>
            <div className="ticket-list">
              {report.nodes.map((node) => (
                <div key={node.key} className="ticket-row">
                  <div>
                    <div>
                      <span className="ticket-key">{node.key}</span>
                      <strong>{node.summary}</strong>
                      <span className={getBadgeClass(node.classification)} style={{ marginLeft: 8 }}>
                        {getClassificationLabel(node.classification)}
                      </span>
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
                    <button
                      className="btn btn-danger-outline"
                      onClick={() => handleFlagTicket(node)}
                      disabled={flaggingKey === node.key}
                    >
                      {flaggingKey === node.key ? 'Flagging...' : 'Flag in Jira'}
                    </button>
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

  useEffect(() => {
    invoke('getIssueDriftStatus')
      .then((res) => setState({ loading: false, data: res }))
      .catch(() => setState({ loading: false, data: null }));
  }, []);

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
      <div className="subtitle" style={{ marginBottom: 8 }}>
        <strong>Changed:</strong> {decision.changedSummary}
      </div>
      <ul className="evidence-list">
        {node.evidence.map((ev, i) => (
          <li key={i}>{ev}</li>
        ))}
      </ul>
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
