# UI design system

TalentFlow uses three colours only. Every tint, border and shadow is an opacity variation of one of them (checked by a palette audit of `frontend/src`).

| Token | Value | Used for |
|---|---|---|
| Midnight Navy | `#10233F` | Sidebar, headings, text, closed state, denied badges |
| Forest Green | `#164B36` | Primary buttons, active navigation, open state, highlights, passed results |
| Pure White | `#FFFFFF` | Cards, main surfaces, text on dark backgrounds |
| Workspace | Navy at 2.5% over white | Page background behind the white cards |

**Typography:** Plus Jakarta Sans Variable, bundled through `@fontsource-variable` so it works without internet access. Page titles are 26 px extra-bold, card titles 15 px bold, body text 13–14 px, and uppercase eyebrows and table headers 10.5–11 px.

**Status language (used everywhere)**

| State | Pill | Stage tracker |
|---|---|---|
| Pending | White pill with a navy outline | 1 of 3 filled green |
| Open | Green tint | 2 of 3 (current step green) |
| Closed | Navy tint | 3 of 3 navy |

## Shared components (`src/components/ui.tsx`, `shared.tsx`)

`KpiCard`, `Card`, `IconChip`, `StatusBadge`, `StageTrack`, `StatusTrack`, `Donut`, `Legend`, `Tabs`, `Segmented`, `FilterChip`, `Avatar`, `Table`, `Pagination`, `Modal`, `Notice`, `RowActions` (the ⋯ menu), `TransitionDialog`, `TransitionActions`, `NewApplicationButton`.

## Page patterns

| Page | Layout |
|---|---|
| Dashboard | 5 KPI cards → connected 3-stage pipeline → status donut and stacked bar chart by role → recent applications and activity |
| Candidates | Status tabs with counts · search and filter chips · card grid ⇄ table toggle |
| Applications | Status tabs · sortable enterprise table · stage tracker · quick action plus ⋯ row menu |
| Recruitment Workflow | Connected stage map with labelled forward and backward arrows and a withdraw path · permission cards · state mapping · rejection rules · tester · board |
| Validation | Pass-rate donut, passed/failed/total/duration tiles, per-category bars · run history · filterable test table with expandable input and evidence |
| Data Import | 3-step progress indicator · drop zone · metric tiles · row results · batch history |
| Recruiters, Activity, Settings | Same card, tab and table language; outcome tiles on Activity double as filters |

The top bar has a pill search, a notification bell (fed by the activity log; unread = newer than the last one viewed), a New application button (shown only if the role may create) and the role switcher.
