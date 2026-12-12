# DataForge

**A free, interactive data-analysis course that runs in the browser.** Arabic explanations with the English term beside every technical word, and practice that actually executes: you type a real Excel formula or a real SQL query, it runs inside the page, and it is checked against the right answer.

عربي: كورس تحليل بيانات مجاني وتفاعلي في المتصفح، من الصفر للاحترافية: شرح عربي ومصطلحات إنجليزية، وتمارين Excel وSQL بتتنفذ وتتصحح جوه الصفحة، مع اختبار تحديد مستوى وقسم مصطلحات.

**[Open the course](https://josam999.github.io/DataForge/)** · [Placement test](https://josam999.github.io/DataForge/#/placement) · [Glossary](https://josam999.github.io/DataForge/#/glossary)

There is nothing to install, no account, no server, and nothing is uploaded. Progress, quiz scores and the placement result are saved in the browser's local storage on the device.

## What a lesson looks like

Every lesson is three parts, in the same order:

1. **شرح** — a short explanation with a worked example, and the mistakes people actually make.
2. **تمرين عملي** — hands-on, done inside the page, checked the moment you press the button.
3. **اختبار** — 3 questions with instant feedback and the reason for each answer.

A lesson counts as done when you have read it, solved the exercise, and scored at least 60% on its test. Each stage ends with a small project, written out step by step.

## The stages

| # | Stage | Lessons | What the learner does |
| --- | --- | --- | --- |
| 1 | الأساسيات — Foundations | 4 | What analysis is, data types and levels of measurement, turning a vague request into a measurable question, data quality and cleaning |
| 2 | Excel | 6 | Cell references, aggregate functions, IF/AND/OR, COUNTIF/SUMIF, VLOOKUP, Pivot tables — with real formulas typed into a real sheet |
| 3 | SQL | 7 | SELECT and WHERE, ORDER BY/LIMIT/DISTINCT, GROUP BY and HAVING, JOINs, CASE and subqueries, window functions — every query runs on a real database |
| 4 | الإحصاء — Statistics | 5 | Mean/median/standard deviation, distributions and percentiles, correlation vs causation, sampling and margin of error, p-values and A/B tests |
| 5 | الخوارزميات — Algorithms | 4 | Algorithmic thinking, search and sort, Big-O, choosing the right approach as data grows |
| 6 | Power BI | 5 | Desktop vs Service, Power Query, star schema and relationships, DAX basics, dashboard design |
| 7 | المشروع النهائي — Final project | 3 | Scope document, cleaning and analysis, the report and how to present it |
| 8 | مقابلات العمل — Interview prep | 3 | Question types, common SQL and Excel questions, STAR and telling your project story |

37 lessons and 111 test questions in total.

## The practice runs for real

### SQL

Four tables ship with the app and are queryable in the page: `customers` (12 rows), `products` (8), `orders` (40) and `order_items` (71). You write the query in a text box; it executes in the browser and the result table appears. Your result is compared with the reference query's result, so any correct query passes — a different join order, a different alias, `COUNT(*)` instead of `COUNT(1)`.

Supported: `SELECT` / `DISTINCT` / `WHERE` (with `AND`, `OR`, `IN`, `BETWEEN`, `LIKE`, `IS NULL`), `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT`, `JOIN` and `LEFT JOIN`, `CASE WHEN`, scalar subqueries, and window functions (`ROW_NUMBER`, `RANK`, `DENSE_RANK`, and `SUM`/`AVG`/`COUNT`/`MIN`/`MAX` with `OVER (PARTITION BY … ORDER BY …)`).

### Excel

Each Excel exercise is a small sheet with column letters and row numbers. The target cell is an input: you type `=SUM(B2:B7)` and the app evaluates it and compares the value with the expected one. The check is on the value, not the spelling, so `=SUM(B2:B7)` and `=B2+B3+B4+B5+B6+B7` both pass; where the point of the lesson is to write a function, the exercise asks for a formula and refuses a typed-in number.

Supported functions: `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `COUNTBLANK`, `IF`, `AND`, `OR`, `NOT`, `COUNTIF`, `SUMIF`, `AVERAGEIF`, `COUNTIFS`, `SUMIFS`, `AVERAGEIFS`, `VLOOKUP` (exact match), `ROUND`, `ABS`, `LEN`, `LEFT`, `RIGHT`, `UPPER`, `LOWER`, `MEDIAN`, `SUMPRODUCT`, `IFERROR`. Anything outside that set returns a clear "unknown function" message instead of a wrong number.

### Statistics, algorithms, Power BI, interviews

Those lessons use exercises with real numbers and real feedback rather than multiple choice everywhere: median and percentiles on a real list, margin of error from a sample size, the relative lift in an A/B test, the number of operations at a given input size. The conceptual stages (Power BI, interviews) use ordering and terminology exercises, and say so.

## The placement test

A pool of 45 questions across five areas (foundations, Excel, SQL, statistics, Power BI), three difficulty levels each. A run asks 30: the next question comes from the area with the fewest answers so far, and its difficulty follows your last answer — harder after a right one, easier after a wrong one.

The report gives an overall percentage and a level label, a score for each area, what is strong, what is missing, and a study order that links straight into the stages. It is stored on the device and can be retaken.

## The glossary

101 terms, each in Arabic and English with a definition and a concrete example, tagged with the stage it belongs to. Searchable in both languages, filterable by stage.

## How to run it

### Online

Open <https://josam999.github.io/DataForge/>. That is the whole install. On a phone it is built mobile first; the sheet scrolls sideways inside its own box and the practice stays usable at 390px wide.

### Offline, no install

1. Press **Code**, then **Download ZIP**, and unzip it.
2. Open `index.html` in the browser. Everything works without internet; there is no server call anywhere in the app.

### Your progress

Saved in `localStorage` under `dataforge.progress.v1`. Clearing site data or the browser's cache wipes it, and **تقدمي → مسح التقدم** resets it on purpose.

To survive that, **تقدمي → بياناتك** has **نزّل نسخة احتياطية** and **استورد نسخة**. The export is one small JSON file with every lesson, every quiz score, every solved exercise and the placement report. Importing adds to what is already in the browser and never deletes: per lesson the further-along value wins, and the newer placement report is kept. A file that is not a DataForge backup, or is truncated, is refused before anything is written.

## Files

| File | What it is |
| --- | --- |
| `index.html` | the shell: header, the four views, and the script tags |
| `app.css` | the whole design, mobile first |
| `engine.js` | the SQL interpreter and the spreadsheet formula evaluator |
| `db.js` | the sample database the SQL exercises run on |
| `content1.js` | stages 1–4: foundations, Excel, SQL, statistics |
| `content2.js` | stages 5–8: algorithms, Power BI, final project, interviews |
| `glossary.js` | the 101 terms |
| `placement.js` | the placement questions and areas |
| `app.js` | routing, progress, the practice widgets, the placement report, the progress export/import |
| `LICENSE` | MIT |

Nine files, about 330 KB of text, no dependencies and no build step.

## Tech, honestly

- Plain HTML, CSS and JavaScript. No framework, no bundler, no package manager, no CDN, no fonts to download.
- **The SQL engine is written for this course.** It is a small recursive-descent parser and evaluator in `engine.js`, not SQLite compiled to WebAssembly. That keeps the download tiny and the first screen fast on a weak phone, and it is why the supported syntax is a defined subset rather than all of SQL.
- **The spreadsheet is the same idea**: a tokenizer, a parser and an evaluator for formulas, with a sheet object that resolves cell references and ranges, and detects circular references.
- All nine files load as ordinary `<script>` tags on first paint, about 300 KB uncompressed and far less gzipped. Nothing else is fetched, and there is no service worker.
- No analytics, no tracking, no cookies, no network calls.

## What was tested

- Every exercise's reference answer and every test question was validated before publishing: 37 of 37 practices accept the correct answer, 37 of 37 tests score full, no question has a broken answer key.
- The SQL engine's results were checked against SQLite on 23 queries covering filtering, aggregation, `HAVING`, joins, `CASE`, subqueries and `RANK`; the results matched.
- The nine deployed files are byte-identical to the build: SHA-256 from `raw.githubusercontent.com` matches the local files.
- The live site was driven at 390×844 with real touch and keystrokes: the home screen renders all 8 stages, a real Excel formula typed into the sheet is accepted by the checker (and a missing cell is reported on the first try), a real SQL query executed and returned the six-city result table, and the placement test was run end to end — 30 questions, report with five area scores.
- The browser console shows no app errors on the live page.

## Limitations

- **Power BI is taught, not run.** A static page cannot host Power BI. That stage is explanations, ordering and terminology exercises, and a project the learner does in Power BI Desktop — or on paper if they do not have it installed. Nothing in that stage pretends to execute DAX.
- **Pivot tables are taught conceptually.** The lesson explains the four areas and the refresh behaviour, and the hands-on exercise is a real `SUMIFS`/`COUNTIFS` that produces the same summary. There is no in-page pivot widget.
- **The SQL engine is a teaching subset.** No `UNION`, no CTEs, no date functions, no `INSERT`/`UPDATE`/`DELETE`. A correct query written in unsupported syntax returns an error message rather than a wrong result.
- **The Excel evaluator covers the functions the course teaches.** Anything else says it does not know the function.
- **Tested in Chrome with an iPhone viewport, not on a real iPhone or Android device.** The layout is mobile first and was checked at 390px, but real Safari and a real touch keyboard were not part of the test.
- **No offline caching.** "Offline" means downloading the ZIP and opening `index.html`, not a service worker that keeps the hosted site working without a connection.
- **The content is Arabic.** English appears as the technical term next to each concept, not as a full second language of the course.
- **It is a course, not a certificate.** Finishing it does not by itself make anyone job-ready; the final project and the interview stage are the parts that carry the weight, and they are the parts a learner has to do themselves.
- **The placement test is a self-assessment across five areas, not a validated psychometric instrument.** It measures what this course teaches, and its study order is a recommendation.
- **The sample database is fictional.** The customers, products, orders and amounts were generated for the course.

## Keywords

free data analysis course · Arabic data analysis course · learn SQL in the browser · interactive SQL practice · Excel formula practice · Power BI course · statistics for data analysts · data analyst interview questions · placement test for data analysis · offline data analysis course · no signup course

كورس تحليل بيانات · تحليل بيانات من الصفر · تعلم SQL بالعربي · تمارين SQL تفاعلية · معادلات Excel · Power BI بالعربي · إحصاء لتحليل البيانات · أسئلة مقابلات محلل بيانات · اختبار تحديد مستوى · كورس مجاني بدون تسجيل

## More projects by the same developer

Everything here is free, runs in the browser or on your own machine, and is built by [josam999](https://github.com/josam999).

| Project | What it does | Try it |
| --- | --- | --- |
| **DataForge** | Free interactive data-analysis course: 8 stages, 37 lessons, real SQL and Excel practice, glossary, placement test. | [live](https://josam999.github.io/DataForge/) |
| **FrameForge** | Type a script, get a finished short video. One Go binary, runs on a phone in Termux. | [repo](https://github.com/josam999/frameforge) |
| **CVForge** | Free ATS-friendly CV builder: 24 templates, ATS score, job-ad keyword match, Word and PDF. | [live](https://josam999.github.io/cvforge/) |
| **FileForge** | Converts files inside the browser: PDF, Word, Excel, images, OCR, PDF tools. Nothing is uploaded. | [live](https://josam999.github.io/fileforge/) |
| **EngForge** | English course from zero to C2 for Arabic speakers, offline in the browser. | [live](https://josam999.github.io/EngForge/) |
| **FrenForge** | French course from zero to C2 for Arabic speakers, with recorded audio. | [live](https://josam999.github.io/FrenForge/) |
| **DownloadForge** | Paste a video link, get the file in any quality or audio only, with the real size of every option. | [live](https://josam999.github.io/DownloadForge/) |

## License

MIT. See [LICENSE](LICENSE).
