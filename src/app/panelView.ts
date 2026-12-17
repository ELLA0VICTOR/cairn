// Everything the incident panel shows, worked out in one pure function so it can be tested.
// The backend gathers the inputs (issue, property, profile, permissions) and passes `now`.
import { DateTime } from 'luxon';
import {
  classifyFor, clocksFor, recurringRuleApplies, regimeOf,
  type Clock, type Nis2ProviderType, type Profile, type Regime, type ThresholdResult, type Verdict, type VerdictKind,
} from '../rules';
import { textFor } from './regimeText';
import { isoToLocal, toFormValues, type FormValues, type LocalDateTime } from './form';
import type { GroupView } from './groups';
import { inputLabel } from './labels';
import type { Decision } from './incidentActions';
import type { StoredClassification } from './model';
import { draftClassification, type IssueFieldsForPrefill, type ServiceInfo } from './prefill';
import { readingNotes, type ReadingNote } from './readings';

export type PanelMode = 'not_jsm' | 'not_incident' | 'ready';

export interface ClockView {
  kind: Clock['kind'];
  title: string;
  status: Clock['status'];
  basis?: string;
  dueLabel?: string;
  rawDueLabel?: string;
  shifted: boolean;
  submittedLabel?: string;
  /** When "Mark as sent" was pressed, if that differs from the entered sent time. */
  markedLabel?: string;
  submittedCount?: number;
  notes: string[];
  canMark: boolean;
  canUndo: boolean;
}

/** A report a person marked as sent under the rules of an earlier confirmation (the profile switched since). */
export interface EarlierReportView {
  kind: Clock['kind'];
  title: string;
  submittedLabel?: string;
  submittedCount?: number;
  canUndo: boolean;
}

export interface ThresholdView {
  id: string;
  article: string;
  title: string;
  result: ThresholdResult['result'];
  estimate: boolean;
  details: string[];
  missing: string[];
}

export interface VerdictView {
  regime: Regime;
  kind: VerdictKind;
  headline: string;
  reason: string;
  criticalServices: Verdict['criticalServices'];
  otherMet: string[];
  estimate: boolean;
  thresholds: ThresholdView[];
  missing: string[];
}

export interface ConfirmationView {
  verdict: VerdictKind;
  by: string;
  atLabel: string;
  /** Cairn's verdict when the person confirmed. */
  cairnVerdict: VerdictKind;
  /** The person confirmed a different verdict from Cairn's, with this reason. */
  against: boolean;
  reason?: string;
  /** Cairn's verdict now is the same as when the person confirmed. */
  matchesCurrent: boolean;
  /** Confirmed under other rules than the profile's now (DORA vs NIS2): it no longer counts. */
  otherRegime?: Regime;
}

export interface PanelView {
  mode: PanelMode;
  /** SPEC 8.2: a space admin, no Cairn data anywhere yet, no demo loaded: offer "Load demo scenario". */
  canLoadDemo?: boolean;
  /** A space admin may delete Cairn's data from this work item (not while it is in a group). */
  canDeleteRecord?: boolean;
  issueKey: string;
  issueId: string;
  projectKey: string;
  workTypeName: string;
  timeZone: string;
  /** DORA or NIS2, from the entity profile (Directive 2022/2555 recital 28). */
  regime: Regime;
  /** NIS2: the provider types whose questions the form shows (Arts. 5 to 14). */
  nis2ProviderTypes: Nis2ProviderType[];
  profileSaved: boolean;
  recurringApplies: boolean;
  canEdit: boolean;
  service: ServiceInfo;
  hasStored: boolean;
  form: FormValues;
  fromJira: string[];
  verdict?: VerdictView;
  confirmation?: ConfirmationView;
  /** Confirm Cairn's verdict. */
  canConfirm: boolean;
  /** Confirm the other verdict, with a written reason. */
  canOverride: boolean;
  overrideTo?: 'major' | 'not_major';
  /** Now in the entity's zone: the default for "Mark as sent". */
  nowLocal: LocalDateTime;
  /** Earliest allowed sent time (the classification), for help text. */
  classifiedLabel?: string;
  clocks?: ClockView[];
  earlierReports?: EarlierReportView[];
  readings: ReadingNote[];
  /** The recurring-incident group this incident is linked into, if any (SPEC 7.3). */
  group?: GroupView;
  rootCause?: string;
  /** "Link under one Problem" needs create, link and edit permissions (SPEC 8.2). */
  canLinkProblem: boolean;
  linkBlockedReason?: string;
}

