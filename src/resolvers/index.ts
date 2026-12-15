// Backend for the incident panel and the project page.
// Trust rule: the work item, space and person come from the Forge context, never from the payload.
// Every write is read back with one retry; every reply is { ok: true, data } or { ok: false, error }.
import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { classifyIncident, type Profile, type VerdictKind } from '../rules';
import { fromFormValues, localToIso, type FormValues, type LocalDateTime } from '../app/form';
import {
  confirmVerdict, markSubmitted, undoSubmitted, withdrawConfirmation, type ActionResult, type Override, type ReportKind,
} from '../app/incidentActions';
import { KVS, type AuditEntry, type SpaceSettings, type StoredClassification } from '../app/model';
import { buildPanelView, formatInZone, type PanelMode, type PanelView } from '../app/panelView';
import { PANEL_PERMISSIONS, parsePermissions } from '../app/permissions';
import { affectedService } from '../app/prefill';
import { validateProfile } from '../app/profile';
import { writeVerified } from '../app/retry';
import {
  findAffectedServicesField, findProblemLinkType, findProblemType, isDefaultIncidentTypeName, isIncidentWorkType,
} from '../app/workTypes';
import {
  JiraError, getFields, getGlobalPermissions, getIssue, getLinkTypes, getProject, getProjectPermissions,
  getProjectWorkTypes, getProperty, setProperty,
} from '../backend/jira';
import { addAudit, loadHolidays, loadProfile, loadSpaceSettings, setVerified } from '../backend/store';
import { HEARTBEAT_KEY, type Heartbeat } from '../phase0';

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

type Ctx = {
  accountId?: string;
  extension?: { issue?: { key?: string }; project?: { id?: string; key?: string } };
};

const resolver = new Resolver();

const nowISO = () => new Date().toISOString();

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

const asStored = (v: unknown): StoredClassification | undefined =>
  v && typeof v === 'object' && (v as { version?: unknown }).version === 1 ? (v as StoredClassification) : undefined;

// ---------------------------------------------------------------- incident panel

interface PanelLoad {
  view: PanelView;
  stored?: StoredClassification;
  zone: string;
}

async function loadPanel(ctx: Ctx): Promise<PanelLoad> {
  const issueKey = issueKeyFrom(ctx);
  const allFields = await getFields();
  const servicesField = findAffectedServicesField(allFields);
  const wanted = ['issuetype', 'project', 'created', 'resolutiondate', 'components', ...(servicesField ? [servicesField.id] : [])];
  const [issue, rawStored, { profile, saved }, holidays] = await Promise.all([
    getIssue(issueKey, wanted), getProperty<unknown>(issueKey), loadProfile(), loadHolidays(),
  ]);
  const project = issue.fields.project;
  const type = issue.fields.issuetype;
  if (!project || !type) throw new Error('Work item has no project or work type');
  const [settings, permsJson] = await Promise.all([
    loadSpaceSettings(project.id), getProjectPermissions(project.key, PANEL_PERMISSIONS),
  ]);
  const perms = parsePermissions(permsJson, PANEL_PERMISSIONS);
  const mode: PanelMode = project.projectTypeKey !== 'service_desk'
    ? 'not_jsm'
    : isIncidentWorkType(type, settings.incidentWorkTypeIds) ? 'ready' : 'not_incident';
  const stored = asStored(rawStored);
  const view = buildPanelView({
    mode, issueKey, projectKey: project.key, workTypeName: type.name, fields: issue.fields, stored, profile,
    profileSaved: saved, holidays, canEdit: perms.EDIT_ISSUES === true,
    service: affectedService(issue.fields, servicesField?.id), now: nowISO(),
  });
  return { view, stored, zone: profile.timeZone };
}

/** Write the issue property, read it back, retry once. */
async function saveStored(issueKey: string, value: StoredClassification): Promise<Reply<null>> {
  const r = await writeVerified(value, (v) => setProperty(issueKey, v), () => getProperty(issueKey));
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
  const saved = await saveStored(view.issueKey, value);
  if (!saved.ok) return saved;
  await audit({ at: value.updatedAt!, by: ctx.accountId ?? '', action: 'save_inputs', issueKey: view.issueKey, detail: 'Saved incident inputs' });
  return { ok: true, data: (await loadPanel(ctx)).view };
}));

