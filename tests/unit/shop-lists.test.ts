import { expect, it } from 'vitest';
import { listProgress, shoppingLists } from '../../src/domain/pinyin-shop';
import { ui } from '../../content/narration.json';

it('PLAY-09: every shopping list has distinct pictured choices, a paired sentence and a matching request', () => {
  for (const list of shoppingLists) {
    expect(list.items).toHaveLength(2);
    expect(new Set(list.items).size).toBe(list.items.length);
    expect(new Set(list.goods.map((p) => p.id)).size).toBe(6);
    expect(list.sentence.audioKind).toBe('private');
    const request = ui[list.voiceId.slice(3) as keyof typeof ui].text;
    expect(request).toContain(list.customer);
    for (const product of list.requested) {
      expect(list.goods).toContain(product);
      expect(request).toContain(product.name);
    }
  }
});

it('PLAY-09: only missing items consume remaining capacity and completed requests stay complete', () => {
  const list = shoppingLists[0]!;
  const rest = ['a', 'b', 'c', 'd'];
  expect(listProgress(list, [...rest, 'e']).available).toBe(false);
  expect(listProgress(list, [...rest, list.items[0]!]).available).toBe(true);
  expect(listProgress(list, [...rest, ...list.items])).toEqual({
    available: false,
    complete: true,
  });
});
