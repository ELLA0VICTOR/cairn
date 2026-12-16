// Panel sections for recurring incidents (SPEC 7.3) and likely repeats with the one-click Problem (SPEC 9).
import React, { useEffect, useState } from 'react';
import {
  Box, Button, Checkbox, ErrorMessage, Heading, HelperMessage, Inline, Label, Link, LoadingButton, Lozenge,
  SectionMessage, Spinner, Stack, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { GroupView } from '../app/groups';
import type { ThresholdView } from '../app/panelView';
import { suggestProblemSummary } from '../app/repeats';
import type { RecurringStatus } from '../rules/recurring';
import type { LinkOutcome, RepeatsData } from '../resolvers';
import { ErrorBox, ReadingNotes, resultLozenge, type Reply } from './shared';
import { textFor } from '../app/regimeText';

export const IssueLink = ({ k }: { k: string }) => <Link href={`/browse/${k}`}>{k}</Link>;

export const groupLozenge = (s: RecurringStatus, regime?: GroupView['regime']) => ({
  meets_8_2: <Lozenge appearance="removed" isBold>Meets {textFor(regime).groupRule}</Lozenge>,
  not_major: <Lozenge appearance="default" isBold>{textFor(regime).short.not_major}</Lozenge>,
  insufficient: <Lozenge appearance="moved" isBold>Not enough data</Lozenge>,
  not_recurring: <Lozenge appearance="default">Not recurring</Lozenge>,
  not_applicable: <Lozenge appearance="default">Not applicable</Lozenge>,
}[s]);

export const ThresholdRow = ({ t }: { t: ThresholdView }) => (
  <Stack space="space.050">
    <Inline space="space.100" alignBlock="center">
      {resultLozenge(t.result)}
      <Text weight="medium">{t.title}</Text>
      <Text size="small">{t.article}</Text>
      {t.estimate && <Lozenge appearance="default">estimate</Lozenge>}
    </Inline>
    {t.result !== 'unknown' && t.details.map((d, i) => <Text key={i} size="small">{d}</Text>)}
    {t.missing.length > 0 && <Text size="small">Needs: {t.missing.join('; ')}</Text>}
  </Stack>
);

/** The group this incident belongs to: members, the collective verdict and "How Cairn adds these up". */
export const GroupSection = ({ group, currentKey, canUnlink, blockedReason, busy, onUnlink, decision }: {
  group: GroupView; currentKey?: string; canUnlink: boolean; blockedReason?: string; busy: boolean; onUnlink?: () => void;
  /** The group's confirmation and clocks: editable on the project page, a summary on the panel. */
  decision?: React.ReactNode;
}) => {
  const [showMath, setShowMath] = useState(group.status === 'meets_8_2');
  const t = textFor(group.regime);
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Heading size="xsmall">Recurring incidents</Heading>
        <Text size="small">{t.groupRuleFull}</Text>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        {groupLozenge(group.status, group.regime)}
        <Text weight="medium">{group.headline}</Text>
      </Inline>
      <Text>Linked under Problem <IssueLink k={group.rootCause} />. {group.reason}</Text>
      {group.windowLabel && <Text size="small">Tested together: {group.windowLabel}.</Text>}
      {group.awareLabel && (
        <Text size="small">First found meeting {t.groupRule} on {group.awareLabel} by {group.awareBy === 'scheduled_check' ? 'the scheduled check' : 'a person'}
          {group.demo ? ' (demo data)' : ''}. For a group, awareness starts at this moment (Our reading R-07).</Text>
      )}
      {decision}
      <Stack space="space.075">
        {group.members.map((m) => (
          <Stack key={m.key} space="space.025">
            <Inline space="space.075" alignBlock="center">
              <Text><IssueLink k={m.key} />{m.key === currentKey ? ' (this incident)' : ''} {m.summary}</Text>
              {m.incomplete && <Lozenge appearance="moved">missing data</Lozenge>}
              {!m.inWindow && <Lozenge appearance="default">not counted</Lozenge>}
            </Inline>
            <Text size="small">{[m.occurredLabel, m.verdict].filter(Boolean).join(' · ')}{m.note ? `. ${m.note}` : ''}</Text>
          </Stack>
        ))}
      </Stack>
      {group.thresholds.length > 0 && (
        <Stack space="space.100">
          <Inline>
            <Button appearance="subtle" spacing="compact" onClick={() => setShowMath(!showMath)}>
              {showMath ? 'Hide how Cairn adds these up' : 'How Cairn adds these up'}
            </Button>
          </Inline>
          {showMath && (
            <Stack space="space.150">
              <Text size="small">{group.regime === 'nis2'
                ? 'The direct financial losses of the incidents in the window are added up and compared with the Art. 3(1)(a) limit (Art. 4(c)).'
                : 'Numbers are added up across the incidents in the window and compared with the largest denominator. Yes/no answers count if true for any incident. Summing can count the same client twice.'}</Text>
              {group.regime !== 'nis2' && group.criticalServices && (
                <Inline space="space.100" alignBlock="center">
                  {resultLozenge(group.criticalServices)}
                  <Text weight="medium">Critical services affected</Text>
                  <Text size="small">Art. 6, required by Art. 8(1)</Text>
                </Inline>
              )}
              {group.thresholds.map((t) => <ThresholdRow key={t.id} t={t} />)}
            </Stack>
          )}
        </Stack>
      )}
      <ReadingNotes notes={group.readings} />
      {onUnlink && (canUnlink ? (
        <Inline>
          <LoadingButton appearance="subtle" spacing="compact" isLoading={busy} onClick={onUnlink}>Remove this incident from the group</LoadingButton>
        </Inline>
      ) : blockedReason ? <Text size="small">{blockedReason}</Text> : null)}
    </Stack>
  );
};

