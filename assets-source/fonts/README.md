# Bundled UI fonts

The runtime files in `src/assets/fonts` are glyph-subset WOFF2 derivatives made for this level:

- `mistpine-ui.woff2`: Noto Sans SC, Copyright Google Inc.
- `mistpine-display.woff2`: ZCOOL XiaoWei, Copyright 2018 The ZCOOL XiaoWei Project Authors.

Both fonts are distributed under the SIL Open Font License 1.1. The subset contains only characters used by the current game UI, keeping the two-font transfer size near 200 KB. Regenerate the subsets whenever player-facing text gains new characters.

Upstream sources:

- https://github.com/notofonts/noto-cjk
- https://github.com/googlefonts/xiaowei

