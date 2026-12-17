// SPEC 10: the Rovo agent's actions quote the rules engine, label drafts, and carry no account IDs.
import { describe, expect, it } from 'vitest';
import { assessRecurringGroup } from '../../rules';
import { DEMO_GROUP_A_AWARE_AT, DEMO_INCIDENTS, DEMO_ROOT_A } from '../../demo/scenario';
import { confirmGroup, groupKind, groupView, scoreGroupRecord, type GroupRecord } from '../groups';
import { DEFAULT_PROFILE } from '../model';
import { decisionView } from '../panelView';
import { DRAFT_LABEL, ENGINE_LINE, draftInitialNotification, explainGroup, repeatsAnswer } from '../rovo';

const NOW = '2026-12-16T09:00:00Z';
const members = DEMO_INCIDENTS.filter((d) => d.group === 'A').map((d) => ({ key: `DEMO-${d.id}`, classification: d.classification }));
const result = assessRecurringGroup(DEMO_ROOT_A, members, DEFAULT_PROFILE, NOW);
const record: GroupRecord = { ...scoreGroupRecord(undefined, result, members.map((m) => m.key), 'ITO', NOW, 'scheduled_check'), awareAt: DEMO_GROUP_A_AWARE_AT };
const occurred = Object.fromEntries(members.map((m) => [m.key, m.classification.occurredAt]));
const info = members.map((m) => ({ key: m.key, summary: 'Payments API TLS handshake failures' }));
const viewOf = (r: GroupRecord) =>
  groupView(result, info, occurred, 'Europe/Berlin', r, decisionView(r, groupKind(result.status), DEFAULT_PROFILE, [], NOW, false));

describe('Rovo agent "Cairn analyst" (SPEC 10)', () => {
  it('explain-verdict for a group quotes the engine and says no clock runs before a person confirms', () => {
    const e = explainGroup(viewOf(record), 'Europe/Berlin');
    expect(e.decidedBy).toBe(ENGINE_LINE);
    expect(e.decidedBy).toBe("Cairn's rules engine decided this.");
    expect(e.status).toBe('Group meets DORA Art. 8(2)');
    expect(e.personDecision).toMatchObject({ confirmedVerdict: null });
    expect(e.reportingClocks).toEqual([]);
  });

  it('draft-initial-notification starts with the review label, lists the incidents and the thresholds met', () => {
    const d = draftInitialNotification(viewOf(record), { 'DEMO-A1': ['Payments API'] }, 'Europe/Berlin');
    expect(d.label).toBe('Draft for your review. Cairn does not send anything to regulators.');
    expect(d.label).toBe(DRAFT_LABEL);
    expect(d.incidents).toHaveLength(3);
    expect(d.servicesAffected).toEqual(['Payments API']);
    expect(d.warning).toContain('No person has confirmed');
  });

  it('after a person confirms: the draft shows the clocks and no account ID leaves Cairn', () => {
    const r = confirmGroup(record, 'meets_8_2', 'major', '557058:secret-account-id', NOW);
    if (!r.ok) throw new Error(r.error);
    const d = draftInitialNotification(viewOf(r.value), {}, 'Europe/Berlin');
    expect(d.warning).toBeUndefined();
    expect(d.reportingClocks[0]).toMatchObject({ report: 'Initial notification', basis: 'Delegated Regulation 2025/301 Art. 5(2)' });
    expect(JSON.stringify(d)).not.toContain('557058');
    expect(JSON.stringify(explainGroup(viewOf(r.value), 'Europe/Berlin'))).not.toContain('557058');
  });

  it('find-likely-repeats: suggestions with reasons, never a decision', () => {
    const a = repeatsAnswer({
      current: { key: 'ITO-2', summary: 'Payments API down', services: ['Payments API'] },
      candidates: [{ key: 'ITO-1', summary: 'Payments API slow', services: ['Payments API'], reason: 'Same affected service', withinWindow: true }],
    });
    expect(a.likelyRepeats[0]).toMatchObject({ key: 'ITO-1', why: 'Same affected service', withinSixMonthsOfThisIncident: true });
    expect(a.note).toContain('A person decides');
    expect(repeatsAnswer({ current: a.likelyRepeats[0] as never, candidates: [] }).note).toContain('no likely repeats');
  });
});
