import { describe, expect, it } from 'vitest';
import {
  AFFECTED_SERVICES_SCHEMA, findAffectedServicesField, findProblemLinkType, findProblemType, incidentTypeIds,
  isIncidentWorkType,
} from '../workTypes';

// Work types as listed by the Phase 1 checks page on the Forge demo site (space ITO).
const DEMO_SITE_TYPES = [
  { id: '10002', name: 'Task' },
  { id: '10007', name: '[System] Service request' },
  { id: '10003', name: 'Sub-task', subtask: true },
  { id: '10006', name: '[System] Incident' },
  { id: '10010', name: '[System] Problem' },
  { id: '10009', name: '[System] Change' },
  { id: '10008', name: '[System] Service request with approvals' },
  { id: '10029', name: '[System] Post-incident review' },
  { id: '10024', name: 'Access' },
];

// Phase 0 dev site (Essentials ITSM template).
const DEV_SITE_TYPES = [
  { id: '10001', name: 'Report an incident' },
  { id: '10013', name: 'Problem' },
  { id: '10002', name: 'Task' },
];

describe('incident work types (default: name contains "incident")', () => {
  it('demo site: "[System] Incident" counts, "[System] Post-incident review" does not', () => {
    expect(incidentTypeIds(DEMO_SITE_TYPES, null)).toEqual(['10006']);
  });
  it('dev site: "Report an incident" counts', () => {
    expect(incidentTypeIds(DEV_SITE_TYPES, null)).toEqual(['10001']);
  });
  it('an admin choice replaces the default rule', () => {
    expect(incidentTypeIds(DEMO_SITE_TYPES, ['10002', '10029'])).toEqual(['10002', '10029']);
    expect(isIncidentWorkType({ id: '10006', name: '[System] Incident' }, ['10002'])).toBe(false);
    expect(isIncidentWorkType({ id: '10002', name: 'Task' }, ['10002'])).toBe(true);
  });
  it('a sub-task is never an incident by default', () => {
    expect(isIncidentWorkType({ id: '1', name: 'Incident sub-task', subtask: true }, null)).toBe(false);
  });
});

describe('Problem work type (SPEC 8.2)', () => {
  it('matches "[System] Problem" on the demo site', () => {
    expect(findProblemType(DEMO_SITE_TYPES)?.id).toBe('10010');
  });
  it('matches "Problem" on the dev site', () => {
    expect(findProblemType(DEV_SITE_TYPES)?.id).toBe('10013');
  });
  it('is missing on the clean site, so the Task fallback applies', () => {
    expect(findProblemType([{ id: '10009', name: '[System] Incident' }, { id: '1', name: 'Task' }])).toBeUndefined();
  });
});

describe('Problem/Incident link type (SPEC 8.2)', () => {
  const relates = { id: '10003', name: 'Relates', inward: 'relates to', outward: 'relates to' };
  const problem = { id: '10006', name: 'Problem/Incident', inward: 'is caused by', outward: 'causes' };
  it('finds "Problem/Incident"', () => {
    expect(findProblemLinkType([relates, problem])).toEqual({ type: problem, fallback: false });
  });
  it('falls back to "Relates" and says so', () => {
    expect(findProblemLinkType([relates])).toEqual({ type: relates, fallback: true });
  });
});

describe('Affected services field', () => {
  it('is found by its schema, whatever its id', () => {
    const fields = [
      { id: 'summary', name: 'Summary' },
      { id: 'customfield_10039', name: 'Affected services', schema: { custom: AFFECTED_SERVICES_SCHEMA } },
    ];
    expect(findAffectedServicesField(fields)?.id).toBe('customfield_10039');
  });
  it('falls back to the field name', () => {
    expect(findAffectedServicesField([{ id: 'customfield_1', name: 'Affected services' }])?.id).toBe('customfield_1');
  });
  it('is absent on the dev site', () => {
    expect(findAffectedServicesField([{ id: 'summary', name: 'Summary' }])).toBeUndefined();
  });
});
