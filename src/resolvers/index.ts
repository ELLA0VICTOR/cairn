// Backend for the incident panel and the project page.
// Trust rule: the work item, space and person come from the Forge context, never from the payload.
// Every write is read back with one retry; every reply is { ok: true, data } or { ok: false, error }.
import Resolver from '@forge/resolver';
import { kvs, WhereConditions } from '@forge/kvs';
import { textFor } from '../app/regimeText';
import { classifyFor, NOT_APPLICABLE_TEXT, recurringRuleApplies, type Profile, type Regime, type RecurringStatus, type VerdictKind } from '../rules';
import { fromFormValues, localToIso, type FormValues, type LocalDateTime } from '../app/form';
import {
  confirmVerdict, markSubmitted, undoSubmitted, withdrawConfirmation, type ActionResult, type Decision, type Override, type ReportKind,
} from '../app/incidentActions';
import { KVS, PROPERTY_KEY, asStored, type AuditEntry, type SpaceSettings, type StoredClassification } from '../app/model';
import { buildPanelView, decisionView, formatInZone, type PanelMode, type PanelView } from '../app/panelView';
import { PANEL_PERMISSIONS, parsePermissions } from '../app/permissions';
import {
  assessmentText, confirmGroup, groupKind, groupView, ISSUE_KEY, scoreGroupRecord, monthKey, monthlyAssessment, type GroupRecord, type GroupView, type MonthlyAssessment,
} from '../app/groups';
import { demoClassification, demoGroupAwareAt, demoIncidentFields, demoProblemFields, type DemoCreated } from '../demo/plan';
import { DEMO_GROUP_A_AWARE_AT, DEMO_INCIDENTS } from '../demo/scenario';
import { affectedService, normaliseJiraTime } from '../app/prefill';
import {
  adfToText, findLikelyRepeats, problemDescription, type RepeatCandidate, type RepeatSource,
} from '../app/repeats';
import { validateHolidays, validateProfile } from '../app/profile';
import { writeVerified } from '../app/retry';
import {
  baseName, findAffectedServicesField, findProblemLinkType, findProblemType, isDefaultIncidentTypeName, isIncidentWorkType,
  PROBLEM_FALLBACK_LABEL,
} from '../app/workTypes';
import {
  JiraError, createIssue, createLink, deleteLink, getFields, getGlobalPermissions, getIssue, getIssueLinks, getLinkTypes,
  deleteIssue, getIssuePermissions, getProject, getProjectPermissions, getProjectWorkTypes, getProperty, searchJql, setProperty, type IssueJson,
} from '../backend/jira';
import { deleteRecord, loadRecord, saveRecord } from '../backend/records';
import { assess, loadAllGroups, loadGroupMembers, loadGroupRecord, scoreAndSave, type LoadedMember } from '../backend/groups';
import { addAudit, loadHolidays, loadProfile, loadSpaceSettings, queryAll, setVerified } from '../backend/store';
import { HEARTBEAT_KEY, type Heartbeat } from '../phase0';

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

type Ctx = {
  accountId?: string;
  extension?: { issue?: { key?: string }; project?: { id?: string; key?: string } };
};

const resolver = new Resolver();

const nowISO = () => new Date().toISOString();

const NOT_INCIDENT = 'Cairn works on incidents in Jira Service Management spaces.';

async function guard<T>(fn: () => Promise<Reply<T>>): Promise<Reply<T>> {
  try {
    return await fn();
  } catch (e) {
    console.error('cairn resolver error', e instanceof Error ? e.message : e);
    if (e instanceof JiraError) return { ok: false, error: e.message };
    return { ok: false, error: 'Something went wrong in Cairn. Retry; if it keeps failing, reload the page.' };
  }
}

const audit = async (entry: AuditEntry) => {
  try {
    await addAudit(entry);
  } catch (e) {
    console.error('cairn audit write failed', e instanceof Error ? e.message : e);
  }
};

const issueKeyFrom = (ctx: Ctx): string => {
  const key = ctx.extension?.issue?.key;
  if (!key) throw new Error('No work item in context');
  return key;
};


// ---------------------------------------------------------------- incident panel

interface PanelLoad {
  view: PanelView;
  stored?: StoredClassification;
  zone: string;
  profile: Profile;
  issue: IssueJson;
  incidentTypeIds: string[] | null;
}

/** Occurrence date for grouping and repeats (READING R-05), else Jira's created date. */
const occurredOf = (stored: StoredClassification | undefined, created?: string) =>
  stored?.occurredAt ?? stored?.detectedAt ?? normaliseJiraTime(created ?? undefined);

/** Merge members known in memory (just written) over what the JQL index returned (it can lag a moment). */
const mergeMembers = (fromIndex: LoadedMember[], fresh: LoadedMember[], rootCause: string) => {
  const byKey = new Map(fromIndex.map((m) => [m.key, m]));
  for (const m of fresh) byKey.set(m.key, m);
  return [...byKey.values()].filter((m) => m.stored?.rootCause === rootCause);
};

async function loadPanel(ctx: Ctx, fresh: LoadedMember[] = []): Promise<PanelLoad> {
  const issueKey = issueKeyFrom(ctx);
  const allFields = await getFields();
  const servicesField = findAffectedServicesField(allFields);
  const wanted = ['issuetype', 'project', 'created', 'resolutiondate', 'components', 'summary', ...(servicesField ? [servicesField.id] : [])];
  const [issue, rawStored, { profile, saved }, holidays] = await Promise.all([
    getIssue(issueKey, wanted), getProperty<unknown>(issueKey), loadProfile(), loadHolidays(),
  ]);
  const project = issue.fields.project;
  const type = issue.fields.issuetype;
  if (!project || !type) throw new Error('Work item has no project or work type');
  const [settings, permsJson] = await Promise.all([
    loadSpaceSettings(project.id), getIssuePermissions(issueKey, PANEL_PERMISSIONS),
  ]);
  const perms = parsePermissions(permsJson, PANEL_PERMISSIONS);
  const mode: PanelMode = project.projectTypeKey !== 'service_desk'
    ? 'not_jsm'
    : isIncidentWorkType(type, settings.incidentWorkTypeIds) ? 'ready' : 'not_incident';
  if (!issue.id) throw new Error('Work item has no id');
  const stored = await loadRecord(issueKey, issue.id, rawStored ?? null);
  const now = nowISO();
  let group: PanelView['group'];
  if (mode === 'ready' && stored?.rootCause && ISSUE_KEY.test(stored.rootCause)) {
    const rc = stored.rootCause;
    const self: LoadedMember = { key: issueKey, summary: String(issue.fields.summary ?? ''), projectKey: project.key, stored };
    const [indexed, record] = await Promise.all([loadGroupMembers(rc), loadGroupRecord(rc)]);
    const members = mergeMembers(indexed, [...fresh, self], rc);
    const result = assess(rc, members, profile, now);
    const occurred = Object.fromEntries(members.map((m) => [m.key, m.stored?.occurredAt ?? m.stored?.detectedAt]));
    const decision = record ? decisionView(record, groupKind(result.status), profile, holidays, now, false) : undefined;
    group = groupView(result, members.map((m) => ({ key: m.key, summary: m.summary })), occurred, profile.timeZone, record, decision);
  }
  const view = buildPanelView({
    mode, issueKey, issueId: issue.id, projectKey: project.key, workTypeName: type.name, fields: issue.fields, stored, profile,
    profileSaved: saved, holidays, canEdit: perms.EDIT_ISSUES === true,
    canCreate: perms.CREATE_ISSUES === true, canLink: perms.LINK_ISSUES === true,
    service: affectedService(issue.fields, servicesField?.id), now, group,
  });
  if (mode === 'ready' && !stored && perms.ADMINISTER_PROJECTS === true) view.canLoadDemo = await noCairnDataYet();
  if (mode === 'ready' && stored && perms.ADMINISTER_PROJECTS === true) view.canDeleteRecord = true;
  return { view, stored, zone: profile.timeZone, profile, issue, incidentTypeIds: settings.incidentWorkTypeIds };
}

