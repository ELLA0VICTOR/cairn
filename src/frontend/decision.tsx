// Confirm, override with a reason, withdraw, and the reporting clocks with "Mark as sent".
// One component for a single incident (panel) and for a recurring group (project page group card).
import React, { useState } from 'react';
import {
  Box, Button, DatePicker, Heading, HelperMessage, Inline, Label, LoadingButton, Lozenge, SectionMessage,
  Stack, Text, TextArea, TimePicker, User,
} from '@forge/react';
import type { LocalDateTime } from '../app/form';
import { router } from '@forge/bridge';
import type { GroupView } from '../app/groups';
import type { ClockView, DecisionView } from '../app/panelView';
import { textFor } from '../app/regimeText';
import type { VerdictKind } from '../rules/types';

export type ReportKind = 'initial' | 'intermediate' | 'final';

/** Verdict names for the regime in the entity profile ("Major incident" / "Significant incident"). */
const namesFor = (d: { regime?: DecisionView['regime'] }) => textFor(d.regime).verdicts;

export const clockLozenge = (s: ClockView['status']) => ({
  not_started: <Lozenge appearance="default">not started</Lozenge>,
  pending: <Lozenge appearance="inprogress">running</Lozenge>,
  due_soon: <Lozenge appearance="moved">due within the hour</Lozenge>,
  overdue: <Lozenge appearance="removed">overdue</Lozenge>,
  submitted: <Lozenge appearance="success">marked as sent</Lozenge>,
}[s]);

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
    <Inline space="space.100" alignBlock="center">
      <LoadingButton appearance="primary" spacing="compact" isLoading={busy} onClick={onSave}>Save sent time</LoadingButton>
      <Button appearance="subtle" spacing="compact" onClick={onCancel}>Cancel</Button>
    </Inline>
  </Stack>
);

