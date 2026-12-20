import Resolver from '@forge/resolver';
import { getConfluenceDecisionDiff, listRecentConfluencePages } from './confluenceDiff';
import { buildExecutionGraph } from './executionGraph';
import {
  saveDriftEvent,
  getLatestDriftEvent,
  getAllDriftEvents,
  getDriftEventByPage
} from './storage';
import { analyzeDecisionDriftAction, flagOutdatedTicketAction } from './rovoActions';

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

export { analyzeDecisionDriftAction, flagOutdatedTicketAction };
