import React, { useState } from 'react';
import ForgeReconciler, {
  Button,
  Code,
  Heading,
  Inline,
  SectionMessage,
  Stack,
  Text,
  useProductContext,
} from '@forge/react';
import { requestJira } from '@forge/bridge';

// Phase 0 hello-world incident panel.
// It also lets Victor write a throwaway value to the `cairn` issue property,
// so the entity property JQL index ([VERIFY] in SPEC.md 5) can be tested.
const TEST_ROOT_CAUSE = 'PHASE0-TEST';

const App = () => {
  const context = useProductContext();
  const issueKey: string | undefined = (context?.extension as { issue?: { key?: string } } | undefined)
    ?.issue?.key;
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const writeTestProperty = async () => {
    if (!issueKey) return;
    setError(null);
    const res = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/properties/cairn`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 0, rootCause: TEST_ROOT_CAUSE }),
    });
    if (!res.ok) {
      setError(`Write failed: HTTP ${res.status} ${await res.text()}`);
      return;
    }
    // Read it straight back to prove it was stored under this key.
    const back = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/properties/cairn`, {
      headers: { Accept: 'application/json' },
    });
    const backText = back.ok ? JSON.stringify((await back.json()).value) : `HTTP ${back.status}`;
    setStatus(`PUT returned HTTP ${res.status}. Read back: ${backText}`);
  };

  const removeTestProperty = async () => {
    if (!issueKey) return;
    setError(null);
    const res = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/properties/cairn`, {
      method: 'DELETE',
    });
    if (res.ok || res.status === 404) setStatus(`Removed the cairn property from ${issueKey}.`);
    else setError(`Remove failed: HTTP ${res.status} ${await res.text()}`);
  };

  return (
    <Stack space="space.150">
      <Heading size="small">Cairn says hello</Heading>
      <Text>Work item: {issueKey ?? 'loading...'}</Text>
      <Text>
        Phase 0 test: write <Code>cairn.rootCause = "{TEST_ROOT_CAUSE}"</Code> to this work item, then
        run the JQL check on the Cairn project page.
      </Text>
      <Inline space="space.100">
        <Button onClick={writeTestProperty} isDisabled={!issueKey}>
          Write test property
        </Button>
        <Button appearance="subtle" onClick={removeTestProperty} isDisabled={!issueKey}>
          Remove test property
        </Button>
      </Inline>
      {status && <SectionMessage appearance="success"><Text>{status}</Text></SectionMessage>}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
