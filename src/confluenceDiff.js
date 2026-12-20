import api, { route } from '@forge/api';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'will', 'have', 'been',
  'were', 'are', 'was', 'into', 'over', 'after', 'before', 'about', 'team',
  'decision', 'meeting', 'notes', 'plan', 'update', 'updated', 'changed', 'change',
  'use', 'using', 'switch', 'move', 'moved', 'keep', 'should', 'must', 'need',
  'agreed', 'agree', 'option', 'selected', 'status', 'date', 'owner', 'context'
]);

/**
 * Converts Confluence storage XML/HTML into clean lines of text.
 */
export function storageToLines(html = '') {
  if (!html) return [];
  const withBreaks = html
    .replace(/<\/(p|li|h[1-6]|tr|div|br)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/td>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"');

  return withBreaks
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);
}

/**
 * Extracts Jira issue keys (e.g. PAY-12) from Confluence storage XML/HTML.
 */
export function extractJiraKeysFromText(text = '') {
  const matches = text.match(/\b[A-Z][A-Z0-9]{1,9}-\d+\b/g) || [];
  return [...new Set(matches)];
}

/**
 * Extracts meaningful domain keywords from a list of lines.
 */
export function extractKeywords(lines = []) {
  const text = lines.join(' ').toLowerCase();
  const tokens = text.match(/[a-z0-9][a-z0-9_-]{2,}/g) || [];
  const freq = new Map();
  for (const t of tokens) {
    if (STOP_WORDS.has(t) || /^\d+$/.test(t)) continue;
    freq.set(t, (freq.get(t) || 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);
}

/**
 * Computes line-level diff between previous and current Confluence page lines.
 */
export function diffDecisionLines(prevLines = [], currLines = []) {
  const prevSet = new Set(prevLines);
  const currSet = new Set(currLines);

  const removed = prevLines.filter((l) => !currSet.has(l));
  const added = currLines.filter((l) => !prevSet.has(l));

  const decisionPattern = /(decision|decided|agreed|provider|architecture|choose|selected|switch|replace|migrate|use\s)/i;

  const originalDecisionLines = removed.filter((l) => decisionPattern.test(l));
  const changedDecisionLines = added.filter((l) => decisionPattern.test(l));

  const originalSummary =
    (originalDecisionLines.length > 0 ? originalDecisionLines : removed).slice(0, 4).join(' • ') ||
    'No previous decision version detected (initial version).';

  const changedSummary =
    (changedDecisionLines.length > 0 ? changedDecisionLines : added).slice(0, 4).join(' • ') ||
    currLines.filter((l) => decisionPattern.test(l)).slice(0, 4).join(' • ') ||
    currLines.slice(0, 3).join(' • ');

  const oldTerms = extractKeywords(originalDecisionLines.length > 0 ? originalDecisionLines : removed);
  const newTerms = extractKeywords(changedDecisionLines.length > 0 ? changedDecisionLines : added);

  // Filter terms that are unique to old vs new so we can accurately detect stale references
  const newSet = new Set(newTerms);
  const oldSet = new Set(oldTerms);
  const exclusiveOldTerms = oldTerms.filter((t) => !newSet.has(t));
  const exclusiveNewTerms = newTerms.filter((t) => !oldSet.has(t));
  const sharedTopicTerms = currLines.length > 0 ? extractKeywords(currLines).slice(0, 6) : [];

  return {
    originalSummary,
    changedSummary,
    removedLines: removed.slice(0, 8),
    addedLines: added.slice(0, 8),
    exclusiveOldTerms,
    exclusiveNewTerms,
    sharedTopicTerms
  };
}

/**
 * Fetches current and previous version of a Confluence page and builds the decision diff.
 */
export async function getConfluenceDecisionDiff(pageId) {
  const currRes = await api
    .asApp()
    .requestConfluence(
      route`/wiki/api/v2/pages/${pageId}?body-format=storage`
    );

  if (!currRes.ok) {
    const errText = await currRes.text();
    throw new Error(`Failed to fetch Confluence page ${pageId}: ${currRes.status} ${errText}`);
  }

  const currData = await currRes.json();
  const currVersion = currData.version?.number || 1;
  const currHtml = currData.body?.storage?.value || '';
  const currLines = storageToLines(currHtml);

  let prevLines = [];
  let prevVersion = null;
  let prevHtml = '';

  if (currVersion > 1) {
    prevVersion = currVersion - 1;
    const prevRes = await api
      .asApp()
      .requestConfluence(
        route`/wiki/api/v2/pages/${pageId}?version=${prevVersion}&body-format=storage`
      );
    if (prevRes.ok) {
      const prevData = await prevRes.json();
      prevHtml = prevData.body?.storage?.value || '';
      prevLines = storageToLines(prevHtml);
    }
  }

  const diff = diffDecisionLines(prevLines, currLines);
  const mentionedJiraKeys = extractJiraKeysFromText(`${currHtml} ${prevHtml}`);

  const baseUrl = currData._links?.base || '';
  const webui = currData._links?.webui || '';

  return {
    pageId: String(pageId),
    title: currData.title || `Page ${pageId}`,
    spaceKey: currData.spaceId ? String(currData.spaceId) : '',
    url: baseUrl && webui ? `${baseUrl}${webui}` : '',
    currentVersion: currVersion,
    previousVersion: prevVersion,
    updatedAt: currData.version?.createdAt || new Date().toISOString(),
    updatedBy: currData.version?.message || currData.version?.authorId || 'Team Member',
    mentionedJiraKeys,
    ...diff
  };
}

/**
 * Lists recent Confluence pages so users/judges can pick a page by title.
 */
export async function listRecentConfluencePages(limit = 20) {
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/api/v2/pages?sort=-modified-date&limit=${limit}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map((p) => ({
    id: String(p.id),
    title: p.title || `Page ${p.id}`,
    version: p.version?.number || 1
  }));
}
