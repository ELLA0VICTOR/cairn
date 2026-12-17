// Shapes Cairn stores, shared by the backend and the UI.
// Pure: no Forge imports, no I/O, no clock reads (same rule as src/rules/).
import type { Classification, EntityType, ISO, Profile, Regime, VerdictKind } from '../rules';

/** Issue property key (SPEC 5, 6.2). */
export const PROPERTY_KEY = 'cairn';
export const PROPERTY_VERSION = 1;

/** KVS keys (SPEC 5). Keys may contain only letters, digits, spaces and `: . _ - #`. */
export const KVS = {
  profile: 'profile',
  holidays: 'holidays',
  spaceSettings: (projectId: string) => `settings:${projectId}`,
  audit: (id: string) => `audit:${id}`,
  group: (rootCause: string) => `groups:${rootCause}`,
  assessment: (month: string) => `assessments:${month}`,
  demoCreated: 'demo:created',
  account: (accountId: string) => `accounts:${accountId}`,
  privacyLastRun: 'privacy:lastRun',
  people: (issueId: string) => `people:${issueId}`,
} as const;

/** Issue property `cairn` (SPEC 6.2) plus what a person records after confirming. */
export interface StoredClassification extends Classification {
  version: 1;
  /** Fields pre-filled from Jira and not changed by a person since. Shown as "from Jira". */
  fromJira?: string[];
  /** Account ID of the person who pressed "Confirm classification". Kept in KVS people:{issueId}, never in the property. */
  classifiedBy?: string;
  classifiedAt?: ISO;
  verdict?: VerdictKind; // the verdict that person confirmed
  /** Cairn's verdict at the moment of confirming. Differs from `verdict` when the person overrode it. */
  cairnVerdict?: VerdictKind;
  /** Required written reason when the confirmed verdict differs from Cairn's. */
  overrideReason?: string;
  /** Times a person says they sent each report (SPEC 7.4: Cairn never submits anything). Clocks run from these. */
  initialSubmittedAt?: ISO;
  intermediateSubmittedAt?: ISO[];
  finalSubmittedAt?: ISO;
  /** When the person pressed "Mark as sent" (the entered time above may be earlier). Same order as above. */
  initialMarkedAt?: ISO;
  intermediateMarkedAt?: ISO[];
  finalMarkedAt?: ISO;
  /** The rules the confirmation was made under (missing = DORA). */
  regime?: Regime;
  updatedAt?: ISO;
  updatedBy?: string;
}

/** The issue property as stored, or undefined for anything else (e.g. the Phase 0 test property). */
export const asStored = (v: unknown): StoredClassification | undefined =>
  v && typeof v === 'object' && (v as { version?: unknown }).version === PROPERTY_VERSION ? (v as StoredClassification) : undefined;

/** KVS `profile` (SPEC 6.1). Missing regime = DORA. */
export interface StoredProfile extends Profile {
  savedAt?: ISO;
  savedBy?: string;
}

/** KVS `settings:{projectId}`: which work types in this space are incidents. null = Cairn's default rule. */
export interface SpaceSettings {
  incidentWorkTypeIds: string[] | null;
  savedAt?: ISO;
  savedBy?: string;
}

export interface AuditEntry {
  at: ISO;
  by: string; // accountId
  action: 'save_inputs' | 'confirm' | 'withdraw' | 'mark_submitted' | 'undo_submitted' | 'save_profile' | 'save_holidays' | 'save_space_settings'
    | 'link_problem' | 'unlink_problem' | 'load_demo' | 'remove_demo' | 'check_groups' | 'delete_record';
  issueKey?: string;
  detail: string;
  /** For 'confirm': Cairn's verdict, the verdict the person chose, and their reason if they differ. */
  cairnVerdict?: VerdictKind;
  chosenVerdict?: VerdictKind;
  reason?: string;
  /** For 'mark_submitted': the entered sent time (the entry's `at` is the click time). */
  sentAt?: ISO;
}

/** SPEC 6.1: defaults for a fresh install. */
export const DEFAULT_PROFILE: Profile = {
  memberState: 'DE',
  timeZone: 'Europe/Berlin',
  entityType: 'payment_institution',
  isNis2EssentialOrImportant: false,
  authorityDisappliedWeekendRule: false,
  isMicroenterprise: false,
  isArt16_1Entity: false,
};

export const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: 'credit_institution', label: 'Credit institution' },
  { value: 'ccp', label: 'Central counterparty (CCP)' },
  { value: 'trading_venue', label: 'Trading venue' },
  { value: 'payment_institution', label: 'Payment institution' },
  { value: 'investment_firm', label: 'Investment firm' },
  { value: 'insurer', label: 'Insurance or reinsurance undertaking' },
  { value: 'other', label: 'Other financial entity' },
];

/** EU Member States (ISO 3166-1 alpha-2, Greece as EL per EU usage), for Art 9(4). */
export const MEMBER_STATES: { code: string; name: string }[] = [
  ['AT', 'Austria'], ['BE', 'Belgium'], ['BG', 'Bulgaria'], ['HR', 'Croatia'], ['CY', 'Cyprus'],
  ['CZ', 'Czechia'], ['DK', 'Denmark'], ['EE', 'Estonia'], ['FI', 'Finland'], ['FR', 'France'],
  ['DE', 'Germany'], ['EL', 'Greece'], ['HU', 'Hungary'], ['IE', 'Ireland'], ['IT', 'Italy'],
  ['LV', 'Latvia'], ['LT', 'Lithuania'], ['LU', 'Luxembourg'], ['MT', 'Malta'], ['NL', 'Netherlands'],
  ['PL', 'Poland'], ['PT', 'Portugal'], ['RO', 'Romania'], ['SK', 'Slovakia'], ['SI', 'Slovenia'],
  ['ES', 'Spain'], ['SE', 'Sweden'],
].map(([code, name]) => ({ code, name }));
