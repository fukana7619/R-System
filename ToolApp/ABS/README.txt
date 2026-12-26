Audio Batch Studio — GitHub Pages版

ファイル:
- index.html : アプリ本体（ES modulesでFFmpeg.wasmをCDNからロード）

公開:
1. GitHubリポジトリのルートに index.html を置く
2. Settings > Pages で公開元を設定
3. 公開URLを開く（HTTPS必須）

主な機能:
- IndexedDBに入力ファイルを保存
- FFmpeg.wasmで幅広いコンテナ/音声コーデックをデコード
- 1曲ずつ処理
- 全体音量: FFmpeg loudnormによるIntegrated LUFS/True Peakターゲット調整
- 曲中補正: gentle compressorを先段に適用
- 2パス解析・補正、処理後LUFS/True Peak再測定
- MP3 (libmp3lame) / WAV PCM 24-bit出力
- 出力ファイル名は元のベース名を維持（_processed等の接尾辞なし）
- 進捗フロー、出力先フォルダ選択（対応ブラウザのみ）

重要な制約と注意:
- FFmpeg.wasmのコアをCDNから初回ロードします。初回は数十MB程度の通信が発生することがあります。ネット接続が必要です。
- GitHub PagesのHTTPSで動作する想定です。出力先フォルダAPIはChrome/Edge等の対応ブラウザが必要です。非対応時は通常ダウンロードになります。
- ブラウザのFFmpegビルドに含まれるデコーダ/エンコーダに依存します。DRM保護、破損ファイル、一部特殊コーデックは対象外です。
- MP3出力はlibmp3lameがFFmpegコアに含まれている必要があります。コアで利用できない場合はMP3エンコードに失敗します。
- FFmpeg.wasmはファイル全体を仮想FS/メモリ上に展開するため、1曲ずつでも長時間・高解像度音源は大きなメモリを使います。100曲を同時展開はしませんが、低メモリ端末では短い曲から検証してください。
- 2パス loudnorm はFFmpegの測定値を使います。曲中補正はacompressorによる汎用ダイナミクス処理であり、音楽的意図（クレッシェンド/ディミヌエンド）を完全に理解するものではありません。強さを控えめにし、重要な音源は必ず試聴してください。
- 入力はIndexedDBに保存されます。ブラウザのサイトデータを消去すると削除される可能性があります。原本は別途バックアップしてください。
- 本番の大量運用前に、使用するブラウザ/端末でMP3/WAVの短いテスト音源を試してください。
