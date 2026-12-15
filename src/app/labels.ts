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
};

export const inputLabel = (key: string): string => INPUT_LABELS[key] ?? key;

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
