Audio Batch Studio — GitHub Pages版

ファイル:
- index.html : アプリ画面
- style.css : 画面スタイル
- app.js : アプリ処理
- vendor/ffmpeg/esm/ : FFmpeg.wasm 0.12.10 の同一オリジンWorkerと依存モジュール

公開:
1. ToolApp/ABS フォルダ内のファイルと vendor フォルダをまとめてリポジトリに配置します。
2. Settings > Pages でリポジトリを公開します。
3. HTTPSで公開された ToolApp/ABS/index.html を開きます。

index.html だけをコピーすると、CSS・JavaScript・Workerの読込に失敗します。

主な機能:
- IndexedDBに入力ファイルを保存
- FFmpeg.wasmで幅広いコンテナ/音声コーデックをデコード
- 1曲ずつ処理
- 全体音量: FFmpeg loudnormによるIntegrated LUFS/True Peakターゲット調整
- 曲中補正: gentle compressorを先段に適用
- 2パス解析・補正、処理後LUFS/True Peak再測定
- 全体音量・曲中補正・出力形式などの設定をブラウザに保存
- 新規追加時の標準処理モードを選択し、登録済み全曲へ一括適用
- MP3 (libmp3lame) / WAV PCM 24-bit出力
- 出力ファイル名は元のベース名を維持（_processed等の接尾辞なし）
- 進捗フロー、出力先フォルダ選択（対応ブラウザのみ）

重要な制約と注意:
- FFmpeg.wasmのESMコアをCDNから初回ロードします。初回は数十MB程度の通信が発生することがあります。ネット接続が必要です。
- FFmpegのJavaScript Workerは同一オリジンから読み込みます。GitHub PagesのHTTPSで使用してください。
- 出力先フォルダAPIはChrome/Edge等の対応ブラウザが必要です。非対応時は通常ダウンロードになります。
- ブラウザのFFmpegビルドに含まれるデコーダ/エンコーダに依存します。DRM保護、破損ファイル、一部特殊コーデックは対象外です。
- MP3出力はlibmp3lameがFFmpegコアに含まれている必要があります。コアで利用できない場合はMP3エンコードに失敗します。
- FFmpeg.wasmはファイル全体を仮想FS/メモリ上に展開するため、1曲ずつでも長時間・高解像度音源は大きなメモリを使います。低メモリ端末では短い曲から検証してください。
- 2パス loudnorm はFFmpegの測定値を使います。曲中補正はacompressorによる汎用ダイナミクス処理であり、音楽的意図（クレッシェンド/ディミヌエンド）を完全に理解するものではありません。重要な音源は必ず試聴してください。
- 入力はIndexedDBに保存されます。ブラウザのサイトデータ消去で削除される可能性があるため、元音源は別途保管してください。
- 本番の大量運用前に、使用するブラウザ/端末でMP3/WAVの短いテスト音源を試してください。

FFmpeg.wasm JavaScript package:
- @ffmpeg/ffmpeg 0.12.10, MIT License
- The ESM files in vendor/ffmpeg/esm are kept locally so the browser can load the module Worker from the same origin.
- License: vendor/ffmpeg/LICENSE
