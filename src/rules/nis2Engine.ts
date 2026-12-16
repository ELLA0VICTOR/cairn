// NIS2 (Commission Implementing Regulation (EU) 2024/2690 and Directive (EU) 2022/2555 Art. 23(4)).
// One incident -> Art. 3 criteria (general, plus Arts. 5-14 for the provider types in the profile) -> verdict.
// Recurring incidents -> Art. 4. Reporting deadlines -> Art. 23(4).
// Pure: `now` is always passed in. Results use the same shapes as DORA (Verdict, RecurringResult, Clocks)
// with regime 'nis2', where verdict 'major' means "significant incident".
import { DateTime } from 'luxon';
import { statusFor, type Clock, type ClockInput, type Clocks } from './clocks';
import { fmt } from './facts';
import { parseISO } from './incident';
import * as L from './nis2';
import type { RecurringResult } from './recurring';
import type { Classification, ISO, Nis2Inputs, Nis2ProviderType, Profile, ThresholdResult, TriState, Verdict } from './types';

type Member = { key: string; classification: Classification };

// ---------------------------------------------------------------- small helpers

const and = (rs: TriState[]): TriState =>
  rs.includes('not_met') ? 'not_met' : rs.every((r) => r === 'met') ? 'met' : 'unknown';

const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

interface Ctx {
  n: Nis2Inputs;
  est: (field: keyof Nis2Inputs) => boolean;
}

const ctxOf = (c: Classification): Ctx => ({
  n: c.nis2 ?? {},
  est: (field) => !!c.estimated?.includes(`nis2.${field}`),
});

const field = (f: keyof Nis2Inputs) => `nis2.${f}`;

const crit = (
  point: string, title: string, result: TriState, details: string[], missing: string[], estimate = false,
): ThresholdResult => ({
  id: `nis2:${point}`,
  article: point,
  title,
  result,
  conditions: details.map((detail, i) => ({ id: point, result, detail, missing: i === 0 ? missing : [] })),
  missing,
  estimate,
});

/** A yes/no criterion. */
const yes = (x: Ctx, f: keyof Nis2Inputs, point: string, title: string, what: string): ThresholdResult => {
  const v = x.n[f] as boolean | undefined;
  return crit(point, title, v === undefined ? 'unknown' : v ? 'met' : 'not_met',
    [v === undefined ? `${what}: not answered yet.` : `${what}: ${v ? 'yes' : 'no'}.`], v === undefined ? [field(f)] : [], x.est(f));
};

/** "for more than N minutes" (strict). */
const minutesOver = (x: Ctx, f: keyof Nis2Inputs, limit: number, point: string, title: string, what: string): ThresholdResult => {
  const v = x.n[f] as number | undefined;
  if (v === undefined) return crit(point, title, 'unknown', [`${what}: not entered yet (threshold: more than ${fmt(limit)} minutes).`], [field(f)], x.est(f));
  return crit(point, title, v > limit ? 'met' : 'not_met', [`${what}: ${fmt(v)} minutes (threshold: more than ${fmt(limit)} minutes).`], [], x.est(f));
};

/** "completely unavailable" with no duration (Arts. 6(a), 8(a)): any complete outage. */
const anyOutage = (x: Ctx, point: string, title: string, what: string): ThresholdResult => {
  const v = x.n.completeOutageMinutes;
  if (v === undefined) return crit(point, title, 'unknown', [`${what}: not entered yet.`], [field('completeOutageMinutes')], x.est('completeOutageMinutes'));
  return crit(point, title, v > 0 ? 'met' : 'not_met',
    [v > 0 ? `${what}: completely unavailable for ${fmt(v)} minutes.` : `${what}: not completely unavailable.`], [], x.est('completeOutageMinutes'));
};

/**
 * "more than P % of the users in the Union, or more than N users, whichever number is smaller" (strict).
 * Above N is always met; otherwise the share needs the number of users in the Union.
 */
