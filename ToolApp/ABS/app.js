import { FFmpeg } from "./vendor/ffmpeg/esm/index.js";
import { toBlobURL } from "https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.1/dist/esm/index.js";

const $ = (id) => document.getElementById(id);
const DB_NAME = "AudioBatchStudioComplete",
  STORE = "audioFiles";
const SETTINGS_KEY = "AudioBatchStudioSettings";
const PROCESS_MODES = ["both", "global", "intra", "skip"];
let db,
  items = [],
  ffmpeg = null,
  outputDir = null,
  stopRequested = false,
  running = false,
  ffmpegLogs = "",
  logs = [];
const CORE_BASE =
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm";
function say(msg) {
  const line = `${new Date().toLocaleTimeString()}  ${msg}`;
  logs.unshift(line);
  $("log").textContent = logs.slice(0, 100).join("\n");
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function loadSettings() {
  let raw;
  try {
    raw = localStorage.getItem(SETTINGS_KEY);
  } catch (error) {
    say(`保存設定を読み込めませんでした：${errorMessage(error)}`);
    return;
  }
  if (!raw) return;

  let settings;
  try {
    settings = JSON.parse(raw);
  } catch (error) {
    say(`保存設定を読み込めませんでした：${errorMessage(error)}`);
    return;
  }
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    say("保存設定の形式が正しくありません。標準値を使用します。");
    return;
  }

  const numericFields = [
    ["target", -30, -10],
    ["truepeak", -3, 0],
    ["lra", 3, 20],
    ["strength", 0, 100],
  ];
  for (const [id, min, max] of numericFields) {
    if (!(id in settings)) continue;
    const value = Number(settings[id]);
    if (Number.isFinite(value) && value >= min && value <= max) {
      $(id).value = String(settings[id]);
    } else {
      say(`保存設定「${id}」が範囲外のため、標準値を使用します。`);
    }
  }

  const choices = {
    format: ["mp3", "wav"],
    bitrate: ["320", "256", "192", "128"],
    defaultMode: PROCESS_MODES,
  };
  for (const [id, values] of Object.entries(choices)) {
    if (!(id in settings)) continue;
    if (values.includes(settings[id])) {
      $(id).value = settings[id];
    } else {
      say(`保存設定「${id}」が不正なため、標準値を使用します。`);
    }
  }

  for (const id of ["twoPass", "keepMeta"]) {
    if (!(id in settings)) continue;
    if (typeof settings[id] === "boolean") {
      $(id).checked = settings[id];
    } else {
      say(`保存設定「${id}」が不正なため、標準値を使用します。`);
    }
  }
}
function saveSettings() {
  const settings = {
    target: $("target").value,
    truepeak: $("truepeak").value,
    format: $("format").value,
    bitrate: $("bitrate").value,
    lra: $("lra").value,
    strength: $("strength").value,
    twoPass: $("twoPass").checked,
    keepMeta: $("keepMeta").checked,
    defaultMode: $("defaultMode").value,
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    say(`編集設定を保存できませんでした：${errorMessage(error)}`);
  }
}
function openDB() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function request(req) {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function saveItem(x) {
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put(x);
  await new Promise((r, j) => {
    tx.oncomplete = r;
    tx.onerror = () => j(tx.error);
  });
}
async function allItems() {
  return request(db.transaction(STORE).objectStore(STORE).getAll());
}
async function deleteAll() {
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).clear();
  await new Promise((r, j) => {
    tx.oncomplete = r;
    tx.onerror = () => j(tx.error);
  });
}
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
function render() {
  $("count").textContent = `${items.length}曲`;
  $("queueInfo").textContent =
    `キュー ${items.filter((x) => x.mode !== "skip").length}曲`;
  $("applyMode").disabled = running || items.length === 0;
  $("tracks").replaceChildren();
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "track";
    const name = document.createElement("div");
    name.className = "trackname";
    name.textContent = item.name;
    name.title = item.name;
    const sel = document.createElement("select");
    sel.className = "mode";
    [
      ["both", "全体＋曲中"],
      ["global", "全体のみ"],
      ["intra", "曲中のみ"],
      ["skip", "処理しない"],
    ].forEach(([v, l]) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = l;
      sel.append(o);
    });
    sel.value = item.mode || "both";
    sel.onchange = async () => {
      item.mode = sel.value;
      await saveItem(item);
      render();
    };
    const size = document.createElement("small");
    size.className = "size";
    size.textContent = (item.blob.size / 1048576).toFixed(1) + " MB";
    const remove = document.createElement("button");
    remove.className = "iconbtn";
    remove.textContent = "×";
    remove.title = "この曲を削除";
    remove.onclick = async () => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(item.id);
      await new Promise((r) => (tx.oncomplete = r));
      items = items.filter((x) => x.id !== item.id);
      render();
    };
    row.append(name, sel, size, remove);
    $("tracks").append(row);
  }
}
async function addFiles(files) {
  let added = 0;
  for (const f of files) {
    if (f.size === 0) continue;
    const item = {
      id: uid(),
      name: f.webkitRelativePath || f.name,
      blob: f,
      mode: $("defaultMode").value,
      added: Date.now(),
    };
    await saveItem(item);
    items.push(item);
    added++;
  }
  render();
  say(`${added}ファイルをIndexedDBに登録しました`);
}
$("files").onchange = (e) =>
  addFiles([...e.target.files]).catch((e) =>
    say("登録エラー：" + e.message),
  );
