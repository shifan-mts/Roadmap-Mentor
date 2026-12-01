# Shift Schedule (missed days / move plan forward)

Use this when you miss one or more days and want to push the remaining roadmap dates forward.

## Where
- Make sure the roadmap you want to see on the **Today** page is set as active in Roadmaps/Settings.
- Open **Roadmaps**.
- Open that roadmap (click its row/title to open detail).
- Click **Shift schedule**.

## How it works
- **From day**: the roadmap day number where shifting starts. Default is your current day. This is the first field.
- **Days to shift**: whole number of days to move. This is the second field; entering `18` here moves days by 18 days, it does not mean "from day 18".
  - Positive (e.g. `2`): pushes that day and all later days forward by 2 days. Use when you missed time.
  - Negative (e.g. `-1`): pulls dates earlier. Use only if you shifted too far.

## Example: missed 2 days
If you were on Day 5 and missed 2 days:
1. Roadmaps -> open roadmap -> **Shift schedule**
2. From day: `5`
3. Days to shift: `2`
4. Confirm **Shift schedule**

Day 5 and later scheduled dates move forward by 2 days. Completion/progress history stays intact; schedule shifts are stored cumulatively in `schedule_shifts`.

## Where to see how much you shifted
- Immediately after shifting, a confirmation toast shows the exact amount (for example `+2 days`).
- Open the roadmap detail again: the **Schedule changes** card lists every shift (`Day 10 onward · +2 days`) and the net total.
- The **Today** page shows a banner with the total shift applied to the roadmap, if any.
- The roadmap detail list marks the shifted day with **Today**; if no day lands on today, no badge is shown and the card names the next scheduled day.
- These records are stored in SQLite and survive restarts.

## Remove all shifts
- Open the roadmap detail. The **Schedule changes** card has a **Remove all shifts** button.
- Confirm the prompt. Every saved shift is deleted and affected days return to their original dates.
- The Today banner and the roadmap history disappear after removal.

## If Today becomes empty
- Shifting **from the current day** leaves the current date unscheduled on purpose: Day N moves to today + N. Today then says "No roadmap day is scheduled for today." but still shows the total-shift banner.
- To pull a missed day into today, shift **from the missed day** by the number of days missed. Example for `fixtures/roadmaps/ai-roadmap.md` on 2026-11-30 (`start_date: 2026-11-11`): if you missed Day 19 (2026-11-29), use **From day `19`**, **Days to shift `1`**. Day 19 then lands on 2026-11-30.
- Shifting **From day `20`** by `+2` moves Day 20 to 2026-12-01, so 2026-11-30 has no scheduled roadmap day. This is expected; use **Remove all shifts** to undo it.

## Frontmatter standards
- Required: `id` (lowercase slug), `title`, `start_date` (`YYYY-MM-DD`).
- Optional: `description`, `duration`, `version`, `milestones`.
- Extra keys such as `budget` and `daily_time` are ignored, not errors.
- `fixtures/roadmaps/ai-roadmap.md` parses with zero issues: 30 days, 121 tasks, valid `start_date` and milestone list.

## Notes
- You can shift again later; shifts accumulate for affected days.
- Custom tasks keep their own dates; shift schedule affects roadmap-day scheduling.
- If Today looks wrong, confirm the active roadmap in Settings/Roadmaps and the roadmap start date.