const usersOverResult = (
  users: number | undefined, total: number | undefined, p: number, abs: number, usersField: string,
): { result: TriState; detail: string; missing: string[] } => {
  const rule = `threshold: more than ${fmt(p)} % of users in the Union or more than ${fmt(abs)}, whichever is smaller`;
  if (users === undefined) return { result: 'unknown', detail: `Users impacted: not entered yet (${rule}).`, missing: [usersField] };
  if (users > abs) return { result: 'met', detail: `Users impacted: ${fmt(users)} (${rule}).`, missing: [] };
  if (total === undefined) {
    return { result: 'unknown', detail: `Users impacted: ${fmt(users)}; the share needs the number of users in the Union (${rule}).`, missing: [field('usersInUnion')] };
  }
  const limit = Math.min((total * p) / 100, abs);
  return {
    result: users > limit ? 'met' : 'not_met',
    detail: `Users impacted: ${fmt(users)} of ${fmt(total)} = ${fmt(pct(users, total))} %, limit ${fmt(limit)} (${rule}).`,
    missing: [],
  };
};

const usersOver = (x: Ctx, f: keyof Nis2Inputs, p: number, abs: number, point: string, title: string): ThresholdResult => {
  const r = usersOverResult(x.n[f] as number | undefined, x.n.usersInUnion, p, abs, field(f));
  return crit(point, title, r.result, [r.detail], r.missing, x.est(f) || x.est('usersInUnion'));
};

/** Limited availability for more than P % / N users AND for more than one hour (Arts. 7(b), 9(b), 10(b)). */
const limitedForUsersAndHour = (x: Ctx, p: number, abs: number, hours: number, point: string, title: string): ThresholdResult => {
  const u = usersOverResult(x.n.usersLimited, x.n.usersInUnion, p, abs, field('usersLimited'));
  const mins = x.n.limitedMinutes;
  const d: TriState = mins === undefined ? 'unknown' : mins > hours * 60 ? 'met' : 'not_met';
  const details = [u.detail, mins === undefined
    ? `Duration of the limited availability: not entered yet (threshold: more than ${hours} hour).`
    : `Duration of the limited availability: ${fmt(mins)} minutes (threshold: more than ${hours} hour).`];
  return crit(point, title, and([u.result, d]), details, [...u.missing, ...(mins === undefined ? [field('limitedMinutes')] : [])],
    x.est('usersLimited') || x.est('usersInUnion') || x.est('limitedMinutes'));
};

/** Data compromised as a result of a suspectedly malicious action. */
const dataMalicious = (x: Ctx, point: string, title: string): ThresholdResult => {
  const c = x.n.dataCompromised;
  const m = x.n.dataCompromisedMalicious;
  const rc: TriState = c === undefined ? 'unknown' : c ? 'met' : 'not_met';
  const rm: TriState = m === undefined ? 'unknown' : m ? 'met' : 'not_met';
  return crit(point, title, and([rc, rm]), [
    `Integrity, confidentiality or authenticity of data compromised: ${c === undefined ? 'not answered yet' : c ? 'yes' : 'no'}.`,
    ...(c === false ? [] : [`As a result of a suspectedly malicious action: ${m === undefined ? 'not answered yet' : m ? 'yes' : 'no'}.`]),
  ], [...(c === undefined ? [field('dataCompromised')] : []), ...(c !== false && m === undefined ? [field('dataCompromisedMalicious')] : [])],
  x.est('dataCompromised') || x.est('dataCompromisedMalicious'));
};

/** Data compromised with an impact on more than P % / N users. */
const dataUsers = (x: Ctx, p: number, abs: number, point: string, title: string): ThresholdResult => {
  const c = x.n.dataCompromised;
  if (c === false) return crit(point, title, 'not_met', ['Integrity, confidentiality or authenticity of data compromised: no.'], [], x.est('dataCompromised'));
  const u = usersOverResult(x.n.usersDataImpacted, x.n.usersInUnion, p, abs, field('usersDataImpacted'));
  const rc: TriState = c === undefined ? 'unknown' : 'met';
  return crit(point, title, and([rc, u.result]), [
    `Integrity, confidentiality or authenticity of data compromised: ${c === undefined ? 'not answered yet' : 'yes'}.`, u.detail,
  ], [...(c === undefined ? [field('dataCompromised')] : []), ...u.missing],
  x.est('dataCompromised') || x.est('usersDataImpacted') || x.est('usersInUnion'));
};