$("folder").onchange = (e) =>
  addFiles([...e.target.files]).catch((e) =>
    say("登録エラー：" + e.message),
  );
const drop = $("drop");
drop.ondragover = (e) => {
  e.preventDefault();
  drop.classList.add("over");
};
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  addFiles([...e.dataTransfer.files]).catch((e) => say(e.message));
};
$("clear").onclick = async () => {
  if (running) return;
  if (!confirm("登録した音源をすべて削除しますか？")) return;
  await deleteAll();
  items = [];
  render();
  say("登録音源を削除しました");
};
$("refresh").onclick = async () => {
  items = await allItems();
  render();
  say("IndexedDBから登録音源を読み込みました");
};
$("strength").oninput = (e) => {
  $("strengthVal").textContent = e.target.value + "%";
};
for (const id of [
  "target",
  "truepeak",
  "format",
  "bitrate",
  "lra",
  "strength",
  "twoPass",
  "keepMeta",
  "defaultMode",
]) {
  $(id).addEventListener("change", saveSettings);
}
$("applyMode").onclick = async () => {
  if (running || !items.length) return;
  const mode = $("defaultMode").value;
  const updatedItems = items.map((item) => ({ ...item, mode }));
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const item of updatedItems) store.put(item);
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error || new Error("IndexedDB transaction aborted"));
    });
    items = updatedItems;
    render();
    const modeLabel = $("defaultMode").selectedOptions[0].textContent;
    say(`${items.length}曲に標準モード「${modeLabel}」を適用しました`);
  } catch (error) {
    say(`標準モードの一括適用に失敗しました：${errorMessage(error)}`);
  }
};
$("choose").onclick = async () => {
  if (!window.showDirectoryPicker) {
    say(
      "このブラウザは出力先フォルダ選択に非対応です。通常ダウンロードを使用します",
    );
    return;
  }
  try {
    outputDir = await showDirectoryPicker({ mode: "readwrite" });
    $("folderName").textContent = outputDir.name;
  } catch (e) {
    if (e.name !== "AbortError") say("フォルダ選択エラー：" + e.message);
  }
};
async function initEngine() {
  if (ffmpeg?.loaded) return ffmpeg;
  $("engineStatus").textContent = "音声エンジン読み込み中…";
  const engine = new FFmpeg();
  engine.on("log", ({ message }) => {
    if (message) ffmpegLogs += `${message}\n`;
  });
  engine.on("progress", ({ progress }) => {
    if (Number.isFinite(progress))
      setProgress(22 + Math.max(0, Math.min(1, progress)) * 68);
  });
  try {
    const coreURL = await toBlobURL(
      `${CORE_BASE}/ffmpeg-core.js`,
      "text/javascript",
    );
    const wasmURL = await toBlobURL(
      `${CORE_BASE}/ffmpeg-core.wasm`,
      "application/wasm",
    );
    await engine.load({ coreURL, wasmURL });
    ffmpeg = engine;
    $("engineStatus").textContent = "音声エンジン準備完了";
    say("FFmpeg WebAssemblyを読み込みました");
    return ffmpeg;
  } catch (error) {
    engine.terminate();
    throw error;
  }
}
let currentProgress = 0;
function setProgress(p) {
  currentProgress = Math.max(currentProgress, p);
  $("currentBar").style.width = currentProgress + "%";
  $("currentText").textContent = Math.round(currentProgress) + "%";
}
function step(n) {
  [...$("flow").children].forEach(
    (el, i) =>
      (el.className =
        "step " + (i < n ? "done" : i === n ? "active" : "")),
  );
}
function parseLoudnorm(text) {
  const matches = [
    ...text.matchAll(
      /\{\s*"input_i"[\s\S]*?"target_offset"\s*:\s*"[^"]+"\s*\}/g,
    ),
  ];
  if (!matches.length) return null;
  try {
    return JSON.parse(matches[matches.length - 1][0]);
  } catch {
    return null;
  }
}
async function runFFmpeg(args) {
  ffmpegLogs = "";
  await ffmpeg.exec(args);
  return ffmpegLogs;
}
async function writeOutput(blob, name) {
  if (outputDir) {
    const handle = await outputDir.getFileHandle(name, { create: true });
    const w = await handle.createWritable();
    await w.write(blob);
    await w.close();
  } else {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
function baseName(name) {
  const leaf = name.split(/[\\/]/).pop();
  return leaf.replace(/\.[^.]*$/, "") || "audio";
}
async function processItem(item, index, total) {
  const file = await (await allItems()).find((x) => x.id === item.id);
  if (!file) throw Error("IndexedDB内にファイルがありません");
  $("currentName").textContent = `${index + 1}/${total}：${item.name}`;
  $("before").textContent = "測定中…";
  $("after").textContent = "—";
  $("peak").textContent = "—";
  $("range").textContent = "—";
  currentProgress = 0;
  setProgress(3);
  step(0);
  const ext =
    (file.name.match(/\.([^.]+)$/)?.[1] || "bin")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "bin";
  const inName = `input_${index}_${Date.now()}.${ext}`,
    outExt = $("format").value,
    outName = `output_${index}_${Date.now()}.${outExt}`;
  await ffmpeg.writeFile(
    inName,
    new Uint8Array(await file.blob.arrayBuffer()),
  );
  setProgress(12);
  step(1);
  const target = Number($("target").value),
    tp = Number($("truepeak").value),
    lra = Number($("lra").value),
    strength = Number($("strength").value) / 100;
  const mode = item.mode;
  let filterParts = [];
  // Gentle dynamic control for intra-track correction. Threshold/ratio scale with strength.
  if (mode === "intra" || mode === "both") {
    const ratio = (1.35 + strength * 2.15).toFixed(2),
      threshold = (-30 + strength * 5).toFixed(1),
      attack = (35 - strength * 15).toFixed(1),
      release = (250 - strength * 100).toFixed(1);
    filterParts.push(
      `acompressor=threshold=${threshold}dB:ratio=${ratio}:attack=${attack}:release=${release}:makeup=1`,
    );
  }
  const needsLoudnorm = mode === "global" || mode === "both";
  let loudInfo = null,
    filter = "";
  if (needsLoudnorm) {
    step(1);
    setProgress(18);
    const analysisFilter = [
      ...filterParts,
      `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:print_format=json`,
    ].join(",");
    const analysisLog = await runFFmpeg([
      "-hide_banner",
      "-nostats",
      "-i",
      inName,
      "-af",
      analysisFilter,
      "-f",
      "null",
      "-",
    ]);
    loudInfo = parseLoudnorm(analysisLog);
    if (!loudInfo)
      throw Error(
        "LUFS解析結果を取得できませんでした。別の形式でお試しください。",
      );
    $("before").textContent =
      `${Number(loudInfo.input_i).toFixed(1)} LUFS`;
    $("range").textContent =
      `${Number(loudInfo.input_lra).toFixed(1)} LU`;
  } else {
    const probeFilter = "loudnorm=I=-16:TP=-1.0:LRA=11:print_format=json";
    const analysisLog = await runFFmpeg([
      "-hide_banner",
      "-nostats",
      "-i",
      inName,
      "-af",
      probeFilter,
      "-f",
      "null",
      "-",
    ]);
    loudInfo = parseLoudnorm(analysisLog);
    if (loudInfo) {
      $("before").textContent =
        `${Number(loudInfo.input_i).toFixed(1)} LUFS`;
      $("range").textContent =
        `${Number(loudInfo.input_lra).toFixed(1)} LU`;
    }
  }
  setProgress(34);
  step(2);
  const finalFilters = [...filterParts];
  if (needsLoudnorm) {
    if ($("twoPass").checked && loudInfo) {
      finalFilters.push(
        `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:measured_I=${loudInfo.input_i}:measured_TP=${loudInfo.input_tp}:measured_LRA=${loudInfo.input_lra}:measured_thresh=${loudInfo.input_thresh}:offset=${loudInfo.target_offset}:linear=true:print_format=json`,
      );
    } else
      finalFilters.push(
        `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:print_format=summary`,
      );
  } else if (mode === "intra") {
    // No global loudness normalization; only protect output peak.
    finalFilters.push(
      `alimiter=limit=${Math.pow(10, tp / 20).toFixed(5)}:level=false`,
    );
  }
  filter = finalFilters.join(",");
  step(3);
  setProgress(43);
  const args = ["-hide_banner", "-y", "-i", inName];
  if (filter) args.push("-af", filter);
  args.push("-map_metadata", $("keepMeta").checked ? "0" : "-1", "-vn");
  if (outExt === "mp3")
    args.push(
      "-c:a",
      "libmp3lame",
      "-b:a",
      $("bitrate").value + "k",
      "-id3v2_version",
      "3",
    );
  else args.push("-c:a", "pcm_s24le");
  args.push(outName);
  await runFFmpeg(args);
  step(4);
  setProgress(91);
  // Read back and inspect output with FFmpeg loudnorm's measured input fields.
  const verifyFilter = `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:print_format=json`;
  const verificationLog = await runFFmpeg([
    "-hide_banner",
    "-nostats",
    "-i",
    outName,
    "-af",
    verifyFilter,
    "-f",
    "null",
    "-",
  ]);
  const verified = parseLoudnorm(verificationLog);
  if (verified) {
    $("after").textContent =
      `${Number(verified.input_i).toFixed(1)} LUFS`;
    $("peak").textContent =
      `${Number(verified.input_tp).toFixed(1)} dBTP`;
    $("range").textContent =
      `${Number(verified.input_lra).toFixed(1)} LU`;
  }
  setProgress(96);
  step(5);
  const data = await ffmpeg.readFile(outName);
  const mime = outExt === "mp3" ? "audio/mpeg" : "audio/wav";
  await writeOutput(
    new Blob([data], { type: mime }),
    `${baseName(file.name)}.${outExt}`,
  );
  await ffmpeg.deleteFile(inName);
  await ffmpeg.deleteFile(outName);
  setProgress(100);
  say(
    `完了 ${item.name} | ${$("before").textContent} → ${$("after").textContent} | Peak ${$("peak").textContent}`,
  );
}
async function start() {
  if (running || !items.length) return;
  const queue = items.filter((x) => x.mode !== "skip");
  if (!queue.length) {
    say("処理対象の音源がありません");
    return;
  }
  running = true;
  stopRequested = false;
  $("start").disabled = true;
  $("stop").disabled = false;
  $("applyMode").disabled = true;
  try {
    await initEngine();
    let succeeded = 0;
    let failed = 0;
    for (let i = 0; i < queue.length; i++) {
      if (stopRequested) break;
      const item = queue[i];
      $("overallText").textContent = `${i + 1}/${queue.length}曲目`;
      try {
        await processItem(item, i, queue.length);
        succeeded++;
      } catch (e) {
        say(`エラー ${item.name}：${errorMessage(e)}`);
        failed++;
      }
      $("overallBar").style.width =
        ((succeeded + failed) / queue.length) * 100 + "%";
    }
    $("overallText").textContent = stopRequested
      ? `停止（成功 ${succeeded}・失敗 ${failed}）`
      : failed
        ? `完了（成功 ${succeeded}・失敗 ${failed}）`
        : `完了（${succeeded}/${queue.length}曲）`;
    say(`一括処理終了：成功 ${succeeded}曲、失敗 ${failed}曲`);
  } catch (e) {
    say("処理を開始できませんでした：" + errorMessage(e));
    $("engineStatus").textContent = "エンジンエラー";
  } finally {
    running = false;
    $("start").disabled = false;
    $("stop").disabled = true;
    $("applyMode").disabled = items.length === 0;
  }
}
$("start").onclick = start;
$("stop").onclick = () => {
  stopRequested = true;
  say("停止要求を受け付けました。現在の曲の処理後に停止します");
};
loadSettings();
$("strengthVal").textContent = `${$("strength").value}%`;
db = await openDB();
items = await allItems();
render();
say("IndexedDBを初期化しました。音源を追加してください。");