/** No demo loaded and no classified work item anywhere on the site (every record carries version, index cairnVersion). */
async function noCairnDataYet(): Promise<boolean> {
  try {
    if (((await kvs.get(KVS.demoCreated)) as DemoCreated | undefined)?.keys.length) return false;
    return (await searchJql('cairnVersion IS NOT EMPTY', ['summary'], { limit: 1 })).length === 0;
  } catch {
    return false; // when in doubt, keep the panel simple
  }
}

/**
 * Write the record: account IDs to KVS people:{issueId}, the rest to the issue property; both read back, one retry.
 * `replacePeople`: the value was loaded with its people merged in (the panel), so a missing ID was removed.
 */
async function saveStored(issueKey: string, issueId: string, value: StoredClassification, replacePeople = true): Promise<Reply<null>> {
  const r = await saveRecord(issueKey, issueId, value, { replacePeople });
  if (!r.ok) {
    return { ok: false, error: `Cairn could not save to ${issueKey} after two tries: ${r.error} Nothing else was changed. Retry.` };
  }
  return { ok: true, data: null };
}

resolver.define('getPanel', ({ context }) => guard(async () => ({ ok: true, data: (await loadPanel(context as Ctx)).view })));

resolver.define('saveInputs', ({ payload, context }) => guard<PanelView>(async () => {
  const ctx = context as Ctx;
  const { view, stored, zone } = await loadPanel(ctx);
  if (view.mode !== 'ready') return { ok: false, error: 'Cairn works on incidents in Jira Service Management spaces.' };
  if (!view.canEdit) return { ok: false, error: 'You need permission to edit this work item to save its inputs.' };
  const values = (payload as { values?: FormValues }).values;
  if (!values) return { ok: false, error: 'Nothing to save.' };
  // The Jira pre-fill counts as "previous" on a first save, so its "from Jira" marks carry over.
  const previous: StoredClassification = stored ?? { version: 1, fromJira: view.fromJira };
  const result = fromFormValues(values, zone, previous);
  if (!result.classification) {
    return { ok: false, error: 'Some inputs need fixing first.', fieldErrors: result.errors as Record<string, string> };
  }
  const value: StoredClassification = { ...result.classification, updatedAt: nowISO(), updatedBy: ctx.accountId };
  const saved = await saveStored(view.issueKey, view.issueId, value);
  if (!saved.ok) return saved;
  await audit({ at: value.updatedAt!, by: ctx.accountId ?? '', action: 'save_inputs', issueKey: view.issueKey, detail: 'Saved incident inputs' });
  const self: LoadedMember = { key: view.issueKey, summary: '', projectKey: view.projectKey, stored: value };
  if (value.rootCause) await rescore(value.rootCause, [self]);
  return { ok: true, data: (await loadPanel(ctx, [self])).view };
}));

/** Shared path for confirm / withdraw / mark / undo: load, apply a pure action, save, reload. */
type AuditExtra = Omit<AuditEntry, 'at' | 'by' | 'action' | 'issueKey'>;

function action(name: string,
  apply: (stored: StoredClassification | undefined, payload: any, ctx: Ctx, zone: string, now: string, profile: Profile) => ActionResult,
  auditAction: AuditEntry['action'], describe: (payload: any, value: StoredClassification, zone: string, regime?: Regime) => AuditExtra) {
  resolver.define(name, ({ payload, context }) => guard<PanelView>(async () => {
    const ctx = context as Ctx;
    const { view, stored, zone, profile } = await loadPanel(ctx);
    if (view.mode !== 'ready') return { ok: false, error: 'Cairn works on incidents in Jira Service Management spaces.' };
    if (!view.canEdit) return { ok: false, error: 'You need permission to edit this work item.' };
    if (!ctx.accountId) return { ok: false, error: 'Cairn could not tell who you are. Reload the page.' };
    const now = nowISO();
    const r = apply(stored, payload ?? {}, ctx, zone, now, profile);
    if (!r.ok) return { ok: false, error: r.error };
    if (r.changed) {
      const saved = await saveStored(view.issueKey, view.issueId, r.value);
      if (!saved.ok) return saved;
      await audit({ at: now, by: ctx.accountId, action: auditAction, issueKey: view.issueKey, ...describe(payload ?? {}, r.value, zone, profile.regime) });
    }
    return { ok: true, data: (await loadPanel(ctx)).view };
  }));
}

const VERDICTS: VerdictKind[] = ['major', 'not_major', 'insufficient'];
const REPORTS: ReportKind[] = ['initial', 'intermediate', 'final'];

const verdictWords = (regime?: Regime): Record<VerdictKind, string> => regime === 'nis2'
  ? { major: 'significant', not_major: 'not significant', insufficient: 'not enough data' }
  : { major: 'major', not_major: 'not major', insufficient: 'not enough data' };

action('confirm', (stored, p: { expected?: VerdictKind; override?: Override }, ctx, _zone, now, profile) => {
  if (!p.expected || !VERDICTS.includes(p.expected)) return { ok: false, error: 'Unknown verdict.' };
  if (!stored) return { ok: false, error: 'Save the incident inputs first.' };
  let override: Override | undefined;
  if (p.override) {
    if (p.override.verdict !== 'major' && p.override.verdict !== 'not_major') return { ok: false, error: 'Unknown verdict.' };
    override = { verdict: p.override.verdict, reason: typeof p.override.reason === 'string' ? p.override.reason : undefined };
  }
  return confirmVerdict(stored, classifyFor(stored, profile, now), p.expected, ctx.accountId!, now, override);
}, 'confirm', (_p, v, _zone, regime) => {
  const VERDICT_WORDS = verdictWords(regime);
  const chosen = v.verdict!;
  const cairn = v.cairnVerdict ?? chosen;
  return {
    detail: chosen === cairn
      ? `Confirmed verdict: ${VERDICT_WORDS[chosen]} (Cairn's reading: ${VERDICT_WORDS[cairn]})`
      : `Confirmed verdict: ${VERDICT_WORDS[chosen]} against Cairn's reading (${VERDICT_WORDS[cairn]}). Reason: ${v.overrideReason}`,
    cairnVerdict: cairn,
    chosenVerdict: chosen,
    ...(v.overrideReason ? { reason: v.overrideReason } : {}),
  };
});

action('withdraw', (stored) => withdrawConfirmation(stored), 'withdraw', () => ({ detail: 'Withdrew the confirmed verdict' }));

const sentTimeOf = (v: Decision, kind: ReportKind) =>
  kind === 'initial' ? v.initialSubmittedAt
    : kind === 'final' ? v.finalSubmittedAt
      : v.intermediateSubmittedAt?.[v.intermediateSubmittedAt.length - 1];

