import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Checkbox, List, ListItem, DatePicker, ErrorMessage, Heading, HelperMessage, Inline, Label, LoadingButton,
  Lozenge, RadioGroup, SectionMessage, Select, Spinner, Stack, Text, Textfield, TimePicker,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import {
  ECONOMIC_LINES, nis2Asks, type Answer, type AnswerField, type EstimateGroup, type FormValues, type Nis2AnswerField,
  type Nis2NumberField, type NumberField, type TimeField,
} from '../app/form';
import { textFor } from '../app/regimeText';
import { PROVIDER_NAMES } from '../rules/nis2';
import { ECONOMIC_LINE_LABELS, INPUT_LABELS } from '../app/labels';
import { MEMBER_STATES } from '../app/model';
import type { PanelView } from '../app/panelView';
import { NOT_APPLICABLE_TEXT } from '../rules/recurring';
import type { VerdictKind } from '../rules/types';
import type { LinkOutcome } from '../resolvers';
import { GroupSection, RepeatsSection, ThresholdRow } from './group-sections';
import { DecisionBlock, GroupDecisionSummary } from './decision';
import { ErrorBox, FOOTER, ReadingNotes, resultLozenge, type Reply } from './shared';

const NOT_INCIDENT_TEXT = 'Cairn works on incidents in Jira Service Management spaces.';

const ANSWER_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
  { label: 'Not answered yet', value: 'unknown' },
];

const verdictLozenge = (kind: VerdictKind, regime: PanelView['regime']) => {
  const short = textFor(regime).short[kind];
  return kind === 'major' ? <Lozenge appearance="removed" isBold>{short}</Lozenge>
    : kind === 'not_major' ? <Lozenge appearance="default" isBold>{short}</Lozenge>
      : <Lozenge appearance="moved" isBold>{short}</Lozenge>;
};

// ------------------------------------------------------------------ form pieces

const FromJira = ({ show }: { show: boolean }) => (show ? <Lozenge appearance="information">from Jira</Lozenge> : null);

interface FieldProps {
  form: FormValues;
  setForm: (f: FormValues) => void;
  errors: Record<string, string>;
  readOnly: boolean;
}

const TimeInput = ({ field, label, help, fromJira, ...p }: FieldProps & { field: TimeField; label: string; help?: string; fromJira: string[] }) => {
  const v = p.form.times[field];
  const set = (part: 'date' | 'time', value: string) =>
    p.setForm({ ...p.form, times: { ...p.form.times, [field]: { ...v, [part]: value ?? '' } } });
  return (
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center">
        <Label labelFor={`${field}-date`}>{label}</Label>
        <FromJira show={fromJira.includes(field)} />
      </Inline>
      <Inline space="space.100">
        <Box xcss={{ width: '160px' }}>
          <DatePicker id={`${field}-date`} value={v.date || undefined} onChange={(d) => set('date', d)} isDisabled={p.readOnly}
            dateFormat="DD MMM YYYY" placeholder="Date" weekStartDay={1} isInvalid={!!p.errors[field]} />
        </Box>
        <Box xcss={{ width: '120px' }}>
          <TimePicker id={`${field}-time`} value={v.time || undefined} onChange={(t) => set('time', t)} isDisabled={p.readOnly}
            timeIsEditable timeFormat="HH:mm" placeholder="HH:mm" isInvalid={!!p.errors[field]} />
        </Box>
        {!p.readOnly && (v.date || v.time) && (
          <Button appearance="subtle" spacing="compact" onClick={() => p.setForm({ ...p.form, times: { ...p.form.times, [field]: { date: '', time: '' } } })}>
            Clear
          </Button>
        )}
      </Inline>
      {help && <HelperMessage>{help}</HelperMessage>}
      {p.errors[field] && <ErrorMessage>{p.errors[field]}</ErrorMessage>}
    </Stack>
  );
};

