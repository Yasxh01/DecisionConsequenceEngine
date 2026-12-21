import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import { getConfluenceDecisionDiff, listRecentConfluencePages } from './confluenceDiff';
import { buildExecutionGraph } from './executionGraph';
import {
  saveDriftEvent,
  getLatestDriftEvent,
  getAllDriftEvents,
  getDriftEventByPage
} from './storage';
import {
  analyzeDecisionDriftAction,
  flagOutdatedTicketAction,
  realignTicketAction
} from './rovoActions';

const resolver = new Resolver();

/**
 * Returns the latest Decision Drift report (or refreshes it for the active Jira project).
 */
resolver.define('getDashboardData', async (req) => {
  const projectKey = req.context?.extension?.project?.key || '';
  const [events, pages] = await Promise.all([
    getAllDriftEvents(),
    listRecentConfluencePages(20).catch(() => [])
  ]);
  const latest = events[0] || (await getLatestDriftEvent());

  if (!latest) {
    return { hasData: false, events: [], pages, projectKey };
  }

  // Refresh both Confluence diff and execution graph against live state
  try {
    const freshDecision = await getConfluenceDecisionDiff(latest.decision.pageId);
    const report = await buildExecutionGraph(freshDecision, projectKey);
    await saveDriftEvent(report);
    const refreshedEvents = await getAllDriftEvents();
    return { hasData: true, report, events: refreshedEvents, pages, projectKey };
  } catch (err) {
    return { hasData: true, report: latest, events, pages, projectKey, warning: err.message };
  }
});

/**
 * Manually scans a Confluence page ID (great for testing & demos!) and builds the execution graph.
 */
resolver.define('scanConfluencePage', async (req) => {
  const { pageId, projectKey } = req.payload || {};
  const resolvedProjectKey = projectKey || req.context?.extension?.project?.key || '';
  if (!pageId) {
    throw new Error('Please enter a Confluence Page ID.');
  }
  const diff = await getConfluenceDecisionDiff(String(pageId).trim());
  const report = await buildExecutionGraph(diff, resolvedProjectKey);
  await saveDriftEvent(report);
  return { hasData: true, report };
});

/**
 * Returns drift status for a single Jira issue (used in jira:issuePanel).
 */
resolver.define('getIssueDriftStatus', async (req) => {
  const issueKey = req.context?.extension?.issue?.key;
  const projectKey = req.context?.extension?.project?.key || '';
  const latest = await getLatestDriftEvent();

  if (!latest) {
    return { hasData: false, issueKey };
  }

  const report = await buildExecutionGraph(latest.decision, projectKey);
  const node = report.nodes.find((n) => n.key === issueKey) || null;
  return {
    hasData: true,
    issueKey,
    decision: report.decision,
    metrics: report.metrics,
    node
  };
});

/**
 * Returns drift impact for a Confluence page (used in confluence:contentBylineItem).
 */
resolver.define('getConfluencePageImpact', async (req) => {
  const pageId = req.context?.extension?.content?.id;
  if (!pageId) return { hasData: false };

  let report = await getDriftEventByPage(pageId);
  if (!report) {
    const diff = await getConfluenceDecisionDiff(pageId);
    report = await buildExecutionGraph(diff, '');
    await saveDriftEvent(report);
  }
  return { hasData: true, report };
});

/**
 * Posts a Decision Drift alert comment onto a Jira ticket from the UI.
 */
resolver.define('flagTicket', async (req) => {
  const { issueKey, reason } = req.payload || {};
  return await flagOutdatedTicketAction({ issueKey, reason });
});

/**
 * Realigns an outdated Jira ticket summary & description by replacing old decision terms with the new term.
 */
resolver.define('realignTicket', async (req) => {
  const { issueKey, currentSummary, newSummary } = req.payload || {};
  const latest = await getLatestDriftEvent();
  let targetSummary = newSummary || currentSummary || '';
  let targetDescription = '';

  const oldTerms = latest?.decision?.exclusiveOldTerms || [];
  const newTerms = latest?.decision?.exclusiveNewTerms || [];
  const replacement = newTerms[0] ? newTerms[0].charAt(0).toUpperCase() + newTerms[0].slice(1) : '';

  const replaceTerms = (text) => {
    if (!text || !replacement) return text;
    let out = text;
    for (const oldTerm of oldTerms) {
      const re = new RegExp(`\\b${oldTerm}\\b`, 'gi');
      out = out.replace(re, replacement);
    }
    return out;
  };

  if (!newSummary && targetSummary) {
    targetSummary = replaceTerms(targetSummary);
  }

  // Fetch current description and replace any stale old decision terms in it too
  try {
    const issueRes = await api
      .asApp()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=description`);
    if (issueRes.ok) {
      const issueData = await issueRes.json();
      const extractText = (node) => {
        if (!node) return '';
        if (typeof node === 'string') return node;
        if (Array.isArray(node)) return node.map(extractText).join(' ');
        return ((node.text || '') + ' ' + extractText(node.content)).replace(/\s+/g, ' ').trim();
      };
      const rawDesc = extractText(issueData.fields?.description);
      if (rawDesc) {
        targetDescription = replaceTerms(rawDesc);
      }
    }
  } catch {
    // Proceed with summary update even if description fetch fails
  }

  return await realignTicketAction({
    issueKey,
    newSummary: targetSummary,
    newDescription: targetDescription
  });
});

/**
 * Batch-flags all OUTDATED and LEGACY_DEPENDENCY tickets in the current report.
 */
resolver.define('flagAllAtRisk', async (req) => {
  const { tickets } = req.payload || {};
  if (!Array.isArray(tickets) || tickets.length === 0) {
    return { success: false, flagged: 0, error: 'No at-risk tickets to flag.' };
  }
  const results = [];
  for (const t of tickets) {
    const res = await flagOutdatedTicketAction({
      issueKey: t.key,
      reason: t.reason
    });
    results.push(res);
  }
  const flagged = results.filter((r) => r.success).length;
  return {
    success: flagged > 0,
    flagged,
    total: tickets.length,
    message: `Flagged ${flagged} of ${tickets.length} at-risk Jira ticket(s).`
  };
});

/**
 * Switches the active report to another previously scanned Confluence page.
 */
resolver.define('selectDecisionEvent', async (req) => {
  const { pageId } = req.payload || {};
  const projectKey = req.context?.extension?.project?.key || '';
  if (!pageId) throw new Error('pageId is required');

  const diff = await getConfluenceDecisionDiff(String(pageId));
  const report = await buildExecutionGraph(diff, projectKey);
  await saveDriftEvent(report);
  const events = await getAllDriftEvents();
  return { hasData: true, report, events };
});

export const handler = resolver.getDefinitions();

/**
 * Forge Trigger: Automatically runs whenever a Confluence page is updated.
 */
export async function onConfluencePageUpdated(event) {
  const pageId = event?.content?.id;
  if (!pageId) return;

  try {
    const diff = await getConfluenceDecisionDiff(pageId);
    const report = await buildExecutionGraph(diff, '');
    await saveDriftEvent(report);
    console.log(
      `[DecisionConsequenceEngine] Scanned page ${pageId} (${diff.title}): DriftScore=${report.metrics.driftScore}`
    );
  } catch (err) {
    console.error(`[DecisionConsequenceEngine] Trigger error for page ${pageId}:`, err);
  }
}

export { analyzeDecisionDriftAction, flagOutdatedTicketAction, realignTicketAction };