action('markSubmitted', (stored, p: { kind?: ReportKind; sentAt?: LocalDateTime }, _ctx, zone, now) => {
  if (!p.kind || !REPORTS.includes(p.kind)) return { ok: false, error: 'Unknown report.' };
  let sentAt = now;
  if (p.sentAt) {
    const t = localToIso({ date: String(p.sentAt.date ?? ''), time: String(p.sentAt.time ?? '') }, zone);
    if (t.error) return { ok: false, error: t.error };
    if (!t.iso) return { ok: false, error: 'Enter the date and time the report was sent.' };
    sentAt = t.iso;
  }
  return markSubmitted(stored, p.kind, now, sentAt);
}, 'mark_submitted', (p, v, zone) => {
  const sentAt = sentTimeOf(v, p.kind);
  return { detail: `Marked the ${p.kind} report as sent at ${formatInZone(sentAt, zone)} (${zone})`, sentAt };
});

action('undoSubmitted', (stored, p: { kind?: ReportKind }) =>
  p.kind && REPORTS.includes(p.kind) ? undoSubmitted(stored, p.kind) : { ok: false, error: 'Unknown report.' },
'undo_submitted', (p) => ({ detail: `Undid the "sent" mark on the ${p.kind} report` }));

// ---------------------------------------------------------------- groups, likely repeats and the Problem button

/** Re-score a group after a person changed it; failures are logged, never shown as a failed save. */
async function rescore(rootCause: string, fresh: LoadedMember[]) {
  try {
    const { profile } = await loadProfile();
    const members = mergeMembers(await loadGroupMembers(rootCause), fresh, rootCause);
    await scoreAndSave(rootCause, members, profile, nowISO(), 'person');
  } catch (e) {
    console.error('cairn group rescore failed', e instanceof Error ? e.message : e);
  }
}

export interface RepeatView extends RepeatCandidate {
  services: string[];
  occurredLabel?: string;
}

export interface RepeatsData {
  current: { key: string; summary: string; services: string[] };
  candidates: RepeatView[];
  rootCause?: string;
  canLink: boolean;
  blockedReason?: string;
  problemTypeName?: string; // undefined = Task labelled cairn-problem
  linkTypeName?: string;
  linkFallback: boolean;
}

const incidentJql = (projectId: string, typeIds: string[]) =>
  `project = ${projectId}${typeIds.length ? ` AND issuetype in (${typeIds.join(',')})` : ''}`;

resolver.define('deleteRecord', ({ context }) => guard<PanelView>(async () => {
  const ctx = context as Ctx;
  const { view, stored, profile } = await loadPanel(ctx);
  if (view.mode !== 'ready') return { ok: false, error: NOT_INCIDENT };
  if (!view.canDeleteRecord) return { ok: false, error: 'Only an admin of this space can delete Cairn data from a work item.' };
  if (!ctx.accountId) return { ok: false, error: 'Cairn could not tell who you are. Reload the page.' };
  if (!stored) return { ok: true, data: view };
  if (stored.rootCause) return { ok: false, error: `This incident is in the group under ${stored.rootCause}. Remove it from the group first.` };
  const r = await deleteRecord(view.issueKey, view.issueId);
  if (!r.ok) return { ok: false, error: `Cairn could not delete its data from ${view.issueKey}: ${r.error} Retry.` };
  await audit({ at: nowISO(), by: ctx.accountId, action: 'delete_record', issueKey: view.issueKey,
    detail: `Deleted Cairn's classification data from ${view.issueKey}${stored.verdict ? ` (it was confirmed as ${verdictWords(profile.regime)[stored.verdict]})` : ''}` });
  return { ok: true, data: (await loadPanel(ctx)).view };
}));

resolver.define('getRepeats', ({ context }) => guard<RepeatsData>(() => loadRepeats(context as Ctx)));

async function loadRepeats(ctx: Ctx): Promise<Reply<RepeatsData>> {
  const { view, stored, issue, incidentTypeIds } = await loadPanel(ctx);
  if (view.mode !== 'ready') return { ok: false, error: NOT_INCIDENT };
  const project = issue.fields.project!;
  const [allFields, types, links] = await Promise.all([getFields(), getProjectWorkTypes(project.id), getLinkTypes()]);
  const servicesField = findAffectedServicesField(allFields);
  const typeIds = types.filter((t) => isIncidentWorkType(t, incidentTypeIds)).map((t) => t.id).filter((id) => /^\d+$/.test(id));
  const fields = ['summary', 'description', 'components', 'created', ...(servicesField ? [servicesField.id] : [])];
  const [full, others] = await Promise.all([
    getIssue(view.issueKey, fields),
    searchJql(`${incidentJql(project.id, typeIds)} AND key != ${view.issueKey} ORDER BY created DESC`, fields, { properties: [PROPERTY_KEY], limit: 200 }),
  ]);
  const toSource = (i: IssueJson, s: StoredClassification | undefined): RepeatSource => ({
    key: i.key,
    summary: String(i.fields.summary ?? ''),
    description: adfToText(i.fields.description),
    services: affectedService(i.fields, servicesField?.id).names,
    occurredAt: occurredOf(s, i.fields.created),
    rootCause: s?.rootCause,
  });
  const current = toSource({ ...full, key: view.issueKey }, stored);
  const sources = others.map((o) => toSource(o, asStored(o.properties?.[PROPERTY_KEY])));
  const candidates = findLikelyRepeats(current, sources).map((c) => ({
    ...c,
    services: sources.find((x) => x.key === c.key)?.services ?? [],
    occurredLabel: formatInZone(c.occurredAt, view.timeZone)?.replace(/^\w+ /, ''),
  }));
  const link = findProblemLinkType(links);
  return {
    ok: true,
    data: {
      current: { key: current.key, summary: current.summary, services: current.services },
      candidates,
      rootCause: stored?.rootCause,
      canLink: view.canLinkProblem,
      blockedReason: view.linkBlockedReason,
      problemTypeName: findProblemType(types)?.name,
      linkTypeName: link.type?.name,
      linkFallback: link.fallback,
    },
  };
}

export interface LinkOutcome {
  view: PanelView;
  problemKey: string;
  created: boolean;
  linked: string[];
  failed: { key: string; error: string }[];
}

const errText = (e: unknown) => (e instanceof JiraError ? e.message : e instanceof Error ? e.message : 'Unknown error.');

