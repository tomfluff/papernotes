import { expect, it } from 'vitest';
import { identify, type Paper } from '../../src/app/papers';

const kept: Paper = { id: 'A', fingerprint: 'A', version: 'v1', size: 10, name: 'P', fileName: 'p.pdf', comments: 1, openedAt: 0 };

it('recognises a kept paper, and never merges two different copies of it', () => {
  expect(identify([], 'A', 'v1', 10)).toEqual({ known: undefined, id: 'A' });
  expect(identify([kept], 'A', 'v1', 10).known).toBe(kept);
  const other = identify([kept], 'A', 'v2', 10);
  expect(other.known).toBeUndefined();
  expect(other.id).not.toBe('A');
  expect(identify([kept], 'A', 'v1', 11).id).not.toBe('A');
});