/** Art. 5(c): data compromised, except fewer than 1 000 domain names, no more than 1 %, incorrect because of misconfiguration. */
const dnsData = (x: Ctx): ThresholdResult => {
  const point = 'Art. 5(c)';
  const title = 'DNS data compromised';
  const { dataCompromised: c, dnsMisconfigOnly: only, dnsMisconfigDomains: d, domainsManaged: total } = x.n;
  const est = x.est('dataCompromised') || x.est('dnsMisconfigDomains') || x.est('domainsManaged');
  if (c === undefined) return crit(point, title, 'unknown', ['Integrity, confidentiality or authenticity of authoritative DNS data compromised: not answered yet.'], [field('dataCompromised')], est);
  if (!c) return crit(point, title, 'not_met', ['Integrity, confidentiality or authenticity of authoritative DNS data compromised: no.'], [], est);
  if (only === undefined) return crit(point, title, 'unknown', ['Data compromised: yes. Whether it is only incorrect data because of misconfiguration: not answered yet.'], [field('dnsMisconfigOnly')], est);
  if (!only) return crit(point, title, 'met', ['Data compromised: yes, not only incorrect data because of misconfiguration.'], [], est);
  const rule = `the exception covers fewer than ${fmt(L.DNS_MISCONFIG_DOMAINS.value)} domain names, amounting to no more than ${L.DNS_MISCONFIG_PCT.value} % of those managed`;
  if (d === undefined) return crit(point, title, 'unknown', [`Only misconfiguration; number of domain names affected: not entered yet (${rule}).`], [field('dnsMisconfigDomains')], est);
  if (d >= L.DNS_MISCONFIG_DOMAINS.value) return crit(point, title, 'met', [`Only misconfiguration, but ${fmt(d)} domain names are affected (${rule}).`], [], est);
  if (total === undefined) return crit(point, title, 'unknown', [`Only misconfiguration, ${fmt(d)} domain names; the share needs the number of domain names managed (${rule}).`], [field('domainsManaged')], est);
  const within = d <= (total * L.DNS_MISCONFIG_PCT.value) / 100;
  return crit(point, title, within ? 'not_met' : 'met',
    [`Only misconfiguration: ${fmt(d)} of ${fmt(total)} domain names = ${fmt(pct(d, total))} % (${rule}). ${within ? 'The exception applies.' : 'The exception does not apply.'}`], [], est);
};

// ---------------------------------------------------------------- Art. 3(1)(a): direct financial loss

/** The 3(1)(a) limit: EUR 500 000 or 5 % of turnover, whichever is lower; undefined if turnover is unknown. */
export const lossLimit = (turnover: number | undefined): number | undefined =>
  turnover === undefined ? undefined : Math.min(L.LOSS_EUR.value, (turnover * L.LOSS_TURNOVER_PCT.value) / 100);

export function lossCriterion(loss: number | undefined, turnover: number | undefined, estimate: boolean, lossField = field('directLossEUR')): ThresholdResult {
  const point = 'Art. 3(1)(a)';
  const title = 'Direct financial loss';
  const rule = `threshold: exceeds EUR ${fmt(L.LOSS_EUR.value)} or ${L.LOSS_TURNOVER_PCT.value} % of last year's total annual turnover, whichever is lower`;
  if (loss === undefined) return crit(point, title, 'unknown', [`Direct financial loss: not entered yet (${rule}).`], [lossField], estimate);
  if (loss > L.LOSS_EUR.value) return crit(point, title, 'met', [`Direct financial loss: EUR ${fmt(loss)} (${rule}).`], [], estimate);
  const limit = lossLimit(turnover);
  if (limit === undefined) {
    return crit(point, title, 'unknown',
      [`Direct financial loss: EUR ${fmt(loss)}. Not above EUR ${fmt(L.LOSS_EUR.value)}; the 5 % test needs your annual turnover in the entity profile (${rule}).`],
      ['profile.nis2AnnualTurnoverEUR'], estimate);
  }
  return crit(point, title, loss > limit ? 'met' : 'not_met',
    [`Direct financial loss: EUR ${fmt(loss)}; the limit for your entity is EUR ${fmt(limit)} (${rule}).`], [], estimate);
}

