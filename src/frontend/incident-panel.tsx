import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Checkbox, List, ListItem, DatePicker, ErrorMessage, Heading, HelperMessage, Inline, Label, LoadingButton,
  Lozenge, RadioGroup, SectionMessage, Select, Spinner, Stack, Text, TextArea, Textfield, TimePicker, User,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import {
  ECONOMIC_LINES, type Answer, type AnswerField, type EstimateGroup, type FormValues, type LocalDateTime, type NumberField, type TimeField,
} from '../app/form';
import { ECONOMIC_LINE_LABELS, INPUT_LABELS } from '../app/labels';
import { MEMBER_STATES } from '../app/model';
import type { ClockView, PanelView } from '../app/panelView';
import { NOT_APPLICABLE_TEXT } from '../rules/recurring';
import type { VerdictKind } from '../rules/types';
import type { LinkOutcome } from '../resolvers';
import { GroupSection, RepeatsSection, ThresholdRow } from './group-sections';
import { ErrorBox, FOOTER, ReadingNotes, resultLozenge, type Reply } from './shared';

type ReportKind = 'initial' | 'intermediate' | 'final';

const NOT_INCIDENT_TEXT = 'Cairn works on incidents in Jira Service Management spaces.';

const ANSWER_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
  { label: 'Not answered yet', value: 'unknown' },
];

const VERDICT_NAMES: Record<VerdictKind, string> = {
  major: 'Major incident',
  not_major: 'Not major on its own',
  insufficient: 'Not enough data',
};

const verdictLozenge = (kind: VerdictKind) =>
  kind === 'major' ? <Lozenge appearance="removed" isBold>Major</Lozenge>
    : kind === 'not_major' ? <Lozenge appearance="default" isBold>Not major</Lozenge>
      : <Lozenge appearance="moved" isBold>Not enough data</Lozenge>;

const clockLozenge = (s: ClockView['status']) => ({
  not_started: <Lozenge appearance="default">not started</Lozenge>,
  pending: <Lozenge appearance="inprogress">running</Lozenge>,
  due_soon: <Lozenge appearance="moved">due within the hour</Lozenge>,
  overdue: <Lozenge appearance="removed">overdue</Lozenge>,
  submitted: <Lozenge appearance="success">marked as sent</Lozenge>,
}[s]);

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

const IncidentForm = (p: FieldProps & { view: PanelView; onSave: () => void; onCancel?: () => void; saving: boolean }) => {
  const f = { form: p.form, setForm: p.setForm, errors: p.errors, readOnly: p.readOnly };
  const zone = p.view.timeZone;
  return (
    <Stack space="space.300">
      <Text>Times are in {zone}, the time zone in the entity profile. Leave anything you do not know yet empty: Cairn
        treats it as unknown and never guesses.</Text>

      <Section title="When" article="Art. 3(1)">
        <TimeInput {...f} field="occurredAt" label={INPUT_LABELS.occurredAt} fromJira={p.view.fromJira} />
        <TimeInput {...f} field="detectedAt" label={INPUT_LABELS.detectedAt} fromJira={p.view.fromJira}
          help="Used for the duration only if the occurrence time is unknown." />
        <TimeInput {...f} field="awareAt" label={INPUT_LABELS.awareAt} fromJira={p.view.fromJira}
          help="Starts the 24-hour limit for the initial notification (2025/301 Art. 5(1)(a))." />
        <TimeInput {...f} field="resolvedAt" label={INPUT_LABELS.resolvedAt} fromJira={p.view.fromJira}
          help="Empty while the incident is ongoing: Cairn measures up to now and marks it as an estimate." />
        <EstimateBox {...f} group="times" label="These times are estimates" />
      </Section>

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

      {!p.readOnly && (
        <ButtonGroup>
          <LoadingButton appearance="primary" isLoading={p.saving} onClick={p.onSave}>Save inputs</LoadingButton>
          {p.onCancel && <Button appearance="subtle" onClick={p.onCancel}>Cancel</Button>}
        </ButtonGroup>
      )}
    </Stack>
  );
};

