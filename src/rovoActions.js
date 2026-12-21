import api, { route } from '@forge/api';
import { getLatestDriftEvent, getAllDriftEvents } from './storage';
import { getConfluenceDecisionDiff } from './confluenceDiff';
import { buildExecutionGraph } from './executionGraph';

/**
 * Rovo Action: Analyze Decision Drift
 */
export async function analyzeDecisionDriftAction(payload) {
  const { projectKey } = payload || {};
  const latest = await getLatestDriftEvent();

  if (!latest) {
    return {
      status: 'NO_EVENTS',
      message:
        'No Confluence decision changes have been recorded yet. Edit a Confluence decision page or scan a page from the Decision Consequence Engine tab in Jira.'
    };
  }

  // Recompute live execution graph if projectKey was supplied
  let report = latest;
  if (projectKey && projectKey !== latest.projectKey) {
    const diff = await getConfluenceDecisionDiff(latest.decision.pageId);
    report = await buildExecutionGraph(diff, projectKey);
  }

  const needsAttention = report.nodes.filter(
    (n) => n.classification === 'OUTDATED' || n.classification === 'LEGACY_DEPENDENCY'
  );

  return {
    status: 'OK',
    decisionTitle: report.decision.title,
    originalDecision: report.decision.originalSummary,
    changedDecision: report.decision.changedSummary,
    driftScore: report.metrics.driftScore,
    implementationCoverage: report.metrics.implementationCoverage,
    outdatedCount: report.metrics.outdatedCount,
    legacyDependencyCount: report.metrics.legacyDepCount,
    affectedTickets: needsAttention.map((n) => ({
      key: n.key,
      summary: n.summary,
      status: n.status,
      classification: n.classification,
      assignee: n.assignee,
      evidence: n.evidence
    }))
  };
}

/**
 * Rovo Action: Flag an Outdated Jira Ticket with a Decision Drift comment
 */
export async function flagOutdatedTicketAction(payload) {
  const { issueKey, reason } = payload || {};
  if (!issueKey) {
    return { success: false, error: 'issueKey is required' };
  }

  const latest = await getLatestDriftEvent();
  const decisionRef = latest
    ? `Confluence Decision "${latest.decision.title}" (v${latest.decision.currentVersion})`
    : 'Recent Confluence Decision Change';

  const body = {
    body: {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: `⚠️ Decision Drift Alert — ${decisionRef}`,
              marks: [{ type: 'strong' }]
            }
          ]
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: reason || 'This task appears to reference the previous decision and may require updates.'
            }
          ]
        },
        ...(latest
          ? [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Original: ', marks: [{ type: 'strong' }] },
                  { type: 'text', text: latest.decision.originalSummary }
                ]
              },
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Updated: ', marks: [{ type: 'strong' }] },
                  { type: 'text', text: latest.decision.changedSummary }
                ]
              }
            ]
          : [])
      ]
    }
  };

  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    return { success: false, error: `Jira comment failed (${res.status}): ${errText}` };
  }

  return {
    success: true,
    issueKey,
    message: `Posted Decision Drift alert comment on ${issueKey}.`
  };
}

/**
 * Rovo & UI Action: Realign an Outdated Jira Ticket summary & description to match the new decision
 */
export async function realignTicketAction(payload) {
  const { issueKey, newSummary, newDescription } = payload || {};
  if (!issueKey || !newSummary) {
    return { success: false, error: 'issueKey and newSummary are required' };
  }

  const fields = { summary: newSummary };
  if (newDescription) {
    fields.description = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: newDescription }]
        }
      ]
    };
  }

  const updateRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    return { success: false, error: `Failed to update ${issueKey} (${updateRes.status}): ${errText}` };
  }

  const latest = await getLatestDriftEvent();
  const decisionTitle = latest?.decision?.title || 'Confluence Decision';

  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      body: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: `✅ Realigned to "${decisionTitle}" — Summary updated to: "${newSummary}"`,
                marks: [{ type: 'strong' }]
              }
            ]
          }
        ]
      }
    })
  });

  return {
    success: true,
    issueKey,
    newSummary,
    message: `Realigned ${issueKey} to "${newSummary}".`
  };
}