/** Shared path for confirm / withdraw / mark / undo: load, apply a pure action, save, reload. */
type AuditExtra = Omit<AuditEntry, 'at' | 'by' | 'action' | 'issueKey'>;

function action(name: string,
  apply: (stored: StoredClassification | undefined, payload: any, ctx: Ctx, zone: string, now: string) => ActionResult,
  auditAction: AuditEntry['action'], describe: (payload: any, value: StoredClassification, zone: string) => AuditExtra) {
  resolver.define(name, ({ payload, context }) => guard<PanelView>(async () => {
    const ctx = context as Ctx;
    const { view, stored, zone } = await loadPanel(ctx);
    if (view.mode !== 'ready') return { ok: false, error: 'Cairn works on incidents in Jira Service Management spaces.' };
    if (!view.canEdit) return { ok: false, error: 'You need permission to edit this work item.' };
    if (!ctx.accountId) return { ok: false, error: 'Cairn could not tell who you are. Reload the page.' };
    const now = nowISO();
    const r = apply(stored, payload ?? {}, ctx, zone, now);
    if (!r.ok) return { ok: false, error: r.error };
    if (r.changed) {
      const saved = await saveStored(view.issueKey, r.value);
      if (!saved.ok) return saved;
      await audit({ at: now, by: ctx.accountId, action: auditAction, issueKey: view.issueKey, ...describe(payload ?? {}, r.value, zone) });
    }
    return { ok: true, data: (await loadPanel(ctx)).view };
  }));
}

const VERDICTS: VerdictKind[] = ['major', 'not_major', 'insufficient'];
const REPORTS: ReportKind[] = ['initial', 'intermediate', 'final'];

const VERDICT_WORDS: Record<VerdictKind, string> = { major: 'major', not_major: 'not major', insufficient: 'not enough data' };

action('confirm', (stored, p: { expected?: VerdictKind; override?: Override }, ctx, _zone, now) => {
  if (!p.expected || !VERDICTS.includes(p.expected)) return { ok: false, error: 'Unknown verdict.' };
  if (!stored) return { ok: false, error: 'Save the incident inputs first.' };
  let override: Override | undefined;
  if (p.override) {
    if (p.override.verdict !== 'major' && p.override.verdict !== 'not_major') return { ok: false, error: 'Unknown verdict.' };
    override = { verdict: p.override.verdict, reason: typeof p.override.reason === 'string' ? p.override.reason : undefined };
  }
  return confirmVerdict(stored, classifyIncident(stored, now), p.expected, ctx.accountId!, now, override);
}, 'confirm', (_p, v) => {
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

const sentTimeOf = (v: StoredClassification, kind: ReportKind) =>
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

// ---------------------------------------------------------------- project page

export interface ProjectPageData {
  projectKey: string;
  projectName: string;
  isJsm: boolean;
  profile: Profile;
  profileSaved: boolean;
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
}

const projectIdFrom = (ctx: Ctx): string => {
  const id = ctx.extension?.project?.id ?? ctx.extension?.project?.key;
  if (!id) throw new Error('No space in context');
  return id;
};

async function loadProjectPage(ctx: Ctx): Promise<ProjectPageData> {
  const project = await getProject(projectIdFrom(ctx));
  const [{ profile, saved }, settings, types, links, fields, projPerms, globalPerms, heartbeat] = await Promise.all([
    loadProfile(), loadSpaceSettings(project.id), getProjectWorkTypes(project.id), getLinkTypes(), getFields(),
    getProjectPermissions(project.key, ['ADMINISTER_PROJECTS']), getGlobalPermissions(['ADMINISTER']),
    kvs.get(HEARTBEAT_KEY) as Promise<Heartbeat | undefined>,
  ]);
  const link = findProblemLinkType(links);
  return {
    projectKey: project.key,
    projectName: project.name,
    isJsm: project.projectTypeKey === 'service_desk',
    profile,
    profileSaved: saved,
    canEditProfile: parsePermissions(globalPerms, ['ADMINISTER']).ADMINISTER === true,
    canEditSpace: parsePermissions(projPerms, ['ADMINISTER_PROJECTS']).ADMINISTER_PROJECTS === true,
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

export const handler = resolver.getDefinitions();