export interface PanelInputs {
  mode: PanelMode;
  issueKey: string;
  issueId?: string;
  projectKey: string;
  workTypeName: string;
  fields: IssueFieldsForPrefill;
  stored?: StoredClassification;
  profile: Profile;
  profileSaved: boolean;
  holidays: string[];
  canEdit: boolean;
  service: ServiceInfo;
  now: string;
  group?: GroupView;
  canCreate?: boolean;
  canLink?: boolean;
}

/** SPEC 8.2: without CREATE_ISSUES or LINK_ISSUES the Problem button is disabled, with the reason shown. */
export function linkBlocked(canEdit: boolean, canCreate: boolean, canLink: boolean): string | undefined {
  const missing = [!canCreate && 'create work items', !canLink && 'link work items', !canEdit && 'edit work items'].filter(Boolean);
  return missing.length ? `You need permission to ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} in this space.` : undefined;
}

/** DORA headlines; use textFor(regime).verdicts for either regime. */
export const HEADLINES: Record<VerdictKind, string> = textFor('dora').verdicts;

/** "Wed 16 Dec 2026, 14:00" in the entity's zone. */
export function formatInZone(iso: string | undefined, zone: string): string | undefined {
  if (!iso) return undefined;
  const dt = DateTime.fromISO(iso, { setZone: true });
  if (!dt.isValid) return undefined;
  return dt.setZone(zone).toFormat('ccc d LLL yyyy, HH:mm', { locale: 'en-GB' });
}

function thresholdView(t: ThresholdResult): ThresholdView {
  return {
    id: t.id,
    article: t.article,
    title: t.title,
    result: t.result,
    estimate: t.estimate,
    details: t.conditions.map((c) => c.detail),
    missing: t.missing.map(inputLabel),
  };
}

export function verdictView(v: Verdict): VerdictView {
  return {
    regime: v.regime ?? 'dora',
    kind: v.verdict,
    headline: textFor(v.regime).verdicts[v.verdict],
    reason: v.reason,
    criticalServices: v.criticalServices,
    otherMet: v.otherMet,
    estimate: v.estimate,
    thresholds: v.thresholds.map(thresholdView),
    missing: v.missing.map(inputLabel),
  };
}

function clockViews(stored: Decision, profile: Profile, holidays: string[], now: string, canEdit: boolean) {
  const c = clocksFor(
    {
      awareAt: stored.awareAt,
      classifiedAt: stored.classifiedAt,
      initialSubmittedAt: stored.initialSubmittedAt,
      intermediateSubmittedAt: stored.intermediateSubmittedAt,
      finalSubmittedAt: stored.finalSubmittedAt,
    },
    profile, holidays, now,
  );
  const zone = profile.timeZone;
  const intermediates = stored.intermediateSubmittedAt ?? [];
  const marks = stored.intermediateMarkedAt ?? [];
  const markedLabel = (sent: string | undefined, marked: string | undefined) =>
    sent && marked && Math.abs(Date.parse(marked) - Date.parse(sent)) >= 60_000 ? formatInZone(marked, zone) : undefined;
  const views: ClockView[] = [c.initial, c.intermediate, c.final].map((clock) => {
    const base: ClockView = {
      kind: clock.kind,
      title: textFor(regimeOf(profile)).clockTitles[clock.kind],
      status: clock.status,
      basis: clock.basis,
      dueLabel: formatInZone(clock.due, zone),
      rawDueLabel: clock.shifted ? formatInZone(clock.rawDue, zone) : undefined,
      shifted: clock.shifted,
      submittedLabel: formatInZone(clock.submittedAt, zone),
      notes: clock.notes,
      canMark: false,
      canUndo: false,
    };
    if (clock.kind === 'initial') base.markedLabel = markedLabel(stored.initialSubmittedAt, stored.initialMarkedAt);
    else if (clock.kind === 'intermediate') {
      const last = intermediates.length - 1;
      base.markedLabel = markedLabel(intermediates[last], marks[last]);
    } else base.markedLabel = markedLabel(stored.finalSubmittedAt, stored.finalMarkedAt);
    if (!canEdit) return base;
    if (clock.kind === 'initial') {
      base.canMark = !stored.initialSubmittedAt;
      base.canUndo = !!stored.initialSubmittedAt && intermediates.length === 0;
    } else if (clock.kind === 'intermediate') {
      // Updated intermediate reports can be marked again until the final report is sent.
      base.canMark = !!stored.initialSubmittedAt && !stored.finalSubmittedAt;
      base.canUndo = intermediates.length > 0 && !stored.finalSubmittedAt;
      base.submittedCount = intermediates.length;
      if (intermediates.length > 1) base.submittedLabel = formatInZone(intermediates[intermediates.length - 1], zone);
    } else {
      base.canMark = intermediates.length > 0 && !stored.finalSubmittedAt;
      base.canUndo = !!stored.finalSubmittedAt;
    }
    return base;
  });
  return { views, readings: c.readings };
}

