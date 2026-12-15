# College-town home sales

## About this site

This site answers ten questions about 35,442 completed sales around 11 university campuses, covering 18 cities and towns. It calculates its results in the browser from `data/college_town_home_sales.csv`; Q7–Q10 update when visitors change their controls. The Insights section also compares results before and after the documented sale-price rule and reflects on using a coding agent for this project.

## Publishing

GitHub Pages publishes the repository root using `.github/workflows/pages.yml`. After Pages is enabled with **GitHub Actions** as its source, pushing to `main` publishes the current site.

| Path | What it is |
|---|---|
| `index.html` | The site structure, ten question sections, Explore the sales, and Insights. |
| `data/college_town_home_sales.csv` | The dataset, version 1.0: 35,442 rows. Your site reads this file. |
| `data/college_town_home_sales.xlsx`, `.sqlite`, `.duckdb`, `.parquet` | The same data in Excel, SQLite, DuckDB and Parquet formats, with identical values |
| `docs/data_description_sheet.md` | What every column means, and five problems in the data |
| `assets/site.js` | CSV parsing, calculations, interactive controls, SVG charts, explorer filters, and the sale-location plot |
| `assets/site.css` | Responsive site styling |
| `assets/fonts/` | Self-hosted DejaVu Sans fonts and their license |
| `.github/workflows/pages.yml` | Publishes the repository root to GitHub Pages. |

## What this site is for

The site compares sale prices, price distributions, annual price changes, days on market, and property-tax burden across college towns. Visitors can also explore prices and market timing by bedrooms and price range, monthly sales by city and year, and campus distance by budget and bedroom count.

**Explore the sales** lets visitors filter individual sales by campus, city, year, bedrooms, garage, basement, fireplace, sale price, and living area. It includes a plotted sale-location map, a two-area comparison, a sortable and paginated sales table, and shareable filter links. The site also provides light and dark themes.

## Live site

[Visit the live site](https://nwhite31.github.io/campustown-home-sales-site/).

## Data notes

Graded answers use sale prices from $10,000 to $5,000,000 inclusive, except Q2 and Q3, which use every row with no price rule. Q4 uses valid-price sales in 2024 and 2025; Q5 uses valid-price rows with both list and contract dates; Q6 reports the median per-sale tax-to-price ratio after excluding nonpositive taxes and taxes at least 10% of sale price. Q7, Q8, and Q10 apply the same inclusive price scope; Q9 counts valid-price sales by sale date. Missing dates are not treated as zero days on market. Cities are city and state together; campus areas use the university field. Ties are reported rather than silently broken. See `docs/data_description_sheet.md` for dataset limitations and column definitions.

## Tools we used

Built with the GitHub Copilot coding agent using plain HTML, CSS, and JavaScript. Charts are rendered as inline SVG and Canvas; no build step or external chart library is required.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
