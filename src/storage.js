import { kvs } from '@forge/kvs';

const EVENTS_KEY = 'drift:events';
const LATEST_KEY = 'drift:latest';

export async function saveDriftEvent(report) {
  await kvs.set(LATEST_KEY, report);
  await kvs.set(`drift:page:${report.decision.pageId}`, report);

  const existing = (await kvs.get(EVENTS_KEY)) || [];
  const filtered = existing.filter((e) => e.decision.pageId !== report.decision.pageId);
  const updated = [report, ...filtered].slice(0, 15);
  await kvs.set(EVENTS_KEY, updated);
}

export async function getLatestDriftEvent() {
  return (await kvs.get(LATEST_KEY)) || null;
}

export async function getAllDriftEvents() {
  return (await kvs.get(EVENTS_KEY)) || [];
}

export async function getDriftEventByPage(pageId) {
  return (await kvs.get(`drift:page:${pageId}`)) || null;
}