// ---------------------------------------------------------------- Arts. 5 to 14

function providerCriteria(type: Nis2ProviderType, x: Ctx): ThresholdResult[] {
  switch (type) {
    case 'dns': return [
      minutesOver(x, 'completeOutageMinutes', L.DNS_OUTAGE_MINUTES.value, 'Art. 5(a)', 'DNS resolution completely unavailable', 'Complete unavailability'),
      minutesOver(x, 'slowResponseMinutes', L.DNS_SLOW_PERIOD_HOURS.value * 60, 'Art. 5(b)', `Average DNS response time over ${L.DNS_SLOW_SECONDS.value} seconds`, `Period with average response time over ${L.DNS_SLOW_SECONDS.value} s`),
      dnsData(x),
    ];
    case 'tld': return [
      anyOutage(x, 'Art. 6(a)', 'Authoritative resolution completely unavailable', 'Authoritative domain name resolution'),
      minutesOver(x, 'slowResponseMinutes', L.TLD_SLOW_PERIOD_HOURS.value * 60, 'Art. 6(b)', `Average DNS response time over ${L.TLD_SLOW_SECONDS.value} seconds`, `Period with average response time over ${L.TLD_SLOW_SECONDS.value} s`),
      yes(x, 'dataCompromised', 'Art. 6(c)', 'TLD data compromised', 'Integrity, confidentiality or authenticity of data for the technical operation of the TLD compromised'),
    ];
    case 'cloud': return [
      minutesOver(x, 'completeOutageMinutes', L.CLOUD_OUTAGE_MINUTES.value, 'Art. 7(a)', 'Cloud service completely unavailable', 'Complete unavailability'),
      limitedForUsersAndHour(x, L.CLOUD_LIMITED_PCT.value, L.CLOUD_LIMITED_USERS.value, L.CLOUD_LIMITED_HOURS.value, 'Art. 7(b)', 'Cloud service availability limited'),
      dataMalicious(x, 'Art. 7(c)', 'Data compromised by a suspectedly malicious action'),
      dataUsers(x, L.CLOUD_DATA_PCT.value, L.CLOUD_DATA_USERS.value, 'Art. 7(d)', 'Data compromised for many users'),
    ];
    case 'data_centre': return [
      anyOutage(x, 'Art. 8(a)', 'Data centre service completely unavailable', 'Data centre service'),
      minutesOver(x, 'limitedMinutes', L.DC_LIMITED_HOURS.value * 60, 'Art. 8(b)', 'Data centre service availability limited', 'Limited availability'),
      dataMalicious(x, 'Art. 8(c)', 'Data compromised by a suspectedly malicious action'),
      yes(x, 'physicalAccessCompromised', 'Art. 8(d)', 'Physical access compromised', 'Physical access to a data centre you operate compromised'),
    ];
    case 'cdn': return [
      minutesOver(x, 'completeOutageMinutes', L.CDN_OUTAGE_MINUTES.value, 'Art. 9(a)', 'CDN completely unavailable', 'Complete unavailability'),
      limitedForUsersAndHour(x, L.CDN_LIMITED_PCT.value, L.CDN_LIMITED_USERS.value, L.CDN_LIMITED_HOURS.value, 'Art. 9(b)', 'CDN availability limited'),
      dataMalicious(x, 'Art. 9(c)', 'Data compromised by a suspectedly malicious action'),
      dataUsers(x, L.CDN_DATA_PCT.value, L.CDN_DATA_USERS.value, 'Art. 9(d)', 'Data compromised for many users'),
    ];
    case 'managed_service': return [
      minutesOver(x, 'completeOutageMinutes', L.MSP_OUTAGE_MINUTES.value, 'Art. 10(a)', 'Managed (security) service completely unavailable', 'Complete unavailability'),
      limitedForUsersAndHour(x, L.MSP_LIMITED_PCT.value, L.MSP_LIMITED_USERS.value, L.MSP_LIMITED_HOURS.value, 'Art. 10(b)', 'Managed (security) service availability limited'),
      dataMalicious(x, 'Art. 10(c)', 'Data compromised by a suspectedly malicious action'),
      dataUsers(x, L.MSP_DATA_PCT.value, L.MSP_DATA_USERS.value, 'Art. 10(d)', 'Data compromised for many users'),
    ];
    case 'marketplace': return [
      usersOver(x, 'usersCompletelyUnavailable', L.MARKET_OUT_PCT.value, L.MARKET_OUT_USERS.value, 'Art. 11(a)', 'Marketplace completely unavailable for many users'),
      usersOver(x, 'usersLimited', L.MARKET_LIMITED_PCT.value, L.MARKET_LIMITED_USERS.value, 'Art. 11(b)', 'Many users impacted by limited availability'),
      dataMalicious(x, 'Art. 11(c)', 'Data compromised by a suspectedly malicious action'),
      dataUsers(x, L.MARKET_DATA_PCT.value, L.MARKET_DATA_USERS.value, 'Art. 11(d)', 'Data compromised for many users'),
    ];
    case 'search_engine': return [
      usersOver(x, 'usersCompletelyUnavailable', L.SEARCH_OUT_PCT.value, L.SEARCH_OUT_USERS.value, 'Art. 12(a)', 'Search engine completely unavailable for many users'),
      usersOver(x, 'usersLimited', L.SEARCH_LIMITED_PCT.value, L.SEARCH_LIMITED_USERS.value, 'Art. 12(b)', 'Many users impacted by limited availability'),
      dataMalicious(x, 'Art. 12(c)', 'Data compromised by a suspectedly malicious action'),
      dataUsers(x, L.SEARCH_DATA_PCT.value, L.SEARCH_DATA_USERS.value, 'Art. 12(d)', 'Data compromised for many users'),
    ];
    case 'social_network': return [
      usersOver(x, 'usersCompletelyUnavailable', L.SOCIAL_OUT_PCT.value, L.SOCIAL_OUT_USERS.value, 'Art. 13(a)', 'Platform completely unavailable for many users'),
      usersOver(x, 'usersLimited', L.SOCIAL_LIMITED_PCT.value, L.SOCIAL_LIMITED_USERS.value, 'Art. 13(b)', 'Many users impacted by limited availability'),
      dataMalicious(x, 'Art. 13(c)', 'Data compromised by a suspectedly malicious action'),
      dataUsers(x, L.SOCIAL_DATA_PCT.value, L.SOCIAL_DATA_USERS.value, 'Art. 13(d)', 'Data compromised for many users'),
    ];
    case 'trust': return [
      minutesOver(x, 'completeOutageMinutes', L.TRUST_OUTAGE_MINUTES.value, 'Art. 14(a)', 'Trust service completely unavailable', 'Complete unavailability'),
      // READING: R-20 (the person enters the total unavailable time within one calendar week).
      minutesOver(x, 'weeklyUnavailableMinutes', L.TRUST_WEEKLY_HOURS.value * 60, 'Art. 14(b)', 'Unavailable for more than one hour in a calendar week', 'Unavailable time in the calendar week'),
      usersOver(x, 'usersLimited', L.TRUST_LIMITED_PCT.value, L.TRUST_LIMITED_USERS.value, 'Art. 14(c)', 'Users or relying parties impacted by limited availability'),
      yes(x, 'physicalAccessCompromised', 'Art. 14(d)', 'Physical access compromised', 'Physical access to a restricted area with network and information systems (or its protection) compromised'),
      dataUsers(x, L.TRUST_DATA_PCT.value, L.TRUST_DATA_USERS.value, 'Art. 14(e)', 'Data compromised for users or relying parties'),
    ];
    default: return [];
  }
}