/**
 * Reports marked as sent under the rules of a confirmation that no longer counts. They block a new confirmation
 * (incidentActions), so each one can be undone here, latest first, without switching the profile back.
 */
function earlierReportViews(d: Decision, regime: Regime, zone: string, canEdit: boolean): EarlierReportView[] {
  const titles = textFor(regime).clockTitles;
  const intermediates = d.intermediateSubmittedAt ?? [];
  const out: EarlierReportView[] = [];
  if (d.initialSubmittedAt) {
    out.push({ kind: 'initial', title: titles.initial, submittedLabel: formatInZone(d.initialSubmittedAt, zone), canUndo: canEdit && intermediates.length === 0 });
  }
  if (intermediates.length) {
    out.push({ kind: 'intermediate', title: titles.intermediate, submittedLabel: formatInZone(intermediates[intermediates.length - 1], zone),
      submittedCount: intermediates.length, canUndo: canEdit && !d.finalSubmittedAt });
  }
  if (d.finalSubmittedAt) out.push({ kind: 'final', title: titles.final, submittedLabel: formatInZone(d.finalSubmittedAt, zone), canUndo: canEdit });
  return out;
}

/** Confirmation, confirm and override buttons, and clocks: the same for one incident and for a group. */
export interface DecisionView {
  confirmation?: ConfirmationView;
  canConfirm: boolean;
  canOverride: boolean;
  overrideTo?: 'major' | 'not_major';
  nowLocal: LocalDateTime;
  classifiedLabel?: string;
  clocks?: ClockView[];
  readings: string[];
  /** Cairn's verdict now, if there is anything to confirm. */
  cairnKind?: VerdictKind;
  /** The viewer may confirm, withdraw and mark reports as sent. */
  canEdit: boolean;
  regime: Regime;
  /** Reports still marked as sent under the rules of a confirmation that no longer counts; undo them to confirm again. */
  earlierReports?: EarlierReportView[];
}

/**
 * `cairnKind` is Cairn's verdict now (undefined: nothing to confirm, e.g. a group that is not recurring).
 * Clocks run only once a person confirmed "major" (Cairn suggests, a person decides).
 */
