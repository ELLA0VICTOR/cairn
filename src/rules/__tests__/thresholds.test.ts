// SPEC 7.6: Art 9 materiality thresholds of Regulation (EU) 2024/1772.
import { describe, expect, it } from 'vitest';
import { classifyIncident } from '../incident';
import { condition, NOW, plus, quietIncident, threshold } from './helpers';

const start = '2026-12-07T08:00:00Z';

describe('Art. 9(1) clients, financial counterparts and transactions', () => {
  it('Art. 9(1)(a): 10.00 % of clients is not met (strictly "higher than 10 %")', () => {
    const v = classifyIncident(quietIncident({ clientsAffected: 1_000, clientsTotalForService: 10_000 }), NOW);
    expect(condition(v, '9(1)(a)').result).toBe('not_met');
  });
  it('Art. 9(1)(a): 10.01 % of clients is met', () => {
    const v = classifyIncident(quietIncident({ clientsAffected: 1_001, clientsTotalForService: 10_000 }), NOW);
    expect(condition(v, '9(1)(a)').result).toBe('met');
    expect(threshold(v, '9(1)').result).toBe('met');
  });
  it('Art. 9(1)(b): 100 000 affected clients is not met', () => {
    const v = classifyIncident(quietIncident({ clientsAffected: 100_000, clientsTotalForService: 10_000_000 }), NOW);
    expect(condition(v, '9(1)(b)').result).toBe('not_met');
    expect(threshold(v, '9(1)').result).toBe('not_met');
  });
  it('Art. 9(1)(b): 100 001 affected clients is met', () => {
    const v = classifyIncident(quietIncident({ clientsAffected: 100_001, clientsTotalForService: 10_000_000 }), NOW);
    expect(condition(v, '9(1)(b)').result).toBe('met');
  });
  it('Art. 9(1)(c): 30 % of financial counterparts is not met', () => {
    const v = classifyIncident(quietIncident({ counterpartiesAffected: 30, counterpartiesTotalForService: 100 }), NOW);
    expect(condition(v, '9(1)(c)').result).toBe('not_met');
  });
  it('Art. 9(1)(c): 30.1 % of financial counterparts is met', () => {
    const v = classifyIncident(quietIncident({ counterpartiesAffected: 301, counterpartiesTotalForService: 1_000 }), NOW);
    expect(condition(v, '9(1)(c)').result).toBe('met');
  });
  it('Art. 9(1)(d): 10 % of the daily average number of transactions is not met; 10.01 % is met', () => {
    expect(condition(classifyIncident(quietIncident({ transactionsAffected: 1_000, transactionsDailyAvg: 10_000 }), NOW), '9(1)(d)').result).toBe('not_met');
    expect(condition(classifyIncident(quietIncident({ transactionsAffected: 1_001, transactionsDailyAvg: 10_000 }), NOW), '9(1)(d)').result).toBe('met');
  });
  it('Art. 9(1)(e): 10 % of the daily average value of transactions is not met; 10.01 % is met', () => {
    expect(condition(classifyIncident(quietIncident({ transactionValueAffectedEUR: 100_000, transactionValueDailyAvgEUR: 1_000_000 }), NOW), '9(1)(e)').result).toBe('not_met');
    expect(condition(classifyIncident(quietIncident({ transactionValueAffectedEUR: 100_100, transactionValueDailyAvgEUR: 1_000_000 }), NOW), '9(1)(e)').result).toBe('met');
  });
  it('Art. 9(1)(f): relevant clients affected flag meets the threshold', () => {
    expect(condition(classifyIncident(quietIncident({ relevantClientsAffected: true }), NOW), '9(1)(f)').result).toBe('met');
    expect(condition(classifyIncident(quietIncident({ relevantClientsAffected: false }), NOW), '9(1)(f)').result).toBe('not_met');
  });
  it('Art. 9(1): a missing denominator makes 9(1)(a) unknown and names the input', () => {
    const v = classifyIncident(quietIncident({ clientsTotalForService: undefined }), NOW);
    expect(condition(v, '9(1)(a)').result).toBe('unknown');
    expect(condition(v, '9(1)(a)').missing).toContain('clientsTotalForService');
    expect(threshold(v, '9(1)').result).toBe('unknown');
  });
});

describe('Art. 9(2) reputational impact', () => {
  it('Art. 9(2): any one of Art. 2(1)(a) to (d) meets the threshold', () => {
    for (const k of ['media', 'complaints', 'regulatory', 'clientLoss'] as const) {
      const rep = { media: false, complaints: false, regulatory: false, clientLoss: false, [k]: true };
      expect(threshold(classifyIncident(quietIncident({ reputational: rep }), NOW), '9(2)').result).toBe('met');
    }
  });
  it('Art. 9(2): all four answered "no" is not met', () => {
    expect(threshold(classifyIncident(quietIncident(), NOW), '9(2)').result).toBe('not_met');
  });
});

