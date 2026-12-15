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

interface SearchHit { id: string; key: string }

// POST /rest/api/3/search/jql. reconcileIssues asks Jira to include recent writes
// to those issue ids (the endpoint is otherwise eventually consistent).
const search = async (jql: string, reconcileIssues: number[] = []) => {
  const res = await requestJira('/rest/api/3/search/jql', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, maxResults: 20, fields: ['summary'], reconcileIssues }),
  });
  const body = await res.text();
  if (!res.ok) return { ok: false as const, error: `HTTP ${res.status}: ${body}` };
  return { ok: true as const, hits: (JSON.parse(body).issues ?? []) as SearchHit[] };
};

const runJql = async (jql: string, reconcileIssues: number[] = []): Promise<JqlResult> => {
  const label = reconcileIssues.length ? `${jql}  [reconcile ${reconcileIssues.length}]` : jql;
  const r = await search(jql, reconcileIssues);
  if (!r.ok) return { jql: label, ok: false, detail: r.error };
  const keys = r.hits.map((i) => i.key);
  return { jql: label, ok: true, detail: keys.length ? `matched ${keys.join(', ')}` : 'valid JQL, 0 matches' };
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
    const out: JqlResult[] = [];
    // 1. Baseline: can search see this space's newest work items at all?
    const baselineJql = `project = "${projectKey}" ORDER BY created DESC`;
    const baseline = await search(baselineJql);
    if (!baseline.ok) {
      setJql([{ jql: baselineJql, ok: false, detail: baseline.error }]);
      return;
    }
    out.push({
      jql: baselineJql,
      ok: true,
      detail: baseline.hits.length ? `found ${baseline.hits.map((h) => h.key).join(', ')}` : '0 work items',
    });
    // 2. Read the cairn property back from each of them.
    for (const hit of baseline.hits.slice(0, 5)) {
      const list = await requestJira(`/rest/api/3/issue/${hit.key}/properties`, {
        headers: { Accept: 'application/json' },
      });
      out.push({
        jql: `GET ${hit.key} all property keys`,
        ok: list.ok,
        detail: list.ok
          ? JSON.stringify(((await list.json()).keys ?? []).map((k: { key: string }) => k.key))
          : `HTTP ${list.status}`,
      });
      const res = await requestJira(`/rest/api/3/issue/${hit.key}/properties/cairn`, {
        headers: { Accept: 'application/json' },
      });
      out.push({
        jql: `GET ${hit.key} property cairn`,
        ok: res.ok,
        detail: res.ok ? JSON.stringify((await res.json()).value) : `HTTP ${res.status}`,
      });
    }
    // 3. Property queries, plain and with reconcileIssues for the newest ids.
    const ids = baseline.hits.slice(0, 5).map((h) => Number(h.id));
    const queries = [
      `cairnRootCause = "${TEST_ROOT_CAUSE}"`,
      `issue.property[cairn].rootCause = "${TEST_ROOT_CAUSE}"`,
      `issue.property[cairn].rootCause IS NOT EMPTY`,
    ];
    for (const q of queries) out.push(await runJql(q));
    for (const q of queries) out.push(await runJql(q, ids));
    setJql(out);
  };

  const problemType = checks?.issueTypes.find((t) => /^problem$/i.test(t.name));
  const problemLinks = checks?.linkTypes.filter((l) => /problem/i.test(`${l.name} ${l.inward} ${l.outward}`)) ?? [];

  return (
    <Stack space="space.200">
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
            {checks.heartbeat?.lastRunAt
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
