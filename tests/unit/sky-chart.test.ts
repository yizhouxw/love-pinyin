import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Chart } from '../../src/sky/chart';
import { isles, stages } from '../../src/sky/course';
import { Flight } from '../../src/sky/flight';
import { iosPort, Speaker } from '../../src/sky/ports';

it('previews the matching island even when locked, without reusing a season image or moving the pilot', () => {
  const game = new Flight(iosPort(), new Speaker());
  const renders = new Set<string>();
  for (const index of isles.keys()) {
    game.menu('map', index * stages.length);
    const map = renderToStaticMarkup(createElement(Chart, { game }));
    const stamps = [...map.matchAll(/class="atlas-stamp" src="([^"]+)"/g)].map((m) => m[1]);
    expect(stamps).toHaveLength(isles.length);
    expect(map).toContain(`class="atlas-portrait" src="${stamps[index]}"`);
    expect(map.match(/aria-current="step"[^>]*data-status="open"/g)).toHaveLength(1);
    expect(map.match(/data-status="locked"/g)).toHaveLength(isles.length - 1);
    const file = 'island-' + index + '.webp';
    expect(stamps[index]).toMatch('/atlas/' + file);
    const image = readFileSync('src/sky/atlas/' + file);
    expect(image.toString('ascii', 8, 12)).toEqual('WEBP');
    renders.add(image.toString('base64'));
  }
  expect(renders.size).toBe(isles.length);
});