const AnswerInput = ({ field, label, help, ...p }: FieldProps & { field: AnswerField; label: string; help?: string }) => {
  const value = p.form.answers[field] === '' ? 'unknown' : p.form.answers[field];
  return (
    <Stack space="space.050">
      <Label labelFor={field}>{label}</Label>
      <RadioGroup name={field} options={ANSWER_OPTIONS} value={value} isDisabled={p.readOnly}
        onChange={(e) => {
          const raw = String(e.target.value ?? 'unknown');
          const answer: Answer = raw === 'yes' ? 'yes' : raw === 'no' ? 'no' : '';
          p.setForm({ ...p.form, answers: { ...p.form.answers, [field]: answer } });
        }} />
      {help && <HelperMessage>{help}</HelperMessage>}
    </Stack>
  );
};

const NumberInput = ({ field, label, ...p }: FieldProps & { field: NumberField; label: string }) => (
  <Stack space="space.050">
    <Label labelFor={field}>{label}</Label>
    <Box xcss={{ width: '220px' }}>
      <Textfield id={field} name={field} value={p.form.numbers[field]} isReadOnly={p.readOnly} isInvalid={!!p.errors[field]}
        onChange={(e) => p.setForm({ ...p.form, numbers: { ...p.form.numbers, [field]: String(e.target.value ?? '') } })} />
    </Box>
    {p.errors[field] && <ErrorMessage>{p.errors[field]}</ErrorMessage>}
  </Stack>
);

const Nis2Answer = ({ field, label, help, ...p }: FieldProps & { field: Nis2AnswerField; label: string; help?: string }) => {
  const value = p.form.nis2Answers[field] === '' ? 'unknown' : p.form.nis2Answers[field];
  return (
    <Stack space="space.050">
      <Label labelFor={`nis2-${field}`}>{label}</Label>
      <RadioGroup name={`nis2-${field}`} options={ANSWER_OPTIONS} value={value} isDisabled={p.readOnly}
        onChange={(e) => {
          const raw = String(e.target.value ?? 'unknown');
          const answer: Answer = raw === 'yes' ? 'yes' : raw === 'no' ? 'no' : '';
          p.setForm({ ...p.form, nis2Answers: { ...p.form.nis2Answers, [field]: answer } });
        }} />
      {help && <HelperMessage>{help}</HelperMessage>}
    </Stack>
  );
};

const Nis2Number = ({ field, label, help, ...p }: FieldProps & { field: Nis2NumberField; label: string; help?: string }) => (
  <Stack space="space.050">
    <Label labelFor={`nis2-${field}`}>{label}</Label>
    <Box xcss={{ width: '220px' }}>
      <Textfield id={`nis2-${field}`} name={`nis2-${field}`} value={p.form.nis2Numbers[field]} isReadOnly={p.readOnly}
        isInvalid={!!p.errors[`nis2.${field}`]}
        onChange={(e) => p.setForm({ ...p.form, nis2Numbers: { ...p.form.nis2Numbers, [field]: String(e.target.value ?? '') } })} />
    </Box>
    {help && <HelperMessage>{help}</HelperMessage>}
    {p.errors[`nis2.${field}`] && <ErrorMessage>{p.errors[`nis2.${field}`]}</ErrorMessage>}
  </Stack>
);

const EstimateBox = ({ group, label, ...p }: FieldProps & { group: EstimateGroup; label: string }) => (
  <Checkbox name={`estimate-${group}`} label={label} isChecked={p.form.estimates[group]} isDisabled={p.readOnly}
    onChange={(e) => p.setForm({ ...p.form, estimates: { ...p.form.estimates, [group]: !!e.target.checked } })} />
);

const Section = ({ title, article, children }: { title: string; article?: string; children: React.ReactNode }) => (
  <Stack space="space.150">
    <Inline space="space.100" alignBlock="center">
      <Heading size="xsmall">{title}</Heading>
      {article && <Text size="small">{article}</Text>}
    </Inline>
    {children}
  </Stack>
);