// ---------------------------------------------------------------- one incident

export const NIS2_READINGS_INCIDENT = ['R-11', 'R-14', 'R-18', 'R-19', 'R-20'];

/**
 * Art. 3: significant if one or more criteria are met, unless it is a scheduled interruption (Art. 3(2)).
 * READING: R-19 (a provider of several types: Cairn checks the criteria of every type in the profile).
 * READING: R-18 (Art. 3(2) applies when a person answers that this was a scheduled interruption or planned maintenance).
 */
export function classifyNis2(c: Classification, profile: Profile, _now: ISO): Verdict {
  const x = ctxOf(c);
  const types = [...new Set(profile.nis2ProviderTypes ?? [])];
  const criteria: ThresholdResult[] = [
    lossCriterion(x.n.directLossEUR, profile.nis2AnnualTurnoverEUR, x.est('directLossEUR')),
    yes(x, 'tradeSecrets', 'Art. 3(1)(b)', 'Exfiltration of trade secrets', 'Caused or capable of causing the exfiltration of trade secrets'),
    yes(x, 'death', 'Art. 3(1)(c)', 'Death of a natural person', 'Caused or capable of causing the death of a natural person'),
    yes(x, 'healthDamage', 'Art. 3(1)(d)', 'Considerable damage to health', 'Caused or capable of causing considerable damage to a natural person’s health'),
    yes(x, 'maliciousAccess', 'Art. 3(1)(e)', 'Malicious unauthorised access', 'Successful, suspectedly malicious and unauthorised access, capable of causing severe operational disruption'),
  ];
  for (const t of types) criteria.push(...providerCriteria(t, x));
  if (types.length === 0) {
    criteria.push(crit('Art. 3(1)(g)', 'Criteria for your provider type (Arts. 5 to 14)', 'unknown',
      ['Your provider type is not set in the entity profile, so Cairn cannot check Arts. 5 to 14.'], ['profile.nis2ProviderTypes']));
  }

  const met = criteria.filter((k) => k.result === 'met');
  const unknown = criteria.filter((k) => k.result === 'unknown');
  const estimate = criteria.some((k) => k.estimate);
  const base = { regime: 'nis2' as const, criticalServices: 'unknown' as TriState, thresholds: criteria, otherMet: [], otherUnknown: [], estimate,
    readings: [...NIS2_READINGS_INCIDENT] };
  const missing = [...new Set(unknown.flatMap((k) => k.missing))];
  const list = (ks: ThresholdResult[]) => ks.map((k) => k.article).join(', ');

  const scheduled = x.n.scheduled;
  if (scheduled === true) {
    return { ...base, verdict: 'not_major', missing: [],
      reason: 'A person marked this as a scheduled interruption or planned maintenance, which is not a significant incident (Art. 3(2)).' };
  }
  if (met.length) {
    if (scheduled === undefined) {
      return { ...base, verdict: 'insufficient', missing: [field('scheduled')],
        reason: `${list(met)} met, but Cairn needs to know whether this was a scheduled interruption or planned maintenance (Art. 3(2)).` };
    }
    return { ...base, verdict: 'major', missing: [], reason: `Significant incident: ${list(met)} met (Art. 3(1)).` };
  }
  if (unknown.length === 0) {
    return { ...base, verdict: 'not_major', missing: [], reason: 'None of the criteria in Art. 3(1) and for your provider type are met.' };
  }
  return { ...base, verdict: 'insufficient', missing,
    reason: `No criterion is met yet, and ${unknown.length} cannot be checked without more data (${list(unknown)}).` };
}

