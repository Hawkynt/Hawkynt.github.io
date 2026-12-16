# Spreadsheet

A full-featured, browser-based spreadsheet application that aims to provide a familiar Excel-like editing experience inside the »SynthelicZ« desktop environment, supporting formulas, formatting, charting, and file import/export.

## Product Requirements

### Purpose
The Spreadsheet app provides a comprehensive data editing and analysis tool within the »SynthelicZ« desktop, enabling users to work with tabular data, perform calculations, and create visualizations without leaving the browser-based environment. It fills the role of a primary productivity application, making the desktop suitable for real work involving numbers, finances, and structured data.

### Key Capabilities
- Grid-based cell editing with keyboard navigation and multi-selection
- Formula engine with 60+ functions spanning math, statistics, text, logic, lookup, date/time, and financial categories
- Cell formatting including fonts, colors, alignment, number formats, borders, and conditional formatting
- Multi-sheet workbooks with cross-sheet references and named ranges
- Charting (bar, line, pie, scatter, area) from selected data
- File import/export supporting CSV, TSV, and XLSX formats
- Data tools including sorting, filtering, text-to-columns, deduplication, and validation
- Full undo/redo history with clipboard operations and paste special

### Design Reference
Modeled after Microsoft Excel and Google Sheets, with a ribbon-style toolbar organized into tabs (Home, Insert, Formulas, Data, Format) and a formula bar above the grid, replicating the familiar spreadsheet workflow.

### Technical Constraints
- Runs inside an iframe within the »SynthelicZ« desktop shell
- Pure HTML, CSS, and JavaScript with no external frameworks or build steps
- Must function offline when opened from the file:// protocol
- Themed via CSS custom properties injected by the »SynthelicZ« theme engine

## User Stories

### Core Grid & Navigation
- [x] As a user, I can view a grid of cells organized into columns (A-Z) and rows (1-200)
- [x] As a user, I can click on any cell to select it and see its reference in the formula bar
- [x] As a user, I can navigate between cells using the keyboard (arrow keys, Tab, Enter)
- [x] As a user, I can type a cell address, range or existing range name into the name box and press Enter to select exactly that target, without grid keyboard shortcuts interfering.
- [x] As a user, I can select a range of cells by clicking and dragging
- [x] As a user, I can select multiple non-contiguous ranges using Ctrl+click
- [x] As a user, I can scroll through the grid with smooth virtual rendering
- [x] As a user, I can use Page Up/Page Down to jump through large sections of the grid
- [x] As a user, I can use Ctrl+Home/End to jump to the first/last used cell

