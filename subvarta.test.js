'use strict';
const test = require('node:test');
const api = require('./subvarta.js');

function suite(api, test) {
  const { audit, shift, runCli } = api;
  const equal = (a, b) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(JSON.stringify({ actual: a, expected: b }));
  };
  const rejects = fn => {
    try { fn(); } catch (err) { if (err instanceof RangeError) return; throw err; }
    throw Error('Expected a RangeError');
  };
  const one = '1\n00:00:00,100 --> 00:00:03,100\nПривіт, світе!';
  const vtt = 'WEBVTT\n\ncard\n00:01.200 --> 00:03.400 align:start\n<v Оля>Світанок';
  const codes = (s, o) => audit(s, o).issues.map(i => i.code);
  test('SRT with BOM and CRLF', () => equal(codes('\uFEFF' + one.replaceAll('\n', '\r\n')), []));
  test('WebVTT IDs, settings and annotations', () => equal(audit(vtt).cues[0].size, 8));
  test('Skip WebVTT notes, styles and regions', () => {
    const file = vtt.replace('card', 'NOTE example\nhello\n\nSTYLE\n::cue { color: white }\n\nREGION\nid:1\n\ncard');
    equal(codes(file), []);
    equal(audit(file).cues.length, 1);
  });
  test('Grapheme clusters, accents and entities', () => equal(audit(one.replace('Привіт, світе!', '👨‍👩‍👧‍👦ї&amp;')).cues[0].size, 3));
  test('Mixed script reports the precise text line', () => equal(audit(one + '\nМiсто').issues.map(i => [i.code, i.line]), [['MIXED', 4]]));
  test('Separate languages and Ukrainian apostrophes are fine', () => equal(codes(one + '\nп’ять Kyiv'), []));
  test('Reject a time with 60 seconds', () => equal(codes(one.replace('03,100', '60,100')), ['TIME']));
  test('Require a WebVTT header for .vtt input', () => equal(codes(vtt.slice(8), { format: 'vtt' }), ['HEADER']));
  test('Require a break after the header', () => equal(codes(vtt.replace('\n\ncard\n', '\n')), ['SEPARATOR']));
  test('Missing blank between cues', () => equal(codes(one + '\n' + one).includes('SEPARATOR'), true));
  test('Reject reversed intervals', () => equal(codes(one.replace('00,100', '05,100')), ['DURATION']));
  test('Empty and markup-only inputs', () => {
    equal(codes(' '), ['NO_CUES']);
    equal(codes(vtt.replace('Світанок', '<b></b>')), ['EMPTY']);
  });
  test('Allow touching boundaries', () => equal(codes(one + '\n\n2\n00:00:03,100 --> 00:00:04,500\nТак'), []));
  test('Detect a long cue overlapping two shorter cues', () => {
    const file = 'WEBVTT\n\n00:00.000 --> 00:08.000\na\n\n00:01.000 --> 00:02.000\nb\n\n00:03.000 --> 00:04.000\nc';
    equal(codes(file), ['OVERLAP', 'OVERLAP']);
  });
  test('Reject out of order cues', () => equal(codes(vtt + '\n\n00:00.000 --> 00:00.500\nЯ'), ['ORDER']));
  test('Configurable reading limits', () => equal(codes(one, { cps: 3, width: 9 }), ['SPEED', 'WIDTH']));
  test('Reject a zero limit', () => rejects(() => audit(one, { cps: 0 })));
  test('Line count and numbering', () => equal(codes(one.replace('1\n', '3\n') + '\nЯ\nТут'), ['INDEX', 'LINES']));
  test('Preserve BOM, text and original line endings on a round trip', () => {
    const source = '\uFEFF' + one.replaceAll('\n', '\r\n') + '\r\n';
    equal(shift(shift(source, 3599900), -3599900), source);
  });
  test('Carry across hours and keep cue settings', () => equal(shift(vtt, 3598800), vtt.replace('00:01.200 --> 00:03.400', '01:00:00.000 --> 01:00:02.200')));
  test('Refuse negative, inline or mapped times', () => {
    rejects(() => shift(one, -101));
    rejects(() => shift(vtt + ' <00:02.000>test', 50));
    rejects(() => shift(vtt.replace('WEBVTT', 'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0'), 50));
  });
  const cli = (args, data) => {
    const out = [], err = [];
    const status = runCli(args, key => { if (!(key in data)) throw Error('missing'); return data[key]; }, x => out.push(x), x => err.push(x));
    return { status, out, err };
  };
  test('JSON reports omit subtitle text', () => {
    const { out, status } = cli(['--json', '-'], { 0: one });
    equal(status, 0);
    equal(JSON.parse(out[0])[0].cues[0].start, 100);
    equal(out[0].includes('Привіт'), false);
  });
  test('Strict mode promotes warnings to failure', () => {
    equal(cli(['--strict', '--width=3', '-'], { 0: one }).status, 1);
    equal(cli(['--width=3', '-'], { 0: one }).status, 0);
  });
  test('Distinguish issues from file and usage errors', () => {
    equal(cli(['demo.vtt'], { 'demo.vtt': one }).status, 1);
    equal(cli(['missing', 'demo.vtt'], { 'demo.vtt': one }).status, 2);
    equal(cli(['--typo', '-'], { 0: one }).status, 2);
  });
}

suite(api, test);