/** NIS2 questions (Implementing Regulation 2024/2690): Art. 3 always, Arts. 5 to 14 for the provider types in the profile. */
const Nis2Form = (p: FieldProps & { view: PanelView }) => {
  const f = { form: p.form, setForm: p.setForm, errors: p.errors, readOnly: p.readOnly };
  const types = p.view.nis2ProviderTypes;
  const ask = (field: Nis2NumberField | Nis2AnswerField) => nis2Asks(field, types);
  const n = p.form.nis2Answers;
  const anyAvailability = ['completeOutageMinutes', 'usersCompletelyUnavailable', 'limitedMinutes', 'usersLimited', 'slowResponseMinutes', 'weeklyUnavailableMinutes']
    .some((k) => ask(k as Nis2NumberField));
  return (
    <>
      <Section title="Scheduled interruptions" article="Art. 3(2)">
        <Nis2Answer {...f} field="scheduled" label={INPUT_LABELS['nis2.scheduled']}
          help="If yes, the incident is not significant. Answer no if only part of it was planned, and enter only the unplanned impact." />
      </Section>

      <Section title="General criteria" article="Art. 3(1)(a) to (e)">
        <Nis2Number {...f} field="directLossEUR" label={INPUT_LABELS['nis2.directLossEUR']}
          help="Recital 36: for example lost revenue, fines, compensation, replacing equipment. Not reputational damage. Compared with EUR 500 000 or 5 % of your annual turnover, whichever is lower." />
        <EstimateBox {...f} group="nis2Loss" label="This amount is an estimate" />
        <Nis2Answer {...f} field="tradeSecrets" label={INPUT_LABELS['nis2.tradeSecrets']} />
        <Nis2Answer {...f} field="death" label={INPUT_LABELS['nis2.death']} />
        <Nis2Answer {...f} field="healthDamage" label={INPUT_LABELS['nis2.healthDamage']} />
        <Nis2Answer {...f} field="maliciousAccess" label={INPUT_LABELS['nis2.maliciousAccess']}
          help="Art. 3(1)(e): capable of causing severe operational disruption." />
      </Section>

      {types.length === 0 && (
        <SectionMessage appearance="warning">
          <Text>Your provider type is not set in the entity profile, so Cairn cannot ask the questions of Arts. 5 to 14.
            A Jira admin can set it on the Cairn page of this space.</Text>
        </SectionMessage>
      )}

      {types.length > 0 && anyAvailability && (
        <Section title="Availability" article={`For: ${types.map((t) => PROVIDER_NAMES[t]).join(', ')}`}>
          {ask('usersInUnion') && <Nis2Number {...f} field="usersInUnion" label={INPUT_LABELS['nis2.usersInUnion']}
            help="Art. 3(3): users who contracted the service, or who accessed it in the last 6 months. Needed for the percentage tests." />}
          {ask('completeOutageMinutes') && <Nis2Number {...f} field="completeOutageMinutes" label={INPUT_LABELS['nis2.completeOutageMinutes']}
            help="Enter 0 if the service was never completely unavailable." />}
          {ask('usersCompletelyUnavailable') && <Nis2Number {...f} field="usersCompletelyUnavailable" label={INPUT_LABELS['nis2.usersCompletelyUnavailable']} />}
          {ask('slowResponseMinutes') && <Nis2Number {...f} field="slowResponseMinutes" label={INPUT_LABELS['nis2.slowResponseMinutes']}
            help="The longest continuous period. Enter 0 if it never happened." />}
          {ask('limitedMinutes') && <Nis2Number {...f} field="limitedMinutes" label={INPUT_LABELS['nis2.limitedMinutes']}
            help="The length of the period of limited availability. Enter 0 if none." />}
          {ask('usersLimited') && <Nis2Number {...f} field="usersLimited" label={INPUT_LABELS['nis2.usersLimited']} />}
          {ask('weeklyUnavailableMinutes') && <Nis2Number {...f} field="weeklyUnavailableMinutes" label={INPUT_LABELS['nis2.weeklyUnavailableMinutes']}
            help="Art. 14(b): the total time the trust service was unavailable within one calendar week." />}
          <EstimateBox {...f} group="nis2Users" label="User numbers are estimates (recital 32)" />
          <EstimateBox {...f} group="nis2Durations" label="Durations are estimates" />
        </Section>
      )}

      {types.length > 0 && (
        <Section title="Data and physical access">
          <Nis2Answer {...f} field="dataCompromised" label={INPUT_LABELS['nis2.dataCompromised']}
            help="Data stored, transmitted or processed, or the related services offered." />
          {ask('dataCompromisedMalicious') && n.dataCompromised !== 'no' && (
            <Nis2Answer {...f} field="dataCompromisedMalicious" label={INPUT_LABELS['nis2.dataCompromisedMalicious']} />
          )}
          {ask('usersDataImpacted') && n.dataCompromised !== 'no' && (
            <Nis2Number {...f} field="usersDataImpacted" label={INPUT_LABELS['nis2.usersDataImpacted']} />
          )}
          {ask('dnsMisconfigOnly') && n.dataCompromised === 'yes' && (
            <Nis2Answer {...f} field="dnsMisconfigOnly" label={INPUT_LABELS['nis2.dnsMisconfigOnly']}
              help="Art. 5(c): incorrect data for fewer than 1 000 domain names, and no more than 1 % of those you manage, because of misconfiguration, does not count." />
          )}
          {ask('dnsMisconfigDomains') && n.dataCompromised === 'yes' && n.dnsMisconfigOnly === 'yes' && (
            <>
              <Nis2Number {...f} field="dnsMisconfigDomains" label={INPUT_LABELS['nis2.dnsMisconfigDomains']} />
              <Nis2Number {...f} field="domainsManaged" label={INPUT_LABELS['nis2.domainsManaged']} />
            </>
          )}
          {ask('physicalAccessCompromised') && <Nis2Answer {...f} field="physicalAccessCompromised" label={INPUT_LABELS['nis2.physicalAccessCompromised']}
            help="Data centres: physical access to a data centre you operate (Art. 8(d)). Trust services: a restricted area with network and information systems, or its protection (Art. 14(d))." />}
        </Section>
      )}
    </>
  );
};