describe('Art. 9(3) duration and service downtime', () => {
  it('Art. 9(3)(a): duration of exactly 24 h 00 m is not met (strictly "longer than 24 hours")', () => {
    const v = classifyIncident(quietIncident({ occurredAt: start, resolvedAt: plus(start, 24) }), NOW);
    expect(condition(v, '9(3)(a)').result).toBe('not_met');
  });
  it('Art. 9(3)(a): duration of 24 h 01 m is met', () => {
    const v = classifyIncident(quietIncident({ occurredAt: start, resolvedAt: plus(start, 24, 1) }), NOW);
    expect(condition(v, '9(3)(a)').result).toBe('met');
  });
  it('Art. 3(1): duration runs from detection when the occurrence time is unknown', () => {
    const v = classifyIncident(quietIncident({ occurredAt: undefined, detectedAt: start, resolvedAt: plus(start, 25) }), NOW);
    expect(condition(v, '9(3)(a)').result).toBe('met');
  });
  it('Art. 3(1) / READING R-10: an unresolved incident is measured up to now and marked as an estimate', () => {
    const v = classifyIncident(quietIncident({ occurredAt: '2026-12-14T06:00:00Z', resolvedAt: undefined }), NOW);
    expect(condition(v, '9(3)(a)').result).toBe('met'); // 30 h until NOW
    expect(threshold(v, '9(3)').estimate).toBe(true);
    expect(v.readings).toContain('R-10');
  });
  it('Art. 9(3)(b): downtime of exactly 2 h 00 m on a critical service is not met', () => {
    const v = classifyIncident(quietIncident({ downtimeStart: start, downtimeEnd: plus(start, 2) }), NOW);
    expect(condition(v, '9(3)(b)').result).toBe('not_met');
  });
  it('Art. 9(3)(b): downtime of 2 h 01 m on a critical service is met', () => {
    const v = classifyIncident(quietIncident({ downtimeStart: start, downtimeEnd: plus(start, 2, 1) }), NOW);
    expect(condition(v, '9(3)(b)').result).toBe('met');
  });
  it('Art. 9(3)(b): 3 h of downtime on a service that does not support critical functions is not met', () => {
    const v = classifyIncident(quietIncident({ downtimeOnCriticalService: false, downtimeStart: start, downtimeEnd: plus(start, 3) }), NOW);
    expect(condition(v, '9(3)(b)').result).toBe('not_met');
  });
});

describe('Art. 9(4) geographical spread', () => {
  it('Art. 9(4): impact in one Member State is not met', () => {
    expect(threshold(classifyIncident(quietIncident({ memberStatesImpacted: ['DE'] }), NOW), '9(4)').result).toBe('not_met');
  });
  it('Art. 9(4): impact in two Member States is met ("two or more")', () => {
    expect(threshold(classifyIncident(quietIncident({ memberStatesImpacted: ['DE', 'FR'] }), NOW), '9(4)').result).toBe('met');
  });
  it('Art. 9(4): the same Member State listed twice counts once', () => {
    expect(threshold(classifyIncident(quietIncident({ memberStatesImpacted: ['DE', 'DE'] }), NOW), '9(4)').result).toBe('not_met');
  });
});

describe('Art. 9(5) data losses', () => {
  it('Art. 9(5)(a) and 9(5)(b) follow their flags', () => {
    const a = classifyIncident(quietIncident({ dataLoss: { adverseCIAImpact: true, maliciousAccess: false } }), NOW);
    expect(threshold(a, '9(5)(a)').result).toBe('met');
    expect(threshold(a, '9(5)(b)').result).toBe('not_met');
    const b = classifyIncident(quietIncident({ dataLoss: { adverseCIAImpact: false, maliciousAccess: true } }), NOW);
    expect(threshold(b, '9(5)(b)').result).toBe('met');
  });
});

describe('Art. 9(6) economic impact', () => {
  it('Art. 9(6): costs and losses of exactly EUR 100 000 are not met (must have "exceeded")', () => {
    expect(threshold(classifyIncident(quietIncident({ economic: { c: 100_000 } }), NOW), '9(6)').result).toBe('not_met');
  });
  it('Art. 9(6): EUR 100 001 is met', () => {
    expect(threshold(classifyIncident(quietIncident({ economic: { c: 100_001 } }), NOW), '9(6)').result).toBe('met');
  });
  it('Art. 9(6) with Art. 7(4): the Art. 7(1)(a) to (h) lines are summed', () => {
    const lines = { a: 10_000, b: 20_000, c: 30_000, d: 5_000, e: 5_000, f: 20_000, g: 5_000, h: 5_001 }; // 100 001
    const v = classifyIncident(quietIncident({ economic: lines }), NOW);
    expect(threshold(v, '9(6)').result).toBe('met');
    expect(condition(v, '9(6)').detail).toContain('100 001');
  });
  it('Art. 9(6): no cost line entered at all is unknown', () => {
    expect(threshold(classifyIncident(quietIncident({ economic: undefined }), NOW), '9(6)').result).toBe('unknown');
  });
});