/** "Likely repeats" plus "Link under one Problem". Loads after the panel, so the verdict shows first. */
export const RepeatsSection = ({ issueKey, version, onLinked }: {
  issueKey: string; version: number; onLinked: (o: LinkOutcome) => void;
}) => {
  const [data, setData] = useState<RepeatsData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [summary, setSummary] = useState('');
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const r = (await invoke('getRepeats')) as Reply<RepeatsData>;
      if (r.ok) { setData(r.data); setTicked([]); setEdited(false); } else setLoadError(r.error);
    } catch {
      setLoadError('Cairn could not look for likely repeats. Retry.');
    }
  };
  useEffect(() => { void load(); }, [issueKey, version]);

  useEffect(() => {
    if (!data || edited) return;
    const picked = data.candidates.filter((c) => ticked.includes(c.key));
    setSummary(suggestProblemSummary([
      { key: data.current.key, summary: data.current.summary, description: '', services: data.current.services },
      ...picked.map((c) => ({ key: c.key, summary: c.summary, description: '', services: c.services })),
    ]));
  }, [data, ticked, edited]);

  if (loadError) return <ErrorBox title="Likely repeats" message={loadError} onRetry={load} />;
  if (!data) return <Inline space="space.100" alignBlock="center"><Spinner size="small" /><Text size="small">Looking for likely repeats…</Text></Inline>;

  const otherRoots = [...new Set(data.candidates.filter((c) => ticked.includes(c.key) && c.rootCause).map((c) => c.rootCause!))];
  const joining = data.rootCause ?? (otherRoots.length === 1 ? otherRoots[0] : undefined);
  const conflict = new Set([...(data.rootCause ? [data.rootCause] : []), ...otherRoots]).size > 1;

  const link = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = (await invoke('linkProblem', { keys: ticked, summary })) as Reply<LinkOutcome>;
      if (r.ok) onLinked(r.data);
      else setError(r.error);
    } catch {
      setError('Cairn could not reach its backend. Nothing was changed. Retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack space="space.200">
      <Heading size="xsmall">Likely repeats</Heading>
      <Text size="small">Incidents in this space from the 12 months around this one, with the same service or similar
        wording. Cairn only suggests. You decide whether they share a root cause by linking them under one Problem.</Text>
      {data.candidates.length === 0 && <Text>No likely repeats found.</Text>}
      {data.candidates.map((c) => (
        <Stack key={c.key} space="space.025">
          <Checkbox name={`repeat-${c.key}`} isChecked={ticked.includes(c.key)} isDisabled={!data.canLink || c.rootCause === data.rootCause && !!c.rootCause}
            label={`${c.key} ${c.summary}`}
            onChange={(e) => setTicked(e.target.checked ? [...ticked, c.key] : ticked.filter((k) => k !== c.key))} />
          <Box xcss={{ paddingInlineStart: 'space.300' }}>
            <Text size="small">{[c.occurredLabel, c.reason].filter(Boolean).join(' · ')}
              {c.rootCause ? (c.rootCause === data.rootCause ? ' · already in this group' : ` · in the group under ${c.rootCause}`) : ''}</Text>
          </Box>
        </Stack>
      ))}
      {data.candidates.length > 0 && (data.canLink ? (
        <Stack space="space.100">
          {!joining && (
            <Stack space="space.050">
              <Label labelFor="problem-summary">Problem summary</Label>
              <Textfield id="problem-summary" name="problem-summary" value={summary} maxLength={255}
                onChange={(e) => { setSummary(String(e.target.value ?? '')); setEdited(true); }} />
              <HelperMessage>
                {data.problemTypeName
                  ? `Cairn creates a "${data.problemTypeName}" work item with this summary.`
                  : 'This space has no Problem work type, so Cairn creates a Task labelled cairn-problem.'}
                {data.linkFallback && data.linkTypeName ? ` This site has no Problem/Incident link type, so Cairn uses "${data.linkTypeName}".` : ''}
              </HelperMessage>
            </Stack>
          )}
          {joining && !conflict && <Text size="small">The ticked incidents are added to the group under {joining}.</Text>}
          {conflict && <ErrorMessage>The ticked incidents are in different groups. Remove them from one group first.</ErrorMessage>}
          {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
          <Inline>
            <LoadingButton appearance="primary" isLoading={busy} isDisabled={ticked.length === 0 || conflict || (!joining && !summary.trim())}
              onClick={link}>
              {joining ? `Add to the group under ${joining}` : 'Link under one Problem'}
            </LoadingButton>
          </Inline>
          <Text size="small">Linking records your name and the time. Cairn then checks the group against the recurring-incident rule.</Text>
        </Stack>
      ) : (
        <Text size="small">{data.blockedReason}</Text>
      ))}
    </Stack>
  );
};