### Cell Editing
- [x] As a user, I can type text, numbers, and formulas into cells
- [x] As a user, I can edit cell content in the formula bar above the grid
- [x] As a user, I can press F2 or double-click a cell to enter edit mode
- [x] As a user, I can press Escape to cancel an edit
- [x] As a user, I can see formulas prefixed with \`=\` evaluated and their results displayed

### Formula Engine
- [x] As a user, I can use mathematical operators (+, -, *, /, ^, %) in formulas
- [x] Given a signed operand, when a formula uses exponentiation (`^`), unary signs bind before exponentiation, so `=-2^2` is `4`, `=-A2^2` is `9` for A2 = 3, and `=-(2^2)` is `-4`. Parenthesized operands, signed exponents, function results and binary subtraction retain their meaning. Existing exponent-chain associativity is unchanged. See [Excel operator precedence](https://support.microsoft.com/en-us/excel/calculation-operators-and-precedence-in-excel).
- [x] As a user, I can reference other cells (e.g., =A1+B2) in formulas
- [x] As a user, I can use cell ranges (e.g., =SUM(A1:A10)) in formulas
- [x] As a user, I can use whole-column ranges (e.g., =SUM(A:A)) in range-based formulas
- [x] As a user, I can use math functions (SUM, AVERAGE, MIN, MAX, COUNT, ABS, ROUND, SQRT, etc.)
- [x] As a user, I can use statistical functions (MEDIAN, MODE, STDEV, VAR, COUNTIF, SUMIF, AVERAGEIF)
- [x] As a user, I can use text functions (CONCATENATE, LEFT, RIGHT, MID, LEN, UPPER, LOWER, TRIM, etc.)
- [x] As a user, I can use logical functions (IF, AND, OR, NOT, IFERROR, IFS, SWITCH)
- [x] As a user, I can use lookup functions (VLOOKUP, HLOOKUP, INDEX, MATCH, CHOOSE)
- [x] As a user, I can use date/time functions (NOW, TODAY, DATE, YEAR, MONTH, DAY)
- [x] As a user, I can use financial functions (PMT, FV, PV, RATE, NPV, IRR)
- [x] As a user, I can use info functions (ISBLANK, ISNUMBER, ISTEXT, ISERROR, TYPE)
- [x] As a user, I can reference cells across sheets (e.g., =Sheet2!A1)
- [x] As a user, I can define named ranges and use them in formulas
- [x] As a user, I can see cell dependencies automatically recalculated when source values change
- [x] As a user, I can see formula errors displayed (e.g., #ERROR!, #REF!, #DIV/0!)
- [x] Given a formula divides by a zero-valued divisor (including a blank cell, negative zero or a calculated zero), when evaluated, then the cell displays `#DIV/0!` as a formula error, even if subsequent arithmetic would mask the invalid division.
- [x] Given a cell has a division-by-zero error, when a dependent formula uses its value, then the same error propagates through references and numeric range calculations; correcting the source allows dependents to recalculate normally. `IFERROR` can recover from the error and `ISERROR` detects it. Ordinary nonzero division and quoted text containing `/` retain their existing behavior.
- Given a numeric function with an invalid numeric domain (e.g., `=SQRT(-1)` or `=POWER(-1,0.5)`), when evaluated, the cell displays `#NUM!` and is marked as a formula error.
- Given non-numeric text where a number is required (e.g., `=A2*"abc"` with numeric A2, or `=SQRT("abc")`), when evaluated, the cell displays `#VALUE!` and is marked as a formula error.
- Given a valid calculation or the literal text `"NaN"`, when evaluated, its result is unchanged and is not marked as an error. Numeric text and blank cells retain their existing coercion behavior.
- Given either invalid-math error, when inspected by `ISERROR` or handled by `IFERROR`, the error is recognized and the fallback can be returned.
- Reference: [Excel numeric errors](https://support.microsoft.com/en-us/excel/how-to-correct-a-num-error) and [calculation operators and coercion](https://support.microsoft.com/en-us/excel/calculation-operators-and-precedence-in-excel).
- [x] As a user, I can toggle "Show Formulas" mode to see raw formulas instead of values
- [x] As a user, I can trace precedents and dependents of a formula cell
- [x] As a user, I can run error checking on formulas
- [x] As a user, I can insert a function from a categorized dialog with search and descriptions

#### Unknown function names

- Given a formula calling an unrecognized function (for example `=NOTAFUNC(1)`), when evaluated, the cell displays `#NAME?` and is marked as a formula error, rather than evaluating to zero.
- Given an unknown call inside arithmetic or another ordinary function, when evaluated, the name error is preserved instead of being coerced to a number. Existing error handlers (`IFERROR`, `ISERROR`, `ERROR.TYPE`) can handle or identify it; `IFNA` does not handle it.
- Given a recognized function in any supported letter case, or function-like text inside a quoted string, when evaluated, the normal result is preserved. Correcting a misspelled function clears the error.

Reference: [Excel: How to correct a #NAME? error](https://support.microsoft.com/en-gb/excel/how-to-correct-a-name-error).

### Date and Time Serial Values

- Given an unformatted cell containing `=TODAY()` or `=DATE(2026,12,13)`, when evaluated, then it displays a locale-formatted calendar date while retaining a numeric serial value (not a timestamp).
- Given `=YEAR(DATE(2026,12,13))`, `=MONTH(DATE(2026,12,13))` or `=DAY(DATE(2026,12,13))`, when evaluated, then the results are 2026, 12 and 13 as ordinary numbers.
- Given two dates, when subtracted, then the result is the number of calendar days; crossing a daylight-saving boundary does not change that result.
- Dates use the Excel 1900 serial system (1900-01-01 = 1, 1970-01-01 = 25569), reserving serial 60 for the historical fictitious leap day, which is not rendered as a real calendar date. Time is a fraction of a day. TODAY and NOW use the local civil clock; serial conversion and date arithmetic are timezone-independent.
- Standalone date-returning functions default to Date, and standalone time-returning functions to Time (NOW to Date and Time), unless the cell has an explicit number or custom format. Numeric expressions and date-part functions do not acquire a date format just because they contain a date function.
- Existing date/time consumers, date/time custom formats, and the calendar picker interpret numeric dates consistently as serial values. No migration of manually stored legacy millisecond numbers is inferred.

Reference behavior: [DATE](https://support.microsoft.com/en-us/excel/functions/date-function), [TODAY](https://support.microsoft.com/en-us/excel/functions/today-function), [NOW](https://support.microsoft.com/en-us/excel/functions/now-function), and the [1900 leap-year compatibility exception](https://learn.microsoft.com/en-us/office/troubleshoot/excel/wrongly-assumes-1900-is-leap-year).

#### Whole-column range behavior (#188)

- Given numeric values in A1:A3, when a formula outside column A evaluates `SUM(A:A)`, then it returns their sum, ignoring text and empty cells just as a bounded range does.
- Given a whole-column range such as `A:C`, when a range-based function reads it, then it reads the referenced columns from row 1 through the last nonempty cell in those columns, preserving gaps and row-major order. An entirely empty range supplies no values. Reversed column endpoints and lower-case or absolute column references are accepted.
- Given an existing whole-column formula, when a source cell is edited, cleared or first populated below the previous last used row, then the formula is recalculated. Dependencies include the referenced columns even when those columns are empty.
- Given a formula within its own whole-column range, when it evaluates that range, then it reports `#CIRC!` rather than using its previous value.
- Explicit cell ranges and scalar arguments retain their existing behavior. The grid grows dynamically; the engine does not materialize Excel's fixed million-row worksheet.

Reference: [Excel SUM function](https://support.microsoft.com/en-us/excel/functions/sum-function), [full-column reference](https://exceljet.net/glossary/full-column-reference).

### Circular references (#189)

- Given a formula in B9 that reads B9 (for example `=B9+1` or `=SUM(B8:B10)`), when it is evaluated, then it displays `#CIRC!` with the formula error flag and a visible circular-reference warning.
- Given formulas that depend on each other directly or through intermediate cells, when the dependency loop is completed, then the affected formulas display `#CIRC!` rather than a cached number. Formulas that read a circular dependency also report that error.
- Given an acyclic chain or two paths to the same precedent, when it is recalculated, then no circular error is reported. The same address on a different sheet is a distinct cell.
- Given a circular dependency, when an edit removes the loop (including a changed conditional or dynamic reference), then subsequent recalculation clears the error and restores the calculated values. Dependency edges remain available while a cell is in error.
- References are tracked when their values are read, including ranges and dynamic references supported by the formula engine. Address-only functions such as ROW do not read cell values. Iterative calculation is not supported.

The existing error styling and Error Checking panel expose the error; the status bar identifies a circular reference while the active sheet contains one, even after navigation. Conditional formatting expressions may read the cell they format without creating a formula dependency. References: [Excel circular references](https://support.microsoft.com/en-us/excel/remove-or-allow-a-circular-reference-in-excel), [Calc error codes](https://books.libreoffice.org/en/CG262/CG26219-CalcErrorCodes.html).

### Formatting
- [x] As a user, I can change the font family of selected cells
- [x] As a user, I can change the font size of selected cells
- [x] As a user, I can apply bold, italic, underline, and strikethrough styles
- [x] As a user, I can change the text color of selected cells
- [x] As a user, I can change the background/fill color of selected cells
- [x] As a user, I can set horizontal alignment (left, center, right)
- [x] As a user, I can set vertical alignment (top, middle, bottom)
- [x] As a user, I can toggle text wrapping within cells
- [x] As a user, I can merge and unmerge cells
- [x] As a user, I can set number formats (General, Number, Currency, Percentage, Date, Time, Scientific, Fraction, Text)
- [x] As a user, I can see General-format numbers rounded to at most 15 significant digits without unnecessary trailing zeros, while calculations retain their original precision
- [x] As a user, I can increase/decrease decimal places
- [x] As a user, I can toggle thousands separators
- [x] As a user, I can apply borders (all, outline, none, bottom) to cells
- [x] As a user, I can use border styles (thin, medium, thick, double, dotted, dashed) and colors
- [x] As a user, I can use the Format Cells dialog for comprehensive formatting
- [x] As a user, I can apply preset cell styles (Good, Bad, Neutral, Heading, Title, etc.)
- [x] As a user, I can apply conditional formatting rules (greater than, less than, equal, between, text contains, top/bottom 10, duplicates)


#### General number format

- Given a General-format cell containing `=0.1+0.2`, when its result is displayed, then it shows `0.3`.
- Given a finite numeric value, when General formatting is applied (including the custom `General` format), then the display rounds to at most 15 significant decimal digits, without insignificant fractional trailing zeros. Small nonzero values must not be rounded to zero; ordinary integers remain unpadded.
- Given a numeric value displayed in General format, when another formula references it, then the original numeric value is used, not the rounded display text.
- Given text, blanks, errors or an explicit non-General number format, when a cell is displayed, then its existing formatting behaviour is preserved.

Reference: [ECMAScript Number.prototype.toPrecision](https://tc39.es/ecma262/2026/multipage/numbers-and-dates.html#sec-number.prototype.toprecision).

### Clipboard Operations
- [x] As a user, I can cut, copy, and paste cells using keyboard shortcuts (Ctrl+X/C/V)
- [x] As a user, I can use Paste Special to paste only values, formulas, or formats
- [x] As a user, I can cut and paste cells, moving formulas with relative references
- [x] As a user, I can paste data from external sources (external clipboard) into the grid

### Row & Column Management
- [x] As a user, I can insert rows and columns
- [x] As a user, I can delete rows and columns
- [x] As a user, I can resize column widths by dragging column headers
- [x] As a user, I can set column widths to a specific value via a dialog
- [x] As a user, I can auto-fit column widths to content
- [x] As a user, I can hide and unhide columns
- [x] As a user, I can set row heights via a dialog
- [x] As a user, I can auto-fit row heights
- [x] As a user, I can hide and unhide rows
- [x] As a user, I can group and ungroup rows and columns for outlining

### Sheet Management
- [x] As a user, I can add new sheets using the "+" button
- [x] As a user, I can switch between sheets using tabs at the bottom
- [x] As a user, I can rename sheets
- [x] As a user, I can set tab colors for sheets
- [x] As a user, I can freeze panes at the current row/column
- [x] As a user, I can unfreeze panes

### Sorting & Filtering
- [x] As a user, I can sort data ascending (A-Z) or descending (Z-A)
- [x] As a user, I can use Custom Sort with column selection and header detection
- [x] As a user, I can apply auto-filter to columns
- [x] As a user, I can clear filters

### Data Tools
- [x] As a user, I can use Text to Columns to split text into separate cells
- [x] As a user, I can remove duplicate rows
- [x] As a user, I can set data validation rules on cells
- [x] As a user, I can use Fill Down and Fill Right to copy values/formulas
- [x] As a user, I can use AutoSum to quickly insert a SUM formula

### Find & Replace
- [x] As a user, I can find text across all cells (Ctrl+F)
- [x] As a user, I can find next/previous occurrences
- [x] As a user, I can replace one or all occurrences of text
- [x] As a user, I can see status messages about find/replace results

### Charts
- [x] As a user, I can create bar charts from selected data
- [x] As a user, I can create line charts from selected data
- [x] As a user, I can create pie charts from selected data
- [x] As a user, I can create scatter charts from selected data
- [x] As a user, I can create area charts from selected data
- [x] As a user, I can view charts in a dialog overlay with a canvas
- [x] As a user, I can embed charts inline within the spreadsheet grid with live data binding
- [x] As a user, I can customize chart colors, labels, and legends via a chart options dialog
- [x] As a user, I can right-click a chart to access a context menu for editing, resizing, or removing the chart

### File Operations
- [x] As a user, I can create a new blank spreadsheet (Ctrl+N)
- [x] As a user, I can open files using a file dialog (Ctrl+O)
- [x] As a user, I can save the current spreadsheet (Ctrl+S)
- [x] As a user, I can save as a new file
- [x] As a user, I can import CSV files
- [x] As a user, I can export as CSV files
- [x] As a user, I can import TSV files
- [x] As a user, I can export as TSV files
- [x] As a user, I can import XLSX files (via SheetJS library)
- [x] As a user, I can export as XLSX files (via SheetJS library)
- [x] As a user, I can see a dirty indicator (*) in the title when unsaved changes exist

### Undo/Redo
- [x] As a user, I can undo changes (Ctrl+Z) up to 100 levels
- [x] As a user, I can redo undone changes (Ctrl+Y)

### User Interface
- [x] As a user, I can see at least 15 complete worksheet rows at the default window size on a 1280 × 800 desktop, at 100% zoom, without collapsing the ribbon or resizing the window.
- [x] As a user, I can use a ribbon toolbar organized into tabs (Home, Insert, Formulas, Data, Format)
- [x] As a user, I can use a File menu for file operations (New, Open, Save, Import, Export)
- [x] As a user, I can see the current cell reference and formula in the formula bar
- [x] As a user, I can see a status bar showing cell status and summary statistics for selections
- [x] As a user, I can see sheet tabs at the bottom for multi-sheet navigation
- [x] As a user, I can use a color picker palette for font and background colors
- [x] As a user, I can see the app title reflect the current filename
- [x] As a user, I can print the spreadsheet using Ctrl+P or File > Print
- [x] As a user, I can insert hyperlinks into cells with clickable behavior
- [x] As a user, I can add and view cell comments with a red triangle indicator
- [x] As a user, I can zoom in/out from 25% to 500% using the zoom slider in the status bar

### Default Window Layout
Given a fresh desktop with a 1280 × 800 viewport, when I launch Spreadsheet at its default size, then at least 15 complete data rows (excluding column headers and partially clipped rows) are visible at 100% zoom. The ribbon, formula bar and sheet/status bar remain visible and usable. The requested window size is 800 × 680 CSS pixels; smaller screens retain the desktop's existing window-fitting behavior.

Browser regression: `node sz/Applications/Games/e2e/run.js spreadsheet-layout` (requires a Chromium-family browser as described by the existing e2e driver).

### Context Menu
- [x] As a user, I can right-click a cell to access a context menu with Cut, Copy, Paste, Delete, Insert Row/Column, Sort Ascending/Descending

### Keyboard Shortcuts
- [x] As a user, I can use Ctrl+B/I/U for bold/italic/underline
- [x] As a user, I can use Ctrl+N for new file
- [x] As a user, I can use Ctrl+O for open file
- [x] As a user, I can use Ctrl+S for save
- [x] As a user, I can use Ctrl+X/C/V for cut/copy/paste
- [x] As a user, I can use Ctrl+Z/Y for undo/redo
- [x] As a user, I can use Ctrl+F for find and replace
- [x] As a user, I can use Delete to clear cell content
- [x] As a user, I can use arrow keys and Tab/Enter for cell navigation
- [x] As a user, I can use Ctrl+; to insert the current date
- [x] As a user, I can use Ctrl+Shift+; to insert the current time

### Planned Features
- [ ] As a user, I can see an undo history list so that I can jump to a specific state
- [ ] As a user, I can use pivot tables to summarize and analyze data sets
- [ ] As a user, I can use sparklines (inline mini-charts) in cells to visualize trends
- [ ] As a user, I can protect sheets and cells with a password so that formulas and data are locked from accidental editing
- [ ] As a user, I can use Goal Seek to find input values that produce a desired formula result
