// The words that differ between DORA and NIS2. One place, so the panel, the project page and Rovo agree.
// Verdict 'major' means "major incident" under DORA and "significant incident" under NIS2.
import type { Clock } from '../rules/clocks';
import type { Regime, VerdictKind } from '../rules/types';

export interface RegimeText {
  regime: Regime;
  /** "major" / "significant" */
  adj: string;
  /** "a major incident" / "a significant incident" */
  anIncident: string;
  /** Verdict names, as shown on lozenges and in "Confirm ... instead". */
  verdicts: Record<VerdictKind, string>;
  /** Short lozenge text. */
  short: Record<VerdictKind, string>;
  clockTitles: Record<Clock['kind'], string>;
  clocksHeading: string;
  /** The recurring-incident rule: "Art. 8(2)" / "Art. 4". */
  groupRule: string;
  groupRuleFull: string;
  /** "DORA major-incident criteria (...)" for intro text. */
  checksLine: string;
}

export const DORA_TEXT: RegimeText = {
  regime: 'dora',
  adj: 'major',
  anIncident: 'a major incident',
  verdicts: { major: 'Major incident', not_major: 'Not major on its own', insufficient: 'Not enough data' },
  short: { major: 'Major', not_major: 'Not major', insufficient: 'Not enough data' },
  clockTitles: { initial: 'Initial notification', intermediate: 'Intermediate report', final: 'Final report' },
  clocksHeading: 'Reporting deadlines (Delegated Regulation 2025/301, Art. 5)',
  groupRule: 'Art. 8(2)',
  groupRuleFull: 'Delegated Regulation 2024/1772, Art. 8(2)',
  checksLine: 'the DORA major-incident criteria (Delegated Regulation 2024/1772, Arts. 1 to 9)',
};

export const NIS2_TEXT: RegimeText = {
  regime: 'nis2',
  adj: 'significant',
  anIncident: 'a significant incident',
  verdicts: { major: 'Significant incident', not_major: 'Not significant on its own', insufficient: 'Not enough data' },
  short: { major: 'Significant', not_major: 'Not significant', insufficient: 'Not enough data' },
  clockTitles: { initial: 'Early warning', intermediate: 'Incident notification', final: 'Final report' },
  clocksHeading: 'Reporting deadlines (Directive 2022/2555, Art. 23(4))',
  groupRule: 'Art. 4',
  groupRuleFull: 'Implementing Regulation 2024/2690, Art. 4',
  checksLine: 'the NIS2 significant-incident criteria (Implementing Regulation 2024/2690, Arts. 3 to 14)',
};

export const textFor = (regime: Regime | undefined): RegimeText => (regime === 'nis2' ? NIS2_TEXT : DORA_TEXT);