resolver.define('linkProblem', ({ payload, context }) => guard<LinkOutcome>(async () => {
  const ctx = context as Ctx;
  const { view, stored, issue, incidentTypeIds } = await loadPanel(ctx);
  if (view.mode !== 'ready') return { ok: false, error: NOT_INCIDENT };
  if (!view.canLinkProblem) return { ok: false, error: view.linkBlockedReason ?? 'You cannot link work items here.' };
  if (!ctx.accountId) return { ok: false, error: 'Cairn could not tell who you are. Reload the page.' };
  const p = (payload ?? {}) as { keys?: unknown; summary?: unknown };
  const keys = [...new Set((Array.isArray(p.keys) ? p.keys : []).filter((k): k is string => typeof k === 'string'))]
    .filter((k) => k !== view.issueKey);
  if (keys.length === 0) return { ok: false, error: 'Tick at least one other incident to link with this one.' };
  if (keys.length > 20) return { ok: false, error: 'Link at most 20 incidents at a time.' };
  if (keys.some((k) => !ISSUE_KEY.test(k))) return { ok: false, error: 'One of the work item keys is not valid.' };
  const project = issue.fields.project!;

  // Check everything before writing anything.
  const [found, types, links] = await Promise.all([
    searchJql(`key in (${keys.join(',')}) AND project = ${project.id}`, ['issuetype', 'summary'], { properties: [PROPERTY_KEY], limit: 20 }),
    getProjectWorkTypes(project.id), getLinkTypes(),
  ]);
  const missing = keys.filter((k) => !found.some((f) => f.key === k));
  if (missing.length) return { ok: false, error: `Cairn could not find ${missing.join(', ')} in this space, or you cannot see it.` };
  const notIncident = found.filter((f) => !f.fields.issuetype || !isIncidentWorkType(f.fields.issuetype, incidentTypeIds));
  if (notIncident.length) return { ok: false, error: `${notIncident.map((f) => f.key).join(', ')} is not an incident work type in this space.` };
  const linkType = findProblemLinkType(links);
  if (!linkType.type) return { ok: false, error: 'This site has no "Problem/Incident" or "Relates" link type, so Cairn cannot link the incidents.' };

  const members: LoadedMember[] = [
    { key: view.issueKey, id: view.issueId, summary: String(issue.fields.summary ?? ''), projectKey: project.key, stored },
    ...found.map((f) => ({ key: f.key, id: f.id, summary: String(f.fields.summary ?? ''), projectKey: project.key, stored: asStored(f.properties?.[PROPERTY_KEY]) })),
  ];
  const roots = [...new Set(members.map((m) => m.stored?.rootCause).filter((r): r is string => !!r))];
  if (roots.length > 1) {
    return { ok: false, error: `These incidents are already linked to different Problems (${roots.join(', ')}). Remove them from one group first.` };
  }

  let problemKey = roots[0];
  let created = false;
  if (!problemKey) {
    const summary = typeof p.summary === 'string' ? p.summary.trim() : '';
    if (!summary) return { ok: false, error: 'Give the Problem a summary.' };
    if (summary.length > 255) return { ok: false, error: 'Keep the Problem summary under 255 characters.' };
    const problemType = findProblemType(types);
    const task = problemType ? undefined : types.find((t) => !t.subtask && baseName(t.name).toLowerCase() === 'task');
    const type = problemType ?? task;
    if (!type) return { ok: false, error: 'This space has neither a Problem nor a Task work type, so Cairn cannot create the Problem.' };
    const made = await createIssue({
      project: { id: project.id }, issuetype: { id: type.id }, summary,
      description: problemDescription(members.map((m) => m.key)),
      ...(problemType ? {} : { labels: [PROBLEM_FALLBACK_LABEL] }),
    });
    problemKey = made.key;
    created = true;
  }

  // Problem first, then links; each incident gets its rootCause only after its link exists.
  const linked: string[] = [];
  const failed: { key: string; error: string }[] = [];
  const fresh: LoadedMember[] = [];
  for (const m of members) {
    if (m.stored?.rootCause === problemKey) { linked.push(m.key); continue; }
    try {
      await createLink(linkType.type.id, problemKey, m.key);
    } catch (e) {
      failed.push({ key: m.key, error: `link not created: ${errText(e)}` });
      continue;
    }
    const value: StoredClassification = { ...(m.stored ?? { version: 1 }), rootCause: problemKey };
    const saved = await saveStored(m.key, m.id!, value, m.key === view.issueKey);
    if (!saved.ok) { failed.push({ key: m.key, error: `linked, but Cairn could not record the root cause: ${saved.error}` }); continue; }
    linked.push(m.key);
    fresh.push({ ...m, stored: value });
  }
  const now = nowISO();
  await audit({
    at: now, by: ctx.accountId, action: 'link_problem', issueKey: view.issueKey,
    detail: `${created ? 'Created' : 'Used'} Problem ${problemKey}${created && !findProblemType(types) ? ` (a Task labelled ${PROBLEM_FALLBACK_LABEL})` : ''}; linked ${linked.join(', ') || 'none'}${failed.length ? `; failed: ${failed.map((f) => f.key).join(', ')}` : ''} (link type: ${linkType.type.name})`,
  });
  await rescore(problemKey, fresh);
  return { ok: true, data: { view: (await loadPanel(ctx, fresh)).view, problemKey, created, linked, failed } };
}));

resolver.define('unlinkProblem', ({ context }) => guard<PanelView>(async () => {
  const ctx = context as Ctx;
  const { view, stored, profile } = await loadPanel(ctx);
  if (view.mode !== 'ready') return { ok: false, error: NOT_INCIDENT };
  if (!view.canLinkProblem) return { ok: false, error: view.linkBlockedReason ?? 'You cannot change links here.' };
  const rc = stored?.rootCause;
  if (!stored || !rc) return { ok: false, error: 'This incident is not in a group.' };
  // Link first: if removing it fails, nothing else changes.
  const links = (await getIssueLinks(view.issueKey)).filter((l) => l.inwardIssue?.key === rc || l.outwardIssue?.key === rc);
  for (const l of links) await deleteLink(l.id);
  const { rootCause: _r, ...rest } = stored;
  const saved = await saveStored(view.issueKey, view.issueId, rest);
  if (!saved.ok) return { ok: false, error: `The link to ${rc} was removed, but ${saved.error}` };
  await audit({ at: nowISO(), by: ctx.accountId ?? '', action: 'unlink_problem', issueKey: view.issueKey,
    detail: `Removed ${view.issueKey} from the group under ${rc} (${links.length} link${links.length === 1 ? '' : 's'} removed)` });
  try {
    const { profile } = await loadProfile();
    const remaining = (await loadGroupMembers(rc)).filter((m) => m.key !== view.issueKey);
    await scoreAndSave(rc, remaining, profile, nowISO(), 'person');
  } catch (e) {
    console.error('cairn group rescore failed', errText(e));
  }
  return { ok: true, data: (await loadPanel(ctx)).view };
}));

// ---------------------------------------------------------------- project page

export interface ProjectPageData {
  projectKey: string;
  projectName: string;
  isJsm: boolean;
  profile: Profile;
  profileSaved: boolean;
  /** Bank holidays for Art. 5(4), YYYY-MM-DD, sorted. */
  holidays: string[];
  canEditProfile: boolean;
  canEditSpace: boolean;
  workTypes: { id: string; name: string; incident: boolean; defaultIncident: boolean }[];
  incidentWorkTypesConfigured: boolean;
  checks: {
    problemType?: string;
    linkType?: string;
    linkFallback: boolean;
    affectedServicesField?: string;
  };
  lastCheckRunAt?: string;
  lastCheckSummary?: string;
  groups: GroupView[];
  groupsError?: string;
  assessments: { month: string; text: string }[];
  demo?: { projectKey: string; count: number; loadedAt: string };
  canManageDemo: boolean;
  /** May edit the work items (issue-level): may run "Check groups now"; each group card checks its own members. */
  canDecide: boolean;
  /** Latest audit entries for this space and site-wide settings; only for space and Jira admins. */
  audit?: { at: string; atLabel: string; by: string; action: string; issueKey?: string; detail: string }[];
}