const IncidentForm = (p: FieldProps & { view: PanelView; onSave: () => void; onCancel?: () => void; saving: boolean }) => {
  const f = { form: p.form, setForm: p.setForm, errors: p.errors, readOnly: p.readOnly };
  const zone = p.view.timeZone;
  const nis2 = p.view.regime === 'nis2';
  return (
    <Stack space="space.300">
      <Text>Times are in {zone}, the time zone in the entity profile. Leave anything you do not know yet empty: Cairn
        treats it as unknown and never guesses.</Text>

      <Section title="When" article={nis2 ? undefined : 'Art. 3(1)'}>
        <TimeInput {...f} field="occurredAt" label={INPUT_LABELS.occurredAt} fromJira={p.view.fromJira} />
        <TimeInput {...f} field="detectedAt" label={INPUT_LABELS.detectedAt} fromJira={p.view.fromJira}
          help="Used for the duration only if the occurrence time is unknown." />
        <TimeInput {...f} field="awareAt" label={INPUT_LABELS.awareAt} fromJira={p.view.fromJira}
          help={nis2 ? 'For your records. The NIS2 deadlines run from when a person confirms the incident as significant (our reading R-17).'
            : 'Starts the 24-hour limit for the initial notification (2025/301 Art. 5(1)(a)).'} />
        <TimeInput {...f} field="resolvedAt" label={INPUT_LABELS.resolvedAt} fromJira={p.view.fromJira}
          help="Empty while the incident is ongoing: Cairn measures up to now and marks it as an estimate." />
        <EstimateBox {...f} group="times" label="These times are estimates" />
      </Section>

      {nis2 && <Nis2Form {...f} view={p.view} />}

      {!nis2 && <>
      <Section title="Critical services" article="Art. 6">
        <AnswerInput {...f} field="criticalA" label="(a) Affects ICT services or systems that support critical or important functions?" />
        <AnswerInput {...f} field="criticalB" label="(b) Affects financial services that need authorisation or registration, or are supervised?" />
        <AnswerInput {...f} field="criticalC" label="(c) Is a successful, malicious and unauthorised access to your systems?"
          help="This decides whether critical services are affected. The data-loss question in the Data section (Art. 9(5)(b)) is separate: answer it there too." />
      </Section>

      <Section title="Clients, counterparts and transactions" article="Art. 9(1)">
        <NumberInput {...f} field="clientsAffected" label={INPUT_LABELS.clientsAffected} />
        <NumberInput {...f} field="clientsTotalForService" label={INPUT_LABELS.clientsTotalForService} />
        <NumberInput {...f} field="counterpartiesAffected" label={INPUT_LABELS.counterpartiesAffected} />
        <NumberInput {...f} field="counterpartiesTotalForService" label={INPUT_LABELS.counterpartiesTotalForService} />
        <AnswerInput {...f} field="relevantClientsAffected" label={INPUT_LABELS.relevantClientsAffected} />
        <EstimateBox {...f} group="clients" label="Client and counterpart figures are estimates" />
        <NumberInput {...f} field="transactionsAffected" label={INPUT_LABELS.transactionsAffected} />
        <NumberInput {...f} field="transactionsDailyAvg" label={INPUT_LABELS.transactionsDailyAvg} />
        <NumberInput {...f} field="transactionValueAffectedEUR" label={INPUT_LABELS.transactionValueAffectedEUR} />
        <NumberInput {...f} field="transactionValueDailyAvgEUR" label={INPUT_LABELS.transactionValueDailyAvgEUR} />
        <EstimateBox {...f} group="transactions" label="Transaction figures are estimates" />
      </Section>

      <Section title="Reputation" article="Art. 9(2)">
        <AnswerInput {...f} field="repMedia" label={INPUT_LABELS['reputational.media']} />
        <AnswerInput {...f} field="repComplaints" label={INPUT_LABELS['reputational.complaints']} />
        <AnswerInput {...f} field="repRegulatory" label={INPUT_LABELS['reputational.regulatory']} />
        <AnswerInput {...f} field="repClientLoss" label={INPUT_LABELS['reputational.clientLoss']} />
      </Section>

      <Section title="Service downtime" article="Art. 9(3)(b)">
        <AnswerInput {...f} field="downtimeOnCriticalService" label={INPUT_LABELS.downtimeOnCriticalService}
          help="Only downtime on ICT services that support critical or important functions counts." />
        <TimeInput {...f} field="downtimeStart" label={INPUT_LABELS.downtimeStart} fromJira={p.view.fromJira} />
        <TimeInput {...f} field="downtimeEnd" label={INPUT_LABELS.downtimeEnd} fromJira={p.view.fromJira} />
      </Section>

      <Section title="Member States" article="Art. 9(4)">
        <Stack space="space.050">
          <Label labelFor="memberStates">{INPUT_LABELS.memberStatesImpacted}</Label>
          <Select inputId="memberStates" isMulti isDisabled={p.readOnly} placeholder="Not answered yet"
            options={MEMBER_STATES.map((m) => ({ label: `${m.name} (${m.code})`, value: m.code }))}
            value={p.form.memberStates.map((c) => ({ label: `${MEMBER_STATES.find((m) => m.code === c)?.name ?? c} (${c})`, value: c }))}
            onChange={(opts: { value: string }[] | null) => p.setForm({ ...p.form, memberStates: (opts ?? []).map((o) => o.value) })} />
          <HelperMessage>Include your own Member State. Leave empty if you have not checked yet.</HelperMessage>
        </Stack>
      </Section>

      <Section title="Data" article="Art. 9(5)">
        <AnswerInput {...f} field="dataLossCIA" label={INPUT_LABELS['dataLoss.adverseCIAImpact']}
          help="An impact on the availability, authenticity, integrity or confidentiality of data (Art. 5)." />
        <AnswerInput {...f} field="maliciousAccess" label={INPUT_LABELS['dataLoss.maliciousAccess']}
          help="A materiality threshold, separate from the Art. 6(c) question above. Not covered by (a). With critical services affected, this alone makes the incident major (Art. 8(1)(a))." />
      </Section>

      <Section title="Costs and losses in EUR" article="Art. 7, Art. 9(6)">
        {ECONOMIC_LINES.map((l) => (
          <Stack key={l} space="space.050">
            <Label labelFor={`economic-${l}`}>{ECONOMIC_LINE_LABELS[l]}</Label>
            <Box xcss={{ width: '220px' }}>
              <Textfield id={`economic-${l}`} name={`economic-${l}`} value={p.form.economic[l]} isReadOnly={p.readOnly}
                isInvalid={!!p.errors[`economic.${l}`]}
                onChange={(e) => p.setForm({ ...p.form, economic: { ...p.form.economic, [l]: String(e.target.value ?? '') } })} />
            </Box>
            {p.errors[`economic.${l}`] && <ErrorMessage>{p.errors[`economic.${l}`]}</ErrorMessage>}
          </Stack>
        ))}
        <HelperMessage>Gross amounts; Cairn adds the lines up (Art. 7(4)). Leave all empty if not known yet.</HelperMessage>
        <EstimateBox {...f} group="economic" label="These amounts are estimates" />
      </Section>
      </>}

      {!p.readOnly && (
        <Inline space="space.100" alignBlock="center">
          <LoadingButton appearance="primary" isLoading={p.saving} onClick={p.onSave}>Save inputs</LoadingButton>
          {p.onCancel && <Button appearance="subtle" onClick={p.onCancel}>Cancel</Button>}
        </Inline>
      )}
    </Stack>
  );
};

