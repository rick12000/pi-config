# local-qwen: Qwen4 reasoning

The Qwen4 llama.cpp chat template accepts `reasoning_effort` **`low`**, **`high`**, and **`xhigh`** only. It does **not** accept `medium` or `none`. Use `enable_thinking: false` for no reasoning.

For `trunks-*`, `goten-*`, `gotenks-*`, and `gotenks-vision-*` (Basalt with `--vision dynamic`), default reasoning is **`low`**: Pi `medium` → API `low` in `models.json`; `modelThinkingLevels` pins `low` for those models. In llama-swap, `*-steadfast` aliases use `reasoning_effort: low`. Use Pi `high` / `xhigh` or `*-slow` for higher effort.