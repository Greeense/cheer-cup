// 효과음 시험: 소리를 직접 듣지 않고, 만드는 법이 빠짐없이 맞는지 본다. 실행: node --test tests/*.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RECIPES } from '../src/sound/recipes.js';

const VALID = /^[A-G]#?[2-7]$/;

test('소리마다 이름과 크기가 있고, 만드는 값이 모두 맞다', () => {
  for (const [id, { name, loud, play }] of Object.entries(RECIPES)) {
    let made = 0;
    const num = (v) => assert.ok(Number.isFinite(v) && v > 0, id + ': ' + v);
    const times = ({ at = 0, len = 0.1, vol = 0.1, attack = 0.004 } = {}) => {
      made++;
      assert.ok(at >= 0, id);
      num(len);
      num(vol);
      assert.ok(attack < len, id + ': 커지는 시간이 전체보다 길다');
    };
    const byName = (n, v) => {
      assert.match(n, VALID);
      if (v?.to) assert.match(v.to, VALID);
      times(v);
    };
    const byPitch = (f, v) => {
      num(f);
      if (v.to) num(v.to);
      times(v);
    };
    play({ tone: byPitch, bell: byPitch, noise: (v) => byPitch(v.f, v), mallet: byName, horn: byName });
    assert.ok(made > 0 && name && loud > 0, id);
  }
});

test('게임에서 부르는 소리는 모두 목록에 있고, 안 쓰는 소리는 없다', () => {
  const files = ['pages', 'components', 'scene', 'sound'].flatMap((d) => readdirSync(new URL('../src/' + d, import.meta.url)).map((f) => '../src/' + d + '/' + f));
  const text = files.filter((f) => !f.endsWith('recipes.js')).map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  const called = new Set([...text.matchAll(/(?:\bplay|\.sound)\('(\w+)'/g)].map((m) => m[1]));
  for (const id of called) assert.ok(RECIPES[id], '없는 소리: ' + id);
  // 앞으로·뒤로·쉬기는 칸의 종류 이름으로 부른다: play(e.kind)
  for (const id of Object.keys(RECIPES)) assert.ok(called.has(id) || ['forward', 'back', 'rest'].includes(id), '안 쓰는 소리: ' + id);
});
