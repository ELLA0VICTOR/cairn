// Pick the rulebook from the entity profile: DORA (default) or NIS2.
// Directive 2022/2555 recital 28: DORA applies instead of NIS2 to financial entities, so an entity uses one or the other.
import { computeClocks, type ClockInput, type Clocks } from './clocks';
import { classifyIncident } from './incident';
import { assessNis2Group, classifyNis2, computeNis2Clocks } from './nis2Engine';
import { assessRecurringGroup, type Member, type RecurringResult } from './recurring';
import type { Classification, ISO, Profile, Regime, Verdict } from './types';

export const regimeOf = (p: Profile): Regime => p.regime ?? 'dora';

export const classifyFor = (c: Classification, profile: Profile, now: ISO): Verdict =>
  regimeOf(profile) === 'nis2' ? classifyNis2(c, profile, now) : classifyIncident(c, now);

export const assessGroupFor = (rootCause: string, members: Member[], profile: Profile, now: ISO): RecurringResult =>
  regimeOf(profile) === 'nis2' ? assessNis2Group(rootCause, members, profile, now) : assessRecurringGroup(rootCause, members, profile, now);

export const clocksFor = (input: ClockInput, profile: Profile, holidays: string[], now: ISO): Clocks =>
  regimeOf(profile) === 'nis2' ? computeNis2Clocks(input, profile, now) : computeClocks(input, profile, holidays, now);
