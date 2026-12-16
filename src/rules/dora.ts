// Every DORA number Cairn uses, with the exact words it comes from.
//
// Each `quote` is copied character for character from docs/LEGAL-TEXT.md,
// which `npm run check:legal` verifies against the Official Journal.
// The test "dora.ts citations" fails if any quote stops matching LEGAL-TEXT.md.
//
// Sources:
//   RTS = Commission Delegated Regulation (EU) 2024/1772 (classification)
//   ITS = Commission Delegated Regulation (EU) 2025/301 (reporting time limits)
//
// Comparison rule (CLAUDE.md): "higher than", "longer than" and "exceeded"
// are strict (>). "two or more" and "at least twice" are >=.

export interface Citation<T> {
  value: T;
  regulation: '2024/1772' | '2025/301' | '2024/2690' | '2022/2555';
  article: string;
  quote: string;
}

const rts = <T>(value: T, article: string, quote: string): Citation<T> => ({
  value, regulation: '2024/1772', article, quote,
});
const its = <T>(value: T, article: string, quote: string): Citation<T> => ({
  value, regulation: '2025/301', article, quote,
});

// ---- Art 9(1): clients, financial counterparts and transactions ----

/** 9(1)(a): affected clients > 10 % of clients using the service (strict). */
export const CLIENTS_PCT = rts(10, 'Art. 9(1)(a)',
  'the number of affected clients is higher than 10 % of all clients using the affected service;');

/** 9(1)(b): affected clients > 100 000 (strict). */
export const CLIENTS_ABS = rts(100_000, 'Art. 9(1)(b)',
  'the number of affected clients using the affected service is higher than 100 000;');

/** 9(1)(c): affected counterparts > 30 % (strict). */
export const COUNTERPARTIES_PCT = rts(30, 'Art. 9(1)(c)',
  'the number of affected financial counterparts is higher than 30 % of all financial counterparts carrying out activities related to the provision of the affected service;');

/** 9(1)(d): affected transactions > 10 % of daily average number (strict). */
export const TRANSACTIONS_PCT = rts(10, 'Art. 9(1)(d)',
  'the number of affected transactions is higher than 10 % of the daily average number of transactions carried out by the financial entity related to the affected service;');

/** 9(1)(e): amount of affected transactions > 10 % of daily average value (strict). */
export const TRANSACTION_VALUE_PCT = rts(10, 'Art. 9(1)(e)',
  'the amount of affected transactions is higher than 10 % of the daily average value of transactions carried out by the financial entity related to the affected service;');

/** 9(1)(f): relevant clients or counterparts affected. */
export const RELEVANT_CLIENTS = rts(true, 'Art. 9(1)(f)',
  'clients or financial counterparts which have been identified as relevant in accordance with Article 1(3) have been affected.');

// ---- Art 9(2): reputational impact ----

/** 9(2): any of Art 2(1)(a) to (d). */
export const REPUTATIONAL = rts(['media', 'complaints', 'regulatory', 'clientLoss'] as const, 'Art. 9(2)',
  "The materiality threshold for the criterion 'reputational impact' is met where any of the conditions set out in Article 2, points (a) to (d), are fulfilled.");

// ---- Art 9(3): duration and service downtime ----

/** 9(3)(a): duration > 24 hours (strict). */
export const DURATION_HOURS = rts(24, 'Art. 9(3)(a)',
  'the duration of the incident is longer than 24 hours;');

/** 9(3)(b): downtime > 2 hours for ICT services supporting critical or important functions (strict). */
export const DOWNTIME_HOURS = rts(2, 'Art. 9(3)(b)',
  'the service downtime is longer than 2 hours for ICT services that support critical or important functions.');

/** Art 3(1): duration runs from occurrence (else detection) to resolution. */
export const DURATION_MEASURE = rts('occurredAt|detectedAt -> resolvedAt', 'Art. 3(1)',
  'Where financial entities are unable to determine the moment when the incident occurred, they shall measure the duration of the incident from the moment it was detected.');

// ---- Art 9(4): geographical spread ----

/** 9(4): impact in two or more Member States (>=). */
export const MEMBER_STATES_MIN = rts(2, 'Art. 9(4)',
  'The materiality threshold for the criterion \'geographical spread\' is met where the incident has an impact in two or more Member States in accordance with Article 4.');

// ---- Art 9(5): data losses ----

/** 9(5)(a): adverse impact on availability, authenticity, integrity or confidentiality. */
export const DATA_LOSS_CIA = rts(true, 'Art. 9(5)(a)',
  'any impact as referred to in Article 5 on the availability, authenticity, integrity or confidentiality of data has or will have an adverse impact on the implementation of the business objectives of the financial entity or on its ability to meet regulatory requirements;');

