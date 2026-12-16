// Every NIS2 number Cairn uses, with the exact words it comes from.
//
// Each `quote` is copied character for character from docs/LEGAL-TEXT.md,
// which `npm run check:legal` verifies against the Official Journal.
// The test "nis2.ts citations" fails if any quote stops matching LEGAL-TEXT.md.
//
// Sources:
//   REG = Commission Implementing Regulation (EU) 2024/2690 (significant incidents)
//   DIR = Directive (EU) 2022/2555 (NIS2), Art. 23(4) reporting deadlines
//
// Comparison rule (CLAUDE.md): "exceeds", "more than" are strict (>).
// "fewer than" is strict (<), "no more than" is <=, "at least twice" is >=.
import type { Citation } from './dora';
import type { Nis2ProviderType } from './types';

const reg = <T>(value: T, article: string, quote: string): Citation<T> => ({
  value, regulation: '2024/2690', article, quote,
});
const dir = <T>(value: T, article: string, quote: string): Citation<T> => ({
  value, regulation: '2022/2555', article, quote,
});

// ---- Art 3(1): general criteria ----

const LOSS_QUOTE = 'the incident has caused or is capable of causing direct financial loss for the relevant entity that exceeds EUR 500 000 or 5 % of the relevant entity’s total annual turnover in the preceding financial year, whichever is lower;';

/** 3(1)(a): direct financial loss > EUR 500 000 ... whichever is lower (strict). */
export const LOSS_EUR = reg(500_000, 'Art. 3(1)(a)', LOSS_QUOTE);
/** 3(1)(a): ... or 5 % of total annual turnover in the preceding financial year. */
export const LOSS_TURNOVER_PCT = reg(5, 'Art. 3(1)(a)', LOSS_QUOTE);

export const TRADE_SECRETS = reg(true, 'Art. 3(1)(b)',
  'the incident has caused or is capable of causing the exfiltration of trade secrets as set out in Article 2 point (1), of Directive (EU) 2016/943 of the relevant entity;');
export const DEATH = reg(true, 'Art. 3(1)(c)',
  'the incident has caused or is capable of causing the death of a natural person;');
export const HEALTH = reg(true, 'Art. 3(1)(d)',
  'the incident has caused or is capable of causing considerable damage to a natural person’s health;');
export const MALICIOUS_ACCESS = reg(true, 'Art. 3(1)(e)',
  'a successful, suspectedly malicious and unauthorised access to network and information systems occurred, which is capable of causing severe operational disruption;');
export const SCHEDULED_EXCLUDED = reg(true, 'Art. 3(2)',
  'Scheduled interruptions of service and planned consequences of scheduled maintenance operations carried out by or on behalf of the relevant entities shall not be considered to be significant incidents.');

// ---- Art 4: recurring incidents ----

export const RECURRING_NOT_SIGNIFICANT_ALONE = reg(true, 'Art. 4',
  'Incidents that individually are not considered a significant incident within the meaning of Article 3, shall be considered collectively as one significant incident where they meet all of the following criteria:');
export const RECURRING_MIN_COUNT = reg(2, 'Art. 4(a)', 'they have occurred at least twice within 6 months;');
export const RECURRING_WINDOW_MONTHS = reg(6, 'Art. 4(a)', 'they have occurred at least twice within 6 months;');
export const RECURRING_SAME_ROOT_CAUSE = reg(true, 'Art. 4(b)', 'they have the same apparent root cause;');
export const RECURRING_COLLECTIVE_LOSS = reg(true, 'Art. 4(c)', 'they collectively meet the criteria set out in Article 3(1)(a).');

// ---- Arts 5 to 14: provider-specific criteria ----

export const DNS_OUTAGE_MINUTES = reg(30, 'Art. 5(a)',
  'a recursive or authoritative domain name resolution service is completely unavailable for more than 30 minutes;');
export const DNS_SLOW_SECONDS = reg(10, 'Art. 5(b)',
  'for a period of more than one hour, the average response time of a recursive or authoritative domain name resolution service to DNS requests is more than 10 seconds;');
export const DNS_SLOW_PERIOD_HOURS = reg(1, 'Art. 5(b)', DNS_SLOW_SECONDS.quote);
const DNS_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of the authoritative domain name resolution service is compromised, except in cases where the data of fewer than 1 000 domain names managed by the DNS service provider, amounting to no more than 1 % of the domain names managed by the DNS service provider, are not correct because of misconfiguration.';
export const DNS_MISCONFIG_DOMAINS = reg(1000, 'Art. 5(c)', DNS_DATA_QUOTE);
export const DNS_MISCONFIG_PCT = reg(1, 'Art. 5(c)', DNS_DATA_QUOTE);

