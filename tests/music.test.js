// 배경음악 악보 확인: 마디 길이가 맞는지, 읽을 수 있는 음표인지. 실행: node --test tests/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNES } from '../src/sound/music.js';
import { note } from '../src/sound/recipes.js';

test('음 이름을 높이로 바꾼다', () => {
  assert.equal(Math.round(note('A4')), 440);
  assert.equal(note('Bb4'), note('A#4'));
});

test('가락은 한 마디가 8칸이고, 모두 읽을 수 있는 음이다', () => {
  for (const [id, { parts }] of Object.entries(TUNES)) {
    parts.forEach(({ lead, bars }, p) => {
      assert.equal(bars.length, 8, id + ' ' + (p + 1) + '번째 도막의 마디 수');
      bars.forEach(([, tune], b) => {
        if (!lead && !tune) return; // 반주만 나오는 마디
        const where = id + ' ' + (p + 1) + '번째 도막 ' + (b + 1) + '마디';
        const words = tune.split(' ').map((w) => w.split('/'));
        assert.equal(words.reduce((n, [, size = 1]) => n + Number(size), 0), 8, where);
        for (const [name] of words) assert.ok(name === '-' || note(name) > 100, where + ' ' + name);
      });
    });
  }
});
