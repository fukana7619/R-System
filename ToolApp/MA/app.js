import { loadImage, makePixelGrid } from "./modules/imageProcessor.js";
import { DEFAULT_PALETTE, mapGridColors } from "./modules/colorQuantizer.js";
import { splitIntoPages, renderPrintDocument, calculateGridSize } from "./modules/pageRenderer.js";

const $ = (id) => document.getElementById(id);
let sourceImage = null;
let grid = null;
let mapped = null;
let pages = [];

let palette = DEFAULT_PALETTE.map((item) => ({ ...item }));

function readSettings() {
  const number = (id, fallback, min, max) => {
    const n = Number($(id).value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const pageCols = number("pageCols", 2, 1, 100);
  const pageRows = number("pageRows", 2, 1, 100);
  const settings = {
    pageCols, pageRows,
    cellMm: number("cellMm", 10, 3, 40),
    paper: $("paper").value,
    marginMm: number("marginMm", 8, 0, 30),
    headerMm: number("headerMm", 14, 5, 40),
    footerMm: number("footerMm", 12, 5, 40),
    fitMode: $("fitMode").value,
    colorMetric: $("colorMetric").value,
    projectName: $("projectName").value.trim() || "MOSAIC ART PROJECT",
    showGrid: $("showGrid").checked,
    showPageMap: $("showPageMap").checked,
    showCounts: $("showCounts").checked,
    showLegend: $("showLegend").checked,
    showCropMarks: $("showCropMarks").checked
  };
  return { ...settings, ...calculateGridSize(settings) };
}

function renderPaletteEditor() {
  const root = $("palette");
  root.innerHTML = "";
  palette.forEach((color, index) => {
    const row = document.createElement("div");
    row.className = "palette-row";
    const picker = document.createElement("input");
    picker.type = "color";
    picker.value = color.hex;
    picker.title = "色を選択";
    picker.addEventListener("input", () => { color.hex = picker.value; });
    const name = document.createElement("input");
    name.type = "text";
    name.value = color.name;
    name.maxLength = 8;
    name.placeholder = "色名";
    name.setAttribute("aria-label", `色${index + 1}の名前`);
    name.addEventListener("input", () => { color.name = name.value.trim(); });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.title = "この色を削除";
    remove.disabled = palette.length <= 1;
    remove.addEventListener("click", () => {
      palette.splice(index, 1);
      renderPaletteEditor();
    });
    row.append(picker, name, remove);
    root.append(row);
  });
}

function showStatus(message) { $("status").textContent = message; }

function drawWholePreview() {
  if (!mapped) return;
  const canvas = $("previewCanvas");
  const maxWidth = 1100;
  const maxHeight = 820;
  const scale = Math.min(14, maxWidth / mapped.cols, maxHeight / mapped.rows);
  canvas.width = Math.max(1, Math.round(mapped.cols * scale));
  canvas.height = Math.max(1, Math.round(mapped.rows * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < mapped.rows; y++) {
    for (let x = 0; x < mapped.cols; x++) {
      const color = mapped.cells[y][x];
      const px = x * scale, py = y * scale;
      ctx.fillStyle = color.hex;
      ctx.fillRect(px, py, scale, scale);
      if (scale >= 8) {
        ctx.strokeStyle = "#0003";
        ctx.lineWidth = 0.6;
        ctx.strokeRect(px, py, scale, scale);
        if (color.hex.toLowerCase() !== "#ffffff") {
          ctx.fillStyle = contrastText(color.hex);
          ctx.font = `bold ${Math.max(7, scale * 0.32)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(color.name, px + scale / 2, py + scale / 2, scale - 2);
        }
      }
    }
  }
  canvas.style.display = "block";
  $("emptyState").classList.add("hidden");
}

function contrastText(hex) {
  const rgb = hex.match(/[a-f\d]{2}/gi)?.map((v) => parseInt(v, 16)) || [0,0,0];
  const lum = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
  return lum > 150 ? "#222" : "#fff";
}

function renderStats(settings) {
  const total = settings.cols * settings.rows;
  const first = pages[0];
  $("totalCells").textContent = total.toLocaleString("ja-JP");
  $("pageTotal").textContent = pages.length.toLocaleString("ja-JP");
  $("perPage").textContent = first ? `${first.cols} × ${first.rows}` : "-";
  $("summary").textContent = `${settings.cols} × ${settings.rows} マス / ${palette.length}色登録 / ${pages.length}ページ`;
  const counts = new Map(palette.map((p) => [p.name, 0]));
  for (const row of mapped.cells) for (const cell of row) counts.set(cell.name, (counts.get(cell.name) || 0) + 1);
  const root = $("colorTotals");
  root.innerHTML = "";
  palette.forEach((p) => {
    const item = document.createElement("div");
    item.className = "color-total";
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = p.hex;
    const name = document.createElement("span");
    name.textContent = p.name || "（色名未入力）";
    const count = document.createElement("strong");
    count.textContent = `${(counts.get(p.name) || 0).toLocaleString("ja-JP")} マス`;
    item.append(swatch, name, count);
    root.append(item);
  });
}

function renderPageCards() {
  const root = $("pageCards");
  root.innerHTML = "";
  const visiblePages = pages.slice(0, 120);
  visiblePages.forEach((page) => {
    const card = document.createElement("div");
    card.className = "page-thumb";
    const canvas = document.createElement("canvas");
    const cell = 10;
    canvas.width = page.cols * cell;
    canvas.height = page.rows * cell;
    const ctx = canvas.getContext("2d");
    page.cells.forEach((row, y) => row.forEach((color, x) => {
      ctx.fillStyle = color.hex;
      ctx.fillRect(x * cell, y * cell, cell, cell);
      ctx.strokeStyle = "#0005";
      ctx.strokeRect(x * cell, y * cell, cell, cell);
      if (color.hex.toLowerCase() !== "#ffffff") {
        ctx.fillStyle = contrastText(color.hex);
        ctx.font = "bold 5px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(color.name, x * cell + cell / 2, y * cell + cell / 2, cell - 1);
      }
    }));
    const label = document.createElement("p");
    label.textContent = `ページ ${page.pageNo}　(${page.colNo}, ${page.rowNo})`;
    card.append(canvas, label);
    root.append(card);
  });
  if (pages.length > visiblePages.length) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = `プレビューは先頭${visiblePages.length}ページのみ表示しています。PDFには全${pages.length}ページが含まれます。`;
    root.append(note);
  }
}

function updateProgress(label, percent) {
  $("progressArea").classList.remove("hidden");
  $("progressLabel").textContent = label;
  $("progressPercent").textContent = `${Math.round(percent)}%`;
  $("progressBar").style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

async function generate() {
  if (!sourceImage) { showStatus("先に画像ファイルを読み込んでください。"); return; }
  if (palette.some((p) => !p.name.trim())) { showStatus("色名が空欄の色があります。すべて入力してください。"); return; }
  if (palette.length > 40) { showStatus("色は40色以内にしてください。"); return; }
  const settings = readSettings();
  const total = settings.cols * settings.rows;
  if (!Number.isSafeInteger(total) || total > 2000000) { showStatus("マス数が200万を超えています。用紙枚数または1マスの大きさを調整してください。"); return; }
  $("generate").disabled = true;
  $("exportPdf").disabled = true;
  updateProgress("準備中...", 0);
  showStatus(`全体 ${settings.cols.toLocaleString()} × ${settings.rows.toLocaleString()} マスを処理します。`);
  await new Promise((resolve) => setTimeout(resolve, 20));
  try {
    grid = await makePixelGrid(sourceImage, settings.cols, settings.rows, settings.fitMode, (p) => updateProgress("マス目に変換中...", p * 35));
    mapped = await mapGridColors(grid, palette, settings.colorMetric, (p) => updateProgress("使用色に変換中...", 35 + p * 50));
    updateProgress("印刷ページを作成中...", 90);
    pages = splitIntoPages(mapped, settings);
    drawWholePreview();
    renderStats(settings);
    renderPageCards();
    updateProgress("完了！", 100);
    $("exportPdf").disabled = false;
    showStatus(`変換完了！ ${pages.length}ページ（横${settings.pageCols}枚 × 縦${settings.pageRows}枚）に分割しました。`);
  } catch (error) {
    console.error(error);
    $("progressLabel").textContent = "処理に失敗しました";
    showStatus(`変換に失敗しました：${error.message}`);
  } finally {
    $("generate").disabled = false;
  }
}

$("imageFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    sourceImage = await loadImage(file);
    $("imageInfo").textContent = `${file.name} / ${sourceImage.naturalWidth} × ${sourceImage.naturalHeight}px`;
    showStatus("画像を読み込みました。設定を確認して変換してください。");
  } catch (error) {
    sourceImage = null;
    showStatus(`画像を読み込めませんでした：${error.message}`);
  }
});

$("addColor").addEventListener("click", () => {
  if (palette.length >= 40) return;
  palette.push({ name: `色${palette.length + 1}`, hex: "#888888" });
  renderPaletteEditor();
});
$("generate").addEventListener("click", generate);
$("exportPdf").addEventListener("click", () => {
  if (!mapped || !pages.length) return;
  const settings = readSettings();
  const html = renderPrintDocument(pages, settings, palette);
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    showStatus("印刷画面を開けませんでした。ポップアップを許可してください。");
    return;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  // document.write()直後にloadイベントが終わる環境もあるため、少し待って印刷画面を開く
  setTimeout(() => printWindow.print(), 700);
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === button));
    $("wholeView").classList.toggle("hidden", button.dataset.tab !== "whole");
    $("pagesView").classList.toggle("hidden", button.dataset.tab !== "pages");
  });
});

renderPaletteEditor();