export const TLD_OUTAGE = reg(true, 'Art. 6(a)', 'an authoritative domain name resolution service is completely unavailable;');
export const TLD_SLOW_SECONDS = reg(10, 'Art. 6(b)',
  'for a period of more than one hour, the average response time of an authoritative domain name resolution service to DNS requests is more than 10 seconds,');
export const TLD_SLOW_PERIOD_HOURS = reg(1, 'Art. 6(b)', TLD_SLOW_SECONDS.quote);
export const TLD_DATA = reg(true, 'Art. 6(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the technical operation of the TLD is compromised.');

export const CLOUD_OUTAGE_MINUTES = reg(30, 'Art. 7(a)', 'a cloud computing service provided is completely unavailable for more than 30 minutes;');
const CLOUD_LIMITED_QUOTE = 'the availability of a cloud computing service of a provider is limited for more than 5 % of the cloud computing service’s users in the Union, or for more than 1 million of the cloud computing service’s users in the Union, whichever number is smaller, for a duration of more than one hour;';
export const CLOUD_LIMITED_PCT = reg(5, 'Art. 7(b)', CLOUD_LIMITED_QUOTE);
export const CLOUD_LIMITED_USERS = reg(1_000_000, 'Art. 7(b)', CLOUD_LIMITED_QUOTE);
export const CLOUD_LIMITED_HOURS = reg(1, 'Art. 7(b)', CLOUD_LIMITED_QUOTE);
export const CLOUD_DATA_MALICIOUS = reg(true, 'Art. 7(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a cloud computing service is compromised as a result of a suspectedly malicious action,');
const CLOUD_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a cloud computing service is compromised with an impact on more than 5 % of that cloud computing service’s users in the Union, or on more than 1 million of that cloud computing service’s users in the Union, whichever number is smaller.';
export const CLOUD_DATA_PCT = reg(5, 'Art. 7(d)', CLOUD_DATA_QUOTE);
export const CLOUD_DATA_USERS = reg(1_000_000, 'Art. 7(d)', CLOUD_DATA_QUOTE);

export const DC_OUTAGE = reg(true, 'Art. 8(a)', 'a data centre service of a data centre operated by the provider is completely unavailable;');
export const DC_LIMITED_HOURS = reg(1, 'Art. 8(b)',
  'the availability of a data centre service of a data centre operated by the provider is limited for a duration of more than one hour;');
export const DC_DATA_MALICIOUS = reg(true, 'Art. 8(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a data centre service is compromised as a result of a suspectedly malicious action;');
export const DC_PHYSICAL = reg(true, 'Art. 8(d)', 'physical access to a data centre operated by the provider is compromised.');

export const CDN_OUTAGE_MINUTES = reg(30, 'Art. 9(a)', 'a content delivery network is completely unavailable for more than 30 minutes;');
const CDN_LIMITED_QUOTE = 'the availability of a content delivery network is limited for more than 5 % of the content delivery network’s users in the Union, or for more than 1 million of the content delivery network’s users in the Union, whichever number is smaller, for a duration of more than one hour;';
export const CDN_LIMITED_PCT = reg(5, 'Art. 9(b)', CDN_LIMITED_QUOTE);
export const CDN_LIMITED_USERS = reg(1_000_000, 'Art. 9(b)', CDN_LIMITED_QUOTE);
export const CDN_LIMITED_HOURS = reg(1, 'Art. 9(b)', CDN_LIMITED_QUOTE);
export const CDN_DATA_MALICIOUS = reg(true, 'Art. 9(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a content delivery network is compromised as a result of a suspectedly malicious action;');
const CDN_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a content delivery network is compromised with an impact on more than 5 % of that content delivery network’s users in the Union, or on more than 1 million of that content delivery network’s users in the Union, whichever number is smaller.';
export const CDN_DATA_PCT = reg(5, 'Art. 9(d)', CDN_DATA_QUOTE);
export const CDN_DATA_USERS = reg(1_000_000, 'Art. 9(d)', CDN_DATA_QUOTE);

