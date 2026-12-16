import React from 'react';
import { Button, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import type { ReadingNote } from '../app/readings';

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const FOOTER = 'Decision support, not legal advice. Check the classification with your compliance team.';

/** SPEC 11: met = success, not met = default, unknown = moved. */
export const resultLozenge = (r: 'met' | 'not_met' | 'unknown') =>
  r === 'met' ? <Lozenge appearance="success">met</Lozenge>
    : r === 'not_met' ? <Lozenge appearance="default">not met</Lozenge>
      : <Lozenge appearance="moved">unknown</Lozenge>;

export const ErrorBox = ({ message, onRetry, title }: { message: string; onRetry?: () => void; title?: string }) => (
  <SectionMessage appearance="error" title={title ?? 'Cairn could not do that'}>
    <Stack space="space.100">
      <Text>{message}</Text>
      {onRetry && <Inline><Button onClick={onRetry}>Retry</Button></Inline>}
    </Stack>
  </SectionMessage>
);

/** Every [READING] has an "Our reading" tag with its R-id (SPEC 11, CLAUDE.md). */
export const ReadingNotes = ({ notes }: { notes: ReadingNote[] }) =>
  notes.length === 0 ? null : (
    <Stack space="space.075">
      {notes.map((n) => (
        <Inline key={n.id} space="space.100" alignBlock="start">
          <Lozenge appearance="new">{n.id}</Lozenge>
          <Text size="small">{n.text}</Text>
        </Inline>
      ))}
      <Text size="small">The R-numbers refer to docs/INTERPRETATIONS.md in Cairn's source, which explains each one.</Text>
    </Stack>
  );
