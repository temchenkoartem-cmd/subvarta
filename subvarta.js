// SubVarta · MIT · Browser and Node.js 20+
function makeSubVarta() {
  'use strict';
  const segments = new Intl.Segmenter('uk', { granularity: 'grapheme' });
  const length = text => {
    let count = 0;
    for (const _ of segments.segment(text)) count++;
    return count;
  };
  const symbols = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '' };
  function plain(text) {
    return text.replace(/<\/?(?:i|b|u|s|c|v|lang|ruby|rt|font)(?:[.\s][^<>]*)?>|<\d[\d:.]*>/gi, '')
      .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name) => symbols[name])
      .replace(/[\u200B\u200E\u200F\uFEFF]/g, '').normalize('NFC').trim();
  }

  function time(value, vtt) {
    const pattern = vtt ? /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/
                        : /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/;
    const parts = pattern.exec(value);
    if (!parts) return NaN;
    const [, hours = '0', minutes, seconds, ms] = parts;
    const t = ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number(ms);
    return Number.isSafeInteger(t) ? t : NaN;
  }

  function stamp(t, vtt) {
    if (!Number.isSafeInteger(t) || t < 0) throw new RangeError('Invalid timestamp');
    const pad = n => String(Math.floor(n)).padStart(2, '0');
    return pad(t / 3600000) + ':' + pad(t / 60000 % 60) + ':' + pad(t / 1000 % 60)
      + (vtt ? '.' : ',') + String(t % 1000).padStart(3, '0');
  }

  function audit(source, options = {}) {
    const { cps = 17, width = 42, format = 'auto' } = options;
    if (!Number.isFinite(cps) || cps <= 0 || !Number.isInteger(width) || width <= 0 ||
        !['auto', 'srt', 'vtt'].includes(format)) throw new RangeError('Invalid options');
    const rows = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    const header = /^WEBVTT(?:[ \t].*)?$/.test(rows[0]) && !rows[0].includes('-->');
    const vtt = format === 'vtt' || (format === 'auto' && header);
    const cues = [], issues = [];
    const add = (line, code, level, uk, en) => issues.push({ line, code, level, uk, en });
    if (vtt && !header) add(1, 'HEADER', 'error', 'Додайте заголовок WEBVTT.', 'Add the WEBVTT header.');
    let pos = vtt && header ? 1 : 0;
    if (pos) {
      while (pos < rows.length && rows[pos].trim()) {
        if (rows[pos].includes('-->')) {
          add(pos + 1, 'SEPARATOR', 'error', 'Після заголовка потрібен порожній рядок.', 'Add a blank line after the header.');
          break;
        }
        pos++;
      }
    }

    let number = 0, lastStart = -1, furthest = null;
    while (pos < rows.length) {
      if (!rows[pos].trim()) { pos++; continue; }
      const first = pos;
      while (pos < rows.length && rows[pos].trim()) pos++;
      const lead = rows[first].trim();
      if (vtt && (/^NOTE(?:[ \t]|$)/.test(lead) || /^(STYLE|REGION)$/.test(lead)) &&
          !rows.slice(first, pos).some(row => row.includes('-->'))) continue;
      number++;
      const hasId = !lead.includes('-->');
      const index = first + Number(hasId), line = index + 1;
      if (!vtt && (!hasId || !/^\d+$/.test(lead) || Number(lead) !== number)) {
        add(first + 1, 'INDEX', 'warning', `Очікується номер ${number}.`, `Expected cue number ${number}.`);
      }
      const match = index < pos && /^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(.*))?$/.exec(rows[index].trim());
      const start = match ? time(match[1], vtt) : NaN;
      const end = match ? time(match[2], vtt) : NaN;
      if (!Number.isFinite(start) || !Number.isFinite(end) || match[3]?.includes('-->')) {
        const example = vtt ? '00:01.000 --> 00:03.000' : '00:00:01,000 --> 00:00:03,000';
        add(Math.min(line, pos), 'TIME', 'error', 'Формат часу має бути таким — ' + example, 'Use times like ' + example);
        continue;
      }
      if (end <= start) {
        add(line, 'DURATION', 'error', 'Кінець має бути після початку.', 'End time must be after start time.');
        continue;
      }
      if (start < lastStart) {
        add(line, 'ORDER', 'error', 'Репліка починається раніше за попередню.', 'Cue starts out of order.');
      } else if (furthest && start < furthest.end) {
        const ms = Math.min(end, furthest.end) - start;
        add(line, 'OVERLAP', 'warning', `Збіг із реплікою №${furthest.number} на ${ms} мс.`, `Overlaps cue #${furthest.number} by ${ms} ms.`);
      }
      lastStart = Math.max(lastStart, start);
      const text = rows.slice(index + 1, pos);
      const clean = text.map(plain);
      const size = length(clean.join(' ').trim());
      const rate = size * 1000 / (end - start);
      const cue = { number, line, start, end, size, cps: Math.round(rate * 10) / 10 };
      cues.push(cue);
      if (!furthest || end > furthest.end) furthest = cue;
      if (!size) add(line, 'EMPTY', 'error', 'Немає видимого тексту.', 'Cue has no visible text.');
      if (text.length > 2) add(line, 'LINES', 'warning', 'Спробуйте вмістити текст у два рядки.', 'Try to keep this cue to two lines.');
      if (rate > cps) add(line, 'SPEED', 'warning', `${cue.cps} зн/с за ліміту ${cps}.`, `${cue.cps} characters/s exceeds ${cps}.`);
      clean.forEach((value, i) => {
        const row = line + i + 1;
        if (/^\s*\d[\d:.,]+\s*-->/.test(text[i])) {
          add(row, 'SEPARATOR', 'error', 'Відділіть репліки порожнім рядком.', 'Separate cues with a blank line.');
        }
        const n = length(value);
        if (n > width) add(row, 'WIDTH', 'warning', `${n} знаків у рядку за ліміту ${width}.`, `${n} characters on one line exceeds ${width}.`);
        const mixed = value.match(/[\p{L}\p{M}]+/gu)?.some(word => /\p{Script=Latin}/u.test(word) && /\p{Script=Cyrillic}/u.test(word));
        if (mixed) add(row, 'MIXED', 'warning', 'В одному слові є і латиниця, і кирилиця.', 'One word mixes Latin and Cyrillic letters.');
      });
    }
    if (!number) add(1, 'NO_CUES', 'error', 'Не знайдено реплік.', 'No cues found.');
    const errors = issues.filter(i => i.level === 'error').length;
    return { format: vtt ? 'vtt' : 'srt', cues, issues, errors, warnings: issues.length - errors, duration: furthest?.end || 0 };
  }

  // Shift only when the complete file can be retimed without clipping or losing sync.
  function shift(source, offset, options = {}) {
    const report = audit(source, options);
    if (report.errors || !Number.isSafeInteger(offset)) throw new RangeError('Check file and offset');
    const vtt = report.format === 'vtt';
    if (vtt && (/X-TIMESTAMP-MAP\s*=/i.test(source) || /<\d[\d:.]*>/.test(source))) {
      throw new RangeError('Cannot shift mapped or inline timestamps');
    }
    const parts = source.split(/(\r\n?|\n)/);
    for (const cue of report.cues) {
      const idx = (cue.line - 1) * 2;
      parts[idx] = parts[idx].replace(/^(\s*)\S+([ \t]+-->[ \t]+)\S+/, (_, left, arrow) =>
        left + stamp(cue.start + offset, vtt) + arrow + stamp(cue.end + offset, vtt));
    }
    return parts.join('');
  }
  return { audit, shift, stamp };
}