/** 9(5)(b): successful, malicious and unauthorised access. */
export const DATA_LOSS_MALICIOUS = rts(true, 'Art. 9(5)(b)',
  'any successful, malicious and unauthorised access not covered by point (a) occurs to network and information systems, where such access may result in data losses.');

// ---- Art 9(6): economic impact ----

/** 9(6): costs and losses > 100 000 euro (strict: "exceeded"). */
export const ECONOMIC_EUR = rts(100_000, 'Art. 9(6)',
  "The materiality threshold for the criterion 'economic impact' is met where the costs and losses incurred by the financial entity due to the incident have exceeded or are likely to exceed 100 000 euro.");

/** Art 7(4): the Art 7(1) lines are summed. */
export const ECONOMIC_SUM = rts('sum of a..h', 'Art. 7(4)',
  'When assessing the economic impact of the incident, financial entities shall sum up the costs and losses referred to in paragraph 1.');

// ---- Art 8: major and recurring incidents ----

/** 8(1): critical services (Art 6) are required. */
export const MAJOR_REQUIRES_CRITICAL = rts(true, 'Art. 8(1)',
  'An incident shall be considered a major incident for the purposes of Article 19(1) of Regulation (EU) 2022/2554 where it has affected critical services as referred to in Article 6 and where either of the following conditions is fulfilled:');

/** 8(1)(a): 9(5)(b) alone is enough. */
export const MAJOR_BY_MALICIOUS_ACCESS = rts('9(5)(b)', 'Art. 8(1)(a)',
  'the materiality threshold referred to in Article 9(5), point (b), is met;');

/** 8(1)(b): two or more of the other thresholds (>=). */
export const MAJOR_OTHER_THRESHOLDS_MIN = rts(2, 'Art. 8(1)(b)',
  'two or more of the other materiality thresholds referred to in Articles 9(1) to (6) are met.');

/** 8(2): only incidents that are individually not major can recur into one. */
export const RECURRING_NOT_MAJOR_ALONE = rts(true, 'Art. 8(2)',
  'Recurring incidents that individually are not considered a major incident in accordance with paragraph 1 shall be considered as one major incident where they meet all of the following conditions:');

/** 8(2)(a): at least twice (>=) ... */
export const RECURRING_MIN_COUNT = rts(2, 'Art. 8(2)(a)',
  'they have occurred at least twice within 6 months;');

/** 8(2)(a): ... within 6 months. */
export const RECURRING_WINDOW_MONTHS = rts(6, 'Art. 8(2)(a)',
  'they have occurred at least twice within 6 months;');

/** 8(2)(b): same apparent root cause. */
export const RECURRING_SAME_ROOT_CAUSE = rts(true, 'Art. 8(2)(b)',
  'they have the same apparent root cause as referred to in Article 20, first subparagraph, point (b) of Regulation (EU) 2022/2554;');

/** 8(2)(c): collectively meet 8(1). */
export const RECURRING_COLLECTIVELY_MAJOR = rts(true, 'Art. 8(2)(c)',
  'they collectively fulfil the criteria for being considered a major incident set out in paragraph 1.');

/** 8(2): monthly assessment duty. */
export const RECURRING_MONTHLY = rts('monthly', 'Art. 8(2)',
  'Financial entities shall assess the existence of recurring incidents on a monthly basis.');

/** 8(2): exclusion for microenterprises and Art 16(1) entities. */
export const RECURRING_EXCLUSION = rts(['microenterprise', 'art16_1'] as const, 'Art. 8(2)',
  'This paragraph does not apply to microenterprises and to financial entities listed in Article 16(1) of Regulation (EU) 2022/2554.');

// ---- 2025/301 Art 5: reporting time limits ----

/** 5(1)(a): initial notification within 4 hours of classification ... */
export const INITIAL_HOURS_AFTER_CLASSIFICATION = its(4, 'Art. 5(1)(a)',
  'within four hours from the classification of the ICT-related incident as a major ICT-related incident');

/** 5(1)(a): ... and no later than 24 hours from awareness. */
export const INITIAL_HOURS_AFTER_AWARENESS = its(24, 'Art. 5(1)(a)',
  'no later than 24 hours from the moment the financial entity has become aware of the ICT-related incident;');

/** 5(2): classified later than 24 h after awareness -> 4 hours from classification. */
export const LATE_CLASSIFICATION_AFTER_HOURS = its(24, 'Art. 5(2)',
  'Where the financial entity has not classified an ICT-related incident as major within 24 hours from the moment the financial entity has become aware of the ITC-related incident');