const ACTION_LABELS: Record<AuditEntry['action'], string> = {
  save_inputs: 'Saved inputs', confirm: 'Confirmed verdict', withdraw: 'Withdrew confirmation',
  mark_submitted: 'Marked report as sent', undo_submitted: 'Undid "sent" mark', save_profile: 'Saved entity profile', save_holidays: 'Saved bank holidays',
  save_space_settings: 'Saved incident work types', link_problem: 'Linked under a Problem', unlink_problem: 'Removed from group',
  load_demo: 'Loaded demo', remove_demo: 'Removed demo', check_groups: 'Checked groups', delete_record: 'Deleted Cairn data',
};
const SITE_WIDE: AuditEntry['action'][] = ['save_profile', 'save_holidays'];

async function loadAudit(projectKey: string, zone: string): Promise<ProjectPageData['audit']> {
  const entries = (await queryAll<AuditEntry>('audit:')).map((r) => r.value)
    .filter((e) => (e.issueKey ? e.issueKey.startsWith(`${projectKey}-`) : SITE_WIDE.includes(e.action) || e.detail.includes(projectKey)))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 30);
  return entries.map((e) => ({
    at: e.at, atLabel: formatInZone(e.at, zone) ?? e.at, by: e.by, action: ACTION_LABELS[e.action] ?? e.action,
    issueKey: e.issueKey, detail: e.detail,
  }));
}

const projectIdFrom = (ctx: Ctx): string => {
  const id = ctx.extension?.project?.id ?? ctx.extension?.project?.key;
  if (!id) throw new Error('No space in context');
  return id;
};

/** True when the person may edit every one of these work items (issue-level, see getIssuePermissions). */
async function canEditAll(keys: string[]): Promise<boolean> {
  if (!keys.length) return false;
  const answers = await Promise.all(keys.map((k) =>
    getIssuePermissions(k, ['EDIT_ISSUES']).then((j) => parsePermissions(j, ['EDIT_ISSUES']).EDIT_ISSUES === true).catch(() => false)));
  return answers.every(Boolean);
}

/** A sample work item in the space, to check edit rights when there are no groups yet. */
async function sampleIssueKey(projectId: string): Promise<string | undefined> {
  const r = await searchJql(`project = ${projectId} ORDER BY created DESC`, ['summary'], { limit: 1 }).catch(() => []);
  return r[0]?.key;
}

async function loadProjectPage(ctx: Ctx): Promise<ProjectPageData> {
  const project = await getProject(projectIdFrom(ctx));
  const [{ profile, saved }, settings, types, links, fields, projPerms, globalPerms, heartbeat, holidays] = await Promise.all([
    loadProfile(), loadSpaceSettings(project.id), getProjectWorkTypes(project.id), getLinkTypes(), getFields(),
    getProjectPermissions(project.key, ['ADMINISTER_PROJECTS', 'EDIT_ISSUES']), getGlobalPermissions(['ADMINISTER']),
    kvs.get(HEARTBEAT_KEY) as Promise<Heartbeat | undefined>, loadHolidays(),
  ]);
  const spaceEdit = parsePermissions(projPerms, ['EDIT_ISSUES']).EDIT_ISSUES === true;
  const link = findProblemLinkType(links);
  const canEditSpace = parsePermissions(projPerms, ['ADMINISTER_PROJECTS']).ADMINISTER_PROJECTS === true;
  const isJsm = project.projectTypeKey === 'service_desk';
  const now = nowISO();
  let groupsError: string | undefined;
  const canSeeAudit = canEditSpace || parsePermissions(globalPerms, ['ADMINISTER']).ADMINISTER === true;
  const [groupMap, assessmentPage, demo, auditList] = await Promise.all([
    isJsm
      ? loadAllGroups(`project = ${project.id}`, 'user').catch((e) => { groupsError = errText(e); return new Map<string, LoadedMember[]>(); })
      : Promise.resolve(new Map<string, LoadedMember[]>()),
    kvs.query().where('key', WhereConditions.beginsWith('assessments:')).limit(24).getMany<MonthlyAssessment>(),
    kvs.get(KVS.demoCreated) as Promise<DemoCreated | undefined>,
    canSeeAudit ? loadAudit(project.key, profile.timeZone).catch(() => undefined) : Promise.resolve(undefined),
  ]);
  const editable: boolean[] = [];
  const groups = await Promise.all([...groupMap.entries()].map(async ([rc, members]) => {
    const occurred = Object.fromEntries(members.map((m) => [m.key, m.stored?.occurredAt ?? m.stored?.detectedAt]));
    const result = assess(rc, members, profile, now);
    const [record, mayDecide] = await Promise.all([loadGroupRecord(rc), spaceEdit ? canEditAll(members.map((m) => m.key)) : Promise.resolve(false)]);
    editable.push(mayDecide);
    const decision = decisionView(record ?? {}, groupKind(result.status), profile, holidays, now, mayDecide && recurringRuleApplies(profile));
    return groupView(result, members.map((m) => ({ key: m.key, summary: m.summary })), occurred, profile.timeZone, record, decision);
  }));
  // Page-level (the read-only notice and "Check groups now"): may edit the members of some group, or, with no groups, a work item here.
  const sample = spaceEdit && !editable.length ? await sampleIssueKey(project.id) : undefined;
  const canDecide = spaceEdit && (editable.length ? editable.some(Boolean) : sample !== undefined && await canEditAll([sample]));
  const order = ['meets_8_2', 'insufficient', 'not_major', 'not_recurring', 'not_applicable'];
  groups.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.rootCause.localeCompare(b.rootCause));
  const assessments = assessmentPage.results
    .map((r) => r.value)
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 12)
    .map((a) => ({ month: a.month, text: assessmentText(a, profile.timeZone, profile.regime) }));
  return {
    projectKey: project.key,
    projectName: project.name,
    isJsm,
    profile,
    profileSaved: saved,
    holidays,
    canEditProfile: parsePermissions(globalPerms, ['ADMINISTER']).ADMINISTER === true,
    canEditSpace,
    workTypes: types.filter((t) => !t.subtask).map((t) => ({
      id: t.id, name: t.name,
      incident: isIncidentWorkType(t, settings.incidentWorkTypeIds),
      defaultIncident: isDefaultIncidentTypeName(t.name),
    })),
    incidentWorkTypesConfigured: settings.incidentWorkTypeIds !== null,
    checks: {
      problemType: findProblemType(types)?.name,
      linkType: link.type?.name,
      linkFallback: link.fallback,
      affectedServicesField: findAffectedServicesField(fields)?.name,
    },
    lastCheckRunAt: heartbeat?.lastRunAt,
    lastCheckSummary: heartbeat?.summary,
    groups,
    groupsError,
    assessments,
    demo: demo?.keys.length ? { projectKey: demo.projectKey, count: demo.keys.length, loadedAt: demo.loadedAt } : undefined,
    canManageDemo: canEditSpace && isJsm,
    canDecide,
    audit: auditList,
  };
}

resolver.define('getProjectPage', ({ context }) => guard(async () => ({ ok: true, data: await loadProjectPage(context as Ctx) })));

