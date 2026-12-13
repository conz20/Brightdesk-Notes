# Formatting colour palette integration

Brightdesk Design System provides an optional local palette in `css/formatting-palette.css`, containing 242 neutral swatches for content formatting. It is separate from Brightdesk's workspace and product accent tokens.

Canonical stylesheet: [Brightdesk Design System formatting palette](https://github.com/conz20/Brightdesk-Design-System/blob/main/css/formatting-palette.css).
Usage guide: [FORMATTING_COLOR_PALETTE.md](https://github.com/conz20/Brightdesk-Design-System/blob/main/docs/FORMATTING_COLOR_PALETTE.md).

## Notes use cases

Notes may use the palette for user-selected note/page colours, highlights, callouts and tag colours where those concepts exist in the product model.

## Product rules

- Keep the palette optional and load it only in note-content or note-appearance surfaces.
- Do not use content colours for application chrome, selection/focus states or system status.
- Keep semantic states, reminders, warning and error indicators on product-owned semantic tokens.
- Provide accessible names and contrast checks for foreground/background pairs.
- Preserve the selected colour in the note model and supported local export/backup formats.
- Do not silently recolour existing notes when the optional palette is made available.

This is integration guidance, not a claim that new colour pickers or note themes have been implemented.