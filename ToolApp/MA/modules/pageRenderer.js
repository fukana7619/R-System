const PAPER = {
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  Letter: { w: 215.9, h: 279.4 }
};

export function splitIntoPages(mapped, settings) {
  const paper = PAPER[settings.paper];
  const capacity = (landscape) => {
    const pageW = landscape ? paper.h : paper.w;
    const pageH = landscape ? paper.w : paper.h;
    const innerW = pageW - settings.marginMm * 2;
    // ヘッダー・フッターに加え、ページ位置表示の高さも確保する
    const innerH = pageH - settings.marginMm * 2 - settings.headerMm - settings.footerMm - 10;
    const x = Math.max(1, Math.floor(innerW / settings.cellMm));
    const y = Math.max(1, Math.floor(innerH / settings.cellMm));
    const pageCount = Math.ceil(mapped.cols / x) * Math.ceil(mapped.rows / y);
    return { pageW, pageH, x, y, pageCount };
  };
  const portrait = capacity(false);
  const landscapeCandidate = capacity(true);
  // ページ数が少なくなる向きを採用。同数なら画像全体の縦横比を参考にする
  const landscape = landscapeCandidate.pageCount < portrait.pageCount ||
    (landscapeCandidate.pageCount === portrait.pageCount && mapped.cols > mapped.rows * 1.15);
  const chosen = landscape ? landscapeCandidate : portrait;
  const pageW = chosen.pageW;
  const pageH = chosen.pageH;
  const cellsPerPageX = chosen.x;
  const cellsPerPageY = chosen.y;
  const pages = [];
  let pageNo = 1;
  for (let y = 0; y < mapped.rows; y += cellsPerPageY) {
    for (let x = 0; x < mapped.cols; x += cellsPerPageX) {
      const cells = mapped.cells.slice(y, y + cellsPerPageY).map((row) => row.slice(x, x + cellsPerPageX));
      pages.push({
        pageNo: pageNo++,
        colNo: Math.floor(x / cellsPerPageX) + 1,
        rowNo: Math.floor(y / cellsPerPageY) + 1,
        startX: x, startY: y,
        cols: cells[0]?.length || 0,
        rows: cells.length,
        cells,
        landscape,
        paperW: pageW,
        paperH: pageH,
        paperName: settings.paper,
        cellsPerPageX,
        cellsPerPageY
      });
    }
  }
  return pages;
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
}

export function renderPrintDocument(pages, settings, palette) {
  const pageMarkup = pages.map((page) => {
    const counts = new Map(palette.map((p) => [p.name, 0]));
    page.cells.flat().forEach((cell) => counts.set(cell.name, (counts.get(cell.name) || 0) + 1));
    const legend = settings.showLegend
      ? `<div class="legend">${palette.map((p) => `<span><i style="background:${p.hex}"></i>${esc(p.name)}</span>`).join("")}</div>`
      : "";
    const countLine = settings.showCounts
      ? `<div class="counts">${palette.filter((p) => counts.get(p.name)).map((p) => `${esc(p.name)}：${counts.get(p.name)}マス`).join("　／　")}</div>`
      : "";
    const cells = page.cells.map((row) => `<div class="row">${row.map((cell) =>
      `<div class="cell"><span>${esc(cell.name)}</span></div>`).join("")}</div>`).join("");
    const map = settings.showPageMap
      ? `<span>列 ${page.colNo} / 行 ${page.rowNo}</span>` : "";
    const crop = settings.showCropMarks ? `<span class="crop">＋</span>` : "";
    const pageClass = `${page.paperName.toLowerCase()}-${page.landscape ? "landscape" : "portrait"}`;
    return `<article class="sheet ${pageClass}" style="width:${page.paperW}mm;height:${page.paperH}mm">
      <header><strong>${esc(settings.projectName)}</strong><b>${String(page.pageNo).padStart(2,"0")} / ${String(pages.length).padStart(2,"0")}</b></header>
      <div class="page-meta"><strong>${page.colNo}-${page.rowNo}</strong>${map}</div>
      <main class="mosaic">${cells}</main>
      <footer><div>${countLine}${legend}</div><small>PAGE ${String(page.pageNo).padStart(2,"0")}</small></footer>${crop}
    </article>`;
  }).join("");
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>${esc(settings.projectName)}</title>
  <style>
  *{box-sizing:border-box}body{margin:0;font-family:Arial,"Yu Gothic",Meiryo,sans-serif;color:#111}
  .sheet{position:relative;margin:0 auto 16px;padding:${settings.marginMm}mm;display:flex;flex-direction:column;gap:2mm;page-break-after:always;break-after:page;overflow:hidden}
  .sheet:last-child{page-break-after:auto;break-after:auto}
  .a4-portrait{page:a4portrait}.a4-landscape{page:a4landscape}
  .a3-portrait{page:a3portrait}.a3-landscape{page:a3landscape}
  .letter-portrait{page:letterportrait}.letter-landscape{page:letterlandscape}
  header{height:${settings.headerMm}mm;min-height:${settings.headerMm}mm;border-bottom:.25mm solid #777;display:flex;align-items:center;justify-content:space-between;font-size:10pt}
  header strong{font-size:11pt}header b{font-size:11pt}
  .page-meta{display:flex;justify-content:space-between;align-items:center;height:8mm;min-height:8mm}
  .page-meta strong{font-size:15pt}.page-meta span{font-size:8pt;color:#555}
  .mosaic{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;flex:none}
  .row{display:flex;flex:none}
  .cell{width:${settings.cellMm}mm;height:${settings.cellMm}mm;flex:none;display:flex;align-items:center;justify-content:center;${settings.showGrid ? "border:.2mm solid #555;" : ""}font-size:${Math.max(7, Math.min(14, settings.cellMm * 0.85))}pt;font-weight:700;overflow:hidden;white-space:nowrap}
  footer{margin-top:auto;min-height:${settings.footerMm}mm;border-top:.25mm solid #999;padding-top:1.5mm;display:flex;align-items:flex-end;justify-content:space-between;gap:3mm}
  .counts{font-size:6.5pt;line-height:1.4}.legend{display:flex;flex-wrap:wrap;gap:2mm;margin-top:1mm}
  .legend span{font-size:6pt;display:inline-flex;align-items:center;gap:1mm}.legend i{display:inline-block;width:3mm;height:3mm;border:.2mm solid #777}
  footer small{font-size:7pt;white-space:nowrap}
  .crop{position:absolute;right:4mm;bottom:4mm;font-size:8pt}
  @page{margin:0}
  @page a4portrait{size:210mm 297mm;margin:0}
  @page a4landscape{size:297mm 210mm;margin:0}
  @page a3portrait{size:297mm 420mm;margin:0}
  @page a3landscape{size:420mm 297mm;margin:0}
  @page letterportrait{size:215.9mm 279.4mm;margin:0}
  @page letterlandscape{size:279.4mm 215.9mm;margin:0}
  @media print{body{margin:0}.sheet{margin:0;box-shadow:none}}
  @media screen{body{background:#e9edf3;padding:12px}.sheet{background:white;box-shadow:0 2px 12px #0002}}
  </style></head><body>${pageMarkup}
  <script>window.addEventListener('load',()=>{document.title=${JSON.stringify(settings.projectName)}});</script>
  </body></html>`;
}