resolver.define('saveProfile', ({ payload, context }) => guard<ProjectPageData>(async () => {
  const ctx = context as Ctx;
  const perms = parsePermissions(await getGlobalPermissions(['ADMINISTER']), ['ADMINISTER']);
  if (!perms.ADMINISTER) return { ok: false, error: 'Only a Jira admin can change the entity profile.' };
  const check = validateProfile((payload as { profile?: unknown }).profile);
  if (!check.profile) return { ok: false, error: 'Some fields need fixing first.', fieldErrors: check.errors as Record<string, string> };
  const value = { ...check.profile, savedAt: nowISO(), savedBy: ctx.accountId };
  const r = await setVerified(KVS.profile, value);
  if (!r.ok) return { ok: false, error: `Cairn could not save the profile after two tries: ${r.error} Retry.` };
  await audit({ at: value.savedAt, by: ctx.accountId ?? '', action: 'save_profile', detail: `Saved entity profile (${value.entityType}, ${value.memberState}, ${value.timeZone})` });
  return { ok: true, data: await loadProjectPage(ctx) };
}));

resolver.define('saveHolidays', ({ payload, context }) => guard<ProjectPageData>(async () => {
  const ctx = context as Ctx;
  const perms = parsePermissions(await getGlobalPermissions(['ADMINISTER']), ['ADMINISTER']);
  if (!perms.ADMINISTER) return { ok: false, error: 'Only a Jira admin can change the bank holidays.' };
  const check = validateHolidays((payload as { holidays?: unknown }).holidays);
  if (!check.holidays) return { ok: false, error: check.error ?? 'Some dates need fixing first.' };
  const before = await loadHolidays();
  const r = await setVerified(KVS.holidays, check.holidays);
  if (!r.ok) return { ok: false, error: `Cairn could not save the bank holidays after two tries: ${r.error} Retry.` };
  const added = check.holidays.filter((d) => !before.includes(d));
  const removed = before.filter((d) => !check.holidays!.includes(d));
  await audit({ at: nowISO(), by: ctx.accountId ?? '', action: 'save_holidays',
    detail: `Bank holidays: ${check.holidays.length} date${check.holidays.length === 1 ? '' : 's'}${added.length ? `; added ${added.join(', ')}` : ''}${removed.length ? `; removed ${removed.join(', ')}` : ''}` });
  return { ok: true, data: await loadProjectPage(ctx) };
}));

resolver.define('saveSpaceSettings', ({ payload, context }) => guard<ProjectPageData>(async () => {
  const ctx = context as Ctx;
  const project = await getProject(projectIdFrom(ctx));
  const perms = parsePermissions(await getProjectPermissions(project.key, ['ADMINISTER_PROJECTS']), ['ADMINISTER_PROJECTS']);
  if (!perms.ADMINISTER_PROJECTS) return { ok: false, error: 'Only an admin of this space can choose its incident work types.' };
  const ids = (payload as { incidentWorkTypeIds?: unknown }).incidentWorkTypeIds;
  let incidentWorkTypeIds: string[] | null = null;
  if (Array.isArray(ids)) {
    const valid = new Set((await getProjectWorkTypes(project.id)).map((t) => t.id));
    incidentWorkTypeIds = ids.filter((id): id is string => typeof id === 'string' && valid.has(id));
    if (incidentWorkTypeIds.length === 0) return { ok: false, error: 'Pick at least one work type, or go back to the default rule.' };
  }
  const value: SpaceSettings = { incidentWorkTypeIds, savedAt: nowISO(), savedBy: ctx.accountId };
  const r = await setVerified(KVS.spaceSettings(project.id), value);
  if (!r.ok) return { ok: false, error: `Cairn could not save the settings after two tries: ${r.error} Retry.` };
  await audit({ at: value.savedAt!, by: ctx.accountId ?? '', action: 'save_space_settings',
    detail: incidentWorkTypeIds ? `Incident work types in ${project.key}: ${incidentWorkTypeIds.join(', ')}` : `Default incident rule in ${project.key}` });
  return { ok: true, data: await loadProjectPage(ctx) };
}));

// ---------------------------------------------------------------- project page: groups, monthly log, demo

/** Re-score every group in this space now (a person's check). Writes the month's log entry if none exists yet. */
resolver.define('checkGroups', ({ context }) => guard<ProjectPageData>(async () => {
  const ctx = context as Ctx;
  const project = await getProject(projectIdFrom(ctx));
  if (project.projectTypeKey !== 'service_desk') return { ok: false, error: NOT_INCIDENT };
  const perms = parsePermissions(await getProjectPermissions(project.key, ['EDIT_ISSUES']), ['EDIT_ISSUES']);
  const noEdit = 'You need permission to edit work items in this space to check the groups now. The scheduled check runs once a day.';
  if (!perms.EDIT_ISSUES) return { ok: false, error: noEdit };
  const { profile } = await loadProfile();
  const now = nowISO();
  const groups = await loadAllGroups(`project = ${project.id}`, 'user');
  const probe = groups.size ? [...groups.values()][0].map((m) => m.key) : [await sampleIssueKey(project.id)].filter((k): k is string => !!k);
  if (!(await canEditAll(probe))) return { ok: false, error: noEdit };
  const scored: { record: GroupRecord; newly: boolean }[] = [];
  for (const [rc, members] of groups) {
    const r = await scoreAndSave(rc, members, profile, now, 'person');
    if (r.record) scored.push({ record: r.record, newly: r.newly });
  }
  const month = monthKey(now, profile.timeZone);
  if (!(await kvs.get(KVS.assessment(month)))) {
    await kvs.set(KVS.assessment(month), monthlyAssessment(scored, now, profile.timeZone, 'person') as never);
  }
  await audit({ at: now, by: ctx.accountId ?? '', action: 'check_groups',
    detail: `Checked ${scored.length} group${scored.length === 1 ? '' : 's'} in ${project.key}; meeting ${textFor(profile.regime).groupRule}: ${scored.filter((x) => x.record.status === 'meets_8_2').map((x) => x.record.rootCause).join(', ') || 'none'}` });
  return { ok: true, data: await loadProjectPage(ctx) };
}));

const settledError = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' ? errText(r.reason) : '');

// ---------------------------------------------------------------- group confirm and clocks (project page group card)

/** Shared path for a group decision: re-assess the group now, apply a pure action, save, audit, reload the page. */
function groupAction(name: string,
  apply: (record: GroupRecord, status: RecurringStatus, p: any, ctx: Ctx, zone: string, now: string, profile: Profile) => ActionResult<GroupRecord>,
  auditAction: AuditEntry['action'], describe: (p: any, value: GroupRecord, zone: string, regime?: Regime) => AuditExtra) {
  resolver.define(name, ({ payload, context }) => guard<ProjectPageData>(async () => {
    const ctx = context as Ctx;
    const p = (payload ?? {}) as { rootCause?: unknown };
    const rc = typeof p.rootCause === 'string' ? p.rootCause : '';
    if (!ISSUE_KEY.test(rc)) return { ok: false, error: 'Unknown group.' };
    if (!ctx.accountId) return { ok: false, error: 'Cairn could not tell who you are. Reload the page.' };
    const project = await getProject(projectIdFrom(ctx));
    const noEdit = 'You need permission to edit work items in this space to decide for a group.';
    const perms = parsePermissions(await getProjectPermissions(project.key, ['EDIT_ISSUES']), ['EDIT_ISSUES']);
    if (!perms.EDIT_ISSUES) return { ok: false, error: noEdit };
    const { profile } = await loadProfile();
    if (!recurringRuleApplies(profile)) return { ok: false, error: NOT_APPLICABLE_TEXT };
    const members = await loadGroupMembers(rc);
    if (!members.some((m) => m.projectKey === project.key)) return { ok: false, error: `The group under ${rc} has no incidents in this space.` };
    if (!(await canEditAll(members.map((m) => m.key)))) return { ok: false, error: noEdit };
    const now = nowISO();
    const result = assess(rc, members, profile, now);
    const previous = await loadGroupRecord(rc);
    const current = scoreGroupRecord(previous, result, members.map((m) => m.key), project.key, now, 'person');
    const r = apply(current, result.status, payload ?? {}, ctx, profile.timeZone, now, profile);
    if (!r.ok) return { ok: false, error: r.error };
    const saved = await setVerified(KVS.group(rc), r.value);
    if (!saved.ok) return { ok: false, error: `Cairn could not save the group after two tries: ${saved.error} Retry.` };
    if (r.changed) {
      await audit({ at: now, by: ctx.accountId, action: auditAction, issueKey: rc, ...describe(payload ?? {}, r.value, profile.timeZone, profile.regime) });
    }
    return { ok: true, data: await loadProjectPage(ctx) };
  }));
}

