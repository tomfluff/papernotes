import { describe, expect, it } from 'vitest';
import { countBySection, joinRun, linkComments, matchesQuery, pageComments, readingPos, tidy, type Box, type RawAnnotation } from '../../src/features/pdf/comments';

const view: Box = [0, 0, 612, 792];
const raw = (o: Partial<RawAnnotation> & Pick<RawAnnotation, 'id' | 'rect'>): RawAnnotation => ({
  page: 1, view, type: 'Text', author: 'R', text: '', date: null, quadPoints: null, color: null, inReplyTo: null, ...o,
});
const quad = ([x0, y0, x1, y1]: Box) => [x0, y1, x1, y1, x0, y0, x1, y0];

describe('text', () => {
  it('adds a space where runs leave a visible gap', () => {
    expect(joinRun([{ str: 'world', x: 40, y: 0, w: 30, h: 10 }, { str: 'hello', x: 0, y: 0, w: 30, h: 10 }])).toBe('hello world');
  });
  it('joins hyphenated line breaks and trims leading punctuation', () => {
    expect(tidy(', magni-  fication  works')).toBe('magnification works');
  });
  it('search needs every word', () => {
    expect(matchesQuery('cut this paragraph', 'para cut')).toBe(true);
    expect(matchesQuery('cut this paragraph', 'para keep')).toBe(false);
    expect(matchesQuery('anything', '  ')).toBe(true);
  });
});

describe('linkComments', () => {
  const items = [{ str: 'saved in the browser', x: 100, y: 500, w: 100, h: 10 }];
  const all = [
    ...pageComments([
      raw({ id: '1R', rect: [100, 600, 120, 620], text: 'Top note' }),
      raw({ id: '2R', rect: [100, 498, 200, 510], type: 'Highlight', quadPoints: quad([100, 498, 200, 510]) }),
      raw({ id: '3R', rect: [204, 498, 224, 518], text: 'Which browsers?' }),
      raw({ id: '4R', rect: [100, 600, 120, 620], text: 'Agreed.', inReplyTo: '1R' }),
      raw({ id: '5R', rect: [100, 600, 120, 620], text: 'Accepted set by Co-author', inReplyTo: '1R' }),
    ], items),
    ...pageComments([raw({ id: '6R', page: 2, rect: [100, 700, 120, 720], text: 'Page two' })], []),
  ];
  const { list, byId } = linkComments(all);

  it('numbers comments in reading order, page by page, top first', () => {
    expect(list.map((c) => `${c.n}:${c.id}`)).toEqual(['1:1R', '2:3R', '3:6R']);
  });
  it('threads replies but hides review-state markers', () => {
    expect(byId.get('1R')!.replies.map((r) => r.id)).toEqual(['4R']);
  });
  it('anchors an empty highlight to the note beside it, sharing its number and text', () => {
    expect(byId.get('2R')!.linkedTo).toBe('3R');
    expect(byId.get('2R')!.n).toBe(2);
    expect(byId.get('3R')!.excerpt).toBe('saved in the browser');
    expect(byId.get('3R')!.excerptKind).toBe('highlighted');
  });
});

describe('countBySection', () => {
  it('counts a subsection inside its section and stops at the next section', () => {
    const c = (page: number, top: number) => ({ page, region: [0, 0, 0, top] as Box }) as Parameters<typeof countBySection>[1][number];
    const flat = [
      { pos: readingPos(1, 700), depth: 0 },
      { pos: readingPos(2, 700), depth: 0 },
      { pos: readingPos(2, 300), depth: 1 },
      { pos: readingPos(3, 700), depth: 0 },
    ];
    countBySection(flat, [c(1, 800), c(1, 500), c(2, 500), c(2, 200), c(3, 600)]);
    expect(flat.map((f) => (f as { count?: number }).count)).toEqual([1, 2, 1, 1]);
  });
});
