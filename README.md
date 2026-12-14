# SubVarta

**[Open the subtitle checker](https://temchenkoartem-cmd.github.io/subvarta/)** · [Українською](#українською) · [Test runs](https://github.com/temchenkoartem-cmd/subvarta/actions/workflows/test.yml) · [MIT](LICENSE)

Check SRT and WebVTT captions in the browser or from a terminal. SubVarta highlights timing mistakes, dense lines and accidental mixtures of Cyrillic and Latin letters. It runs without a package manager or an API key.

A Latin **i** in “Мiсто” can look like the Ukrainian **і**. Open the Ukrainian example, select the mixed-script warning and replace the Latin **o** in the second caption with Cyrillic **о**. The warning disappears as you edit. SubVarta never swaps letters automatically.

## In a browser

1. Open the [editor](https://temchenkoartem-cmd.github.io/subvarta/). Switch between **UA** and **EN**. **Example** loads a sample in the selected language.
2. Paste captions or open a UTF-8 `.srt` or `.vtt` file up to 2 MiB. Choose a format if the pasted file has a missing header. Changing format changes validation only.
3. Click an issue or a timeline block to select its source line. Overlapping intervals occupy separate lanes. Adjust **Limits** for your audience.
4. To retime all cues, enter a signed offset in milliseconds and choose **Shift**. For example, `-250` moves cues a quarter of a second earlier. You can undo the last shift before editing again.
5. **Save copy** writes the current text, including any issues that remain. **JSON** exports a report without caption text. Keep the original file for comparison.

The editor processes captions in the tab. It has no analytics, uploads or autosave. Closing or reloading the tab discards changes. To work offline, keep [index.html](index.html) and [subvarta.js](subvarta.js) in the same folder and open the HTML file in a current browser.

## Command line

Use Node.js 20 or later from the repository root. There are no runtime dependencies. The CLI never rewrites input files.

~~~sh
node subvarta.js film.srt trailer.vtt
node subvarta.js --lang=uk --cps=15 --width=38 film.srt
node subvarta.js --strict --json film.srt > report.json
node subvarta.js --help
node --test subvarta.test.js
~~~

Pass `-` once for standard input. A `.vtt` extension requires a WEBVTT header. For standard input, a WEBVTT header selects WebVTT, otherwise SRT is assumed. JSON output is an array of reports with file names, cue statistics and diagnostics. Line numbers start at 1. Times are integer milliseconds.

| Exit | Meaning |
| --- | --- |
| 0 | No errors. Warnings are allowed by default. |
| 1 | Errors, or warnings with `--strict`. |
| 2 | Usage, configuration or input error. Check standard error. |

## Checks and trade-offs

| Codes | What to inspect |
| --- | --- |
| `TIME`, `DURATION`, `ORDER` | Timestamp syntax, positive duration and nondecreasing start times |
| `NO_CUES`, `EMPTY`, `HEADER`, `SEPARATOR` | Missing cues, visible text, header or blank lines |
| `INDEX`, `OVERLAP` | SRT numbering or simultaneous cues. An overlap may be intentional in [WebVTT](https://www.w3.org/TR/webvtt1/#webvtt-cue-timings). |
| `SPEED`, `WIDTH`, `LINES` | Defaults of 17 characters per second, 42 per line and two lines per cue. These are editing suggestions. |
| `MIXED` | Latin and Cyrillic letters inside one word. Review names and product labels manually. |

Character counts use Unicode grapheme clusters, including spaces. Line breaks count as a single space when measuring speed. Common caption tags and basic entities are handled, but this is a focused linter with no full markup validation, video playback or speech recognition. It cannot determine whether a translation is accurate.

The report counts cues with parseable positive intervals. The editor shows the first 150 issues and hides the timeline above 1,500 cues. The JSON report includes all detected issues. Shifting refuses structural errors, negative times, WebVTT inline timestamps and timestamp maps. It normalizes timestamp formatting. Browser text editing can normalize line endings and remove a UTF-8 BOM.

## Українською

**[Відкрити SubVarta](https://temchenkoartem-cmd.github.io/subvarta/)**. Субтитри обробляються у вкладці браузера. Файл із текстом залишається на вашому пристрої.

1. Натисніть **UA**, а потім **Приклад**. Відкриється український файл із трьома підказками.
2. Виберіть **Змішані абетки**. У слові «рікoю» на сьомому рядку замініть латинську «o» на українську «о».
3. Щоб прибрати накладання, змініть початок другої репліки з **00:00:02,700** на **00:00:02,900**. Для третьої репліки продовжте час показу до **00:00:07,800**. Після цих правок зауважень не залишиться.
4. Відкрийте власний SRT чи WebVTT у кодуванні UTF-8. Змініть **Ліміти** за потреби. Якщо весь текст запізнюється на пів секунди, введіть **-500** мс і натисніть **Зсунути**. Початок першої репліки не може стати від’ємним.
5. Натисніть **Зберегти**, щоб отримати копію. Сторінка не зберігає зміни після перезавантаження.

## Contributing

Issues and patches in Ukrainian or English are welcome. [Report a reproducible case](https://github.com/temchenkoartem-cmd/subvarta/issues/new) with a short **invented** caption, expected result, actual diagnostic, browser or Node version and chosen limits. Please keep private transcripts out of public issues.

For a parser change, add a failing example in [subvarta.test.js](subvarta.test.js), fix the engine and run the suite. For a new diagnostic, include both translations and a line-number check. The GitHub Actions workflow runs the tests, sends a sample through the CLI and checks the editor script syntax.

[MIT license](LICENSE)
