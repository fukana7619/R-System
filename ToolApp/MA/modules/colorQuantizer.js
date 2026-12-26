export const DEFAULT_PALETTE = [
  { name: "赤", hex: "#e53935" },
  { name: "青", hex: "#1e88e5" },
  { name: "黄", hex: "#fdd835" },
  { name: "緑", hex: "#43a047" },
  { name: "黒", hex: "#202124" },
  { name: "白", hex: "#ffffff" },
  { name: "茶", hex: "#795548" },
  { name: "橙", hex: "#fb8c00" },
  { name: "紫", hex: "#8e24aa" },
  { name: "桃", hex: "#ec407a" },
  { name: "水色", hex: "#4fc3f7" },
  { name: "黄緑", hex: "#9ccc65" }
];

function hexToRgb(hex) {
  const m = hex.replace("#", "").match(/.{2}/g);
  if (!m || m.length !== 3) throw new Error(`不正なカラーコードです: ${hex}`);
  return m.map((v) => parseInt(v, 16));
}
function pivotRgb(v) {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
function rgbToLab([r, g, b]) {
  r = pivotRgb(r); g = pivotRgb(g); b = pivotRgb(b);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = (r * 0.2126 + g * 0.7152 + b * 0.0722);
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function distance(a, b, metric) {
  if (metric === "rgb") return (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2;
  const A = rgbToLab(a), B = rgbToLab(b);
  return (A[0]-B[0])**2 + (A[1]-B[1])**2 + (A[2]-B[2])**2;
}

export async function mapGridColors(grid, palette, metric = "lab", onProgress = () => {}) {
  if (!palette.length) throw new Error("使用色を1色以上登録してください。");
  const prepared = palette.map((p) => ({ ...p, rgb: hexToRgb(p.hex) }));
  const cells = [];
  const chunkSize = 12;
  for (let y0 = 0; y0 < grid.rows; y0 += chunkSize) {
    const yEnd = Math.min(grid.rows, y0 + chunkSize);
    for (let y = y0; y < yEnd; y++) {
      cells.push(grid.cells[y].map((rgb) => {
        let best = prepared[0], bestDistance = Infinity;
        for (const color of prepared) {
          const d = distance([rgb.r, rgb.g, rgb.b], color.rgb, metric);
          if (d < bestDistance) { bestDistance = d; best = color; }
        }
        return { name: best.name, hex: best.hex };
      }));
    }
    onProgress(yEnd / grid.rows);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return { cols: grid.cols, rows: grid.rows, cells };
}