groupAction('groupConfirm', (record, status, p: { expected?: VerdictKind; override?: Override }, ctx, _zone, now, profile) => {
  if (!p.expected || !VERDICTS.includes(p.expected)) return { ok: false, error: 'Unknown verdict.' };
  let override: Override | undefined;
  if (p.override) {
    if (p.override.verdict !== 'major' && p.override.verdict !== 'not_major') return { ok: false, error: 'Unknown verdict.' };
    override = { verdict: p.override.verdict, reason: typeof p.override.reason === 'string' ? p.override.reason : undefined };
  }
  return confirmGroup(record, status, p.expected, ctx.accountId!, now, override, profile.regime);
}, 'confirm', (p, v, _zone, regime) => {
  const VERDICT_WORDS = verdictWords(regime);
  const chosen = v.verdict!;
  const cairn = v.cairnVerdict ?? chosen;
  return {
    detail: `Group under ${p.rootCause}: confirmed ${VERDICT_WORDS[chosen]}${chosen === cairn ? ` (Cairn's reading: ${VERDICT_WORDS[cairn]})` : ` against Cairn's reading (${VERDICT_WORDS[cairn]}). Reason: ${v.overrideReason}`}`,
    cairnVerdict: cairn, chosenVerdict: chosen, ...(v.overrideReason ? { reason: v.overrideReason } : {}),
  };
});

groupAction('groupWithdraw', (record) => withdrawConfirmation(record), 'withdraw', (p) => ({ detail: `Group under ${p.rootCause}: withdrew the confirmed verdict` }));

groupAction('groupMarkSubmitted', (record, _s, p: { kind?: ReportKind; sentAt?: LocalDateTime }, _ctx, zone, now) => {
  if (!p.kind || !REPORTS.includes(p.kind)) return { ok: false, error: 'Unknown report.' };
  let sentAt = now;
  if (p.sentAt) {
    const t = localToIso({ date: String(p.sentAt.date ?? ''), time: String(p.sentAt.time ?? '') }, zone);
    if (t.error) return { ok: false, error: t.error };
    if (!t.iso) return { ok: false, error: 'Enter the date and time the report was sent.' };
    sentAt = t.iso;
  }
  return markSubmitted(record, p.kind, now, sentAt);
}, 'mark_submitted', (p, v, zone) => {
  const sentAt = sentTimeOf(v, p.kind);
  return { detail: `Group under ${p.rootCause}: marked the ${p.kind} report as sent at ${formatInZone(sentAt, zone)} (${zone})`, sentAt };
});

groupAction('groupUndoSubmitted', (record, _s, p: { kind?: ReportKind }) =>
  p.kind && REPORTS.includes(p.kind) ? undoSubmitted(record, p.kind) : { ok: false, error: 'Unknown report.' },
'undo_submitted', (p) => ({ detail: `Group under ${p.rootCause}: undid the "sent" mark on the ${p.kind} report` }));

resolver.define('loadDemo', ({ context }) => guard<ProjectPageData>(async () => {
  const ctx = context as Ctx;
  const project = await getProject(projectIdFrom(ctx));
  if (project.projectTypeKey !== 'service_desk') return { ok: false, error: 'Load the demo in a Jira Service Management space.' };
  const perms = parsePermissions(await getProjectPermissions(project.key, ['ADMINISTER_PROJECTS', 'CREATE_ISSUES', 'LINK_ISSUES', 'EDIT_ISSUES']),
    ['ADMINISTER_PROJECTS', 'CREATE_ISSUES', 'LINK_ISSUES', 'EDIT_ISSUES']);
  if (!perms.ADMINISTER_PROJECTS) return { ok: false, error: 'Only an admin of this space can load the demo scenario.' };
  if (!perms.CREATE_ISSUES || !perms.LINK_ISSUES || !perms.EDIT_ISSUES) {
    return { ok: false, error: 'Loading the demo needs permission to create, link and edit work items in this space.' };
  }
  const existing = (await kvs.get(KVS.demoCreated)) as DemoCreated | undefined;
  if (existing?.keys.length) {
    return { ok: false, error: `Demo data is already loaded in ${existing.projectKey} (${existing.keys.length} work items). Remove it first.` };
  }
  const [types, settings, links, { profile }] = await Promise.all([
    getProjectWorkTypes(project.id), loadSpaceSettings(project.id), getLinkTypes(), loadProfile(),
  ]);
  const incidentType = types.find((t) => isIncidentWorkType(t, settings.incidentWorkTypeIds));
  if (!incidentType) return { ok: false, error: 'This space has no incident work type. Choose one under "Incident work types" first.' };
  const problemType = findProblemType(types);
  const taskType = problemType ? undefined : types.find((t) => !t.subtask && baseName(t.name).toLowerCase() === 'task');
  const pType = problemType ?? taskType;
  if (!pType) return { ok: false, error: 'This space has neither a Problem nor a Task work type for the demo Problems.' };
  const linkType = findProblemLinkType(links).type;
  if (!linkType) return { ok: false, error: 'This site has no "Problem/Incident" or "Relates" link type.' };

  const now = nowISO();
  const record: DemoCreated = { projectKey: project.key, keys: [], problems: {}, groupKeys: [], loadedAt: now, loadedBy: ctx.accountId ?? '' };
  const save = () => kvs.set(KVS.demoCreated, record as never);
  const fail = async (what: string) => {
    await save();
    return { ok: false as const, error: `${what} What was created is recorded; "Remove demo data" deletes exactly that.` };
  };

  // 1. The two Problems.
  const problems = await Promise.allSettled((['A', 'B'] as const).map((g) => createIssue(demoProblemFields(g, project.id, pType.id, !problemType))));
  problems.forEach((r, i) => { if (r.status === 'fulfilled') { record.keys.push(r.value.key); record.problems[i === 0 ? 'A' : 'B'] = r.value.key; } });
  if (problems.some((r) => r.status === 'rejected')) return fail(`Cairn could not create the demo Problems: ${problems.map(settledError).filter(Boolean)[0]}`);
  await save();

  // 2. The incidents.
  const made = await Promise.allSettled(DEMO_INCIDENTS.map((d) => createIssue(demoIncidentFields(d, project.id, incidentType.id))));
  const incidents: { d: (typeof DEMO_INCIDENTS)[number]; key: string; id: string }[] = [];
  made.forEach((r, i) => { if (r.status === 'fulfilled') { record.keys.push(r.value.key); incidents.push({ d: DEMO_INCIDENTS[i], key: r.value.key, id: r.value.id }); } });
  if (made.some((r) => r.status === 'rejected')) return fail(`Cairn could not create every demo incident: ${made.map(settledError).filter(Boolean)[0]}`);
  await save();

  // 3. Each incident's classification, then its link to the Problem.
  const wrote = await Promise.allSettled(incidents.map(async ({ d, key, id }) => {
    const value = demoClassification(d, record.problems);
    const saved = await saveStored(key, id, value, false);
    if (!saved.ok) throw new Error(saved.error);
    if (value.rootCause) await createLink(linkType.id, value.rootCause, key);
    return { key, value };
  }));
  if (wrote.some((r) => r.status === 'rejected')) return fail(`Cairn could not finish the demo incidents: ${wrote.map(settledError).filter(Boolean)[0]}`);

  // 4. Score both groups. Group A was first found meeting Art. 8(2) on 1 Dec 2026 in the scenario (READING R-07).
  const members = wrote.map((r) => (r as PromiseFulfilledResult<{ key: string; value: StoredClassification }>).value);
  for (const g of ['A', 'B'] as const) {
    const rc = record.problems[g]!;
    const groupMembers = members.filter((m) => m.value.rootCause === rc)
      .map((m) => ({ key: m.key, summary: incidents.find((x) => x.key === m.key)!.d.summary, projectKey: project.key, stored: m.value }));
    const scored = await scoreAndSave(rc, groupMembers, profile, now, 'person');
    if (scored.record) {
      const demoRecord: GroupRecord = { ...scored.record, demo: true };
      if (g === 'A' && scored.record.status === 'meets_8_2') {
        demoRecord.awareAt = demoGroupAwareAt(now);
        demoRecord.awareBy = 'scheduled_check';
      }
      await kvs.set(KVS.group(rc), demoRecord as never);
      record.groupKeys.push(rc);
    }
  }
  // 5. The scenario's monthly log entry, only if that month has no real entry.
  const month = monthKey(DEMO_GROUP_A_AWARE_AT, profile.timeZone);
  if (!(await kvs.get(KVS.assessment(month)))) {
    const recs = await Promise.all(record.groupKeys.map((k) => loadGroupRecord(k)));
    const entry = monthlyAssessment(recs.filter((r): r is GroupRecord => !!r).map((r) => ({ record: r, newly: r.status === 'meets_8_2' })),
      demoGroupAwareAt(now), profile.timeZone, 'scheduled_check');
    await kvs.set(KVS.assessment(month), { ...entry, demo: true } as never);
    record.assessmentMonth = month;
  }
  await save();
  await audit({ at: now, by: ctx.accountId ?? '', action: 'load_demo', detail: `Loaded the demo scenario in ${project.key}: ${record.keys.join(', ')}` });
  return { ok: true, data: await loadProjectPage(ctx) };
}));

resolver.define('removeDemo', ({ context }) => guard<ProjectPageData>(async () => {
  const ctx = context as Ctx;
  const record = (await kvs.get(KVS.demoCreated)) as DemoCreated | undefined;
  if (!record?.keys.length) return { ok: false, error: 'There is no demo data to remove.' };
  const perms = parsePermissions(await getProjectPermissions(record.projectKey, ['ADMINISTER_PROJECTS']), ['ADMINISTER_PROJECTS']);
  if (!perms.ADMINISTER_PROJECTS) return { ok: false, error: `Only an admin of ${record.projectKey} can remove the demo data.` };
  // Exactly the keys the loader recorded, and nothing else (SPEC 12). Already-deleted items count as removed.
  const results = await Promise.allSettled(record.keys.map(async (k) => {
    try { await deleteIssue(k); } catch (e) { if (!(e instanceof JiraError && e.status === 404)) throw e; }
  }));
  const failed = record.keys.filter((_, i) => results[i].status === 'rejected');
  for (const g of record.groupKeys) await kvs.delete(KVS.group(g));
  if (record.assessmentMonth) {
    const a = (await kvs.get(KVS.assessment(record.assessmentMonth))) as MonthlyAssessment | undefined;
    if (a?.demo) await kvs.delete(KVS.assessment(record.assessmentMonth));
  }
  if (failed.length) await kvs.set(KVS.demoCreated, { ...record, keys: failed, groupKeys: [], assessmentMonth: undefined } as never);
  else await kvs.delete(KVS.demoCreated);
  await audit({ at: nowISO(), by: ctx.accountId ?? '', action: 'remove_demo',
    detail: `Removed demo data from ${record.projectKey}: ${record.keys.filter((k) => !failed.includes(k)).join(', ')}${failed.length ? `; could not delete ${failed.join(', ')}` : ''}` });
  if (failed.length) {
    const why = settledError(results.find((r) => r.status === 'rejected')!);
    return { ok: false, error: `Cairn could not delete ${failed.join(', ')}: ${why} Check that you may delete work items, then retry.` };
  }
  return { ok: true, data: await loadProjectPage(ctx) };
}));

export const handler = resolver.getDefinitions();

// ---------------------------------------------------------------- read-only loaders for the Rovo agent (src/rovo.ts)
// They run as the asking user, so Jira permissions apply as usual. Nothing here writes.

const issueCtx = (issueKey: string, accountId?: string): Ctx => ({ accountId, extension: { issue: { key: issueKey } } });

export async function panelForIssue(issueKey: string, accountId?: string): Promise<PanelView> {
  return (await loadPanel(issueCtx(issueKey, accountId))).view;
}

export async function repeatsForIssue(issueKey: string, accountId?: string): Promise<Reply<RepeatsData>> {
  return loadRepeats(issueCtx(issueKey, accountId));
}

/** A recurring group as the project page shows it, read only, plus each member's affected services. */
export async function groupForAgent(rootCause: string): Promise<{ group: GroupView; zone: string; services: Record<string, string[]> } | undefined> {
  if (!ISSUE_KEY.test(rootCause)) return undefined;
  const [{ profile }, holidays, members, record, allFields] = await Promise.all([
    loadProfile(), loadHolidays(), loadGroupMembers(rootCause), loadGroupRecord(rootCause), getFields(),
  ]);
  if (members.length === 0) return undefined;
  const now = nowISO();
  const result = assess(rootCause, members, profile, now);
  const occurred = Object.fromEntries(members.map((m) => [m.key, m.stored?.occurredAt ?? m.stored?.detectedAt]));
  const decision = decisionView(record ?? {}, groupKind(result.status), profile, holidays, now, false);
  const group = groupView(result, members.map((m) => ({ key: m.key, summary: m.summary })), occurred, profile.timeZone, record, decision);
  const servicesField = findAffectedServicesField(allFields);
  const services: Record<string, string[]> = {};
  await Promise.all(members.map(async (m) => {
    const i = await getIssue(m.key, ['components', ...(servicesField ? [servicesField.id] : [])]);
    services[m.key] = affectedService(i.fields, servicesField?.id).names;
  }));
  return { group, zone: profile.timeZone, services };
}