// ---------------------------------------------------------------- Art. 4: recurring incidents

/**
 * Incidents that individually are not significant, at least twice within 6 months, same apparent root cause,
 * collectively meeting Art. 3(1)(a) (summed direct loss).
 * READING: R-03 (same apparent root cause = linked to the same Problem), R-02 (6-month window), R-05 (occurrence date),
 * R-06 (incomplete members stay in, flagged), R-04 (losses are added up).
 */
export function assessNis2Group(rootCause: string, members: Member[], profile: Profile, now: ISO): RecurringResult {
  const base: RecurringResult = {
    regime: 'nis2', rootCause, status: 'not_recurring', reason: '', window: { members: [] }, excluded: [], dropped: [],
    incompleteMembers: [], memberVerdicts: {}, readings: ['R-02', 'R-03', 'R-05'],
  };
  const candidates: { key: string; at: DateTime; c: Classification }[] = [];
  for (const m of members) {
    if (m.classification.rootCause !== rootCause) {
      base.excluded.push({ key: m.key, reason: 'Linked to a different root cause (Art. 4(b)).' });
      continue;
    }
    const v = classifyNis2(m.classification, profile, now);
    base.memberVerdicts[m.key] = v;
    if (v.verdict === 'major') {
      base.excluded.push({ key: m.key, reason: 'Significant on its own under Art. 3; reported by itself, not as a recurring incident.' });
      continue;
    }
    if (v.verdict === 'insufficient') base.incompleteMembers.push(m.key);
    const at = parseISO(m.classification.occurredAt) ?? parseISO(m.classification.detectedAt);
    if (!at) {
      base.excluded.push({ key: m.key, reason: 'No occurrence or detection date, so it cannot be placed in the 6-month window.' });
      continue;
    }
    candidates.push({ key: m.key, at: at.setZone(profile.timeZone), c: m.classification });
  }
  if (base.incompleteMembers.length) base.readings.push('R-06');

  candidates.sort((a, b) => a.at.toMillis() - b.at.toMillis());
  const latest = candidates[candidates.length - 1];
  const inWindow = latest
    ? candidates.filter((x) => x.at.plus({ months: L.RECURRING_WINDOW_MONTHS.value }).toMillis() >= latest.at.toMillis())
    : [];
  base.dropped = candidates.filter((x) => !inWindow.includes(x)).map((x) => ({ key: x.key, occurredAt: x.at.toISO()! }));
  base.window = { from: inWindow[0]?.at.toISO() ?? undefined, to: latest?.at.toISO() ?? undefined, members: inWindow.map((x) => x.key) };

  if (inWindow.length < L.RECURRING_MIN_COUNT.value) {
    return { ...base, status: 'not_recurring',
      reason: `Fewer than ${L.RECURRING_MIN_COUNT.value} qualifying incidents within ${L.RECURRING_WINDOW_MONTHS.value} months (Art. 4(a)).` };
  }

  // Art. 4(c): collectively meet Art. 3(1)(a): the losses are added up (READING R-04).
  const losses = inWindow.map((x) => ({ key: x.key, loss: x.c.nis2?.directLossEUR, est: !!x.c.estimated?.includes('nis2.directLossEUR') }));
  const known = losses.filter((l) => l.loss !== undefined);
  const sum = known.reduce((a, l) => a + (l.loss as number), 0);
  const unknownKeys = losses.filter((l) => l.loss === undefined).map((l) => l.key);
  let c = lossCriterion(known.length ? sum : undefined, profile.nis2AnnualTurnoverEUR, losses.some((l) => l.est));
  if (unknownKeys.length && c.result !== 'met') {
    c = { ...c, result: 'unknown', missing: [...c.missing.filter((m) => m !== field('directLossEUR')), ...unknownKeys.map((k) => `${k}: ${field('directLossEUR')}`)] };
  }
  const details = [`Added up across ${inWindow.length} incidents${unknownKeys.length ? ` (${unknownKeys.length} without a loss figure yet)` : ''}.`, ...c.conditions.map((k) => k.detail)];
  c = { ...c, conditions: details.map((detail, i) => ({ id: c.article, result: c.result, detail, missing: i === 0 ? c.missing : [] })) };
  const collective: Verdict = {
    regime: 'nis2', verdict: c.result === 'met' ? 'major' : c.result === 'not_met' ? 'not_major' : 'insufficient',
    criticalServices: 'unknown', thresholds: [c], otherMet: [], otherUnknown: [], reason: c.conditions[c.conditions.length - 1].detail,
    missing: c.missing, estimate: c.estimate, readings: ['R-04'],
  };
  const readings = [...new Set([...base.readings, 'R-04'])];
  const n = inWindow.length;
  if (collective.verdict === 'major') {
    return { ...base, collective, readings, status: 'meets_8_2',
      reason: `${n} incidents with the same root cause within 6 months together exceed the direct financial loss limit of Art. 3(1)(a), so they count as one significant incident (Art. 4).` };
  }
  if (collective.verdict === 'not_major') {
    return { ...base, collective, readings, status: 'not_major',
      reason: `${n} incidents with the same root cause within 6 months, but together they do not exceed the direct financial loss limit of Art. 3(1)(a).` };
  }
  return { ...base, collective, readings, status: 'insufficient',
    reason: `Not enough data to decide whether these ${n} incidents together meet Art. 3(1)(a). ${collective.reason}` };
}

