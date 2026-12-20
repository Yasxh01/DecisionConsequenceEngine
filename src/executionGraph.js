import api, { route } from '@forge/api';
import { stemWord } from './confluenceDiff';

/**
 * Extracts plain text from Jira ADF (Atlassian Document Format) or string.
 */
function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join(' ');
  let text = node.text || '';
  if (node.content) {
    text += ' ' + adfToText(node.content);
  }
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Fetches a single Jira issue with links and subtasks.
 */
async function fetchIssue(issueKey) {
  const res = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,status,assignee,updated,description,issuelinks,subtasks,parent,issuetype`
    );
  if (!res.ok) return null;
  return await res.json();
}

/**
 * Searches Jira issues via JQL (using /rest/api/3/search/jql).
 */
async function searchJiraIssues(jql, maxResults = 25) {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jql,
      maxResults,
      fields: ['summary', 'status', 'assignee', 'updated', 'description', 'issuelinks', 'subtasks', 'parent', 'issuetype']
    })
  });
  if (!res.ok) {
    return [];
  }
  const data = await res.json();
  return data.issues || [];
}

/**
 * Builds the Decision-to-Execution Graph and calculates the Decision Drift Score.
 */
export async function buildExecutionGraph(decision, projectKey = '') {
  const issueMap = new Map();

  // 1. Fetch explicitly mentioned Jira keys from Confluence page
  for (const key of decision.mentionedJiraKeys || []) {
    const issue = await fetchIssue(key);
    if (issue) issueMap.set(issue.key, issue);
  }

  // 2. Search Jira issues in the target project (or matching decision terms)
  const searchTerms = [
    ...(decision.exclusiveOldTerms || []).slice(0, 3),
    ...(decision.exclusiveNewTerms || []).slice(0, 3),
    ...(decision.sharedTopicTerms || []).slice(0, 3)
  ].filter(Boolean);

  if (projectKey) {
    const projectIssues = await searchJiraIssues(
      `project = "${projectKey}" ORDER BY updated DESC`,
      25
    );
    for (const issue of projectIssues) {
      if (!issueMap.has(issue.key)) issueMap.set(issue.key, issue);
    }
  } else if (searchTerms.length > 0) {
    const termClauses = searchTerms
      .slice(0, 5)
      .map((t) => `text ~ "${t.replace(/"/g, '')}"`)
      .join(' OR ');
    const matchedIssues = await searchJiraIssues(`(${termClauses}) ORDER BY updated DESC`, 25);
    for (const issue of matchedIssues) {
      if (!issueMap.has(issue.key)) issueMap.set(issue.key, issue);
    }
  }

  // 3. Traverse up to 3 hops of issue links & subtasks via BFS to capture deep dependencies
  let frontier = [...issueMap.keys()];
  for (let depth = 0; depth < 3 && frontier.length > 0; depth++) {
    const nextFrontier = [];
    for (const key of frontier) {
      const issue = issueMap.get(key);
      if (!issue) continue;
      const links = issue.fields?.issuelinks || [];
      for (const link of links) {
        const linkedKey = link.outwardIssue?.key || link.inwardIssue?.key;
        if (linkedKey && !issueMap.has(linkedKey)) {
          const linkedIssue = await fetchIssue(linkedKey);
          if (linkedIssue) {
            issueMap.set(linkedIssue.key, linkedIssue);
            nextFrontier.push(linkedIssue.key);
          }
        }
      }
      const subtasks = issue.fields?.subtasks || [];
      for (const sub of subtasks) {
        if (sub.key && !issueMap.has(sub.key)) {
          const subIssue = await fetchIssue(sub.key);
          if (subIssue) {
            issueMap.set(subIssue.key, subIssue);
            nextFrontier.push(subIssue.key);
          }
        }
      }
    }
    frontier = nextFrontier;
  }

  // 4. Score each issue against the old vs new decision (using stem matching)
  const decisionTime = new Date(decision.updatedAt).getTime();
  const oldTerms = decision.exclusiveOldTerms || [];
  const newTerms = decision.exclusiveNewTerms || [];
  const topicTerms = decision.sharedTopicTerms || [];

  const nodes = [];
  const edges = [];

  for (const issue of issueMap.values()) {
    const summary = issue.fields?.summary || '';
    const desc = adfToText(issue.fields?.description);
    const fullText = `${summary} ${desc}`.toLowerCase();
    const tokenStems = new Set(
      (fullText.match(/[a-z0-9][a-z0-9_-]{2,}/g) || []).map((w) => stemWord(w))
    );
    const hasTerm = (t) => fullText.includes(t) || tokenStems.has(stemWord(t));

    const statusName = issue.fields?.status?.name || 'To Do';
    const statusCategory = issue.fields?.status?.statusCategory?.key || 'new';
    const isDone = statusCategory === 'done';
    const issueUpdatedTime = new Date(issue.fields?.updated || 0).getTime();

    const matchedOld = oldTerms.filter(hasTerm);
    const matchedNew = newTerms.filter(hasTerm);
    const matchedTopic = topicTerms.filter(hasTerm);
    const isExplicitlyLinked = (decision.mentionedJiraKeys || []).includes(issue.key);

    // Relevance check: skip completely unrelated issues in a large project
    const isRelevant =
      isExplicitlyLinked ||
      matchedOld.length > 0 ||
      matchedNew.length > 0 ||
      matchedTopic.length >= 1;

    if (!isRelevant) continue;

    let classification = 'ALIGNED';
    let evidence = [];

    if (isDone) {
      classification = 'DONE';
      evidence.push(`Completed (${statusName})`);
    } else if (matchedOld.length > 0 && matchedOld.length >= matchedNew.length) {
      classification = 'OUTDATED';
      evidence.push(`Still references old decision term(s): ${matchedOld.join(', ')}`);
      if (issueUpdatedTime < decisionTime) {
        evidence.push('Not updated since Confluence decision changed');
      }
    } else if (matchedNew.length > 0) {
      classification = 'ALIGNED';
      evidence.push(`References updated decision term(s): ${matchedNew.join(', ')}`);
    } else if (issueUpdatedTime < decisionTime) {
      classification = 'OUTDATED';
      evidence.push('Active task last updated before the Confluence decision change');
    } else {
      classification = 'ALIGNED';
      evidence.push('Updated after decision change');
    }

    nodes.push({
      key: issue.key,
      summary,
      issueType: issue.fields?.issuetype?.name || 'Task',
      status: statusName,
      isDone,
      assignee: issue.fields?.assignee?.displayName || 'Unassigned',
      updated: issue.fields?.updated,
      classification,
      evidence,
      matchedOld,
      matchedNew
    });

    // Collect dependency edges
    for (const link of issue.fields?.issuelinks || []) {
      if (link.outwardIssue?.key) {
        edges.push({
          from: issue.key,
          to: link.outwardIssue.key,
          relation: link.type?.outward || 'relates to'
        });
      }
    }
    for (const sub of issue.fields?.subtasks || []) {
      edges.push({
        from: issue.key,
        to: sub.key,
        relation: 'subtask'
      });
    }
  }

  // 5. Multi-pass transitive propagation: Detect LEGACY_DEPENDENCY chains
  const nodeByKey = new Map(nodes.map((n) => [n.key, n]));
  const isAtRisk = (c) => c === 'OUTDATED' || c === 'LEGACY_DEPENDENCY';
  let changed = true;
  for (let pass = 0; pass < 3 && changed; pass++) {
    changed = false;
    for (const edge of edges) {
      const fromNode = nodeByKey.get(edge.from);
      const toNode = nodeByKey.get(edge.to);
      if (!fromNode || !toNode) continue;

      if (fromNode.classification === 'ALIGNED' && isAtRisk(toNode.classification)) {
        fromNode.classification = 'LEGACY_DEPENDENCY';
        fromNode.evidence.push(
          `Depends on ${toNode.classification === 'OUTDATED' ? 'outdated' : 'at-risk'} task ${toNode.key} (${edge.relation})`
        );
        changed = true;
      } else if (toNode.classification === 'ALIGNED' && isAtRisk(fromNode.classification)) {
        toNode.classification = 'LEGACY_DEPENDENCY';
        toNode.evidence.push(
          `Connected to ${fromNode.classification === 'OUTDATED' ? 'outdated' : 'at-risk'} task ${fromNode.key} (${edge.relation})`
        );
        changed = true;
      }
    }
  }

  const activeNodes = nodes.filter((n) => !n.isDone);
  const outdatedCount = activeNodes.filter((n) => n.classification === 'OUTDATED').length;
  const legacyDepCount = activeNodes.filter((n) => n.classification === 'LEGACY_DEPENDENCY').length;
  const alignedCount = activeNodes.filter((n) => n.classification === 'ALIGNED').length;
  const activeTotal = activeNodes.length;

  const driftScore =
    activeTotal === 0
      ? 0
      : Math.min(100, Math.round(((outdatedCount * 1.0 + legacyDepCount * 0.75) / activeTotal) * 100));

  const implementationCoverage =
    activeTotal === 0 ? 100 : Math.round((alignedCount / activeTotal) * 100);

  return {
    generatedAt: new Date().toISOString(),
    projectKey: projectKey || 'ALL',
    decision,
    metrics: {
      driftScore,
      implementationCoverage,
      activeTotal,
      outdatedCount,
      legacyDepCount,
      alignedCount
    },
    nodes,
    edges: edges.filter((e) => nodeByKey.has(e.from) && nodeByKey.has(e.to))
  };
}