// ------------------------------------------------------------------ result pieces

interface MarkForm {
  kind: ReportKind;
  sentAt: LocalDateTime;
}

const MarkSentForm = ({ form, setForm, classifiedLabel, zone, busy, onSave, onCancel }: {
  form: MarkForm; setForm: (f: MarkForm) => void; classifiedLabel?: string; zone: string; busy: boolean;
  onSave: () => void; onCancel: () => void;
}) => (
  <Stack space="space.075">
    <Label labelFor={`sent-${form.kind}-date`}>When was it sent? ({zone})</Label>
    <Inline space="space.100">
      <Box xcss={{ width: '160px' }}>
        <DatePicker id={`sent-${form.kind}-date`} value={form.sentAt.date || undefined} dateFormat="DD MMM YYYY" weekStartDay={1}
          onChange={(d) => setForm({ ...form, sentAt: { ...form.sentAt, date: d ?? '' } })} />
      </Box>
      <Box xcss={{ width: '120px' }}>
        <TimePicker id={`sent-${form.kind}-time`} value={form.sentAt.time || undefined} timeIsEditable timeFormat="HH:mm" placeholder="HH:mm"
          onChange={(t) => setForm({ ...form, sentAt: { ...form.sentAt, time: t ?? '' } })} />
      </Box>
    </Inline>
    <HelperMessage>
      Filled in with now. You can enter an earlier time, but not a future one, and not before the classification was
      confirmed{classifiedLabel ? ` (${classifiedLabel})` : ''}. The next deadline runs from this time.
    </HelperMessage>
    <ButtonGroup>
      <LoadingButton appearance="primary" spacing="compact" isLoading={busy} onClick={onSave}>Save sent time</LoadingButton>
      <Button appearance="subtle" spacing="compact" onClick={onCancel}>Cancel</Button>
    </ButtonGroup>
  </Stack>
);