export const LATE_INITIAL_HOURS = its(4, 'Art. 5(2)',
  'the financial entity shall submit the initial notification within four hours from the classification of the ICT-related incident as a major incident.');

/** 5(1)(b): intermediate report within 72 hours of the initial notification. */
export const INTERMEDIATE_HOURS = its(72, 'Art. 5(1)(b)',
  'for the intermediate report: at the latest within 72 hours from the submission of the initial notification');

/** 5(1)(b): updated intermediate report note (no fixed hour count). */
export const UPDATED_INTERMEDIATE_NOTE = its('without undue delay', 'Art. 5(1)(b)',
  'Financial entities shall submit an updated intermediate report without undue delay, and in any case when the regular activities have been recovered;');

/** 5(1)(c): final report one month after the (latest updated) intermediate report. */
export const FINAL_MONTHS = its(1, 'Art. 5(1)(c)',
  'for the final report: no later than one month after either the submission of the intermediate report, or, where applicable, after the latest updated intermediate report.');

/** 5(3): inform the authority before a missed deadline. */
export const LATE_SUBMISSION_NOTICE = its('inform authority', 'Art. 5(3)',
  'shall inform the competent authority thereof without undue delay, but no later than the respective time limits for the submission of the notification or report, and shall explain the reasons for the delay.');

/** 5(4): weekend or bank holiday -> noon of the next working day. */
export const WEEKEND_SHIFT_HOUR = its(12, 'Art. 5(4)',
  'Where the time limit for the submission of an initial notification, intermediate report, or a final report falls on a weekend day or a bank holiday in the Member State of the reporting financial entity, the financial entity may submit the initial notification, intermediate or final reports by noon of the next working day.');

/** 5(5): no weekend shift for initial and intermediate for these entity types. */
export const NO_SHIFT_ENTITY_TYPES = its(['credit_institution', 'ccp', 'trading_venue'] as const, 'Art. 5(5)',
  'Paragraph 4 shall not apply for the submission of an initial notification or an intermediate report by credit institutions, central counterparties, operators of trading venues, and other financial entities identified as essential or important entities pursuant to Article 3 of Directive (EU) 2022/2555.');

/** 5(6): authority may disapply 5(4) for initial and intermediate. */
export const AUTHORITY_DISAPPLIED_SHIFT = its(true, 'Art. 5(6)',
  'Competent authorities may decide that paragraph 4 shall not apply for the submission of an initial notification or an intermediate report by financial entities, other than those referred to in paragraph 5, which are significant or have a systemic character for the financial sector at national or Union level.');

/** All citations, for the citation test and for the UI. */
export const ALL_CITATIONS: Record<string, Citation<unknown>> = {
  CLIENTS_PCT, CLIENTS_ABS, COUNTERPARTIES_PCT, TRANSACTIONS_PCT, TRANSACTION_VALUE_PCT, RELEVANT_CLIENTS,
  REPUTATIONAL, DURATION_HOURS, DOWNTIME_HOURS, DURATION_MEASURE, MEMBER_STATES_MIN, DATA_LOSS_CIA,
  DATA_LOSS_MALICIOUS, ECONOMIC_EUR, ECONOMIC_SUM, MAJOR_REQUIRES_CRITICAL, MAJOR_BY_MALICIOUS_ACCESS,
  MAJOR_OTHER_THRESHOLDS_MIN, RECURRING_NOT_MAJOR_ALONE, RECURRING_MIN_COUNT, RECURRING_WINDOW_MONTHS,
  RECURRING_SAME_ROOT_CAUSE, RECURRING_COLLECTIVELY_MAJOR, RECURRING_MONTHLY, RECURRING_EXCLUSION,
  INITIAL_HOURS_AFTER_CLASSIFICATION, INITIAL_HOURS_AFTER_AWARENESS, LATE_CLASSIFICATION_AFTER_HOURS,
  LATE_INITIAL_HOURS, INTERMEDIATE_HOURS, UPDATED_INTERMEDIATE_NOTE, FINAL_MONTHS, LATE_SUBMISSION_NOTICE,
  WEEKEND_SHIFT_HOUR, NO_SHIFT_ENTITY_TYPES, AUTHORITY_DISAPPLIED_SHIFT,
};

// ---- Product choices (NOT law). Listed here so they are never mistaken for law. ----

/** How long before a deadline Cairn shows the Art 5(3) warning. Product choice. */
export const WARNING_LEAD_MINUTES = 60;