export const MSP_OUTAGE_MINUTES = reg(30, 'Art. 10(a)', 'a managed service or managed security service is completely unavailable for more than 30 minutes;');
const MSP_LIMITED_QUOTE = 'the availability of a managed service or managed security service is limited for more than 5 % of the service’s users in the Union, or for more than 1 million of the service’s users in the Union, whichever number is smaller, for a duration of more than one hour;';
export const MSP_LIMITED_PCT = reg(5, 'Art. 10(b)', MSP_LIMITED_QUOTE);
export const MSP_LIMITED_USERS = reg(1_000_000, 'Art. 10(b)', MSP_LIMITED_QUOTE);
export const MSP_LIMITED_HOURS = reg(1, 'Art. 10(b)', MSP_LIMITED_QUOTE);
export const MSP_DATA_MALICIOUS = reg(true, 'Art. 10(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a managed service or managed security service is compromised as a result of a suspectedly malicious action;');
const MSP_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a managed service or a managed security service, is compromised with an impact on more than 5 % of that managed service’s or that managed security service’s users in the Union, or on more than 1 million of the service users in the Union, whichever number is smaller.';
export const MSP_DATA_PCT = reg(5, 'Art. 10(d)', MSP_DATA_QUOTE);
export const MSP_DATA_USERS = reg(1_000_000, 'Art. 10(d)', MSP_DATA_QUOTE);

const MARKET_OUT_QUOTE = 'an online marketplace is completely unavailable for more than 5 % of an online marketplace’s users in the Union, or for more than 1 million of an online marketplace’s users in the Union, whichever number is smaller;';
export const MARKET_OUT_PCT = reg(5, 'Art. 11(a)', MARKET_OUT_QUOTE);
export const MARKET_OUT_USERS = reg(1_000_000, 'Art. 11(a)', MARKET_OUT_QUOTE);
const MARKET_LIMITED_QUOTE = 'more than 5 % of an online marketplace’s users in the Union, or more than 1 million of an online marketplace’s users in the Union, whichever number is smaller, are impacted by limited availability of that online marketplace;';
export const MARKET_LIMITED_PCT = reg(5, 'Art. 11(b)', MARKET_LIMITED_QUOTE);
export const MARKET_LIMITED_USERS = reg(1_000_000, 'Art. 11(b)', MARKET_LIMITED_QUOTE);
export const MARKET_DATA_MALICIOUS = reg(true, 'Art. 11(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of an online marketplace is compromised as a result of a suspectedly malicious action;');
const MARKET_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of an online marketplace is compromised with an impact on more than 5 % of that online marketplace’s users in the Union, or on more than 1 million of that online marketplace’s users in the Union, whichever number is smaller.';
export const MARKET_DATA_PCT = reg(5, 'Art. 11(d)', MARKET_DATA_QUOTE);
export const MARKET_DATA_USERS = reg(1_000_000, 'Art. 11(d)', MARKET_DATA_QUOTE);

const SEARCH_OUT_QUOTE = 'an online search engine is completely unavailable for more than 5 % of that online search engine’s users in the Union, or for more than 1 million of that online search engine’s users in the Union, whichever number is smaller;';
export const SEARCH_OUT_PCT = reg(5, 'Art. 12(a)', SEARCH_OUT_QUOTE);
export const SEARCH_OUT_USERS = reg(1_000_000, 'Art. 12(a)', SEARCH_OUT_QUOTE);
const SEARCH_LIMITED_QUOTE = 'more than 5 % of an online search engine’s users in the Union, or more than 1 million of an online search engine’s users in the Union, whichever number is smaller, are impacted by limited availability of that online search engine;';
export const SEARCH_LIMITED_PCT = reg(5, 'Art. 12(b)', SEARCH_LIMITED_QUOTE);
export const SEARCH_LIMITED_USERS = reg(1_000_000, 'Art. 12(b)', SEARCH_LIMITED_QUOTE);
export const SEARCH_DATA_MALICIOUS = reg(true, 'Art. 12(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of an online search engine is compromised as a result of a suspectedly malicious action;');
const SEARCH_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of an online search engine is compromised with an impact on more than 5 % of that online search engine’s users in the Union, or on more than 1 million of that online search engine’s users in the Union, whichever number is smaller.';
export const SEARCH_DATA_PCT = reg(5, 'Art. 12(d)', SEARCH_DATA_QUOTE);
export const SEARCH_DATA_USERS = reg(1_000_000, 'Art. 12(d)', SEARCH_DATA_QUOTE);

