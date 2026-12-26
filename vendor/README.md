Сторонние файлы, положены рядом, чтобы приложение работало без интернета:

- `ort*.mjs`, `ort*.wasm` — ONNX Runtime Web 1.31.1, Microsoft, лицензия MIT
- `u2netp.onnx` — U²-Net (small), github.com/xuebinqin/U-2-Net, лицензия Apache 2.0
- `mobilesam-encoder.onnx`, `mobilesam-decoder.onnx` — MobileSAM, github.com/ChaoningZhang/MobileSAM, лицензия Apache 2.0; ONNX-версия huggingface.co/Acly/MobileSAM (MIT). Изменено: веса сжаты до int8 скриптом `tools/shrink-model.py`, 45 МБ → 13 МБ

Тексты лицензий лежат рядом: `LICENSE-onnxruntime.txt`, `LICENSE-u2net.txt`, `LICENSE-mobilesam.txt`. Шрифты Golos Text и Tenor Sans — SIL OFL 1.1, тексты в `fonts/`.
