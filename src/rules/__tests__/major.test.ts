// SPEC 7.6: Art 8(1) of Regulation (EU) 2024/1772 (major incident).
import { describe, expect, it } from 'vitest';
import { classifyIncident } from '../incident';
import { NOW, quietIncident } from './helpers';

const noCritical = { a: false, b: false, c: false };
const twoMember = ['DE', 'FR'];
const bigCost = { c: 150_000 };
const media = { media: true, complaints: false, regulatory: false, clientLoss: false };

describe('Art. 8(1) major incident', () => {
  it('Art. 8(1): no critical services affected + three thresholds met -> not major', () => {
    const v = classifyIncident(quietIncident({
      critical: noCritical, memberStatesImpacted: twoMember, economic: bigCost, reputational: media,
    }), NOW);
    expect(v.otherMet).toEqual(['9(2)', '9(4)', '9(6)']);
    expect(v.verdict).toBe('not_major');
  });

  it('Art. 8(1)(a): critical services + 9(5)(b) alone -> major', () => {
    const v = classifyIncident(quietIncident({ dataLoss: { adverseCIAImpact: false, maliciousAccess: true } }), NOW);
    expect(v.otherMet).toEqual([]);
    expect(v.verdict).toBe('major');
    expect(v.reason).toContain('Art. 8(1)(a)');
  });

  it('Art. 8(1)(b): critical services + one other threshold -> not major', () => {
    const v = classifyIncident(quietIncident({ economic: bigCost }), NOW);
    expect(v.otherMet).toEqual(['9(6)']);
    expect(v.verdict).toBe('not_major');
  });

  it('Art. 8(1)(b): critical services + two other thresholds -> major', () => {
    const v = classifyIncident(quietIncident({ economic: bigCost, memberStatesImpacted: twoMember }), NOW);
    expect(v.otherMet).toEqual(['9(4)', '9(6)']);
    expect(v.verdict).toBe('major');
    expect(v.reason).toContain('Art. 8(1)(b)');
  });

  it('Art. 8(1) / READING R-11: critical services + one met + one unknown -> insufficient, naming the missing input', () => {
    const v = classifyIncident(quietIncident({ economic: bigCost, memberStatesImpacted: undefined }), NOW);
    expect(v.otherMet).toEqual(['9(6)']);
    expect(v.otherUnknown).toEqual(['9(4)']);
    expect(v.verdict).toBe('insufficient');
    expect(v.missing).toContain('memberStatesImpacted');
  });

  it('Art. 8(1) / READING R-11: one met + one unknown but 9(5)(b) known "no" and others "no" stays insufficient, not guessed', () => {
    const v = classifyIncident(quietIncident({ economic: bigCost, relevantClientsAffected: undefined }), NOW);
    expect(v.verdict).toBe('insufficient');
    expect(v.missing).toContain('relevantClientsAffected');
  });

  it('Art. 8(1): critical services unanswered and thresholds that would make it major -> insufficient', () => {
    const v = classifyIncident(quietIncident({ critical: { a: undefined, b: false, c: false }, economic: bigCost, memberStatesImpacted: twoMember }), NOW);
    expect(v.criticalServices).toBe('unknown');
    expect(v.verdict).toBe('insufficient');
    expect(v.missing).toContain('critical.a');
  });

  it('Art. 8(1): an unknown cannot change the result -> decided anyway (critical "no" decides)', () => {
    const v = classifyIncident(quietIncident({ critical: noCritical, memberStatesImpacted: undefined, economic: undefined }), NOW);
    expect(v.verdict).toBe('not_major');
  });

  it('READING R-01: the six countable "other" thresholds are 9(1), 9(2), 9(3), 9(4), 9(5)(a), 9(6)', () => {
    const v = classifyIncident(quietIncident(), NOW);
    expect([...v.otherMet, ...v.otherUnknown]).toEqual([]);
    expect(v.thresholds.map((t) => t.id)).toEqual(['9(1)', '9(2)', '9(3)', '9(4)', '9(5)(a)', '9(5)(b)', '9(6)']);
    expect(v.readings).toContain('R-01');
  });
});