const SOCIAL_OUT_QUOTE = 'a social networking service platform is completely unavailable for more than 5 % of that social networking service platform’s users in the Union, or for more than 1 million of that social networking service platform’s users in the Union, whichever number is smaller;';
export const SOCIAL_OUT_PCT = reg(5, 'Art. 13(a)', SOCIAL_OUT_QUOTE);
export const SOCIAL_OUT_USERS = reg(1_000_000, 'Art. 13(a)', SOCIAL_OUT_QUOTE);
const SOCIAL_LIMITED_QUOTE = 'more than 5 % of a social networking service platform’s users in the Union, or more than 1 million of a social networking service platform’s users in the Union, whichever number is smaller, are impacted by limited availability of that social networking service platform;';
export const SOCIAL_LIMITED_PCT = reg(5, 'Art. 13(b)', SOCIAL_LIMITED_QUOTE);
export const SOCIAL_LIMITED_USERS = reg(1_000_000, 'Art. 13(b)', SOCIAL_LIMITED_QUOTE);
export const SOCIAL_DATA_MALICIOUS = reg(true, 'Art. 13(c)',
  'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a social networking service platform is compromised as a result of a suspectedly malicious action;');
const SOCIAL_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a social networking service platform is compromised with an impact on more than 5 % of that social networking service platform’s users in the Union, or on more than 1 million of that social networking service platform’s users in the Union, whichever number is smaller.';
export const SOCIAL_DATA_PCT = reg(5, 'Art. 13(d)', SOCIAL_DATA_QUOTE);
export const SOCIAL_DATA_USERS = reg(1_000_000, 'Art. 13(d)', SOCIAL_DATA_QUOTE);

export const TRUST_OUTAGE_MINUTES = reg(20, 'Art. 14(a)', 'a trust service is completely unavailable for more than 20 minutes;');
export const TRUST_WEEKLY_HOURS = reg(1, 'Art. 14(b)',
  'a trust service is unavailable to users, or relying parties, for more than one hour calculated on a calendar week basis;');
const TRUST_LIMITED_QUOTE = 'more than 1 % of the users or relying parties in the Union, or more than 200 000 users or relying parties in the Union, whichever number is smaller, are impacted by limited availability of a trust service;';
export const TRUST_LIMITED_PCT = reg(1, 'Art. 14(c)', TRUST_LIMITED_QUOTE);
export const TRUST_LIMITED_USERS = reg(200_000, 'Art. 14(c)', TRUST_LIMITED_QUOTE);
export const TRUST_PHYSICAL = reg(true, 'Art. 14(d)',
  'physical access to an area where network and information systems are located and to which access is restricted to trusted personnel of the trust service provider, or the protection of such physical access, is compromised;');
const TRUST_DATA_QUOTE = 'the integrity, confidentiality or authenticity of stored, transmitted or processed data related to the provision of a trust service is compromised with an impact on more than 0,1 % of users or relying parties, or more than 100 of users or relying parties, whichever number is smaller, of the trust service in the Union.';
export const TRUST_DATA_PCT = reg(0.1, 'Art. 14(e)', TRUST_DATA_QUOTE);
export const TRUST_DATA_USERS = reg(100, 'Art. 14(e)', TRUST_DATA_QUOTE);

// ---- Directive 2022/2555 Art 23(4): reporting deadlines ----

export const EARLY_WARNING_HOURS = dir(24, 'Art. 23(4)(a)',
  'without undue delay and in any event within 24 hours of becoming aware of the significant incident, an early warning,');
export const NOTIFICATION_HOURS = dir(72, 'Art. 23(4)(b)',
  'without undue delay and in any event within 72 hours of becoming aware of the significant incident, an incident notification,');
export const TRUST_NOTIFICATION_HOURS = dir(24, 'Art. 23(4), second subparagraph',
  'By way of derogation from the first subparagraph, point (b), a trust service provider shall, with regard to significant incidents that have an impact on the provision of its trust services, notify the CSIRT or, where applicable, the competent authority, without undue delay and in any event within 24 hours of becoming aware of the significant incident.');
export const FINAL_MONTHS = dir(1, 'Art. 23(4)(d)',
  'a final report not later than one month after the submission of the incident notification under point (b),');
export const INTERMEDIATE_ON_REQUEST = dir(true, 'Art. 23(4)(c)',
  'upon the request of a CSIRT or, where applicable, the competent authority, an intermediate report on relevant status updates;');
