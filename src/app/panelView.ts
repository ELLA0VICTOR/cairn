// Everything the incident panel shows, worked out in one pure function so it can be tested.
// The backend gathers the inputs (issue, property, profile, permissions) and passes `now`.
import { DateTime } from 'luxon';
import {
  classifyIncident, computeClocks, recurringRuleApplies,
  type Clock, type Profile, type ThresholdResult, type Verdict, type VerdictKind,
} from '../rules';
import { toFormValues, type FormValues } from './form';
import { inputLabel } from './labels';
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
  submittedCount?: number;
  notes: string[];
  canMark: boolean;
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
  matchesCurrent: boolean;
}

export interface PanelView {
  mode: PanelMode;
  issueKey: string;
  projectKey: string;
  workTypeName: string;
  timeZone: string;
  profileSaved: boolean;
  recurringApplies: boolean;
  canEdit: boolean;
  service: ServiceInfo;
  hasStored: boolean;
  form: FormValues;
  fromJira: string[];
  verdict?: VerdictView;
  confirmation?: ConfirmationView;
  canConfirm: boolean;
  clocks?: ClockView[];
  readings: ReadingNote[];
}

export interface PanelInputs {
  mode: PanelMode;
  issueKey: string;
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
}

export const HEADLINES: Record<VerdictKind, string> = {
  major: 'Major incident',
  not_major: 'Not major on its own',
  insufficient: 'Not enough data',
};

const CLOCK_TITLES: Record<Clock['kind'], string> = {
  initial: 'Initial notification',
  intermediate: 'Intermediate report',
  final: 'Final report',
};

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
    kind: v.verdict,
    headline: HEADLINES[v.verdict],
    reason: v.reason,
    criticalServices: v.criticalServices,
    otherMet: v.otherMet,
    estimate: v.estimate,
    thresholds: v.thresholds.map(thresholdView),
    missing: v.missing.map(inputLabel),
  };
}

function clockViews(stored: StoredClassification, profile: Profile, holidays: string[], now: string, canEdit: boolean) {
  const c = computeClocks(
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
  const views: ClockView[] = [c.initial, c.intermediate, c.final].map((clock) => {
    const base: ClockView = {
      kind: clock.kind,
      title: CLOCK_TITLES[clock.kind],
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

export function buildPanelView(i: PanelInputs): PanelView {
  const zone = i.profile.timeZone;
  const base = {
    mode: i.mode,
    issueKey: i.issueKey,
    projectKey: i.projectKey,
    workTypeName: i.workTypeName,
    timeZone: zone,
    profileSaved: i.profileSaved,
    recurringApplies: recurringRuleApplies(i.profile),
    canEdit: i.canEdit,
    service: i.service,
  };
  const draft = draftClassification(i.stored, i.fields);
  const form = toFormValues(draft, zone);
  if (i.mode !== 'ready') {
    return { ...base, hasStored: false, form, fromJira: [], canConfirm: false, readings: [] };
  }

  const readings = new Set<string>(['R-11', 'R-14']);
  let verdict: VerdictView | undefined;
  let confirmation: ConfirmationView | undefined;
  let clocks: ClockView[] | undefined;
  let canConfirm = false;

  if (i.stored) {
    const v = classifyIncident(i.stored, i.now);
    v.readings.forEach((r) => readings.add(r));
    verdict = verdictView(v);
    if (i.stored.verdict && i.stored.classifiedAt) {
      confirmation = {
        verdict: i.stored.verdict,
        by: i.stored.classifiedBy ?? '',
        atLabel: formatInZone(i.stored.classifiedAt, zone) ?? i.stored.classifiedAt,
        matchesCurrent: i.stored.verdict === v.verdict,
      };
    }
    canConfirm = i.canEdit && v.verdict !== 'insufficient' && (!confirmation || !confirmation.matchesCurrent);
    if (i.stored.verdict === 'major' && i.stored.classifiedAt) {
      const c = clockViews(i.stored, i.profile, i.holidays, i.now, i.canEdit);
      clocks = c.views;
      c.readings.forEach((r) => readings.add(r));
    }
  }

  return {
    ...base,
    hasStored: !!i.stored,
    form,
    fromJira: draft.fromJira ?? [],
    verdict,
    confirmation,
    canConfirm,
    clocks,
    readings: readingNotes(readings),
  };
}
