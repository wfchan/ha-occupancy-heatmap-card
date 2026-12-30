# Changelog

## 0.3.1 - 2026-12-30

- Use Home Assistant's live history stream so delayed Recorder writes no longer cause the card to keep counting an old state.
- Update selected hour details with incoming data and reload the history window after a reconnect or local midnight.
- Show disabled cells before today's selected time range and start loading automatically when it begins.
- Size the card automatically in Sections dashboards to prevent overlaps and unnecessary gaps.
- Verify compatibility with Home Assistant Core 2026.12.4 and Frontend 20261125.7.

## 0.3.0 - 2026-07-28

- Add inclusive same-day display hour ranges from `0` through `23`.
- Scope summaries, categorical winners, and numeric value normalization to displayed hours.
- Render dynamic heatmap columns and add constrained start/end hour editor controls.
- Add the Telegram community group to the project documentation.

## 0.2.0 - 2026-07-28

- Add selectable occupied-duration or sensor-value color intensity for numeric heatmaps.
- Normalize time-weighted hourly values across the selected date range.
- Show weighted values and Home Assistant units in hourly details.
- Document the complete numeric intensity calculations and edge-case rules.

## 0.1.1 - 2026-07-28

- Replace the entity dropdown with Home Assistant's searchable entity picker.

## 0.1.0 - 2026-07-28

- Add numeric threshold occupancy with duration-based intensity.
- Add categorical dominant-state colors, stable automatic palette, and overrides.
- Add 1-31 day local-time heatmaps, DST-aware hourly slots, summaries, and details.
- Add the Home Assistant visual editor, responsive layout, and light/dark theme support.
- Add HACS metadata, CI, release automation, unit tests, and browser verification.
