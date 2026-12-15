import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Code,
  Heading,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  useProductContext,
} from '@forge/react';
import { invoke, requestJira } from '@forge/bridge';
import type { Heartbeat } from '../phase0';

// Phase 0 project page: hello world, plus a read-only diagnostics screen that
// answers the [VERIFY] items in SPEC.md on whatever site the app is installed on.

interface LinkType { id: string; name: string; inward: string; outward: string }
interface IssueType { id: string; name: string }
interface Field { id: string; name: string; custom: boolean; schema?: { custom?: string; type?: string } }
interface Checks {
  projectKey: string;
  projectTypeKey: string;
  issueTypes: IssueType[];
  linkTypes: LinkType[];
  affectedServices: Field[];
  heartbeat: Heartbeat | null;
}
interface JqlResult { jql: string; ok: boolean; detail: string }

const TEST_ROOT_CAUSE = 'PHASE0-TEST';

const getJson = async <T,>(path: string): Promise<T> => {
  const res = await requestJira(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
};

const runJql = async (jql: string): Promise<JqlResult> => {
  const res = await requestJira(
    `/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=20&fields=summary`,
    { headers: { Accept: 'application/json' } }
  );
  const body = await res.text();
  if (!res.ok) return { jql, ok: false, detail: `HTTP ${res.status}: ${body}` };
  const keys = ((JSON.parse(body).issues ?? []) as { key: string }[]).map((i) => i.key);
  return { jql, ok: true, detail: keys.length ? `matched ${keys.join(', ')}` : 'valid JQL, 0 matches' };
};

const App = () => {
  const context = useProductContext();
  const projectKey: string | undefined = (context?.extension as { project?: { key?: string } } | undefined)
    ?.project?.key;
  const [checks, setChecks] = useState<Checks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jql, setJql] = useState<JqlResult[] | null>(null);

  useEffect(() => {
    if (!projectKey) return;
    (async () => {
      try {
        const [project, linkTypes, fields, heartbeat] = await Promise.all([
          getJson<{ key: string; projectTypeKey: string; issueTypes: IssueType[] }>(
            `/rest/api/3/project/${encodeURIComponent(projectKey)}`
          ),
          getJson<{ issueLinkTypes: LinkType[] }>('/rest/api/3/issueLinkType'),
          getJson<Field[]>('/rest/api/3/field'),
          invoke('getHeartbeat') as Promise<Heartbeat | null>,
        ]);
        setChecks({
          projectKey: project.key,
          projectTypeKey: project.projectTypeKey,
          issueTypes: project.issueTypes ?? [],
          linkTypes: linkTypes.issueLinkTypes ?? [],
          affectedServices: fields.filter((f) => /affected service/i.test(f.name)),
          heartbeat,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [projectKey]);

  const checkJql = async () => {
    setJql(null);
    setJql(
      await Promise.all([
        runJql(`cairnRootCause = "${TEST_ROOT_CAUSE}"`),
        runJql(`issue.property[cairn].rootCause = "${TEST_ROOT_CAUSE}"`),
        runJql(`issue.property['cairn'].rootCause = "${TEST_ROOT_CAUSE}"`),
      ])
    );
  };

  const problemType = checks?.issueTypes.find((t) => /^problem$/i.test(t.name));
  const problemLinks = checks?.linkTypes.filter((l) => /problem/i.test(`${l.name} ${l.inward} ${l.outward}`)) ?? [];

  return (
    <Stack space="space.200">
      <Heading size="large">Cairn</Heading>
      <Text>Hello from the Cairn project page. Phase 0 platform checks for this site follow.</Text>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {!checks && !error && <Spinner label="Running checks" />}
      {checks && (
        <Stack space="space.200">
          <Heading size="small">Space</Heading>
          <Text>
            Key <Code>{checks.projectKey}</Code>, type <Code>{checks.projectTypeKey}</Code>{' '}
            {checks.projectTypeKey === 'service_desk'
              ? <Lozenge appearance="success">JSM</Lozenge>
              : <Lozenge appearance="moved">not JSM</Lozenge>}
          </Text>

          <Heading size="small">Problem work type</Heading>
          <Text>
            {problemType
              ? <Lozenge appearance="success">present</Lozenge>
              : <Lozenge appearance="moved">missing</Lozenge>}{' '}
            {problemType ? `id ${problemType.id}` : 'Not in this space.'}
          </Text>
          <Text>Work types in this space: {checks.issueTypes.map((t) => `${t.name} (${t.id})`).join(', ')}</Text>

          <Heading size="small">Problem/Incident link type</Heading>
          {problemLinks.length
            ? problemLinks.map((l) => (
                <Text key={l.id}>
                  <Lozenge appearance="success">found</Lozenge> name <Code>{l.name}</Code>, outward "{l.outward}",
                  inward "{l.inward}", id {l.id}
                </Text>
              ))
            : <Text><Lozenge appearance="moved">missing</Lozenge> No link type mentions "problem".</Text>}
          <Text>All link types: {checks.linkTypes.map((l) => l.name).join(', ')}</Text>

          <Heading size="small">Affected services field</Heading>
          {checks.affectedServices.length
            ? checks.affectedServices.map((f) => (
                <Text key={f.id}>
                  <Lozenge appearance="success">found</Lozenge> <Code>{f.id}</Code> "{f.name}", schema{' '}
                  {f.schema?.custom ?? f.schema?.type ?? 'n/a'}
                </Text>
              ))
            : <Text><Lozenge appearance="moved">missing</Lozenge> No field named like "Affected services".</Text>}

          <Heading size="small">Scheduled trigger (interval: day)</Heading>
          <Text>
            {checks.heartbeat
              ? `Last run ${checks.heartbeat.lastRunAt} (UTC), ${checks.heartbeat.runCount} run(s) so far.`
              : 'No run recorded yet. The first run comes about 5 minutes after deploy, then daily.'}
          </Text>

          <Heading size="small">Entity property JQL</Heading>
          <Text>
            First click "Write test property" in the Cairn panel on any work item, wait a minute for indexing,
            then run:
          </Text>
          <Button onClick={checkJql}>Run JQL checks</Button>
          {jql?.map((r) => (
            <Text key={r.jql}>
              {r.ok ? <Lozenge appearance="success">ok</Lozenge> : <Lozenge appearance="removed">error</Lozenge>}{' '}
              <Code>{r.jql}</Code>: {r.detail}
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