export function decisionView(
  d: Decision, cairnKind: VerdictKind | undefined, profile: Profile, holidays: string[], now: string, canEdit: boolean,
): DecisionView {
  const zone = profile.timeZone;
  let confirmation: ConfirmationView | undefined;
  if (d.verdict && d.classifiedAt) {
    // Records confirmed before overrides existed have no cairnVerdict: they agreed with Cairn.
    const cairnVerdict = d.cairnVerdict ?? d.verdict;
    const confirmedUnder: Regime = d.regime ?? 'dora';
    const otherRegime = confirmedUnder !== regimeOf(profile) ? confirmedUnder : undefined;
    confirmation = {
      verdict: d.verdict,
      by: d.classifiedBy ?? '',
      atLabel: formatInZone(d.classifiedAt, zone) ?? d.classifiedAt,
      cairnVerdict,
      against: d.verdict !== cairnVerdict,
      reason: d.overrideReason,
      matchesCurrent: !otherRegime && cairnVerdict === cairnKind,
      otherRegime,
    };
  }
  let canConfirm = false;
  let canOverride = false;
  let overrideTo: DecisionView['overrideTo'];
  const earlier = confirmation?.otherRegime ? earlierReportViews(d, confirmation.otherRegime, zone, canEdit) : [];
  if (canEdit && cairnKind && cairnKind !== 'insufficient' && earlier.length === 0) {
    const settled = (chosen: VerdictKind) => !!confirmation && confirmation.matchesCurrent && confirmation.verdict === chosen;
    overrideTo = cairnKind === 'major' ? 'not_major' : 'major';
    canConfirm = !settled(cairnKind);
    canOverride = !settled(overrideTo);
  }
  let clocks: ClockView[] | undefined;
  let readings: string[] = [];
  if (d.verdict === 'major' && d.classifiedAt && !confirmation?.otherRegime) {
    const c = clockViews(d, profile, holidays, now, canEdit);
    clocks = c.views;
    readings = c.readings;
  }
  return {
    confirmation, canConfirm, canOverride, overrideTo: canOverride ? overrideTo : undefined,
    nowLocal: isoToLocal(now, zone), classifiedLabel: confirmation?.atLabel, clocks, readings, cairnKind, canEdit,
    regime: regimeOf(profile), ...(earlier.length ? { earlierReports: earlier } : {}),
  };
}

export function buildPanelView(i: PanelInputs): PanelView {
  const zone = i.profile.timeZone;
  const base = {
    mode: i.mode,
    issueKey: i.issueKey,
    issueId: i.issueId ?? '',
    projectKey: i.projectKey,
    workTypeName: i.workTypeName,
    timeZone: zone,
    regime: regimeOf(i.profile),
    nis2ProviderTypes: i.profile.nis2ProviderTypes ?? [],
    profileSaved: i.profileSaved,
    recurringApplies: recurringRuleApplies(i.profile),
    canEdit: i.canEdit,
    service: i.service,
  };
  const draft = draftClassification(i.stored, i.fields);
  const form = toFormValues(draft, zone);
  const nowLocal = isoToLocal(i.now, zone);
  if (i.mode !== 'ready') {
    return { ...base, hasStored: false, form, fromJira: [], canConfirm: false, canOverride: false, nowLocal, readings: [], canLinkProblem: false };
  }

  const readings = new Set<string>(['R-11', 'R-14']);
  const linkBlockedReason = linkBlocked(i.canEdit, i.canCreate ?? false, i.canLink ?? false);
  let verdict: VerdictView | undefined;
  let confirmation: ConfirmationView | undefined;
  let earlierReports: EarlierReportView[] | undefined;
  let clocks: ClockView[] | undefined;
  let canConfirm = false;
  let canOverride = false;
  let overrideTo: PanelView['overrideTo'];

  if (i.stored) {
    const v = classifyFor(i.stored, i.profile, i.now);
    v.readings.forEach((r) => readings.add(r));
    verdict = verdictView(v);
    const d = decisionView(i.stored, v.verdict, i.profile, i.holidays, i.now, i.canEdit);
    ({ confirmation, canConfirm, canOverride, overrideTo, clocks, earlierReports } = d);
    d.readings.forEach((r) => readings.add(r));
  }

  return {
    ...base,
    hasStored: !!i.stored,
    form,
    fromJira: draft.fromJira ?? [],
    verdict,
    confirmation,
    canConfirm,
    canOverride,
    overrideTo,
    ...(earlierReports ? { earlierReports } : {}),
    nowLocal,
    classifiedLabel: confirmation?.atLabel,
    clocks,
    readings: readingNotes(readings),
    group: i.group,
    rootCause: i.stored?.rootCause,
    canLinkProblem: !linkBlockedReason,
    linkBlockedReason,
  };
}
