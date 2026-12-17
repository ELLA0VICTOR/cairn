import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Checkbox, DatePicker, ErrorMessage, Link, User, Heading, HelperMessage, Inline, Label, LoadingButton, Lozenge, RadioGroup,
  SectionMessage, Select, Spinner, Stack, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { DateTime } from 'luxon';
import { ENTITY_TYPES, MEMBER_STATES } from '../app/model';
import type { Nis2ProviderType, Profile } from '../rules/types';
import { PROVIDER_ARTICLES, PROVIDER_NAMES } from '../rules/nis2';
import { DEMO_NIS2_PROFILE } from '../demo/scenario';
import type { ProjectPageData } from '../resolvers';
import { NOT_APPLICABLE_TEXT } from '../rules/recurring';
import { GroupDecision } from './decision';
import { GroupSection } from './group-sections';
import { ErrorBox, FOOTER, type Reply } from './shared';

/** Time zones of the EU Member States, keyed by country code (used to suggest a zone). */
const ZONE_FOR: Record<string, string> = {
  AT: 'Europe/Vienna', BE: 'Europe/Brussels', BG: 'Europe/Sofia', HR: 'Europe/Zagreb', CY: 'Asia/Nicosia',
  CZ: 'Europe/Prague', DK: 'Europe/Copenhagen', EE: 'Europe/Tallinn', FI: 'Europe/Helsinki', FR: 'Europe/Paris',
  DE: 'Europe/Berlin', EL: 'Europe/Athens', HU: 'Europe/Budapest', IE: 'Europe/Dublin', IT: 'Europe/Rome',
  LV: 'Europe/Riga', LT: 'Europe/Vilnius', LU: 'Europe/Luxembourg', MT: 'Europe/Malta', NL: 'Europe/Amsterdam',
  PL: 'Europe/Warsaw', PT: 'Europe/Lisbon', RO: 'Europe/Bucharest', SK: 'Europe/Bratislava', SI: 'Europe/Ljubljana',
  ES: 'Europe/Madrid', SE: 'Europe/Stockholm',
};
const ZONES = [...new Set([...Object.values(ZONE_FOR), 'Atlantic/Canary', 'Atlantic/Azores', 'Atlantic/Madeira'])].sort();

const FLAGS: { key: keyof Profile; label: string; help: string }[] = [
  { key: 'isNis2EssentialOrImportant', label: 'Also an essential or important entity (Directive 2022/2555, Art. 3)',
    help: 'For the DORA deadlines: no weekend or holiday extension for the initial notification and intermediate report (2025/301 Art. 5(5)).' },
  { key: 'authorityDisappliedWeekendRule', label: 'Your competent authority has disapplied the weekend extension',
    help: 'No weekend or holiday extension for the initial notification and intermediate report (2025/301 Art. 5(6)).' },
  { key: 'isMicroenterprise', label: 'Microenterprise',
    help: 'The recurring-incident rule does not apply to microenterprises (2024/1772 Art. 8(2)).' },
  { key: 'isArt16_1Entity', label: 'Financial entity listed in Article 16(1) of DORA (Regulation 2022/2554)',
    help: 'The recurring-incident rule does not apply to these entities (2024/1772 Art. 8(2)).' },
];