export const PROGRESS_REPORT = dir(true, 'Art. 23(4)(e)',
  'in the event of an ongoing incident at the time of the submission of the final report referred to in point (d), Member States shall ensure that entities concerned provide a progress report at that time and a final report within one month of their handling of the incident.');

/** Every citation, for the guard test. */
export const ALL_NIS2_CITATIONS: Record<string, Citation<unknown>> = {
  LOSS_EUR, LOSS_TURNOVER_PCT, TRADE_SECRETS, DEATH, HEALTH, MALICIOUS_ACCESS, SCHEDULED_EXCLUDED,
  RECURRING_NOT_SIGNIFICANT_ALONE, RECURRING_MIN_COUNT, RECURRING_WINDOW_MONTHS, RECURRING_SAME_ROOT_CAUSE, RECURRING_COLLECTIVE_LOSS,
  DNS_OUTAGE_MINUTES, DNS_SLOW_SECONDS, DNS_SLOW_PERIOD_HOURS, DNS_MISCONFIG_DOMAINS, DNS_MISCONFIG_PCT,
  TLD_OUTAGE, TLD_SLOW_SECONDS, TLD_SLOW_PERIOD_HOURS, TLD_DATA,
  CLOUD_OUTAGE_MINUTES, CLOUD_LIMITED_PCT, CLOUD_LIMITED_USERS, CLOUD_LIMITED_HOURS, CLOUD_DATA_MALICIOUS, CLOUD_DATA_PCT, CLOUD_DATA_USERS,
  DC_OUTAGE, DC_LIMITED_HOURS, DC_DATA_MALICIOUS, DC_PHYSICAL,
  CDN_OUTAGE_MINUTES, CDN_LIMITED_PCT, CDN_LIMITED_USERS, CDN_LIMITED_HOURS, CDN_DATA_MALICIOUS, CDN_DATA_PCT, CDN_DATA_USERS,
  MSP_OUTAGE_MINUTES, MSP_LIMITED_PCT, MSP_LIMITED_USERS, MSP_LIMITED_HOURS, MSP_DATA_MALICIOUS, MSP_DATA_PCT, MSP_DATA_USERS,
  MARKET_OUT_PCT, MARKET_OUT_USERS, MARKET_LIMITED_PCT, MARKET_LIMITED_USERS, MARKET_DATA_MALICIOUS, MARKET_DATA_PCT, MARKET_DATA_USERS,
  SEARCH_OUT_PCT, SEARCH_OUT_USERS, SEARCH_LIMITED_PCT, SEARCH_LIMITED_USERS, SEARCH_DATA_MALICIOUS, SEARCH_DATA_PCT, SEARCH_DATA_USERS,
  SOCIAL_OUT_PCT, SOCIAL_OUT_USERS, SOCIAL_LIMITED_PCT, SOCIAL_LIMITED_USERS, SOCIAL_DATA_MALICIOUS, SOCIAL_DATA_PCT, SOCIAL_DATA_USERS,
  TRUST_OUTAGE_MINUTES, TRUST_WEEKLY_HOURS, TRUST_LIMITED_PCT, TRUST_LIMITED_USERS, TRUST_PHYSICAL, TRUST_DATA_PCT, TRUST_DATA_USERS,
  EARLY_WARNING_HOURS, NOTIFICATION_HOURS, TRUST_NOTIFICATION_HOURS, FINAL_MONTHS, INTERMEDIATE_ON_REQUEST, PROGRESS_REPORT,
};

export const PROVIDER_ARTICLES: Record<Nis2ProviderType, string> = {
  dns: 'Art. 5', tld: 'Art. 6', cloud: 'Art. 7', data_centre: 'Art. 8', cdn: 'Art. 9', managed_service: 'Art. 10',
  marketplace: 'Art. 11', search_engine: 'Art. 12', social_network: 'Art. 13', trust: 'Art. 14',
};

export const PROVIDER_NAMES: Record<Nis2ProviderType, string> = {
  dns: 'DNS service provider', tld: 'TLD name registry', cloud: 'Cloud computing service provider',
  data_centre: 'Data centre service provider', cdn: 'Content delivery network provider',
  managed_service: 'Managed service or managed security service provider', marketplace: 'Provider of an online marketplace',
  search_engine: 'Provider of an online search engine', social_network: 'Provider of a social networking services platform',
  trust: 'Trust service provider',
};