// ---------------------------------------------------------------- Directive Art. 23(4): deadlines

export const NIS2_CLOCK_TITLES: Record<Clock['kind'], string> = {
  initial: 'Early warning', intermediate: 'Incident notification', final: 'Final report',
};

export const INTERMEDIATE_ON_REQUEST_TEXT =
  'An intermediate report on status updates is due only when the CSIRT or the competent authority asks for one (Art. 23(4)(c)).';
export const PROGRESS_REPORT_TEXT =
  'If the incident is still ongoing when the final report is due, send a progress report then, and the final report within one month of handling the incident (Art. 23(4)(e)).';

/**
 * READING: R-17 (awareness of a significant incident, recital 31: Cairn takes the moment a person confirms the
 * incident as significant; the early warning and incident notification run from then).
 * READING: R-19 (a trust service provider: the 24-hour notification applies whenever trust services are among
 * the provider types in the profile).
 * READING: R-08 ("one month"), R-16 (later deadlines run from what was actually sent), R-13 (warning lead).
 * No weekend or holiday move: that rule exists only in DORA (2025/301 Art. 5(4)).
 */
export function computeNis2Clocks(input: ClockInput, profile: Profile, nowISO: ISO): Clocks {
  const zone = profile.timeZone;
  const now = parseISO(nowISO)!.setZone(zone);
  const aware = parseISO(input.classifiedAt)?.setZone(zone);
  const readings = new Set<string>(['R-13', 'R-16', 'R-17']);
  const trust = (profile.nis2ProviderTypes ?? []).includes('trust');
  const notifyHours = trust ? L.TRUST_NOTIFICATION_HOURS.value : L.NOTIFICATION_HOURS.value;
  if (trust) readings.add('R-19');

  const clock = (kind: Clock['kind'], basis: string, due: DateTime, submittedAt: ISO | undefined, notes: string[]): Clock => ({
    kind, status: statusFor(due, submittedAt, now), basis, rawDue: due.toISO()!, due: due.toISO()!, shifted: false, submittedAt, notes,
  });
  const notStarted = (kind: Clock['kind'], note: string): Clock => ({ kind, status: 'not_started', shifted: false, notes: [note] });

  const intermediates = (input.intermediateSubmittedAt ?? [])
    .map((s) => parseISO(s)?.setZone(zone)).filter((d): d is NonNullable<typeof d> => !!d)
    .sort((a, b) => a.toMillis() - b.toMillis());

  if (!aware) {
    return {
      initial: notStarted('initial', 'Starts when a person confirms the incident as significant.'),
      intermediate: notStarted('intermediate', 'Starts when a person confirms the incident as significant.'),
      final: notStarted('final', 'Starts when the incident notification is marked as sent.'),
      readings: [...readings],
    };
  }
  const initial = clock('initial', 'Art. 23(4)(a)', aware.plus({ hours: L.EARLY_WARNING_HOURS.value }), input.initialSubmittedAt,
    ['Within 24 hours of becoming aware of the significant incident. Where applicable, say whether it is suspected to be caused by unlawful or malicious acts or could have a cross-border impact.']);
  const intermediate = clock('intermediate', trust ? 'Art. 23(4), second subparagraph' : 'Art. 23(4)(b)', aware.plus({ hours: notifyHours }),
    intermediates[0]?.toISO() ?? undefined,
    [trust
      ? 'Trust service provider: the incident notification is due within 24 hours of becoming aware.'
      : 'Within 72 hours of becoming aware of the significant incident, with an initial assessment of its severity and impact.',
    INTERMEDIATE_ON_REQUEST_TEXT]);
  let final: Clock;
  if (intermediates[0]) {
    readings.add('R-08');
    final = clock('final', 'Art. 23(4)(d)', intermediates[0].plus({ months: L.FINAL_MONTHS.value }), input.finalSubmittedAt,
      ['One month after the incident notification was sent.', PROGRESS_REPORT_TEXT]);
  } else {
    final = notStarted('final', 'Starts when the incident notification is marked as sent.');
  }
  return { initial, intermediate, final, readings: [...readings] };
}