function runCli(args, read, write, warn) {
  const { audit } = makeSubVarta();
  const files = [], options = {};
  let json = false, strict = false, lang = 'en', positional = false;
  const usage = 'node subvarta.js [--strict] [--json] [--lang=uk] [--width=42] [--cps=17] <file.srt|file.vtt|-> ...';
  for (const arg of args) {
    if (positional) files.push(arg);
    else if (arg === '--') positional = true;
    else if (arg === '--help' || arg === '-h') { write(usage); return 0; }
    else if (arg === '--json') json = true;
    else if (arg === '--strict') strict = true;
    else if (/^--lang=(uk|en)$/.test(arg)) lang = arg.slice(7);
    else if (/^--cps=\d+(\.\d+)?$/.test(arg)) options.cps = Number(arg.slice(6));
    else if (/^--width=\d+$/.test(arg)) options.width = Number(arg.slice(8));
    else if (arg !== '-' && arg.startsWith('-')) { warn(usage); return 2; }
    else files.push(arg);
  }
  if (!files.length || files.filter(f => f === '-').length > 1) { warn(usage); return 2; }
  let status = 0;
  const reports = [];
  for (const file of files) {
    const format = /\.vtt$/i.test(file) ? 'vtt' : /\.srt$/i.test(file) ? 'srt' : 'auto';
    let report;
    try { report = audit(read(file === '-' ? 0 : file), { ...options, format }); }
    catch (err) { warn(`${JSON.stringify(file)} — ${err.message}`); status = 2; continue; }
    if (report.errors || (strict && report.warnings)) status = Math.max(1, status);
    if (json) reports.push({ file, ...report });
    else {
      const counts = [report.cues.length, report.errors, report.warnings];
      const labels = lang === 'uk' ? ['реплік', 'помилок', 'підказок'] : ['cues', 'errors', 'warnings'];
      write(`${JSON.stringify(file)} — ` + counts.map((n, i) => `${n} ${labels[i]}`).join(', '));
      for (const issue of report.issues) write(`  ${issue.line}  ${issue.code}  ${issue[lang]}`);
    }
  }
  if (json) write(JSON.stringify(reports, null, 2));
  return status;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ...makeSubVarta(), runCli };
  if (require.main === module) {
    const fs = require('node:fs');
    process.exitCode = runCli(process.argv.slice(2), file => fs.readFileSync(file, 'utf8'), console.log, console.error);
  }
}
