// Rovo agent "Cairn analyst" actions (SPEC 10). All read only; they run as the asking user.
// Each returns JSON the agent puts into plain words. Verdicts come from the rules engine only.
import { ISSUE_KEY } from './app/groups';
import { draftInitialNotification, explainGroup, explainIncident, repeatsAnswer } from './app/rovo';
import { JiraError } from './backend/jira';
import { groupForAgent, panelForIssue, repeatsForIssue } from './resolvers';

type Payload = {
  issueKey?: unknown;
  groupId?: unknown;
  context?: { jira?: { issueKey?: string } };
};

const NOT_INCIDENT = 'Cairn works on incidents in Jira Service Management spaces. This work item is not one of the incident work types Cairn checks.';

/** The key the person asked about, else the work item open on screen. Upper-cased, checked. */
function keyFrom(value: unknown, p: Payload): string | undefined {
  const raw = typeof value === 'string' && value.trim() ? value : p.context?.jira?.issueKey;
  const key = raw?.trim().toUpperCase();
  return key && ISSUE_KEY.test(key) ? key : undefined;
}

async function safely(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    return await fn();
  } catch (e) {
    console.error('cairn rovo action error', e instanceof Error ? e.message : e);
    if (e instanceof JiraError) return { error: e.message };
    return { error: 'Cairn could not read this right now. Try again, or open the Cairn panel on the work item.' };
  }
}

export const findLikelyRepeats = (payload: Payload) => safely(async () => {
  const key = keyFrom(payload.issueKey, payload);
  if (!key) return { error: 'Tell me which incident to check, for example ITO-123.' };
  const r = await repeatsForIssue(key);
  if (!r.ok) return { error: r.error };
  return repeatsAnswer(r.data);
});

export const explainVerdict = (payload: Payload) => safely(async () => {
  const groupKey = keyFrom(payload.groupId, {});
  if (groupKey) {
    const g = await groupForAgent(groupKey);
    return g ? explainGroup(g.group, g.zone) : { error: `No incidents are linked under ${groupKey} in Cairn, so there is no recurring group to explain.` };
  }
  const key = keyFrom(payload.issueKey, payload);
  if (!key) return { error: 'Tell me which incident or Problem to explain, for example ITO-123.' };
  // A Problem with linked incidents is a recurring group; anything else is explained as one incident.
  const g = await groupForAgent(key);
  if (g) return explainGroup(g.group, g.zone);
  const view = await panelForIssue(key);
  if (view.mode !== 'ready') return { error: NOT_INCIDENT };
  return explainIncident(view);
});

export const draftInitial = (payload: Payload) => safely(async () => {
  const key = keyFrom(payload.groupId, payload);
  if (!key) return { error: 'Tell me which Problem (recurring group) to draft for, for example ITO-120.' };
  const g = await groupForAgent(key);
  if (!g) return { error: `No incidents are linked under ${key} in Cairn. The draft is for a recurring group: give the Problem's key.` };
  return draftInitialNotification(g.group, g.services, g.zone);
});