const ClockRow = ({ c, zone, busy, onMark, onUndo, markForm }: {
  c: ClockView; zone: string; busy: string | null; onMark: () => void; onUndo: () => void; markForm?: React.ReactNode;
}) => (
  <Stack space="space.050">
    <Inline space="space.100" alignBlock="center">
      {clockLozenge(c.status)}
      <Text weight="medium">{c.title}</Text>
      {c.basis && <Text size="small">{c.basis}</Text>}
    </Inline>
    {c.dueLabel && <Text>Due {c.dueLabel} ({zone}){c.rawDueLabel ? `, moved from ${c.rawDueLabel}` : ''}</Text>}
    {c.submittedLabel && (
      <Text>Sent {c.submittedLabel}{c.submittedCount && c.submittedCount > 1 ? ` (${c.submittedCount} reports so far)` : ''}{c.markedLabel ? `, marked on ${c.markedLabel}` : ''}</Text>
    )}
    {c.notes.map((n, i) => <Text key={i} size="small">{n}</Text>)}
    {markForm}
    {!markForm && (c.canMark || c.canUndo) && (
      <ButtonGroup>
        {c.canMark && (
          <LoadingButton spacing="compact" isLoading={busy === `mark-${c.kind}`} onClick={onMark}>
            {c.kind === 'intermediate' && c.submittedCount ? 'Mark updated report as sent' : 'Mark as sent'}
          </LoadingButton>
        )}
        {c.canUndo && (
          <LoadingButton spacing="compact" appearance="subtle" isLoading={busy === `undo-${c.kind}`} onClick={onUndo}>Undo</LoadingButton>
        )}
      </ButtonGroup>
    )}
  </Stack>
);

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
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [markForm, setMarkForm] = useState<MarkForm | null>(null);
  const [repeatsVersion, setRepeatsVersion] = useState(0);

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
          <Heading size="small">DORA classification</Heading>
          <Text>Cairn checks this incident against the DORA major-incident criteria (Delegated Regulation 2024/1772,
            Art. 8 and 9). You answer the questions; Cairn shows which thresholds are met. A person confirms the result.</Text>
          {view.service.names.length > 0 && (
            <Text>Affected service: {view.service.names.join(', ')} (from Jira {view.service.source === 'components' ? 'components' : 'Affected services'})</Text>
          )}
          {!readOnly && <Inline><Button appearance="primary" onClick={() => setEditing(true)}>Classify this incident</Button></Inline>}
        </Stack>
      )}

      {v && (
        <Stack space="space.150">
          <Inline space="space.100" alignBlock="center">
            {verdictLozenge(v.kind)}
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
          {view.confirmation && (
            <Stack space="space.075">
              {view.confirmation.against ? (
                <Stack space="space.050">
                  <Inline space="space.050" alignBlock="center">
                    <Text>Confirmed by</Text>
                    {view.confirmation.by ? <User accountId={view.confirmation.by} /> : <Text>a person</Text>}
                    <Text>against Cairn's reading: {view.confirmation.reason}</Text>
                  </Inline>
                  <Text size="small">Confirmed as "{VERDICT_NAMES[view.confirmation.verdict]}" on {view.confirmation.atLabel}.
                    Cairn's reading was "{VERDICT_NAMES[view.confirmation.cairnVerdict]}". The deadlines follow the confirmed verdict.</Text>
                </Stack>
              ) : (
                <Inline space="space.050" alignBlock="center">
                  <Text>Confirmed as "{VERDICT_NAMES[view.confirmation.verdict]}" by</Text>
                  {view.confirmation.by ? <User accountId={view.confirmation.by} /> : <Text>a person</Text>}
                  <Text>on {view.confirmation.atLabel}.</Text>
                </Inline>
              )}
              {!view.confirmation.matchesCurrent && (
                <SectionMessage appearance="warning">
                  <Text>The inputs changed after this was confirmed. Cairn now suggests "{v.headline}". Confirm again if you agree.</Text>
                </SectionMessage>
              )}
            </Stack>
          )}
          {!overrideOpen && (view.canConfirm || view.canOverride || (view.confirmation && !readOnly)) && (
            <Stack space="space.075">
              <ButtonGroup>
                {view.canConfirm && (
                  <LoadingButton appearance="primary" isLoading={busy === 'confirm'}
                    onClick={() => run('confirm', 'confirm', { expected: v.kind }, v.kind === 'major'
                      ? 'Confirmed as a major incident. The reporting clocks are running.'
                      : 'Confirmed as not major on its own.')}>
                    {view.confirmation?.against && view.confirmation.matchesCurrent ? "Confirm Cairn's verdict instead" : 'Confirm classification'}
                  </LoadingButton>
                )}
                {view.canOverride && view.overrideTo && (
                  <Button appearance="subtle" onClick={() => { setReason(''); setOverrideOpen(true); setNotice(null); }}>
                    Confirm "{VERDICT_NAMES[view.overrideTo]}" instead
                  </Button>
                )}
                {view.confirmation && !readOnly && (
                  <LoadingButton appearance="subtle" isLoading={busy === 'withdraw'}
                    onClick={() => run('withdraw', 'withdraw', {}, 'Confirmation withdrawn.')}>
                    Withdraw confirmation
                  </LoadingButton>
                )}
              </ButtonGroup>
              {(view.canConfirm || view.canOverride) && (
                <Text size="small">Cairn suggests, you decide. Confirming records your name and the time.</Text>
              )}
            </Stack>
          )}
          {overrideOpen && view.overrideTo && (
            <Stack space="space.100">
              <Text>You are confirming "{VERDICT_NAMES[view.overrideTo]}". Cairn's reading is "{v.headline}".
                {view.overrideTo === 'major'
                  ? ' The reporting deadlines start when you confirm.'
                  : ' No reporting deadlines run for this incident on its own.'}</Text>
              <Label labelFor="override-reason">Why do you disagree with Cairn's reading? (required)</Label>
              <TextArea id="override-reason" name="override-reason" value={reason} minimumRows={3} maxLength={1000} isRequired
                onChange={(e) => setReason(String(e.target.value ?? ''))} />
              <HelperMessage>Saved with your name and the time, and shown on this panel.</HelperMessage>
              <ButtonGroup>
                <LoadingButton appearance="primary" isLoading={busy === 'override'} isDisabled={!reason.trim()}
                  onClick={() => run('override', 'confirm', { expected: v.kind, override: { verdict: view.overrideTo, reason } },
                    view.overrideTo === 'major'
                      ? "Confirmed as a major incident against Cairn's reading. The reporting clocks are running."
                      : "Confirmed as not major on its own, against Cairn's reading.",
                    () => setOverrideOpen(false))}>
                  Confirm against Cairn's reading
                </LoadingButton>
                <Button appearance="subtle" onClick={() => setOverrideOpen(false)}>Cancel</Button>
              </ButtonGroup>
            </Stack>
          )}
        </Stack>
      )}

      {view.clocks && (
        <Stack space="space.200">
          <Heading size="xsmall">Reporting deadlines (Delegated Regulation 2025/301, Art. 5)</Heading>
          {view.clocks.map((c) => (
            <ClockRow key={c.kind} c={c} zone={view.timeZone} busy={busy}
              onMark={() => { setNotice(null); setMarkForm({ kind: c.kind as ReportKind, sentAt: view.nowLocal }); }}
              onUndo={() => run(`undo-${c.kind}`, 'undoSubmitted', { kind: c.kind as ReportKind }, 'Mark removed.')}
              markForm={markForm?.kind === c.kind ? (
                <MarkSentForm form={markForm} setForm={setMarkForm} classifiedLabel={view.classifiedLabel} zone={view.timeZone}
                  busy={busy === `mark-${c.kind}`} onCancel={() => setMarkForm(null)}
                  onSave={() => run(`mark-${c.kind}`, 'markSubmitted', { kind: markForm.kind, sentAt: markForm.sentAt },
                    `${c.title} marked as sent.`, () => setMarkForm(null))} />
              ) : undefined} />
          ))}
          <Text size="small">Cairn does not send anything to regulators. "Mark as sent" records when you sent the report.</Text>
        </Stack>
      )}

      {view.group && (
        <GroupSection group={view.group} currentKey={view.issueKey} canUnlink={view.canLinkProblem}
          blockedReason={view.linkBlockedReason} busy={busy === 'unlink'}
          onUnlink={readOnly ? undefined : () => run('unlink', 'unlinkProblem', {}, 'Removed from the group. The link to the Problem is gone.',
            () => setRepeatsVersion((n) => n + 1))} />
      )}

      {v && (
        <Stack space="space.200">
          <Heading size="xsmall">Materiality thresholds (Art. 9)</Heading>
          <Inline space="space.100" alignBlock="center">
            {resultLozenge(v.criticalServices)}
            <Text weight="medium">Critical services affected</Text>
            <Text size="small">Art. 6, required by Art. 8(1)</Text>
          </Inline>
          {v.thresholds.map((t) => <ThresholdRow key={t.id} t={t} />)}
        </Stack>
      )}

      <RepeatsSection issueKey={view.issueKey} version={repeatsVersion} onLinked={(o: LinkOutcome) => {
        accept(o.view);
        setRepeatsVersion((n) => n + 1);
        const what = o.created ? `Created Problem ${o.problemKey} and linked ${o.linked.join(', ')} to it.` : `Linked ${o.linked.join(', ')} under ${o.problemKey}.`;
        setNotice(o.linked.length ? `${what} Cairn checked the group against Art. 8(2).` : null);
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

      <Text size="small">{FOOTER}</Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
