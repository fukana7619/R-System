export async function loadImage(file) {
  if (!file.type.startsWith("image/")) throw new Error("画像ファイルを選択してください。");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function makePixelGrid(image, cols, rows, fitMode = "cover", onProgress = () => {}) {
  const canvas = document.createElement("canvas");
  canvas.width = cols; canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cols, rows);
  const iw = image.naturalWidth, ih = image.naturalHeight;
  if (fitMode === "stretch") ctx.drawImage(image, 0, 0, cols, rows);
  else {
    const scale = fitMode === "cover" ? Math.max(cols / iw, rows / ih) : Math.min(cols / iw, rows / ih);
    const dw = iw * scale, dh = ih * scale;
    ctx.drawImage(image, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
  }
  const { data } = ctx.getImageData(0, 0, cols, rows);
  const grid = [];
  const chunkSize = 32;
  for (let y0 = 0; y0 < rows; y0 += chunkSize) {
    const yEnd = Math.min(rows, y0 + chunkSize);
    for (let y = y0; y < yEnd; y++) {
      const line = [];
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        line.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
      }
      grid.push(line);
    }
    onProgress(yEnd / rows);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return { cols, rows, cells: grid };
}