const ProfileForm = ({ data, onSaved }: { data: ProjectPageData; onSaved: (d: ProjectPageData) => void }) => {
  const [p, setP] = useState<Profile>(data.profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const ro = !data.canEditProfile;

  const save = async () => {
    setBusy(true); setError(null); setSaved(false);
    try {
      const r = (await invoke('saveProfile', { profile: p })) as Reply<ProjectPageData>;
      if (r.ok) { setFieldErrors({}); setSaved(true); onSaved(r.data); setP(r.data.profile); }
      else { setError(r.error); setFieldErrors(r.fieldErrors ?? {}); }
    } catch {
      setError('Cairn could not reach its backend. Nothing was saved. Retry.');
    } finally { setBusy(false); }
  };

  const memberOpt = (code: string) => ({ label: `${MEMBER_STATES.find((m) => m.code === code)?.name ?? code} (${code})`, value: code });
  const nis2 = p.regime === 'nis2';
  const types = p.nis2ProviderTypes ?? [];
  const [turnoverText, setTurnoverText] = useState(p.nis2AnnualTurnoverEUR === undefined ? '' : String(p.nis2AnnualTurnoverEUR));
  const toggleType = (t: Nis2ProviderType, on: boolean) =>
    setP({ ...p, nis2ProviderTypes: on ? [...new Set([...types, t])] : types.filter((x) => x !== t) });

  return (
    <Stack space="space.200">
      <Heading size="small">Entity profile</Heading>
      {!data.profileSaved && (
        <SectionMessage appearance="warning" title="Not saved yet">
          <Text>Cairn is using the defaults below until a Jira admin saves this profile once.</Text>
        </SectionMessage>
      )}
      {ro && <Text>Only a Jira admin can change the entity profile.</Text>}

      <Stack space="space.050">
        <Label labelFor="regime">Which rules apply to you?</Label>
        <RadioGroup name="regime" isDisabled={ro} value={nis2 ? 'nis2' : 'dora'}
          options={[
            { label: 'DORA: a financial entity (Regulation 2022/2554)', value: 'dora' },
            { label: 'NIS2: a digital infrastructure or digital provider entity (Implementing Regulation 2024/2690)', value: 'nis2' },
          ]}
          onChange={(e) => setP({ ...p, regime: String(e.target.value) === 'nis2' ? 'nis2' : 'dora' })} />
        <HelperMessage>One or the other: for financial entities DORA applies instead of NIS2 (Directive 2022/2555, recital 28).</HelperMessage>
      </Stack>

      {nis2 && !ro && (
        <Inline space="space.100" alignBlock="center">
          <Button spacing="compact" onClick={() => {
            setP({ ...p, ...DEMO_NIS2_PROFILE });
            setTurnoverText(String(DEMO_NIS2_PROFILE.nis2AnnualTurnoverEUR));
          }}>Fill in the demo's NIS2 values</Button>
          <Text size="small">A cloud computing service provider with EUR 2 000 000 turnover. Then click Save profile.</Text>
        </Inline>
      )}
      {nis2 && (
        <Stack space="space.100">
          <Label labelFor="nis2-types">Provider types (Implementing Regulation 2024/2690, Art. 1)</Label>
          {(Object.keys(PROVIDER_NAMES) as Nis2ProviderType[]).map((t) => (
            <Checkbox key={t} name={`nis2-type-${t}`} label={`${PROVIDER_NAMES[t]} (${PROVIDER_ARTICLES[t]})`} isChecked={types.includes(t)} isDisabled={ro}
              onChange={(e) => toggleType(t, !!e.target.checked)} />
          ))}
          <HelperMessage>The incident form asks only the questions for the types you pick. With several types, Cairn checks all of
            their criteria; with trust services, the incident notification is due within 24 hours (our reading R-19).</HelperMessage>
          {fieldErrors.nis2ProviderTypes && <ErrorMessage>{fieldErrors.nis2ProviderTypes}</ErrorMessage>}
          <Label labelFor="nis2-turnover">Total annual turnover in the preceding financial year (EUR)</Label>
          <Box xcss={{ width: '320px' }}>
            <Textfield id="nis2-turnover" name="nis2-turnover" value={turnoverText} isReadOnly={ro} isInvalid={!!fieldErrors.nis2AnnualTurnoverEUR}
              onChange={(e) => {
                const text = String(e.target.value ?? '');
                setTurnoverText(text);
                const clean = text.replace(/[\s,]/g, '');
                // Not a number: send the text, so the backend explains the error instead of dropping it.
                const n = Number(clean);
                setP({ ...p, nis2AnnualTurnoverEUR: clean === '' ? undefined : Number.isFinite(n) ? n : (text as unknown as number) });
              }} />
          </Box>
          <HelperMessage>For Art. 3(1)(a): a direct financial loss counts above EUR 500 000 or 5 % of this turnover, whichever is
            lower. Left empty, Cairn cannot run the 5 % test and says so.</HelperMessage>
          {fieldErrors.nis2AnnualTurnoverEUR && <ErrorMessage>{fieldErrors.nis2AnnualTurnoverEUR}</ErrorMessage>}
        </Stack>
      )}

      <Stack space="space.050">
        <Label labelFor="memberState">Member State</Label>
        <Box xcss={{ width: '320px' }}>
          <Select inputId="memberState" isDisabled={ro} value={memberOpt(p.memberState)}
            options={MEMBER_STATES.map((m) => memberOpt(m.code))}
            onChange={(o: { value: string } | null) => o && setP({ ...p, memberState: o.value, timeZone: ZONE_FOR[o.value] ?? p.timeZone })} />
        </Box>
        <HelperMessage>{nis2 ? 'Your Member State.' : 'Your bank holidays move deadlines to noon of the next working day (2025/301 Art. 5(4)).'}</HelperMessage>
        {fieldErrors.memberState && <ErrorMessage>{fieldErrors.memberState}</ErrorMessage>}
      </Stack>

      <Stack space="space.050">
        <Label labelFor="timeZone">Time zone</Label>
        <Box xcss={{ width: '320px' }}>
          <Select inputId="timeZone" isDisabled={ro} value={{ label: p.timeZone, value: p.timeZone }}
            options={ZONES.map((z) => ({ label: z, value: z }))}
            onChange={(o: { value: string } | null) => o && setP({ ...p, timeZone: o.value })} />
        </Box>
        <HelperMessage>All deadlines, weekends and holidays are worked out in this time zone.</HelperMessage>
        {fieldErrors.timeZone && <ErrorMessage>{fieldErrors.timeZone}</ErrorMessage>}
      </Stack>

      {!nis2 && <>
      <Stack space="space.050">
        <Label labelFor="entityType">Entity type</Label>
        <Box xcss={{ width: '320px' }}>
          <Select inputId="entityType" isDisabled={ro}
            value={ENTITY_TYPES.find((e) => e.value === p.entityType)}
            options={ENTITY_TYPES}
            onChange={(o: { value: Profile['entityType'] } | null) => o && setP({ ...p, entityType: o.value })} />
        </Box>
        <HelperMessage>Credit institutions, central counterparties and trading venues get no weekend extension for the
          initial notification and intermediate report (2025/301 Art. 5(5)).</HelperMessage>
        {fieldErrors.entityType && <ErrorMessage>{fieldErrors.entityType}</ErrorMessage>}
      </Stack>

      {FLAGS.map((f) => (
        <Stack key={f.key} space="space.050">
          <Checkbox name={f.key} label={f.label} isChecked={p[f.key] === true} isDisabled={ro}
            onChange={(e) => setP({ ...p, [f.key]: !!e.target.checked })} />
          <HelperMessage>{f.help}</HelperMessage>
        </Stack>
      ))}
      </>}

      {error && <ErrorBox message={error} />}
      {saved && <SectionMessage appearance="success"><Text>Profile saved.</Text></SectionMessage>}
      {!ro && <Inline><LoadingButton appearance="primary" isLoading={busy} onClick={save}>Save profile</LoadingButton></Inline>}
    </Stack>
  );
};

const dayLabel = (d: string) => DateTime.fromISO(d).setLocale('en-GB').toFormat('ccc d LLL yyyy');
const isWeekend = (d: string) => DateTime.fromISO(d).weekday >= 6;

const HolidaysForm = ({ data, onSaved }: { data: ProjectPageData; onSaved: (d: ProjectPageData) => void }) => {
  const [list, setList] = useState<string[]>(data.holidays);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const ro = !data.canEditProfile;
  const dirty = list.join() !== data.holidays.join();
  const today = DateTime.now().toISODate()!;
  const country = MEMBER_STATES.find((m) => m.code === data.profile.memberState)?.name ?? data.profile.memberState;

  const save = async () => {
    setBusy(true); setError(null); setSaved(false);
    try {
      const r = (await invoke('saveHolidays', { holidays: list })) as Reply<ProjectPageData>;
      if (r.ok) { setSaved(true); onSaved(r.data); setList(r.data.holidays); }
      else setError(r.error);
    } catch {
      setError('Cairn could not reach its backend. Nothing was saved. Retry.');
    } finally { setBusy(false); }
  };
  const add = () => {
    if (!pick) return;
    setList([...new Set([...list, pick])].sort());
    setPick(''); setSaved(false);
  };

  return (
    <Stack space="space.200">
      <Heading size="small">Bank holidays in {country}</Heading>
      <Text>A deadline that falls on a weekend day or one of these dates moves to 12:00 on the next working day
        (2025/301 Art. 5(4)), unless your entity gets no extension (Art. 5(5) or 5(6)). Cairn does not ship an official
        calendar: enter your Member State's bank holidays here.</Text>
      <Text size="small">Our reading R-09: weekends and holidays are judged in your time zone ({data.profile.timeZone}), using this list.</Text>
      {ro && <Text>Only a Jira admin can change the bank holidays.</Text>}
      {list.length === 0
        ? <Text>No bank holidays entered. Only Saturdays and Sundays move deadlines.</Text>
        : (
          <Stack space="space.050">
            {list.map((d) => (
              <Inline key={d} space="space.100" alignBlock="center">
                <Text>{dayLabel(d)}</Text>
                {d < today && <Lozenge appearance="default">past</Lozenge>}
                {isWeekend(d) && <Text size="small">(already a weekend day)</Text>}
                {!ro && <Button appearance="subtle" spacing="compact" onClick={() => { setList(list.filter((x) => x !== d)); setSaved(false); }}>Remove</Button>}
              </Inline>
            ))}
          </Stack>
        )}
      {!ro && (
        <Stack space="space.050">
          <Label labelFor="holiday-add">Add a date</Label>
          <Inline space="space.100" alignBlock="center">
            <Box xcss={{ width: '180px' }}>
              <DatePicker key={`holiday-add-${list.join()}`} id="holiday-add" value={pick || undefined} dateFormat="DD MMM YYYY" weekStartDay={1} placeholder="Pick a date"
                onChange={(d) => setPick(d ?? '')} />
            </Box>
            <Button isDisabled={!pick} onClick={add}>Add</Button>
          </Inline>
        </Stack>
      )}
      {error && <ErrorBox message={error} />}
      {saved && <SectionMessage appearance="success"><Text>Bank holidays saved. Open deadlines use them now.</Text></SectionMessage>}
      {!ro && (
        <Inline space="space.100" alignBlock="center">
          <LoadingButton appearance="primary" isLoading={busy} isDisabled={!dirty} onClick={save}>Save bank holidays</LoadingButton>
          {dirty && <Text size="small">Not saved yet.</Text>}
        </Inline>
      )}
    </Stack>
  );
};

const WorkTypesForm = ({ data, onSaved }: { data: ProjectPageData; onSaved: (d: ProjectPageData) => void }) => {
  const [mode, setMode] = useState<'default' | 'chosen'>(data.incidentWorkTypesConfigured ? 'chosen' : 'default');
  const [chosen, setChosen] = useState<string[]>(data.workTypes.filter((t) => t.incident).map((t) => t.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const ro = !data.canEditSpace;

  const save = async () => {
    setBusy(true); setError(null); setSaved(false);
    try {
      const r = (await invoke('saveSpaceSettings', { incidentWorkTypeIds: mode === 'default' ? null : chosen })) as Reply<ProjectPageData>;
      if (r.ok) { setSaved(true); onSaved(r.data); setChosen(r.data.workTypes.filter((t) => t.incident).map((t) => t.id)); }
      else setError(r.error);
    } catch {
      setError('Cairn could not reach its backend. Nothing was saved. Retry.');
    } finally { setBusy(false); }
  };

  const defaults = data.workTypes.filter((t) => t.defaultIncident).map((t) => t.name);
  return (
    <Stack space="space.200">
      <Heading size="small">Incident work types in {data.projectKey}</Heading>
      <Text>The Cairn panel appears on these work types.</Text>
      {ro && <Text>Only an admin of this space can change this.</Text>}
      <RadioGroup name="incidentMode" isDisabled={ro} value={mode}
        options={[
          { label: `Default: names that contain "incident", except post-incident reviews${defaults.length ? ` (here: ${defaults.join(', ')})` : ' (none in this space)'}`, value: 'default' },
          { label: 'Choose work types', value: 'chosen' },
        ]}
        onChange={(e) => setMode(e.target.value === 'chosen' ? 'chosen' : 'default')} />
      {mode === 'chosen' && (
        <Stack space="space.050">
          {data.workTypes.map((t) => (
            <Checkbox key={t.id} name={`wt-${t.id}`} label={t.name} isDisabled={ro} isChecked={chosen.includes(t.id)}
              onChange={(e) => setChosen(e.target.checked ? [...chosen, t.id] : chosen.filter((id) => id !== t.id))} />
          ))}
        </Stack>
      )}
      {error && <ErrorBox message={error} />}
      {saved && <SectionMessage appearance="success"><Text>Incident work types saved.</Text></SectionMessage>}
      {!ro && <Inline><LoadingButton appearance="primary" isLoading={busy} onClick={save}>Save work types</LoadingButton></Inline>}
    </Stack>
  );
};

const found = (ok: boolean, yes = 'found', no = 'missing') =>
  ok ? <Lozenge appearance="success">{yes}</Lozenge> : <Lozenge appearance="moved">{no}</Lozenge>;

const SpaceCheck = ({ data }: { data: ProjectPageData }) => (
  <Stack space="space.150">
    <Heading size="small">Space check</Heading>
    <Inline space="space.100" alignBlock="center">
      {found(!!data.checks.problemType)}
      <Text>Problem work type{data.checks.problemType ? `: ${data.checks.problemType}` : '. Cairn will create Problems as Tasks labelled cairn-problem instead.'}</Text>
    </Inline>
    <Inline space="space.100" alignBlock="center">
      {found(!!data.checks.linkType && !data.checks.linkFallback)}
      <Text>Problem/Incident link type{data.checks.linkType ? `: ${data.checks.linkType}` : ''}{data.checks.linkFallback ? '. Cairn will use "Relates" links instead.' : ''}</Text>
    </Inline>
    <Inline space="space.100" alignBlock="center">
      {found(!!data.checks.affectedServicesField, 'found', 'not on this site')}
      <Text>Affected services field{data.checks.affectedServicesField ? '' : '. Cairn uses components to tell services apart instead.'}</Text>
    </Inline>
  </Stack>
);

type Run = (key: string, fn: string, success: string, payload?: Record<string, unknown>, after?: () => void) => Promise<void>;

const GroupsSection = ({ data, busy, run }: { data: ProjectPageData; busy: string | null; run: Run }) => {
  const nis2 = data.profile.regime === 'nis2';
  const applies = nis2 || (!data.profile.isMicroenterprise && !data.profile.isArt16_1Entity);
  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading size="small">Recurring incidents</Heading>
        <Text>Incidents a person linked under one Problem, checked together against {nis2 ? 'NIS2 Art. 4' : 'DORA Art. 8(2)'}{' '}
          ({nis2 ? 'Implementing Regulation 2024/2690' : 'Delegated Regulation 2024/1772'}). Cairn checks every group daily. A person confirms any classification.</Text>
      </Stack>
      {!applies && <SectionMessage appearance="information"><Text>{NOT_APPLICABLE_TEXT}</Text></SectionMessage>}
      {applies && data.isJsm && !data.canDecide && (
        <SectionMessage appearance="information">
          <Text>You can view the groups. To confirm a group's classification or mark its reports as sent, you need
            permission to edit work items in this space.</Text>
        </SectionMessage>
      )}
      {data.groupsError && <ErrorBox title="Cairn could not load the groups" message={data.groupsError} />}
      {applies && data.groups.length === 0 && !data.groupsError && (
        <Text>No groups yet. Open an incident and use "Likely repeats" to link incidents with the same root cause
          under one Problem{data.canManageDemo && !data.demo ? ', or load the demo scenario below' : ''}.</Text>
      )}
      {applies && data.groups.map((g) => (
        <Box key={g.rootCause} xcss={{ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius', padding: 'space.200' }}>
          <GroupSection group={g} canUnlink={false} busy={false}
            decision={<GroupDecision group={g} zone={data.profile.timeZone} busy={busy}
              act={(key, fn, payload, success, after) => { void run(key, fn, success, payload, after); }} />} />
        </Box>
      ))}
      {applies && data.isJsm && (
        <Inline space="space.100" alignBlock="center">
          {data.canDecide && (
            <LoadingButton isLoading={busy === 'check'} onClick={() => run('check', 'checkGroups', 'Checked every group in this space now.')}>
              Check groups now
            </LoadingButton>
          )}
          <Text size="small">{data.lastCheckRunAt
            ? `Scheduled check last ran ${new Date(data.lastCheckRunAt).toUTCString()}${data.lastCheckSummary ? `: ${data.lastCheckSummary}` : ''}.`
            : 'The scheduled check runs once a day.'}</Text>
        </Inline>
      )}
    </Stack>
  );
};

const MonthlyLog = ({ data }: { data: ProjectPageData }) => (
  <Stack space="space.150">
    <Heading size="small">Monthly assessment log</Heading>
    <Text size="small">The first check of each calendar month records how many groups it reviewed and which meet Art. 8(2).</Text>
    {data.assessments.length === 0
      ? <Text>No entries yet. The first entry is written by the first check of the month.</Text>
      : data.assessments.map((a) => <Text key={a.month}>{a.text}</Text>)}
  </Stack>
);

const DemoControls = ({ data, busy, run }: { data: ProjectPageData; busy: string | null; run: Run }) => (
  <Stack space="space.150">
    <Heading size="small">Demo scenario</Heading>
    {data.demo ? (
      <Stack space="space.100">
        <Text>Demo data is loaded in {data.demo.projectKey}: {data.demo.count} work items labelled cairn-demo, loaded
          {' '}{new Date(data.demo.loadedAt).toUTCString()}.</Text>
        <Inline>
          <LoadingButton appearance="danger" isLoading={busy === 'removeDemo'}
            onClick={() => run('removeDemo', 'removeDemo', 'Demo data removed. Only the work items Cairn created for the demo were deleted.')}>
            Remove demo data
          </LoadingButton>
        </Inline>
        <Text size="small">Deletes exactly the work items the demo created, and nothing else.</Text>
      </Stack>
    ) : (
      <Stack space="space.100">
        <Text>Creates 7 incidents and 2 Problems in this space, labelled cairn-demo: a group of three Payments API
          failures that together meet Art. 8(2), a group of two that does not, one incident that is major on its own,
          and one likely repeat outside the 6-month window. Their dates (Aug to Dec 2026) are stored in Cairn's
          classification, because Jira's created date cannot be backdated.</Text>
        <Text size="small">The same incidents carry NIS2 inputs too. Set the entity profile to NIS2 with "Fill in the demo's NIS2
          values" (a cloud computing service provider, EUR 2 000 000 turnover) to see them checked against Implementing
          Regulation 2024/2690: the TLS group then meets NIS2 Art. 4.</Text>
        <Inline>
          <LoadingButton appearance="primary" isLoading={busy === 'loadDemo'}
            onClick={() => run('loadDemo', 'loadDemo', 'Demo scenario loaded. Open the groups above, or any demo incident.')}>
            Load demo scenario
          </LoadingButton>
        </Inline>
      </Stack>
    )}
  </Stack>
);

const AuditLog = ({ data }: { data: ProjectPageData }) => {
  const [open, setOpen] = useState(false);
  if (!data.audit) return null;
  return (
    <Stack space="space.150">
      <Heading size="small">Audit log</Heading>
      <Text size="small">Who did what in Cairn, newest first (the latest 30 entries for this space). Visible to space and Jira admins.</Text>
      <Inline><Button appearance="subtle" onClick={() => setOpen(!open)}>{open ? 'Hide audit log' : `Show audit log (${data.audit.length})`}</Button></Inline>
      {open && (data.audit.length === 0 ? <Text>No entries yet.</Text> : data.audit.map((e, i) => (
        <Stack key={`${e.at}-${i}`} space="space.025">
          <Inline space="space.075" alignBlock="center">
            <Text weight="medium">{e.action}</Text>
            {e.issueKey && <Link href={`/browse/${e.issueKey}`}>{e.issueKey}</Link>}
            <Text size="small">{e.atLabel}</Text>
            {e.by ? <User accountId={e.by} /> : <Text size="small">a person</Text>}
          </Inline>
          <Text size="small">{e.detail}</Text>
        </Stack>
      )))}
    </Stack>
  );
};

const App = () => {
  const [data, setData] = useState<ProjectPageData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run: Run = async (key, fn, success, payload, after) => {
    setBusy(key); setError(null); setNotice(null);
    try {
      const r = (await invoke(fn, payload)) as Reply<ProjectPageData>;
      if (r.ok) { setData(r.data); setNotice(success); after?.(); }
      else { setError(r.error); await load(); }
    } catch {
      setError('Cairn could not reach its backend. Retry.');
    } finally { setBusy(null); }
  };

  const load = async () => {
    setLoadError(null);
    try {
      const r = (await invoke('getProjectPage')) as Reply<ProjectPageData>;
      if (r.ok) setData(r.data); else setLoadError(r.error);
    } catch {
      setLoadError('Cairn could not load. Check your connection and retry.');
    }
  };
  useEffect(() => { void load(); }, []);

  if (loadError) return <ErrorBox title="Cairn could not load" message={loadError} onRetry={load} />;
  if (!data) return <Inline alignInline="center"><Spinner label="Loading Cairn" /></Inline>;

  return (
    <Stack space="space.400">
      <Stack space="space.100">
        <Text>{data.profile.regime === 'nis2' ? 'NIS2 significant and recurring incident checks' : 'DORA major and recurring incident checks'} for {data.projectName}.</Text>
      </Stack>
      {!data.isJsm && (
        <SectionMessage appearance="information"><Text>Cairn works on incidents in Jira Service Management spaces.</Text></SectionMessage>
      )}
      {error && <ErrorBox message={error} />}
      {notice && <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage>}
      {data.isJsm && <GroupsSection data={data} busy={busy} run={run} />}
      {data.isJsm && <MonthlyLog data={data} />}
      {data.canManageDemo && <DemoControls data={data} busy={busy} run={run} />}
      <AuditLog data={data} />
      <ProfileForm data={data} onSaved={setData} />
      <HolidaysForm data={data} onSaved={setData} />
      {data.isJsm && <WorkTypesForm data={data} onSaved={setData} />}
      {data.isJsm && <SpaceCheck data={data} />}
      <Text size="small">{FOOTER}</Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