// ------------------------------------------------------------------ the panel

const App = () => {
  const [view, setView] = useState<PanelView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormValues | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [repeatsVersion, setRepeatsVersion] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const accept = (v: PanelView) => {
    setView(v);
    setForm(v.form);
    setFieldErrors({});
  };

  const load = async () => {
    setLoadError(null);
    try {
      const r = (await invoke('getPanel')) as Reply<PanelView>;
      if (r.ok) accept(r.data);
      else setLoadError(r.error);
    } catch {
      setLoadError('Cairn could not load. Check your connection and retry.');
    }
  };

  useEffect(() => { void load(); }, []);

  const run = async (key: string, fn: string, payload: object, success: string, after?: () => void) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const r = (await invoke(fn, payload as Record<string, unknown>)) as Reply<PanelView>;
      if (r.ok) {
        accept(r.data);
        setNotice(success);
        after?.();
      } else {
        setError(r.error);
        if (r.fieldErrors) setFieldErrors(r.fieldErrors);
      }
    } catch {
      setError('Cairn could not reach its backend. Nothing was saved. Retry.');
    } finally {
      setBusy(null);
    }
  };

  const loadDemo = async () => {
    setBusy('demo'); setError(null); setNotice(null);
    try {
      const r = (await invoke('loadDemo')) as Reply<unknown>;
      if (!r.ok) { setError(r.error); return; }
      const p = (await invoke('getPanel')) as Reply<PanelView>;
      if (p.ok) accept(p.data);
      setNotice('Demo scenario loaded in this space. Open the Cairn page of this space to see the groups, or open any work item labelled cairn-demo.');
    } catch {
      setError('Cairn could not reach its backend. Retry.');
    } finally { setBusy(null); }
  };

  if (loadError) return <ErrorBox title="Cairn could not load" message={loadError} onRetry={load} />;
  if (!view || !form) return <Inline alignInline="center"><Spinner label="Loading Cairn" /></Inline>;

  if (view.mode === 'not_jsm') {
    return <SectionMessage appearance="information"><Text>{NOT_INCIDENT_TEXT}</Text></SectionMessage>;
  }
  if (view.mode === 'not_incident') {
    return (
      <SectionMessage appearance="information">
        <Text>{NOT_INCIDENT_TEXT}</Text>
        <Text>This work item is a "{view.workTypeName}". A space admin can choose which work types count as incidents
          on the Cairn page of this space.</Text>
      </SectionMessage>
    );
  }

  const readOnly = !view.canEdit;
  const v = view.verdict;
  const nis2 = view.regime === 'nis2';
  const t = textFor(view.regime);

  return (
    <Stack space="space.300">
      {!view.profileSaved && (
        <SectionMessage appearance="warning" title="Entity profile not saved">
          <Text>Cairn is using the defaults: a payment institution in Germany, time zone Europe/Berlin. A Jira admin can
            save the real profile on the Cairn page of this space.</Text>
        </SectionMessage>
      )}
      {!view.recurringApplies && (
        <SectionMessage appearance="information"><Text>{NOT_APPLICABLE_TEXT}</Text></SectionMessage>
      )}
      {readOnly && (
        <SectionMessage appearance="information">
          <Text>You can view this classification. To change it, you need permission to edit this work item.</Text>
        </SectionMessage>
      )}
      {error && <ErrorBox message={error} />}
      {notice && <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage>}

      {!view.hasStored && !editing && (
        <Stack space="space.150">
          <Heading size="small">{nis2 ? 'NIS2 classification' : 'DORA classification'}</Heading>
          <Text>Cairn checks this incident against {t.checksLine}. You answer the questions; Cairn shows which
            {nis2 ? ' criteria' : ' thresholds'} are met. A person confirms the result.</Text>
          {view.service.names.length > 0 && (
            <Text>Affected service: {view.service.names.join(', ')} (from Jira {view.service.source === 'components' ? 'components' : 'Affected services'})</Text>
          )}
          {!readOnly && <Inline><Button appearance="primary" onClick={() => setEditing(true)}>Classify this incident</Button></Inline>}
          {view.canLoadDemo && (
            <Stack space="space.100">
              <Text>New to Cairn? As a space admin you can load the demo scenario: 7 incidents and 2 Problems in this
                space, labelled cairn-demo, including a group of three that together meet DORA Art. 8(2). "Remove demo
                data" on the Cairn page of this space deletes exactly those work items.
                {nis2 ? ' The demo also has NIS2 inputs for a cloud computing service provider with EUR 2 000 000 turnover.' : ''}</Text>
              <Inline>
                <LoadingButton isLoading={busy === 'demo'} onClick={() => void loadDemo()}>Load demo scenario</LoadingButton>
              </Inline>
            </Stack>
          )}
        </Stack>
      )}

      {v && (
        <Stack space="space.150">
          <Inline space="space.100" alignBlock="center">
            {verdictLozenge(v.kind, view.regime)}
            <Heading size="small">{v.headline}</Heading>
          </Inline>
          <Text>{v.reason}</Text>
          {view.group && <Text weight="medium">{view.group.line}</Text>}
          {v.estimate && <Text size="small">Some figures are estimates, so this may change.</Text>}
          {v.missing.length > 0 && (
            <Stack space="space.050">
              <Text>To decide, Cairn needs:</Text>
              <List type="unordered">{v.missing.map((m) => <ListItem key={m}>{m}</ListItem>)}</List>
            </Stack>
          )}
          {view.service.names.length > 0 && (
            <Text size="small">Affected service: {view.service.names.join(', ')} (from Jira)</Text>
          )}
          <DecisionBlock d={view} cairnKind={v.kind} zone={view.timeZone} readOnly={readOnly} busy={busy}
            act={(key, fn, payload, success, after) => { void run(key, fn, payload, success, after); }}
            actions={{ confirm: 'confirm', withdraw: 'withdraw', mark: 'markSubmitted', undo: 'undoSubmitted' }}
            payload={{}} keyPrefix="" subject="This incident" />
        </Stack>
      )}

      {view.group && (
        <GroupSection group={view.group} currentKey={view.issueKey} canUnlink={view.canLinkProblem}
          decision={<GroupDecisionSummary group={view.group} zone={view.timeZone} />}
          blockedReason={view.linkBlockedReason} busy={busy === 'unlink'}
          onUnlink={readOnly ? undefined : () => run('unlink', 'unlinkProblem', {}, 'Removed from the group. The link to the Problem is gone.',
            () => setRepeatsVersion((n) => n + 1))} />
      )}

      {v && (
        <Stack space="space.200">
          <Heading size="xsmall">{nis2 ? 'Criteria (Implementing Regulation 2024/2690, Arts. 3 to 14)' : 'Materiality thresholds (Art. 9)'}</Heading>
          {!nis2 && (
            <Inline space="space.100" alignBlock="center">
              {resultLozenge(v.criticalServices)}
              <Text weight="medium">Critical services affected</Text>
              <Text size="small">Art. 6, required by Art. 8(1)</Text>
            </Inline>
          )}
          {v.thresholds.map((t) => <ThresholdRow key={t.id} t={t} />)}
        </Stack>
      )}

      <RepeatsSection issueKey={view.issueKey} version={repeatsVersion} onLinked={(o: LinkOutcome) => {
        accept(o.view);
        setRepeatsVersion((n) => n + 1);
        const what = o.created ? `Created Problem ${o.problemKey} and linked ${o.linked.join(', ')} to it.` : `Linked ${o.linked.join(', ')} under ${o.problemKey}.`;
        setNotice(o.linked.length ? `${what} Cairn checked the group against ${t.groupRule}.` : null);
        setError(o.failed.length
          ? `Not everything was linked: ${o.failed.map((f) => `${f.key} (${f.error})`).join('; ')}. Retry for those incidents.`
          : null);
      }} />

      {view.readings.length > 0 && (
        <Stack space="space.100">
          <Heading size="xsmall">Our readings</Heading>
          <ReadingNotes notes={view.readings} />
        </Stack>
      )}

      {view.hasStored && !editing && (
        <Inline>
          <Button onClick={() => { setForm(view.form); setEditing(true); setNotice(null); }}>
            {readOnly ? 'Show inputs' : 'Edit inputs'}
          </Button>
        </Inline>
      )}

      {editing && (
        <Stack space="space.200">
          <Heading size="small">Incident inputs</Heading>
          {Object.keys(fieldErrors).length > 0 && <ErrorMessage>Some inputs need fixing. See the messages below.</ErrorMessage>}
          <IncidentForm view={view} form={form} setForm={setForm} errors={fieldErrors} readOnly={readOnly} saving={busy === 'save'}
            onSave={() => run('save', 'saveInputs', { values: form }, 'Inputs saved. The verdict below uses them.', () => setEditing(false))}
            onCancel={() => { setForm(view.form); setFieldErrors({}); setEditing(false); }} />
        </Stack>
      )}

      {view.canDeleteRecord && !editing && (
        <Stack space="space.075">
          {!confirmDelete ? (
            <Inline>
              <Button appearance="subtle" spacing="compact" onClick={() => { setConfirmDelete(true); setNotice(null); }}>Delete Cairn data for this work item</Button>
            </Inline>
          ) : (
            <Stack space="space.075">
              <Text>Delete all of Cairn's inputs, the verdict confirmation and the sent marks on {view.issueKey}? The audit log keeps a record that you did this. This cannot be undone.</Text>
              <Inline space="space.100">
                <LoadingButton appearance="danger" spacing="compact" isLoading={busy === 'delete'}
                  onClick={() => run('delete', 'deleteRecord', {}, `Cairn's data was deleted from ${view.issueKey}.`, () => { setConfirmDelete(false); setEditing(false); })}>
                  Delete
                </LoadingButton>
                <Button appearance="subtle" spacing="compact" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </Inline>
            </Stack>
          )}
          <Text size="small">Space admins only.</Text>
        </Stack>
      )}

      <Text size="small">{FOOTER}</Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
