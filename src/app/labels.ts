// Plain-words names for the inputs the engine reports as missing (Verdict.missing).

export const INPUT_LABELS: Record<string, string> = {
  occurredAt: 'When the incident occurred',
  detectedAt: 'When it was detected',
  awareAt: 'When you became aware of it',
  resolvedAt: 'When it was resolved',
  downtimeOnCriticalService: 'Was a service supporting critical or important functions down?',
  downtimeStart: 'When the service downtime started',
  downtimeEnd: 'When the service downtime ended',
  'critical.a': 'Art. 6(a): ICT services supporting critical or important functions affected?',
  'critical.b': 'Art. 6(b): authorised or supervised financial services affected?',
  'critical.c': 'Art. 6(c): successful, malicious and unauthorised access?',
  clientsAffected: 'Clients affected',
  clientsTotalForService: 'All clients using the affected service',
  counterpartiesAffected: 'Financial counterparts affected',
  counterpartiesTotalForService: 'All financial counterparts for the affected service',
  transactionsAffected: 'Transactions affected (number)',
  transactionsDailyAvg: 'Daily average number of transactions',
  transactionValueAffectedEUR: 'Value of affected transactions (EUR)',
  transactionValueDailyAvgEUR: 'Daily average value of transactions (EUR)',
  relevantClientsAffected: 'Relevant clients or counterparts affected (Art. 1(3))?',
  'reputational.media': 'Reflected in the media?',
  'reputational.complaints': 'Repeated complaints from different clients or counterparts?',
  'reputational.regulatory': 'Unable, or likely unable, to meet regulatory requirements?',
  'reputational.clientLoss': 'Will or is likely to lose clients or counterparts, with material impact?',
  memberStatesImpacted: 'Member States with an impact',
  'dataLoss.adverseCIAImpact': 'Art. 9(5)(a): data impact that harms business objectives or regulatory compliance?',
  'dataLoss.maliciousAccess': 'Art. 9(5)(b): successful, malicious and unauthorised access that may result in data losses?',
  economic: 'Costs and losses (Art. 7)',
  // NIS2 (Implementing Regulation 2024/2690)
  'nis2.scheduled': 'Art. 3(2): caused by a scheduled interruption or planned maintenance?',
  'nis2.directLossEUR': 'Art. 3(1)(a): direct financial loss (EUR)',
  'nis2.tradeSecrets': 'Art. 3(1)(b): exfiltration of trade secrets?',
  'nis2.death': 'Art. 3(1)(c): death of a natural person?',
  'nis2.healthDamage': 'Art. 3(1)(d): considerable damage to a natural person’s health?',
  'nis2.maliciousAccess': 'Art. 3(1)(e): successful, suspectedly malicious and unauthorised access?',
  'nis2.usersInUnion': 'Users of the service in the Union',
  'nis2.completeOutageMinutes': 'Minutes the service was completely unavailable',
  'nis2.usersCompletelyUnavailable': 'Users for whom the service was completely unavailable',
  'nis2.limitedMinutes': 'Minutes of limited availability',
  'nis2.usersLimited': 'Users impacted by limited availability',
  'nis2.slowResponseMinutes': 'Minutes with average DNS response time over 10 seconds',
  'nis2.weeklyUnavailableMinutes': 'Minutes unavailable in the calendar week',
  'nis2.dataCompromised': 'Integrity, confidentiality or authenticity of data compromised?',
  'nis2.dataCompromisedMalicious': 'As a result of a suspectedly malicious action?',
  'nis2.usersDataImpacted': 'Users impacted by the data compromise',
  'nis2.dnsMisconfigOnly': 'Only incorrect DNS data because of misconfiguration?',
  'nis2.dnsMisconfigDomains': 'Domain names with incorrect data',
  'nis2.domainsManaged': 'Domain names you manage',
  'nis2.physicalAccessCompromised': 'Physical access compromised?',
  'profile.nis2AnnualTurnoverEUR': 'Annual turnover in the entity profile',
  'profile.nis2ProviderTypes': 'Provider type in the entity profile',
};

/** "ITO-1: nis2.directLossEUR" (a group member's missing input) keeps its key prefix. */
export const inputLabel = (key: string): string => {
  if (INPUT_LABELS[key]) return INPUT_LABELS[key];
  const m = /^([A-Z][A-Z0-9_]*-\d+): (.+)$/.exec(key);
  return m && INPUT_LABELS[m[2]] ? `${m[1]}: ${INPUT_LABELS[m[2]]}` : key;
};

export const ECONOMIC_LINE_LABELS: Record<string, string> = {
  a: '(a) Expropriated funds or financial assets, including theft',
  b: '(b) Replacing or relocating software, hardware or infrastructure',
  c: '(c) Staff costs (replacement, extra staff, overtime, lost skills)',
  d: '(d) Fees for not meeting contractual obligations',
  e: '(e) Redress and compensation to customers',
  f: '(f) Forgone revenues',
  g: '(g) Internal and external communication',
  h: '(h) Advisory costs (legal, forensic, remediation)',
};