export const ClockRow = ({ c, zone, busy, onMark, onUndo, markForm }: {
  c: ClockView; zone: string; busy?: boolean; onMark?: () => void; onUndo?: () => void; markForm?: React.ReactNode;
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
    {!markForm && onMark && onUndo && (c.canMark || c.canUndo) && (
      <Inline space="space.100" alignBlock="center">
        {c.canMark && (
          <LoadingButton spacing="compact" isLoading={!!busy} onClick={onMark}>
            {c.kind === 'intermediate' && c.submittedCount ? 'Mark updated report as sent' : 'Mark as sent'}
          </LoadingButton>
        )}
        {c.canUndo && <Button spacing="compact" appearance="subtle" onClick={onUndo}>Undo</Button>}
      </Inline>
    )}
  </Stack>
);

type DecisionCore = Omit<DecisionView, 'readings' | 'cairnKind' | 'canEdit'>;

export const ConfirmedLine = ({ d, subject }: { d: DecisionCore; subject: string }) => {
  const c = d.confirmation;
  if (!c) return null;
  if (c.otherRegime) {
    const then = textFor(c.otherRegime);
    return (
      <Text>{subject} was confirmed as "{then.verdicts[c.verdict]}" under the {c.otherRegime === 'nis2' ? 'NIS2' : 'DORA'} rules
        on {c.atLabel}. The entity profile now uses {d.regime === 'nis2' ? 'NIS2' : 'DORA'}, so that confirmation no longer
        counts and no deadline runs from it.</Text>
    );
  }
  const VERDICT_NAMES = namesFor(d);
  return c.against ? (
    <Stack space="space.050">
      <Inline space="space.050" alignBlock="center">
        <Text>Confirmed by</Text>
        {c.by ? <User accountId={c.by} /> : <Text>a person</Text>}
        <Text>against Cairn's reading: {c.reason}</Text>
      </Inline>
      <Text size="small">{subject} confirmed as "{VERDICT_NAMES[c.verdict]}" on {c.atLabel}. Cairn's reading was
        "{VERDICT_NAMES[c.cairnVerdict]}". The deadlines follow the confirmed verdict.</Text>
    </Stack>
  ) : (
    <Inline space="space.050" alignBlock="center">
      <Text>{subject} confirmed as "{VERDICT_NAMES[c.verdict]}" by</Text>
      {c.by ? <User accountId={c.by} /> : <Text>a person</Text>}
      <Text>on {c.atLabel}.</Text>
    </Inline>
  );
};

export type Act = (key: string, fn: string, payload: Record<string, unknown>, success: string, after?: () => void) => void;

/**
 * `actions` names the resolvers (confirm/withdraw/markSubmitted/undoSubmitted, or their group versions);
 * `payload` is added to each call (the group's rootCause). `keyPrefix` keeps busy states apart on one page.
 */
export const DecisionBlock = ({ d, cairnKind, zone, readOnly, busy, act, actions, payload, keyPrefix, subject }: {
  d: DecisionCore; cairnKind: VerdictKind; zone: string; readOnly: boolean; busy: string | null; act: Act;
  actions: { confirm: string; withdraw: string; mark: string; undo: string }; payload: Record<string, unknown>;
  keyPrefix: string; subject: string;
}) => {
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [markForm, setMarkForm] = useState<MarkForm | null>(null);
  const k = (s: string) => `${keyPrefix}${s}`;
  const c = d.confirmation;
  const t = textFor(d.regime);
  const VERDICT_NAMES = t.verdicts;
  return (
    <Stack space="space.200">
      {c && (
        <Stack space="space.075">
          <ConfirmedLine d={d} subject={subject} />
          {!c.matchesCurrent && (
            <SectionMessage appearance="warning">
              <Text>{c.otherRegime ? 'The rules changed after this was confirmed.' : 'The facts changed after this was confirmed.'} Cairn now
                reads it as "{VERDICT_NAMES[cairnKind]}".{d.earlierReports ? '' : ' Confirm again if you agree.'}</Text>
            </SectionMessage>
          )}
        </Stack>
      )}
      {c?.otherRegime && d.earlierReports && (
        <Stack space="space.100">
          <Heading size="xsmall">Reports marked as sent under the {c.otherRegime === 'nis2' ? 'NIS2' : 'DORA'} rules</Heading>
          {d.earlierReports.map((r) => (
            <Inline key={r.kind} space="space.100" alignBlock="center">
              <Text>{r.title}: marked as sent{r.submittedCount && r.submittedCount > 1 ? ` (${r.submittedCount} times, latest` : ''}
                {' '}{r.submittedLabel}{r.submittedCount && r.submittedCount > 1 ? ')' : ''}.</Text>
              {r.canUndo && !readOnly && (
                <LoadingButton spacing="compact" appearance="subtle" isLoading={busy === k(`undo-${r.kind}`)}
                  onClick={() => act(k(`undo-${r.kind}`), actions.undo, { ...payload, kind: r.kind }, 'Mark removed.')}>
                  Undo
                </LoadingButton>
              )}
            </Inline>
          ))}
          <Text size="small">{readOnly
            ? `A person with permission to edit work items here can undo these marks, then confirm under the ${d.regime === 'nis2' ? 'NIS2' : 'DORA'} rules.`
            : `To confirm under the ${d.regime === 'nis2' ? 'NIS2' : 'DORA'} rules, undo these marks first, latest first. Each mark and each undo stays in the audit log.`}</Text>
        </Stack>
      )}
      {!overrideOpen && (d.canConfirm || d.canOverride || (c && !readOnly && !d.earlierReports)) && (
        <Stack space="space.075">
          <Inline space="space.100" alignBlock="center">
            {d.canConfirm && (
              <LoadingButton appearance="primary" isLoading={busy === k('confirm')}
                onClick={() => act(k('confirm'), actions.confirm, { ...payload, expected: cairnKind }, cairnKind === 'major'
                  ? `${subject} confirmed as ${t.anIncident}. The reporting clocks are running.`
                  : `${subject} confirmed as not ${t.adj}.`)}>
                {c?.against && c.matchesCurrent ? "Confirm Cairn's verdict instead" : 'Confirm classification'}
              </LoadingButton>
            )}
            {d.canOverride && d.overrideTo && (
              <Button appearance="subtle" onClick={() => { setReason(''); setOverrideOpen(true); }}>
                Confirm "{VERDICT_NAMES[d.overrideTo]}" instead
              </Button>
            )}
            {c && !readOnly && !d.earlierReports && (
              <LoadingButton appearance="subtle" isLoading={busy === k('withdraw')}
                onClick={() => act(k('withdraw'), actions.withdraw, payload, 'Confirmation withdrawn.')}>
                Withdraw confirmation
              </LoadingButton>
            )}
          </Inline>
          {(d.canConfirm || d.canOverride) && <Text size="small">Cairn suggests, you decide. Confirming records your name and the time.</Text>}
        </Stack>
      )}
      {overrideOpen && d.overrideTo && (
        <Stack space="space.100">
          <Text>You are confirming "{VERDICT_NAMES[d.overrideTo]}". Cairn's reading is "{VERDICT_NAMES[cairnKind]}".
            {d.overrideTo === 'major' ? ' The reporting deadlines start when you confirm.' : ' No reporting deadlines run for this.'}</Text>
          <Label labelFor={`${keyPrefix}override-reason`}>Why do you disagree with Cairn's reading? (required)</Label>
          <TextArea id={`${keyPrefix}override-reason`} name={`${keyPrefix}override-reason`} value={reason} minimumRows={3} maxLength={1000} isRequired
            onChange={(e) => setReason(String(e.target.value ?? ''))} />
          <HelperMessage>Saved with your name and the time, and shown here.</HelperMessage>
          <Inline space="space.100" alignBlock="center">
            <LoadingButton appearance="primary" isLoading={busy === k('override')} isDisabled={!reason.trim()}
              onClick={() => act(k('override'), actions.confirm, { ...payload, expected: cairnKind, override: { verdict: d.overrideTo, reason } },
                d.overrideTo === 'major'
                  ? `${subject} confirmed as ${t.anIncident} against Cairn's reading. The reporting clocks are running.`
                  : `${subject} confirmed as not ${t.adj}, against Cairn's reading.`,
                () => setOverrideOpen(false))}>
              Confirm against Cairn's reading
            </LoadingButton>
            <Button appearance="subtle" onClick={() => setOverrideOpen(false)}>Cancel</Button>
          </Inline>
        </Stack>
      )}
      {d.clocks && (
        <Stack space="space.200">
          <Heading size="xsmall">{t.clocksHeading}</Heading>
          {d.clocks.map((clock) => (
            <ClockRow key={clock.kind} c={clock} zone={zone} busy={busy === k(`mark-${clock.kind}`)}
              onMark={() => setMarkForm({ kind: clock.kind as ReportKind, sentAt: d.nowLocal })}
              onUndo={() => act(k(`undo-${clock.kind}`), actions.undo, { ...payload, kind: clock.kind }, 'Mark removed.')}
              markForm={markForm?.kind === clock.kind ? (
                <MarkSentForm form={markForm} setForm={setMarkForm} classifiedLabel={d.classifiedLabel} zone={zone}
                  busy={busy === k(`mark-${clock.kind}`)} onCancel={() => setMarkForm(null)}
                  onSave={() => act(k(`mark-${clock.kind}`), actions.mark, { ...payload, kind: markForm.kind, sentAt: markForm.sentAt },
                    `${clock.title} marked as sent.`, () => setMarkForm(null))} />
              ) : undefined} />
          ))}
          <Text size="small">Cairn does not send anything to regulators. "Mark as sent" records when you sent the report.</Text>
        </Stack>
      )}
    </Stack>
  );
};

/** Cairn's reading for a group decision; falls back to the reading at confirmation when nothing is to confirm now. */
export const groupCairnKind = (d: DecisionView): VerdictKind | undefined => d.cairnKind ?? d.confirmation?.cairnVerdict;

/** The group card on the project page: confirm, override, withdraw, clocks. */
export const GroupDecision = ({ group, zone, busy, act }: { group: GroupView; zone: string; busy: string | null; act: Act }) => {
  const d = group.decision;
  const kind = d && groupCairnKind(d);
  if (!d || !kind) return null;
  if (!d.confirmation && !d.canConfirm && !d.canOverride) {
    return kind === 'major' ? <Text size="small">A person with permission to edit work items in this space can confirm this group.</Text> : null;
  }
  return (
    <Stack space="space.150">
      <Heading size="xsmall">Group classification</Heading>
      <DecisionBlock d={d} cairnKind={kind} zone={zone} readOnly={!d.canEdit} busy={busy} act={act}
        actions={{ confirm: 'groupConfirm', withdraw: 'groupWithdraw', mark: 'groupMarkSubmitted', undo: 'groupUndoSubmitted' }}
        payload={{ rootCause: group.rootCause }} keyPrefix={`${group.rootCause}:`} subject="This group" />
    </Stack>
  );
};

/** On the incident panel: the group's verdict and clock status, read only, with a way to the group card. */
export const GroupDecisionSummary = ({ group, zone }: { group: GroupView; zone: string }) => {
  const d = group.decision;
  const open = () => {
    if (group.projectKey) void router.navigate({ target: 'module', moduleKey: 'cairn-project-page', projectKey: group.projectKey });
  };
  const link = group.projectKey
    ? <Inline><Button spacing="compact" onClick={open}>Open the group card on the Cairn page</Button></Inline>
    : null;
  if (!d?.confirmation) {
    if (group.status !== 'meets_8_2') return null;
    return (
      <Stack space="space.075">
        <Text>Group classification: not confirmed yet. A person confirms it on the group card of the Cairn page in this space.</Text>
        {link}
      </Stack>
    );
  }
  return (
    <Stack space="space.100">
      <Heading size="xsmall">Group classification</Heading>
      <ConfirmedLine d={d} subject="The group" />
      {!d.confirmation.matchesCurrent && (
        <Text size="small">The group changed after this was confirmed. It needs to be confirmed again on the group card.</Text>
      )}
      {d.clocks?.map((c) => <ClockRow key={c.kind} c={c} zone={zone} />)}
      <Text size="small">Confirm the group and mark its reports as sent on the group card.</Text>
      {link}
    </Stack>
  );
};
