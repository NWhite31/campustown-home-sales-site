const DATA_URL = "data/college_town_home_sales.csv";
const MINIMUM_PRICE = 10000;
const MAXIMUM_PRICE = 5000000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];
    if (character === '"' && quoted && next === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }

  const headers = rows.shift().map((header, index) => index === 0 ? header.replace(/^\uFEFF/, "") : header);
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] || ""])));
}

function numberOrNull(value) {
  if (value === "" || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, time };
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function currency(value, digits = 0) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

function integer(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function decimal(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

function percent(value, digits = 1) {
  return value == null || !Number.isFinite(value) ? "—" : `${decimal(value * 100, digits)}%`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function escapeSvg(value) {
  return escapeHtml(value);
}

function setAnswer(id, text) {
  document.querySelector(`#${id}`).textContent = text;
}

function cityLabel(sale) {
  return `${sale.city}, ${sale.state}`;
}

function groupBy(items, keyFunction) {
  const groups = new Map();
  items.forEach((item) => {
    const key = keyFunction(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  return groups;
}

function joinLabels(labels) {
  if (labels.length < 2) return labels.join("");
  if (labels.length === 2) return labels.join(" and ");
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

function renderTable(id, headers, rows) {
  const head = headers.map(({ label, numeric = false }) =>
    `<th scope="col"${numeric ? ' class="numeric"' : ""}>${escapeHtml(label)}</th>`
  ).join("");
  const body = rows.length
    ? rows.map((row) => `<tr>${row.map((cell) => {
      const value = typeof cell === "object" && cell !== null ? cell.value : cell;
      const numeric = typeof cell === "object" && cell !== null && cell.numeric;
      return `<td${numeric ? ' class="numeric"' : ""}>${escapeHtml(value)}</td>`;
    }).join("")}</tr>`).join("")
    : `<tr><td colspan="${headers.length}">No matching sales.</td></tr>`;
  document.querySelector(`#${id}`).innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function svgStart(width, height, label) {
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeSvg(label)}" style="width:${width}px;max-width:100%;min-width:${Math.min(width, 650)}px"><title>${escapeSvg(label)}</title>`;
}

function showChartMessage(id, message) {
  document.querySelector(`#${id}`).innerHTML = `<p class="muted">${escapeHtml(message)}</p>`;
}

function renderChart(id, svg, label, legend = "") {
  document.querySelector(`#${id}`).innerHTML =
    `<figure class="chart-figure"><figcaption class="chart-title">${escapeHtml(label)}</figcaption>${svg}${legend ? `<p class="chart-legend"><span aria-hidden="true"></span>${escapeHtml(legend)}</p>` : ""}</figure>`;
}

function installChartTooltips() {
  const tooltip = document.querySelector("#chart-tooltip");
  const targetFor = (element) => element instanceof Element ? element.closest(".chart svg g[tabindex='0']") : null;
  const position = (x, y) => {
    tooltip.hidden = false;
    tooltip.setAttribute("aria-hidden", "false");
    const bounds = tooltip.getBoundingClientRect();
    tooltip.style.left = `${Math.max(12, Math.min(x + 12, window.innerWidth - bounds.width - 12))}px`;
    tooltip.style.top = `${Math.max(12, Math.min(y + 12, window.innerHeight - bounds.height - 12))}px`;
  };
  const show = (target, x, y) => {
    const title = target?.querySelector("title");
    if (!title) return;
    tooltip.textContent = title.textContent;
    position(x, y);
  };
  const hide = () => {
    tooltip.hidden = true;
    tooltip.setAttribute("aria-hidden", "true");
  };

  document.addEventListener("pointerover", (event) => {
    const target = targetFor(event.target);
    if (target) show(target, event.clientX, event.clientY);
  });
  document.addEventListener("pointermove", (event) => {
    if (!tooltip.hidden) position(event.clientX, event.clientY);
  });
  document.addEventListener("pointerout", (event) => {
    if (targetFor(event.target) && targetFor(event.target) !== targetFor(event.relatedTarget)) hide();
  });
  document.addEventListener("focusin", (event) => {
    const target = targetFor(event.target);
    if (target) {
      const bounds = target.getBoundingClientRect();
      show(target, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    }
  });
  document.addEventListener("focusout", (event) => {
    if (targetFor(event.target)) hide();
  });
}

function renderBarChart(id, entries, options = {}) {
  const usable = entries.filter((entry) => entry.value != null && Number.isFinite(entry.value));
  if (!usable.length) {
    showChartMessage(id, options.emptyMessage || "No values are available for this chart.");
    return;
  }

  const width = 960;
  const left = options.left ?? 285;
  const right = 105;
  const rowHeight = options.rowHeight ?? 29;
  const top = 22;
  const bottom = 48;
  const height = top + usable.length * rowHeight + bottom;
  const plotWidth = width - left - right;
  const maxValue = options.maxValue ?? Math.max(...usable.map((entry) => entry.value), 1);
  const scaleMax = maxValue > 0 ? maxValue : 1;
  const chartLabel = options.label || "Horizontal bar chart";
  let svg = svgStart(width, height, chartLabel);

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = (scaleMax * tick) / 4;
    const position = left + (tick / 4) * plotWidth;
    svg += `<line class="gridline" x1="${position}" y1="${top - 4}" x2="${position}" y2="${height - bottom}"></line>`;
    const tickText = options.axisFormat ? options.axisFormat(value) : options.format ? options.format(value) : decimal(value);
    svg += `<text class="tick-label" x="${position}" y="${height - bottom + 16}" text-anchor="middle">${escapeSvg(tickText)}</text>`;
  }

  usable.forEach((entry, index) => {
    const y = top + index * rowHeight;
    const barWidth = Math.max(0, (entry.value / scaleMax) * plotWidth);
    const shownLabel = entry.label.length > 38 ? `${entry.label.slice(0, 35)}…` : entry.label;
    const valueText = options.format ? options.format(entry.value) : decimal(entry.value);
    const detail = entry.detail ? `; ${entry.detail}` : "";
    svg += `<g tabindex="0" aria-label="${escapeSvg(`${entry.label}: ${valueText}${detail}`)}"><title>${escapeSvg(`${entry.label}: ${valueText}${detail}`)}</title>`;
    svg += `<text x="${left - 10}" y="${y + 17}" text-anchor="end">${escapeSvg(shownLabel)}</text>`;
    svg += `<rect class="bar${entry.highlight ? " highlight" : ""}" x="${left}" y="${y + 3}" width="${barWidth}" height="18" rx="3"></rect>`;
    svg += `<text x="${Math.min(left + barWidth + 8, width - right + 8)}" y="${y + 17}">${escapeSvg(valueText)}</text></g>`;
  });

  svg += `<line class="axis" x1="${left}" y1="${height - bottom}" x2="${width - right}" y2="${height - bottom}"></line>`;
  svg += `<text class="axis-label" x="${left + plotWidth / 2}" y="${height - 4}" text-anchor="middle">${escapeSvg(options.axisLabel || "Value")}</text></svg>`;
  const legend = usable.some((entry) => entry.highlight) ? "Answer city or cities highlighted in coral" : "";
  renderChart(id, svg, chartLabel, legend);
}

function renderSignedBarChart(id, entries) {
  const usable = entries.filter((entry) => entry.value != null && Number.isFinite(entry.value));
  if (!usable.length) {
    showChartMessage(id, "No campus area has medians for both years.");
    return;
  }
  const width = 960;
  const left = 300;
  const right = 120;
  const rowHeight = 30;
  const top = 22;
  const bottom = 48;
  const height = top + usable.length * rowHeight + bottom;
  const plotWidth = width - left - right;
  const low = Math.min(...usable.map((entry) => entry.value), 0);
  const high = Math.max(...usable.map((entry) => entry.value), 0);
  const span = high - low || 1;
  const x = (value) => left + ((value - low) / span) * plotWidth;
  const zeroX = x(0);
  const chartLabel = "Percent change in median sale price by campus area, 2024 to 2025";
  let svg = svgStart(width, height, chartLabel);

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = low + (span * tick) / 4;
    const position = x(value);
    svg += `<line class="gridline" x1="${position}" y1="${top - 8}" x2="${position}" y2="${height - bottom}"></line>`;
    svg += `<text class="tick-label" x="${position}" y="${height - bottom + 16}" text-anchor="middle">${escapeSvg(percent(value))}</text>`;
  }
  usable.forEach((entry, index) => {
    const y = top + index * rowHeight;
    const endX = x(entry.value);
    const barX = Math.min(zeroX, endX);
    const barWidth = Math.max(Math.abs(endX - zeroX), 1);
    const shownLabel = entry.label.length > 35 ? `${entry.label.slice(0, 32)}…` : entry.label;
    const valueText = percent(entry.value);
    svg += `<g tabindex="0" aria-label="${escapeSvg(`${entry.label}: ${valueText}; 2024 median ${currency(entry.median2024)}; 2025 median ${currency(entry.median2025)}`)}"><title>${escapeSvg(`${entry.label}: ${valueText}; 2024 median ${currency(entry.median2024)}; 2025 median ${currency(entry.median2025)}`)}</title>`;
    svg += `<text x="${left - 10}" y="${y + 17}" text-anchor="end">${escapeSvg(shownLabel)}</text>`;
    svg += `<rect class="bar${entry.value < 0 ? " negative" : ""}" x="${barX}" y="${y + 3}" width="${barWidth}" height="18" rx="3"></rect>`;
    const labelX = entry.value < 0 ? Math.max(left + 4, barX - 8) : Math.min(width - 86, endX + 8);
    const anchor = entry.value < 0 && barX > left + 50 ? "end" : "start";
    svg += `<text x="${labelX}" y="${y + 17}" text-anchor="${anchor}">${escapeSvg(valueText)}</text></g>`;
  });

  svg += `<line class="axis" x1="${zeroX}" y1="${top - 8}" x2="${zeroX}" y2="${height - bottom}"></line>`;
  svg += `<line class="axis" x1="${left}" y1="${height - bottom}" x2="${width - right}" y2="${height - bottom}"></line>`;
  svg += `<text class="axis-label" x="${left + plotWidth / 2}" y="${height - 4}" text-anchor="middle">Change in median sale price</text></svg>`;
  renderChart(id, svg, chartLabel);
}

function renderScatterChart(id, entries) {
  if (!entries.length) {
    showChartMessage(id, "No city values are available.");
    return;
  }
  const width = 960;
  const height = 510;
  const margin = { top: 28, right: 40, bottom: 62, left: 88 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const xs = entries.map((entry) => entry.median);
  const ys = entries.map((entry) => entry.mean);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const padX = (maxX - minX) * 0.06 || 1;
  const padY = (maxY - minY) * 0.08 || 1;
  const x0 = minX - padX;
  const x1 = maxX + padX;
  const y0 = Math.max(0, minY - padY);
  const y1 = maxY + padY;
  const x = (value) => margin.left + ((value - x0) / (x1 - x0)) * plotWidth;
  const y = (value) => margin.top + (1 - (value - y0) / (y1 - y0)) * plotHeight;
  let svg = svgStart(width, height, "Scatter plot of mean versus median sale price by city");

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = x0 + ((x1 - x0) * tick) / 4;
    const position = x(value);
    svg += `<line class="gridline" x1="${position}" y1="${margin.top}" x2="${position}" y2="${height - margin.bottom}"></line>`;
    svg += `<text class="tick-label" x="${position}" y="${height - margin.bottom + 20}" text-anchor="middle">${escapeSvg(currency(value / 1000, 0))}k</text>`;
  }
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = y0 + ((y1 - y0) * tick) / 4;
    const position = y(value);
    svg += `<line class="gridline" x1="${margin.left}" y1="${position}" x2="${width - margin.right}" y2="${position}"></line>`;
    svg += `<text class="tick-label" x="${margin.left - 10}" y="${position + 4}" text-anchor="end">${escapeSvg(currency(value / 1000, 0))}k</text>`;
  }
  entries.forEach((entry) => {
    const cx = x(entry.median);
    const cy = y(entry.mean);
    const short = entry.label.length > 23 ? `${entry.label.slice(0, 21)}…` : entry.label;
    svg += `<g tabindex="0" aria-label="${escapeSvg(`${entry.label}: mean ${currency(entry.mean)}; median ${currency(entry.median)}; gap ${percent(entry.gap)}`)}"><title>${escapeSvg(`${entry.label}: mean ${currency(entry.mean)}; median ${currency(entry.median)}; gap ${percent(entry.gap)}`)}</title>`;
    svg += `<circle class="point${entry.highlight ? " highlight" : ""}" cx="${cx}" cy="${cy}" r="${entry.highlight ? 6 : 5}"></circle>`;
    if (entry.showLabel) svg += `<text class="answer-label" x="${cx + 9}" y="${cy - 9}">${escapeSvg(short)}</text>`;
    svg += `</g>`;
  });
  svg += `<line class="axis" x1="${margin.left}" y1="${height - margin.bottom}" x2="${width - margin.right}" y2="${height - margin.bottom}"></line>`;
  svg += `<line class="axis" x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${height - margin.bottom}"></line>`;
  svg += `<text class="axis-label" x="${margin.left + plotWidth / 2}" y="${height - 10}" text-anchor="middle">Median sale price</text>`;
  svg += `<text class="axis-label" transform="translate(18 ${margin.top + plotHeight / 2}) rotate(-90)" text-anchor="middle">Mean sale price</text></svg>`;
  const legend = entries.some((entry) => entry.highlight) ? "Answer city or cities highlighted in coral; other city names are available on hover or keyboard focus" : "";
  renderChart(id, svg, "Mean versus median sale price by city", legend);
}

function renderInsights(sales) {
  const allPrices = sales.map((sale) => sale.sale_price);
  const ruleSales = sales.filter((sale) => sale.sale_price >= MINIMUM_PRICE && sale.sale_price <= MAXIMUM_PRICE);
  const rulePrices = ruleSales.map((sale) => sale.sale_price);
  const belowCount = sales.filter((sale) => sale.sale_price < MINIMUM_PRICE).length;
  const aboveCount = sales.filter((sale) => sale.sale_price > MAXIMUM_PRICE).length;
  const allMean = mean(allPrices);
  const ruleMean = mean(rulePrices);
  const meanChange = allMean - ruleMean;
  const percentChange = allMean ? meanChange / allMean : 0;

  document.querySelector("#insight-min-price").textContent = currency(Math.min(...allPrices));
  document.querySelector("#insight-max-price").textContent = currency(Math.max(...allPrices));
  document.querySelector("#insight-excluded-count").textContent = integer(belowCount + aboveCount);
  document.querySelector("#insight-below-count").textContent = integer(belowCount);
  document.querySelector("#insight-above-count").textContent = integer(aboveCount);
  document.querySelector("#insight-all-mean").textContent = currency(allMean);
  document.querySelector("#insight-all-median").textContent = currency(median(allPrices));
  document.querySelector("#insight-rule-mean").textContent = currency(ruleMean);
  document.querySelector("#insight-rule-median").textContent = currency(median(rulePrices));
  document.querySelector("#insight-mean-change").textContent = `${currency(meanChange)} (${percent(percentChange)})`;
  document.querySelector("#insight-agent-below").textContent = integer(belowCount);
  document.querySelector("#insight-agent-above").textContent = integer(aboveCount);
  document.querySelector("#insight-agent-all-mean").textContent = currency(allMean);
  document.querySelector("#insight-agent-rule-mean").textContent = currency(ruleMean);
  document.querySelector("#insight-agent-median").textContent = currency(median(allPrices));

  renderTable("insight-price-table", [
    { label: "Price scope" },
    { label: "Sales included", numeric: true },
    { label: "Sales outside rule", numeric: true },
    { label: "Mean sale price", numeric: true },
    { label: "Median sale price", numeric: true }
  ], [
    ["All rows", { value: integer(allPrices.length), numeric: true }, { value: integer(belowCount + aboveCount), numeric: true }, { value: currency(allMean), numeric: true }, { value: currency(median(allPrices)), numeric: true }],
    ["$10,000–$5,000,000", { value: integer(rulePrices.length), numeric: true }, { value: "0", numeric: true }, { value: currency(ruleMean), numeric: true }, { value: currency(median(rulePrices)), numeric: true }]
  ]);
}

function renderSlopeChart(id, entries) {
  const usable = entries.filter((entry) => entry.allRank != null && entry.filteredRank != null);
  if (!usable.length) {
    showChartMessage(id, "No city rankings are available.");
    return;
  }
  const width = 960;
  const rowHeight = 29;
  const top = 45;
  const height = top + usable.length * rowHeight + 20;
  const x1 = 330;
  const x2 = 650;
  const rankY = (rank) => top + (rank - 1) * rowHeight + 8;
  const chartLabel = "City mean sale-price ranks with all rows and with the $10,000 to $5,000,000 price rule";
  let svg = svgStart(width, height, chartLabel);
  svg += `<text x="${x1}" y="20" text-anchor="middle" font-weight="700">All rows</text>`;
  svg += `<text x="${x2}" y="20" text-anchor="middle" font-weight="700">$10k–$5m</text>`;
  usable.forEach((entry) => {
    const y1 = rankY(entry.allRank);
    const y2 = rankY(entry.filteredRank);
    const label = entry.label.length > 34 ? `${entry.label.slice(0, 31)}…` : entry.label;
    const detail = `${entry.label}: all rows rank ${entry.allRank} (mean ${currency(entry.allMean)}); $10,000–$5,000,000 rank ${entry.filteredRank} (mean ${currency(entry.filteredMean)}); rank change ${entry.shift > 0 ? "+" : ""}${entry.shift}`;
    svg += `<g tabindex="0" aria-label="${escapeSvg(detail)}"><title>${escapeSvg(detail)}</title>`;
    svg += `<text x="275" y="${y1 + 4}" text-anchor="end">${escapeSvg(label)}</text>`;
    svg += `<line class="slope" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
    svg += `<circle class="point" cx="${x1}" cy="${y1}" r="4"></circle><circle class="point" cx="${x2}" cy="${y2}" r="4"></circle>`;
    svg += `<text x="${x1 - 11}" y="${y1 + 4}" text-anchor="end">${entry.allRank}</text>`;
    svg += `<text x="${x2 + 11}" y="${y2 + 4}">${entry.filteredRank}</text></g>`;
  });
  svg += `<text class="axis-label" x="${(x1 + x2) / 2}" y="${height - 3}" text-anchor="middle">Rank by mean sale price</text></svg>`;
  renderChart(id, svg, chartLabel);
}

function renderLineChart(id, entries) {
  const width = 960;
  const height = 390;
  const margin = { top: 32, right: 35, bottom: 55, left: 65 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxValue = Math.max(...entries.map((entry) => entry.value), 1);
  const x = (index) => margin.left + (index / 11) * plotWidth;
  const y = (value) => margin.top + (1 - value / maxValue) * plotHeight;
  const chartLabel = "Home sales by month";
  let svg = svgStart(width, height, chartLabel);

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = (maxValue * tick) / 4;
    const position = y(value);
    svg += `<line class="gridline" x1="${margin.left}" y1="${position}" x2="${width - margin.right}" y2="${position}"></line>`;
    svg += `<text class="tick-label" x="${margin.left - 9}" y="${position + 4}" text-anchor="end">${integer(Math.round(value))}</text>`;
  }
  const path = entries.map((entry, index) => `${index ? "L" : "M"} ${x(index)} ${y(entry.value)}`).join(" ");
  svg += `<path class="line" d="${path}"></path>`;
  entries.forEach((entry, index) => {
    svg += `<g tabindex="0" aria-label="${entry.month}: ${integer(entry.value)} sales"><title>${entry.month}: ${integer(entry.value)} sales</title>`;
    svg += `<circle class="point" cx="${x(index)}" cy="${y(entry.value)}" r="5"></circle>`;
    svg += `<text x="${x(index)}" y="${y(entry.value) - 10}" text-anchor="middle">${integer(entry.value)}</text>`;
    svg += `<text class="tick-label" x="${x(index)}" y="${height - margin.bottom + 22}" text-anchor="middle">${entry.month}</text></g>`;
  });
  svg += `<line class="axis" x1="${margin.left}" y1="${height - margin.bottom}" x2="${width - margin.right}" y2="${height - margin.bottom}"></line></svg>`;
  svg = svg.replace("</svg>", `<text class="axis-label" x="${margin.left + plotWidth / 2}" y="${height - 6}" text-anchor="middle">Sale month</text><text class="axis-label" transform="translate(17 ${margin.top + plotHeight / 2}) rotate(-90)" text-anchor="middle">Sales</text></svg>`);
  renderChart(id, svg, chartLabel);
}

function renderHistogram(id, values, maximumDistance) {
  const usable = values.filter((value) => Number.isFinite(value) && value >= 0);
  if (!usable.length) {
    showChartMessage(id, "No matching sales are available to chart.");
    return;
  }

  const binCount = Math.max(1, Math.floor(maximumDistance) + 1);
  const counts = Array.from({ length: binCount }, () => 0);
  usable.forEach((value) => {
    counts[Math.min(Math.floor(value), binCount - 1)] += 1;
  });

  const width = 960;
  const height = 390;
  const margin = { top: 32, right: 30, bottom: 58, left: 70 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxCount = Math.max(...counts, 1);
  const x = (value) => margin.left + (value / binCount) * plotWidth;
  const y = (value) => margin.top + (1 - value / maxCount) * plotHeight;
  const tickStep = Math.max(1, Math.ceil(binCount / 4));
  const distanceTicks = [...new Set([0, ...Array.from(
    { length: Math.floor((binCount - 1) / tickStep) },
    (_, index) => (index + 1) * tickStep
  ), binCount])];
  const chartLabel = "Eligible home distances from campus in one-mile bins";
  let svg = svgStart(width, height, chartLabel);

  const countTicks = [...new Set(Array.from({ length: 5 }, (_, tick) => Math.round((maxCount * tick) / 4)))];
  countTicks.forEach((value) => {
    const position = y(value);
    svg += `<line class="gridline" x1="${margin.left}" y1="${position}" x2="${width - margin.right}" y2="${position}"></line>`;
    svg += `<text class="tick-label" x="${margin.left - 9}" y="${position + 4}" text-anchor="end">${integer(value)}</text>`;
  });
  counts.forEach((count, index) => {
    const barX = x(index);
    const barY = y(count);
    const barWidth = plotWidth / binCount;
    svg += `<g tabindex="0" aria-label="${index}–${index + 1} miles: ${integer(count)} sales"><title>${index}–${index + 1} miles: ${integer(count)} sales</title>`;
    svg += `<rect class="bar" x="${barX + 0.5}" y="${barY}" width="${Math.max(0, barWidth - 1)}" height="${height - margin.bottom - barY}"></rect></g>`;
  });
  svg += `<line class="axis" x1="${margin.left}" y1="${height - margin.bottom}" x2="${width - margin.right}" y2="${height - margin.bottom}"></line>`;
  svg += `<line class="axis" x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${height - margin.bottom}"></line>`;
  distanceTicks.forEach((tick) => {
    const position = x(tick);
    svg += `<text class="tick-label" x="${position}" y="${height - margin.bottom + 20}" text-anchor="middle">${integer(tick)}</text>`;
  });
  svg += `<text class="axis-label" x="${margin.left + plotWidth / 2}" y="${height - 10}" text-anchor="middle">Distance to campus (miles)</text>`;
  svg += `<text class="axis-label" transform="translate(18 ${margin.top + plotHeight / 2}) rotate(-90)" text-anchor="middle">Sales</text></svg>`;
  renderChart(id, svg, chartLabel);
}

function fillSelect(select, values, formatter = (value) => value) {
  select.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(formatter(value))}</option>`).join("");
}

function renderFixedAnswers(sales) {
  const validPriceSales = sales.filter((sale) => sale.sale_price >= MINIMUM_PRICE && sale.sale_price <= MAXIMUM_PRICE);
  const allCityKeys = [...new Set(sales.map(cityLabel))].sort((a, b) => a.localeCompare(b));
  const campuses = [...new Set(sales.map((sale) => sale.university))].sort((a, b) => a.localeCompare(b));

  document.querySelector("#stat-sales").textContent = integer(sales.length);
  document.querySelector("#stat-cities").textContent = integer(allCityKeys.length);
  document.querySelector("#stat-campuses").textContent = integer(campuses.length);
  document.querySelector("#stat-median").textContent = currency(median(validPriceSales.map((sale) => sale.sale_price)));

  const q1Groups = groupBy(validPriceSales, cityLabel);
  const q1 = [...q1Groups.entries()].map(([label, group]) => ({ label, value: median(group.map((sale) => sale.sale_price)), count: group.length }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const q1Highest = q1[0];
  const q1Tied = q1.filter((entry) => entry.value === q1Highest.value);
  setAnswer("q1-answer", `${joinLabels(q1Tied.map((entry) => entry.label))} ${q1Tied.length === 1 ? "has" : "have"} the highest median sale price at ${currency(q1Highest.value)}. The chart and table show all ${integer(q1.length)} cities.`);
  renderBarChart("q1-chart", q1.map((entry) => ({ ...entry, highlight: q1Tied.some((winner) => winner.label === entry.label) })), {
    format: currency, axisFormat: currency, axisLabel: "Median sale price (USD)",
    label: "Median sale price by city, with the highest median first"
  });
  renderTable("q1-table", [
    { label: "City" }, { label: "Sales", numeric: true }, { label: "Median sale price", numeric: true }
  ], q1.map((entry) => [entry.label, { value: integer(entry.count), numeric: true }, { value: currency(entry.value), numeric: true }]));

  const q2Groups = groupBy(sales, cityLabel);
  const q2 = [...q2Groups.entries()].map(([label, group]) => {
    const prices = group.map((sale) => sale.sale_price);
    const cityMedian = median(prices);
    const cityMean = mean(prices);
    return { label, mean: cityMean, median: cityMedian, gap: cityMedian === 0 ? null : (cityMean - cityMedian) / cityMedian };
  }).sort((a, b) => b.gap - a.gap || a.label.localeCompare(b.label));
  const q2Highest = q2[0];
  const q2Tied = q2.filter((entry) => entry.gap === q2Highest.gap);
  const q2Summary = q2Tied.map((entry) => `${entry.label} (mean ${currency(entry.mean)}, median ${currency(entry.median)})`).join("; ");
  setAnswer("q2-answer", `Largest mean-above-median gap: ${percent(q2Highest.gap)}. ${q2Summary}. The difference indicates a right-skewed price mix: a relatively small number of high-price sales pull the mean upward more than the median.`);
  renderScatterChart("q2-chart", q2.map((entry) => ({
    ...entry,
    highlight: q2Tied.some((winner) => winner.label === entry.label),
    showLabel: entry.label === q2Highest.label
  })));
  renderTable("q2-table", [
    { label: "City" }, { label: "Mean sale price", numeric: true }, { label: "Median sale price", numeric: true }, { label: "Gap", numeric: true }
  ], q2.map((entry) => [entry.label, { value: currency(entry.mean), numeric: true }, { value: currency(entry.median), numeric: true }, { value: percent(entry.gap), numeric: true }]));

  const q3AllGroups = groupBy(sales, cityLabel);
  const q3FilteredGroups = groupBy(validPriceSales, cityLabel);
  const rankMeans = (groups) => {
    const ranked = [...groups.entries()]
      .map(([label, group]) => ({ label, value: mean(group.map((sale) => sale.sale_price)) }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
    let previousRank = 0;
    return ranked.map((entry, index) => {
      if (index === 0 || entry.value !== ranked[index - 1].value) previousRank = index + 1;
      return { ...entry, rank: previousRank };
    });
  };
  const allRanks = rankMeans(q3AllGroups);
  const filteredRanks = rankMeans(q3FilteredGroups);
  const allRankMap = new Map(allRanks.map((entry) => [entry.label, entry]));
  const filteredRankMap = new Map(filteredRanks.map((entry) => [entry.label, entry]));
  const q3 = allCityKeys.map((label) => {
    const all = allRankMap.get(label);
    const filtered = filteredRankMap.get(label);
    return {
      label,
      allMean: all?.value ?? null,
      allRank: all?.rank ?? null,
      filteredMean: filtered?.value ?? null,
      filteredRank: filtered?.rank ?? null,
      shift: all && filtered ? filtered.rank - all.rank : null
    };
  }).sort((a, b) => (a.allRank ?? Infinity) - (b.allRank ?? Infinity));
  const changed = q3.filter((entry) => entry.shift !== null && entry.shift !== 0);
  const changeText = changed.length
    ? changed.map((entry) => `${entry.label} ${entry.shift < 0 ? `rose ${Math.abs(entry.shift)}` : `fell ${entry.shift}`} ${Math.abs(entry.shift) === 1 ? "place" : "places"}`).join("; ")
    : "No city changed rank";
  setAnswer("q3-answer", `${changeText}. Rank change is filtered rank minus all-row rank, so a negative shift is an improvement.`);
  renderSlopeChart("q3-chart", q3);
  renderTable("q3-table", [
    { label: "City" }, { label: "All-row mean", numeric: true }, { label: "All-row rank", numeric: true },
    { label: "$10k–$5m mean", numeric: true }, { label: "$10k–$5m rank", numeric: true }, { label: "Rank shift", numeric: true }
  ], q3.map((entry) => [
    entry.label,
    { value: currency(entry.allMean), numeric: true },
    { value: entry.allRank == null ? "—" : integer(entry.allRank), numeric: true },
    { value: currency(entry.filteredMean), numeric: true },
    { value: entry.filteredRank == null ? "—" : integer(entry.filteredRank), numeric: true },
    { value: entry.shift == null ? "—" : `${entry.shift > 0 ? "+" : ""}${entry.shift}`, numeric: true }
  ]));

  const q4Sales = validPriceSales.filter((sale) => sale.sale_date && [2024, 2025].includes(sale.sale_date.year));
  const q4Groups = groupBy(q4Sales, (sale) => `${sale.university}|${sale.sale_date.year}`);
  const q4 = campuses.map((campus) => {
    const prices2024 = q4Groups.get(`${campus}|2024`)?.map((sale) => sale.sale_price) || [];
    const prices2025 = q4Groups.get(`${campus}|2025`)?.map((sale) => sale.sale_price) || [];
    const median2024 = median(prices2024);
    const median2025 = median(prices2025);
    const change = median2024 ? (median2025 - median2024) / median2024 : null;
    return { label: campus, median2024, median2025, change, value: change, count2024: prices2024.length, count2025: prices2025.length };
  }).sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity) || a.label.localeCompare(b.label));
  const q4Highest = q4.filter((entry) => entry.change != null).reduce((best, entry) => !best || entry.change > best.change ? entry : best, null);
  const q4Tied = q4Highest ? q4.filter((entry) => entry.change === q4Highest.change) : [];
  const q4Decreases = q4.filter((entry) => entry.change < 0).map((entry) => entry.label);
  const q4Summary = q4Highest
    ? `Largest increase: ${joinLabels(q4Tied.map((entry) => entry.label))} at ${percent(q4Highest.change)}. `
    : "No campus area has medians for both years. ";
  setAnswer("q4-answer", `${q4Summary}${q4Decreases.length ? `Median prices decreased in ${q4Decreases.join(", ")}.` : "No campus area with both medians had a decrease."}`);
  renderSignedBarChart("q4-chart", q4);
  renderTable("q4-table", [
    { label: "Campus area" }, { label: "2024 median", numeric: true }, { label: "2025 median", numeric: true },
    { label: "Percent change", numeric: true }, { label: "2024 sales", numeric: true }, { label: "2025 sales", numeric: true }
  ], q4.map((entry) => [
    entry.label, { value: currency(entry.median2024), numeric: true }, { value: currency(entry.median2025), numeric: true },
    { value: percent(entry.change), numeric: true }, { value: integer(entry.count2024), numeric: true }, { value: integer(entry.count2025), numeric: true }
  ]));

  const q5Sales = validPriceSales.filter((sale) => sale.list_date && sale.contract_date);
  const q5Groups = groupBy(q5Sales, (sale) => sale.university);
  const q5 = campuses.map((campus) => {
    const group = q5Groups.get(campus) || [];
    const days = group.map((sale) => (sale.contract_date.time - sale.list_date.time) / 86400000);
    return { label: campus, value: median(days), count: days.length };
  }).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  const q5Slowest = q5[0];
  const q5Fastest = q5.reduce((fastest, entry) => entry.value != null && (!fastest || entry.value < fastest.value) ? entry : fastest, null);
  const q5SlowestTied = q5.filter((entry) => entry.value === q5Slowest.value);
  const q5FastestTied = q5.filter((entry) => entry.value === q5Fastest.value);
  setAnswer("q5-answer", `${joinLabels(q5SlowestTied.map((entry) => entry.label))} ${q5SlowestTied.length === 1 ? "is" : "are"} slowest at ${decimal(q5Slowest.value)} days median; ${joinLabels(q5FastestTied.map((entry) => entry.label))} ${q5FastestTied.length === 1 ? "is" : "are"} fastest at ${decimal(q5Fastest.value)} days median. The table gives the eligible sale count for each campus area.`);
  renderBarChart("q5-chart", q5, {
    format: (value) => `${decimal(value)} days`, axisFormat: (value) => `${decimal(value)} days`,
    axisLabel: "Median days from listing to contract", label: "Median days on market by campus area",
    maxValue: Math.max(...q5.map((entry) => entry.value ?? 0), 1)
  });
  renderTable("q5-table", [
    { label: "Campus area" }, { label: "Sales with both dates", numeric: true }, { label: "Median days on market", numeric: true }
  ], q5.map((entry) => [entry.label, { value: integer(entry.count), numeric: true }, { value: entry.value == null ? "—" : `${decimal(entry.value)} days`, numeric: true }]));

  const q6Sales = validPriceSales.filter((sale) => sale.tax_annual_amount != null && sale.tax_annual_amount > 0 && sale.tax_annual_amount < sale.sale_price * 0.1);
  const q6Groups = groupBy(q6Sales, (sale) => sale.university);
  const q6 = campuses.map((campus) => {
    const group = q6Groups.get(campus) || [];
    const burdens = group.map((sale) => sale.tax_annual_amount / sale.sale_price);
    return { label: campus, count: group.length, value: median(burdens) };
  }).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  const q6Available = q6.filter((entry) => entry.value != null);
  const q6Highest = q6Available[0];
  const q6Lowest = q6Available[q6Available.length - 1];
  const q6HighestTied = q6Available.filter((entry) => entry.value === q6Highest?.value);
  const q6LowestTied = q6Available.filter((entry) => entry.value === q6Lowest?.value);
  setAnswer("q6-answer", q6Highest && q6Lowest
    ? `${joinLabels(q6HighestTied.map((entry) => entry.label))} ${q6HighestTied.length === 1 ? "has" : "have"} the highest median burden at ${percent(q6Highest.value, 2)}; ${joinLabels(q6LowestTied.map((entry) => entry.label))} ${q6LowestTied.length === 1 ? "has" : "have"} the lowest at ${percent(q6Lowest.value, 2)}. ${integer(q6Sales.length)} sales meet the stated tax and price rules.`
    : "No campus areas have sales that meet the stated price and tax rules.");
  renderBarChart("q6-chart", q6, {
    format: (value) => percent(value, 2), axisFormat: (value) => percent(value, 2),
    axisLabel: "Median annual tax as a share of sale price", label: "Median per-sale annual property tax as a share of sale price by campus area",
    maxValue: Math.max(...q6.map((entry) => entry.value ?? 0), 0.01)
  });
  renderTable("q6-table", [
    { label: "Campus area" }, { label: "Eligible sales", numeric: true }, { label: "Median tax burden", numeric: true }
  ], q6.map((entry) => [
    entry.label, { value: integer(entry.count), numeric: true }, { value: percent(entry.value, 2), numeric: true }
  ]));
}

function renderQ7(sales, cityKeys) {
  const beds = Number(document.querySelector("#q7-beds").value);
  const bedroomLabel = `${integer(beds)} ${beds === 1 ? "bedroom" : "bedrooms"}`;
  const included = sales.filter((sale) => sale.beds === beds && sale.sale_price >= MINIMUM_PRICE && sale.sale_price <= MAXIMUM_PRICE);
  const groups = groupBy(included, cityLabel);
  const rows = cityKeys.map((label) => {
    const group = groups.get(label) || [];
    return { label, count: group.length, value: median(group.map((sale) => sale.sale_price)) };
  }).sort((a, b) => {
    if (a.value == null) return b.value == null ? a.label.localeCompare(b.label) : 1;
    if (b.value == null) return -1;
    return a.value - b.value || a.label.localeCompare(b.label);
  });
  const lowest = rows.find((entry) => entry.value != null);
  const lowestTied = lowest ? rows.filter((entry) => entry.value === lowest.value) : [];
  setAnswer("q7-answer", lowest
    ? `For exactly ${bedroomLabel}, ${joinLabels(lowestTied.map((entry) => entry.label))} ${lowestTied.length === 1 ? "has" : "have"} the lowest median at ${currency(lowest.value)}.`
    : `No sales with exactly ${bedroomLabel} meet the price rule.`);
  renderBarChart("q7-chart", rows.filter((entry) => entry.value != null).map((entry) => ({
    ...entry, highlight: lowestTied.some((winner) => winner.label === entry.label)
  })), {
    format: currency, label: `Median sale price by city for homes with exactly ${bedroomLabel}`,
    axisFormat: currency, axisLabel: "Median sale price (USD)",
    emptyMessage: "No cities have sales matching this bedroom count and price rule.",
    maxValue: Math.max(...rows.map((entry) => entry.value ?? 0), 1)
  });
  renderTable("q7-table", [
    { label: "City" }, { label: "Sales", numeric: true }, { label: "Median sale price", numeric: true }
  ], rows.map((entry) => [
    entry.label, { value: integer(entry.count), numeric: true },
    { value: currency(entry.value), numeric: true }
  ]));
}

function readControlNumber(id, fallback) {
  const value = document.querySelector(`#${id}`).value.trim();
  if (!value) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function renderQ8(sales, cityKeys) {
  const requestedMin = readControlNumber("q8-min", MINIMUM_PRICE);
  const requestedMax = readControlNumber("q8-max", MAXIMUM_PRICE);
  const minimum = requestedMin == null ? null : Math.max(requestedMin, MINIMUM_PRICE);
  const maximum = requestedMax == null ? null : Math.min(requestedMax, MAXIMUM_PRICE);
  if (minimum == null || maximum == null || minimum > maximum) {
    setAnswer("q8-answer", "Enter a valid minimum and maximum price with the minimum no greater than the maximum. The eligible range cannot extend below $10,000 or above $5,000,000.");
    renderBarChart("q8-chart", [], { emptyMessage: "Adjust the price range to display matching sales." });
    renderTable("q8-table", [
      { label: "City" }, { label: "Sales used", numeric: true }, { label: "Median days on market", numeric: true }
    ], []);
    return;
  }

  const included = sales.filter((sale) => sale.sale_price >= minimum && sale.sale_price <= maximum && sale.list_date && sale.contract_date);
  const groups = groupBy(included, cityLabel);
  const rows = cityKeys.map((label) => {
    const group = groups.get(label) || [];
    const days = group.map((sale) => (sale.contract_date.time - sale.list_date.time) / 86400000);
    return { label, count: days.length, value: median(days) };
  }).sort((a, b) => {
    if (a.value == null) return b.value == null ? a.label.localeCompare(b.label) : 1;
    if (b.value == null) return -1;
    return a.value - b.value || a.label.localeCompare(b.label);
  });
  const fastest = rows.find((entry) => entry.value != null);
  const fastestTied = fastest ? rows.filter((entry) => entry.value === fastest.value) : [];
  setAnswer("q8-answer", fastest
    ? `${joinLabels(fastestTied.map((entry) => entry.label))} ${fastestTied.length === 1 ? "is" : "are"} fastest in the effective ${currency(minimum)}–${currency(maximum)} range, with a ${decimal(fastest.value)}-day median.`
    : `No sales in the effective ${currency(minimum)}–${currency(maximum)} range have both listing and contract dates.`);
  renderBarChart("q8-chart", rows.filter((entry) => entry.value != null).map((entry) => ({
    ...entry, highlight: fastestTied.some((winner) => winner.label === entry.label)
  })), {
    format: (value) => `${decimal(value)} days`, label: "Median days on market by city in the selected price range",
    axisFormat: (value) => `${decimal(value)} days`, axisLabel: "Median days from listing to contract",
    emptyMessage: "No cities have eligible sales for this price range.",
    maxValue: Math.max(...rows.map((entry) => entry.value ?? 0), 1)
  });
  renderTable("q8-table", [
    { label: "City" }, { label: "Sales used", numeric: true }, { label: "Median days on market", numeric: true }
  ], rows.map((entry) => [
    entry.label, { value: integer(entry.count), numeric: true },
    { value: entry.value == null ? "—" : `${decimal(entry.value)} days`, numeric: true }
  ]));
}

function renderQ9(sales) {
  const city = document.querySelector("#q9-city").value;
  const year = Number(document.querySelector("#q9-year").value);
  const monthly = Array.from({ length: 12 }, (_, index) => ({ month: MONTHS[index], value: 0 }));
  sales.filter((sale) => sale.sale_price >= MINIMUM_PRICE && sale.sale_price <= MAXIMUM_PRICE).forEach((sale) => {
    if (cityLabel(sale) === city && sale.sale_date?.year === year) monthly[sale.sale_date.month - 1].value += 1;
  });
  const highestCount = Math.max(...monthly.map((month) => month.value));
  const highestMonths = monthly.filter((month) => month.value === highestCount).map((month) => month.month);
  setAnswer("q9-answer", `${integer(monthly.reduce((total, month) => total + month.value, 0))} valid-price sales for ${city} in ${year}. ${highestCount ? `${joinLabels(highestMonths)} ${highestMonths.length === 1 ? "had" : "each had"} the most, with ${integer(highestCount)} sales.` : "There were no sales in any month."}`);
  renderLineChart("q9-chart", monthly.map((month) => ({ ...month })));
  renderTable("q9-table", [
    { label: "Month" }, { label: "Sales", numeric: true }
  ], monthly.map((month) => [month.month, { value: integer(month.value), numeric: true }]));
}

function renderQ10(sales) {
  const campus = document.querySelector("#q10-campus").value;
  const requestedBudget = readControlNumber("q10-budget", MAXIMUM_PRICE);
  const minimumBeds = readControlNumber("q10-beds", 0);
  if (requestedBudget == null || minimumBeds == null) {
    setAnswer("q10-answer", "Enter a valid maximum budget and minimum bedroom count.");
    showChartMessage("q10-chart", "Enter valid criteria to display the median distance.");
    renderTable("q10-table", [
      { label: "Campus area" }, { label: "Maximum eligible sale price", numeric: true },
      { label: "Minimum bedrooms", numeric: true }, { label: "Sales", numeric: true }, { label: "Median distance", numeric: true }
    ], []);
    return;
  }

  const maximum = Math.min(requestedBudget, MAXIMUM_PRICE);
  const included = sales.filter((sale) => sale.university === campus &&
    sale.sale_price >= MINIMUM_PRICE && sale.sale_price <= maximum &&
    sale.beds >= minimumBeds && sale.miles_to_campus != null);
  const distance = median(included.map((sale) => sale.miles_to_campus));
  setAnswer("q10-answer", distance == null
    ? `No sales in ${campus} meet the $${integer(MINIMUM_PRICE)}–${currency(maximum)} price scope and at least ${integer(minimumBeds)} bedrooms.`
    : `For ${campus}, the median campus distance is ${decimal(distance, 2)} miles across ${integer(included.length)} sales meeting the criteria.`);
  renderHistogram(
    "q10-chart",
    included.map((sale) => sale.miles_to_campus),
    Math.max(...sales.map((sale) => sale.miles_to_campus ?? 0), 0)
  );
  renderTable("q10-table", [
    { label: "Campus area" }, { label: "Maximum eligible sale price", numeric: true },
    { label: "Minimum bedrooms", numeric: true }, { label: "Sales", numeric: true }, { label: "Median distance", numeric: true }
  ], [[
    campus, { value: currency(maximum), numeric: true }, { value: integer(minimumBeds), numeric: true },
    { value: integer(included.length), numeric: true }, { value: distance == null ? "—" : `${decimal(distance, 2)} miles`, numeric: true }
  ]]);
}

function renderInteractiveAnswers(sales, cityKeys) {
  renderQ7(sales, cityKeys);
  renderQ8(sales, cityKeys);
  renderQ9(sales);
  renderQ10(sales);
}

function initExplorer(sales) {
  const cityKeys = [...new Set(sales.map(cityLabel))].sort((a, b) => a.localeCompare(b));
  const campuses = [...new Set(sales.map((sale) => sale.university))].sort((a, b) => a.localeCompare(b));
  const years = [...new Set(sales.map((sale) => sale.sale_date?.year).filter((year) => year != null))].sort((a, b) => a - b);
  const bedrooms = [...new Set(sales.map((sale) => sale.beds).filter((value) => value != null))].sort((a, b) => a - b);
  const validPrices = sales.filter((sale) => sale.sale_price >= MINIMUM_PRICE && sale.sale_price <= MAXIMUM_PRICE);
  const livingAreas = sales.map((sale) => sale.living_area_sqft).filter((value) => value != null);
  const areaMinimum = Math.min(...livingAreas);
  const areaMaximum = Math.max(...livingAreas);
  const pageSize = 50;
  const fields = {
    campus: "explore-campus",
    city: "explore-city",
    year: "explore-year",
    beds: "explore-beds",
    garage: "explore-has-garage",
    basement: "explore-has-basement",
    fireplace: "explore-has-fireplace",
    compare1: "compare-area-one",
    compare2: "compare-area-two"
  };
  const areaOptions = [
    ...campuses.map((campus) => [`campus|${campus}`, `Campus: ${campus}`]),
    ...cityKeys.map((city) => [`city|${city}`, `City: ${city}`])
  ];
  let page = 1;
  let sortKey = "sale_price";
  let sortDirection = "descending";
  let lastMapState = "";

  const addSelectOptions = (id, values, formatter = (value) => value) => {
    const select = document.querySelector(`#${id}`);
    select.innerHTML = `<option value="">All</option>${values.map((value) =>
      `<option value="${escapeHtml(value)}">${escapeHtml(formatter(value))}</option>`
    ).join("")}`;
  };
  addSelectOptions(fields.campus, campuses);
  addSelectOptions(fields.city, cityKeys);
  addSelectOptions(fields.year, years);
  addSelectOptions(fields.beds, bedrooms, (value) => `${integer(value)} ${value === 1 ? "bedroom" : "bedrooms"}`);
  for (const id of [fields.compare1, fields.compare2]) {
    document.querySelector(`#${id}`).innerHTML = areaOptions.map(([value, label]) =>
      `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`
    ).join("");
  }
  document.querySelector(`#${fields.compare2}`).value = `campus|${campuses[1] || campuses[0]}`;

  const rangeDefinitions = [
    { key: "price", min: MINIMUM_PRICE, max: MAXIMUM_PRICE, step: 1 },
    { key: "area", min: areaMinimum, max: areaMaximum, step: 1 }
  ];
  rangeDefinitions.forEach(({ key, min, max, step }) => {
    const minimum = document.querySelector(`#explore-${key}-min`);
    const maximum = document.querySelector(`#explore-${key}-max`);
    const minimumSlider = document.querySelector(`#explore-${key}-min-slider`);
    const maximumSlider = document.querySelector(`#explore-${key}-max-slider`);
    for (const input of [minimum, minimumSlider]) {
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
    }
    for (const input of [maximum, maximumSlider]) {
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
    }
    minimum.value = minimumSlider.value = String(min);
    maximum.value = maximumSlider.value = String(max);
  });

  const params = new URLSearchParams(window.location.search);
  Object.entries(fields).forEach(([key, id]) => {
    const select = document.querySelector(`#${id}`);
    const requested = params.get(key);
    if (requested && [...select.options].some((option) => option.value === requested)) select.value = requested;
  });

  const setRange = (key, minimumValue, maximumValue) => {
    const definition = rangeDefinitions.find((range) => range.key === key);
    const minimum = document.querySelector(`#explore-${key}-min`);
    const maximum = document.querySelector(`#explore-${key}-max`);
    const low = Math.min(definition.max, Math.max(definition.min, Number(minimumValue)));
    const high = Math.min(definition.max, Math.max(low, Number(maximumValue)));
    minimum.value = String(low);
    maximum.value = String(high);
    document.querySelector(`#explore-${key}-min-slider`).value = String(low);
    document.querySelector(`#explore-${key}-max-slider`).value = String(high);
  };
  rangeDefinitions.forEach(({ key, min, max }) => {
    const requestedMin = Number(params.get(`${key}min`));
    const requestedMax = Number(params.get(`${key}max`));
    setRange(key, params.has(`${key}min`) && Number.isFinite(requestedMin) ? requestedMin : min,
      params.has(`${key}max`) && Number.isFinite(requestedMax) ? requestedMax : max);
  });

  const selectValue = (id) => document.querySelector(`#${id}`).value;
  const rangeValue = (key) => ({
    min: Number(document.querySelector(`#explore-${key}-min`).value),
    max: Number(document.querySelector(`#explore-${key}-max`).value)
  });
  const featureMatches = (sale, field, selected) => {
    if (selected === "any") return true;
    const value = sale[field];
    if (selected === "unknown") return value == null;
    return selected === "yes" ? value === 1 : value === 0;
  };
  const matchesSale = (sale, ignoreLocation = false) => {
    const price = rangeValue("price");
    const area = rangeValue("area");
    if (sale.sale_price < Math.max(MINIMUM_PRICE, price.min) || sale.sale_price > Math.min(MAXIMUM_PRICE, price.max)) return false;
    if (!ignoreLocation && selectValue(fields.campus) && sale.university !== selectValue(fields.campus)) return false;
    if (!ignoreLocation && selectValue(fields.city) && cityLabel(sale) !== selectValue(fields.city)) return false;
    if (selectValue(fields.year) && sale.sale_date?.year !== Number(selectValue(fields.year))) return false;
    if (selectValue(fields.beds) && sale.beds !== Number(selectValue(fields.beds))) return false;
    const fullAreaRange = area.min === areaMinimum && area.max === areaMaximum;
    if (sale.living_area_sqft == null ? !fullAreaRange : sale.living_area_sqft < area.min || sale.living_area_sqft > area.max) return false;
    if (!featureMatches(sale, "has_garage", selectValue(fields.garage))) return false;
    if (!featureMatches(sale, "has_basement", selectValue(fields.basement))) return false;
    if (!featureMatches(sale, "has_fireplace", selectValue(fields.fireplace))) return false;
    return true;
  };
  const currentUrl = () => {
    const next = new URLSearchParams();
    Object.entries(fields).forEach(([key, id]) => {
      const value = selectValue(id);
      if (value) next.set(key, value);
    });
    for (const key of ["price", "area"]) {
      const range = rangeValue(key);
      next.set(`${key}min`, String(range.min));
      next.set(`${key}max`, String(range.max));
    }
    return `${window.location.pathname}?${next.toString()}${window.location.hash}`;
  };
  const syncUrl = () => window.history.replaceState(null, "", currentUrl());

  const renderMap = () => {
    const locations = sales.filter((sale) => sale.latitude != null && sale.longitude != null);
    if (!locations.length) {
      document.querySelector("#explore-map").innerHTML = `<p class="muted">No sale coordinates are available.</p>`;
      return;
    }
    const selectedCity = selectValue(fields.city);
    const theme = document.documentElement.dataset.theme || "light";
    const mapState = `${selectedCity}|${theme}`;
    if (mapState === lastMapState) return;
    lastMapState = mapState;

    const width = 760;
    const height = 420;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    canvas.setAttribute("role", "img");
    const selected = locations.filter((sale) => cityLabel(sale) === selectedCity);
    const zoomedCity = selected.length ? selectedCity : "";
    const viewPoints = zoomedCity ? selected : locations;
    canvas.setAttribute("aria-label", `${integer(viewPoints.length)} individual sale locations plotted by longitude and latitude${zoomedCity ? `; zoomed to ${zoomedCity}` : ""}.`);
    canvas.title = zoomedCity
      ? `${integer(selected.length)} recorded sale locations in ${selectedCity}.`
      : `${integer(locations.length)} recorded sale locations across all cities.`;
    const context = canvas.getContext("2d");
    context.scale(scale, scale);
    const styles = getComputedStyle(document.documentElement);
    const colors = {
      background: styles.getPropertyValue("--background").trim(),
      ink: styles.getPropertyValue("--ink").trim(),
      muted: styles.getPropertyValue("--muted").trim(),
      line: styles.getPropertyValue("--line").trim(),
      accent: styles.getPropertyValue("--accent").trim(),
      highlight: styles.getPropertyValue("--negative").trim()
    };
    const margin = { top: 22, right: 20, bottom: 54, left: 62 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const averageLatitude = mean(viewPoints.map((sale) => sale.latitude));
    const longitudeScale = Math.cos(averageLatitude * Math.PI / 180);
    const projectedLongitudes = viewPoints.map((sale) => sale.longitude * longitudeScale);
    const latitudes = viewPoints.map((sale) => sale.latitude);
    const rawMinX = Math.min(...projectedLongitudes);
    const rawMaxX = Math.max(...projectedLongitudes);
    const rawMinY = Math.min(...latitudes);
    const rawMaxY = Math.max(...latitudes);
    const xPadding = (rawMaxX - rawMinX || 0.08) * 0.1;
    const yPadding = (rawMaxY - rawMinY || 0.08) * 0.1;
    const minX = rawMinX - xPadding;
    const maxX = rawMaxX + xPadding;
    const minY = rawMinY - yPadding;
    const maxY = rawMaxY + yPadding;
    const x = (longitude) => margin.left + ((longitude * longitudeScale - minX) / (maxX - minX)) * plotWidth;
    const y = (latitude) => margin.top + (1 - (latitude - minY) / (maxY - minY)) * plotHeight;

    context.fillStyle = colors.background;
    context.fillRect(0, 0, width, height);
    context.font = '12px "DejaVu Sans", sans-serif';
    context.textBaseline = "middle";
    for (let tick = 0; tick <= 4; tick += 1) {
      const positionX = margin.left + (tick / 4) * plotWidth;
      const positionY = margin.top + (tick / 4) * plotHeight;
      const longitude = (minX + ((maxX - minX) * tick) / 4) / longitudeScale;
      const latitude = maxY - ((maxY - minY) * tick) / 4;
      context.strokeStyle = colors.line;
      context.setLineDash([3, 4]);
      context.beginPath();
      context.moveTo(positionX, margin.top);
      context.lineTo(positionX, height - margin.bottom);
      context.moveTo(margin.left, positionY);
      context.lineTo(width - margin.right, positionY);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = colors.muted;
      context.textAlign = "center";
      context.fillText(`${decimal(longitude, 1)}°`, positionX, height - margin.bottom + 14);
      context.textAlign = "right";
      context.fillText(`${decimal(latitude, 1)}°`, margin.left - 8, positionY);
    }

    const drawPoints = (points, color, alpha, radius) => {
      context.fillStyle = color;
      context.globalAlpha = alpha;
      context.beginPath();
      points.forEach((sale) => {
        context.moveTo(x(sale.longitude) + radius, y(sale.latitude));
        context.arc(x(sale.longitude), y(sale.latitude), radius, 0, Math.PI * 2);
      });
      context.fill();
      context.globalAlpha = 1;
    };
    drawPoints(viewPoints, zoomedCity ? colors.highlight : colors.accent, zoomedCity ? 0.78 : 0.38, zoomedCity ? 2.3 : 2.1);

    context.strokeStyle = colors.muted;
    context.beginPath();
    context.moveTo(margin.left, margin.top);
    context.lineTo(margin.left, height - margin.bottom);
    context.lineTo(width - margin.right, height - margin.bottom);
    context.stroke();
    context.fillStyle = colors.muted;
    context.textAlign = "center";
    context.fillText("Longitude (degrees)", margin.left + plotWidth / 2, height - 8);
    context.save();
    context.translate(15, margin.top + plotHeight / 2);
    context.rotate(-Math.PI / 2);
    context.fillText("Latitude (degrees)", 0, 0);
    context.restore();

    const map = document.querySelector("#explore-map");
    map.replaceChildren(canvas);
  };

  const comparisonRows = () => {
    const selected = [selectValue(fields.compare1), selectValue(fields.compare2)];
    const filtered = validPrices.filter((sale) => matchesSale(sale, true));
    const summaries = selected.map((area) => {
      const [type, name] = area.split("|");
      const group = filtered.filter((sale) => type === "city" ? cityLabel(sale) === name : sale.university === name);
      return { area, label: areaOptions.find(([value]) => value === area)?.[1] || "Area", group };
    });
    return `<table class="comparison-table"><thead><tr><th scope="col">Measure</th>${summaries.map((item) => `<th scope="col">${escapeHtml(item.label)}</th>`).join("")}</tr></thead><tbody><tr><th scope="row">Sales</th>${summaries.map((item) => `<td>${integer(item.group.length)}</td>`).join("")}</tr><tr><th scope="row">Median price</th>${summaries.map((item) => `<td>${currency(median(item.group.map((sale) => sale.sale_price)))}</td>`).join("")}</tr></tbody></table>`;
  };

  const renderTable = (results) => {
    const columns = [
      ["address_street", "Address", false],
      ["city", "City", false],
      ["university", "Campus area", false],
      ["sale_date", "Year", true],
      ["beds", "Beds", true],
      ["living_area_sqft", "Living area", true],
      ["sale_price", "Sale price", true],
      ["miles_to_campus", "Miles to campus", true]
    ];
    const compare = (left, right) => {
      let a = left[sortKey];
      let b = right[sortKey];
      if (sortKey === "sale_date") {
        a = left.sale_date?.year ?? null;
        b = right.sale_date?.year ?? null;
      }
      if (a == null) return b == null ? 0 : 1;
      if (b == null) return -1;
      const order = typeof a === "string" ? a.localeCompare(b) : a - b;
      return sortDirection === "ascending" ? order : -order;
    };
    const sorted = [...results].sort(compare);
    const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
    page = Math.min(page, pageCount);
    const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);
    const header = columns.map(([key, label, numeric]) => {
      const active = sortKey === key;
      const sortClass = `sort-icon${active ? ` active ${sortDirection}` : ""}`;
      const iconPath = active ? "M8 3v10m-4-4 4 4 4-4" : "M8 2v12m-3-8 3-3 3 3m-6 5 3 3 3-3";
      return `<th scope="col"${numeric ? ' class="numeric"' : ""} aria-sort="${active ? sortDirection : "none"}"><button type="button" data-sort="${key}">${escapeHtml(label)}<svg class="${sortClass}" viewBox="0 0 16 16" aria-hidden="true"><path d="${iconPath}"></path></svg></button></th>`;
    }).join("");
    const body = pageRows.length ? pageRows.map((sale) => {
      const values = [
        sale.address_street || "—",
        cityLabel(sale),
        sale.university,
        sale.sale_date?.year ?? "—",
        sale.beds ?? "—",
        sale.living_area_sqft == null ? "—" : integer(sale.living_area_sqft),
        currency(sale.sale_price),
        sale.miles_to_campus == null ? "—" : `${decimal(sale.miles_to_campus)} mi`
      ];
      return `<tr>${values.map((value, index) => `<td${columns[index][2] ? ' class="numeric"' : ""} data-label="${escapeHtml(columns[index][1])}">${escapeHtml(value)}</td>`).join("")}</tr>`;
    }).join("") : `<tr><td colspan="${columns.length}" data-label="Results">No matching sales.</td></tr>`;
    document.querySelector("#explore-table").innerHTML = `<table class="explorer-table"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
    document.querySelectorAll("#explore-table [data-sort]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.sort;
        sortDirection = sortKey === key && sortDirection === "ascending" ? "descending" : "ascending";
        sortKey = key;
        renderTable(results);
      });
    });
    document.querySelector("#results-count").textContent = results.length
      ? `${integer(results.length)} matching sales; showing ${integer((page - 1) * pageSize + 1)}–${integer((page - 1) * pageSize + pageRows.length)}.`
      : "No sales match these filters. Try widening the price or living-area range, or clearing a filter.";
    document.querySelector("#results-page").textContent = `Page ${integer(page)} of ${integer(pageCount)}`;
    document.querySelector("#results-previous").disabled = page <= 1;
    document.querySelector("#results-next").disabled = page >= pageCount;
  };

  const render = () => {
    const results = validPrices.filter((sale) => matchesSale(sale));
    document.querySelector("#explore-sales-count").textContent = integer(results.length);
    document.querySelector("#explore-median-price").textContent = currency(median(results.map((sale) => sale.sale_price)));
    document.querySelector("#compare-results").innerHTML = comparisonRows();
    renderMap();
    renderTable(results);
  };

  Object.values(fields).forEach((id) => {
    document.querySelector(`#${id}`).addEventListener("change", () => {
      page = 1;
      syncUrl();
      render();
    });
  });
  rangeDefinitions.forEach(({ key }) => {
    for (const [suffix, isMinimum] of [["min", true], ["max", false]]) {
      for (const controlType of ["", "-slider"]) {
        const control = document.querySelector(`#explore-${key}-${suffix}${controlType}`);
        control.addEventListener("input", () => {
          const current = rangeValue(key);
          if (control.value === "") {
            setRange(key, current.min, current.max);
            syncUrl();
            render();
            return;
          }
          const next = Number(control.value);
          setRange(key, isMinimum ? next : current.min, isMinimum ? current.max : next);
          page = 1;
          syncUrl();
          render();
        });
      }
    }
  });
  document.querySelector("#results-previous").addEventListener("click", () => { page -= 1; renderTable(validPrices.filter((sale) => matchesSale(sale))); });
  document.querySelector("#results-next").addEventListener("click", () => { page += 1; renderTable(validPrices.filter((sale) => matchesSale(sale))); });

  const themeToggle = document.querySelector("#theme-toggle");
  themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    themeToggle.textContent = isDark ? "Use light mode" : "Use dark mode";
    themeToggle.setAttribute("aria-pressed", String(isDark));
    renderMap();
  });
  document.querySelector("#share-filters").addEventListener("click", async () => {
    const status = document.querySelector("#share-status");
    syncUrl();
    try {
      await navigator.clipboard.writeText(window.location.href);
      status.textContent = "Shareable link copied.";
    } catch (error) {
      status.textContent = `Could not copy the link: ${error.message}. The filter settings remain in the address bar.`;
    }
  });
  render();
}

async function loadData() {
  const status = document.querySelector("#load-status");
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(`Could not load ${DATA_URL} (HTTP ${response.status}).`);
    const sourceRows = parseCsv(await response.text());
    const sales = sourceRows.map((row) => ({
      listing_id: row.listing_id,
      address_street: row.address_street,
      city: row.city,
      state: row.state,
      university: row.university,
      latitude: numberOrNull(row.latitude),
      longitude: numberOrNull(row.longitude),
      sale_price: numberOrNull(row.sale_price),
      beds: numberOrNull(row.beds),
      living_area_sqft: numberOrNull(row.living_area_sqft),
      miles_to_campus: numberOrNull(row.miles_to_campus),
      has_garage: numberOrNull(row.has_garage),
      has_basement: numberOrNull(row.has_basement),
      has_fireplace: numberOrNull(row.has_fireplace),
      tax_annual_amount: numberOrNull(row.tax_annual_amount),
      sale_date: parseDate(row.sale_date),
      list_date: parseDate(row.list_date),
      contract_date: parseDate(row.contract_date)
    })).filter((sale) => sale.city && sale.state && sale.university && sale.sale_price != null);
    if (!sales.length) throw new Error("The sales file loaded but did not contain usable sale records.");

    const cityKeys = [...new Set(sales.map(cityLabel))].sort((a, b) => a.localeCompare(b));
    const campuses = [...new Set(sales.map((sale) => sale.university))].sort((a, b) => a.localeCompare(b));
    const years = [...new Set(sales.map((sale) => sale.sale_date?.year).filter((year) => year != null))].sort((a, b) => a - b);
    const bedrooms = [...new Set(sales.map((sale) => sale.beds).filter((value) => value != null))].sort((a, b) => a - b);

    fillSelect(document.querySelector("#q7-beds"), bedrooms, (value) => `${integer(value)} ${value === 1 ? "bedroom" : "bedrooms"}`);
    fillSelect(document.querySelector("#q9-city"), cityKeys);
    fillSelect(document.querySelector("#q9-year"), years);
    fillSelect(document.querySelector("#q10-campus"), campuses);

    renderFixedAnswers(sales);
    renderInsights(sales);
    initExplorer(sales);
    const controls = ["#q7-beds", "#q8-min", "#q8-max", "#q9-city", "#q9-year", "#q10-campus", "#q10-budget", "#q10-beds"];
    controls.forEach((selector) => {
      const element = document.querySelector(selector);
      element.addEventListener("input", () => renderInteractiveAnswers(sales, cityKeys));
      element.addEventListener("change", () => renderInteractiveAnswers(sales, cityKeys));
    });
    renderInteractiveAnswers(sales, cityKeys);
    document.querySelector("#answers").hidden = false;
    document.querySelector("#explorer").hidden = false;
    document.querySelector("#insights").hidden = false;
    status.hidden = true;
  } catch (error) {
    status.classList.add("error");
    status.textContent = `The answers could not be calculated: ${error.message}`;
  }
}

function initSectionNavigation() {
  const links = [...document.querySelectorAll(".site-ribbon a[href^='#']:not([href='#main-content'])")];
  const targets = links
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter((target) => target);

  const setCurrent = (target) => {
    links.forEach((link) => {
      if (link.getAttribute("href") === `#${target.id}`) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible[0]) setCurrent(visible[0].target);
    }, { rootMargin: "-20% 0px -65% 0px", threshold: [0, 0.25, 0.5] });
    targets.forEach((target) => observer.observe(target));
  }
}

initSectionNavigation();
installChartTooltips();
loadData();
