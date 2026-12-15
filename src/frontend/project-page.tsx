import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Checkbox, ErrorMessage, Heading, HelperMessage, Inline, Label, LoadingButton, Lozenge, RadioGroup,
  SectionMessage, Select, Spinner, Stack, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { ENTITY_TYPES, MEMBER_STATES } from '../app/model';
import type { Profile } from '../rules/types';
import type { ProjectPageData } from '../resolvers';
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
  { key: 'isNis2EssentialOrImportant', label: 'Essential or important entity under NIS2 (Directive 2022/2555, Art. 3)',
    help: 'No weekend or holiday extension for the initial notification and intermediate report (2025/301 Art. 5(5)).' },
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
        <Label labelFor="memberState">Member State</Label>
        <Box xcss={{ width: '320px' }}>
          <Select inputId="memberState" isDisabled={ro} value={memberOpt(p.memberState)}
            options={MEMBER_STATES.map((m) => memberOpt(m.code))}
            onChange={(o: { value: string } | null) => o && setP({ ...p, memberState: o.value, timeZone: ZONE_FOR[o.value] ?? p.timeZone })} />
        </Box>
        <HelperMessage>Your bank holidays move deadlines to noon of the next working day (2025/301 Art. 5(4)).</HelperMessage>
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

      {error && <ErrorBox message={error} />}
      {saved && <SectionMessage appearance="success"><Text>Profile saved.</Text></SectionMessage>}
      {!ro && <Inline><LoadingButton appearance="primary" isLoading={busy} onClick={save}>Save profile</LoadingButton></Inline>}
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
    <Text size="small">Scheduled check last ran: {data.lastCheckRunAt ? new Date(data.lastCheckRunAt).toUTCString() : 'not yet (it runs daily)'}</Text>
  </Stack>
);

const App = () => {
  const [data, setData] = useState<ProjectPageData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        <Heading size="large">Cairn</Heading>
        <Text>DORA major and recurring incident checks for {data.projectName}. Groups of linked incidents and the
          monthly assessment log arrive on this page next.</Text>
      </Stack>
      {!data.isJsm && (
        <SectionMessage appearance="information"><Text>Cairn works on incidents in Jira Service Management spaces.</Text></SectionMessage>
      )}
      <ProfileForm data={data} onSaved={setData} />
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
