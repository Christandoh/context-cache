# Context-cache

[![version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FChristandoh%2Fcontext-cache%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=555)](.claude-plugin/plugin.json)
[![installs](https://raw.githubusercontent.com/Christandoh/context-cache/traffic/badge.svg)](#installs)
[![stars](https://img.shields.io/github/stars/Christandoh/context-cache?style=flat)](https://github.com/Christandoh/context-cache/stargazers)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757)](#install)

A Claude Code mod that puts your context window, your usage limits and your prompt cache on one card above the prompt. It shows in the terminal, in the desktop app's Code tab and, as a pane, on the phone.

![The panel in the desktop app, live data](docs/wide-real.png)

That's a real session. 315k of a 1M context window, the session limit at 10% with 39% of its five hours gone, the weekly limit at 75% with 71% of its week gone, Fable at 22%, and a prompt cache that is fully warm with 60 minutes left and every token of the last reply read from it. The notice at the bottom says what the next message will cost you, with Clear, Compact and Warm beside it.

## Why

Claude Code already tells you all of this, in three places. `/context` has the window, `/usage` has the limits, and the cache is in the usage figures if you know where to look. None of it is on screen while you work, and the one number that changes what you do next, whether your cache is about to expire, isn't anywhere.

The cache matters more than it looks. Every reply re-sends the whole conversation. With the cache warm, 98% of that is served from memory at a tenth of the input price on most models, and a twentieth on Opus 5.5. Let it go cold, by walking away for an hour, and the next message pays full price to re-read everything. The panel counts that down and tells you before it happens.

A limit's percentage alone can mislead. Being at 60% of your weekly allowance is fine on Saturday and a problem on Tuesday. So each limit bar carries two layers. The dark one is how much of the window's time has passed, the bright one is how much you've used, and a white tick marks where time is. If the bright bar is past the tick you're ahead of pace, and the bar turns amber. At 90% it turns red.

## What's on the card

The top row is the context window. Tokens used out of the window, split into System, Tools, Files and Messages, with a legend under the bar and a tick where auto-compact will fire. The share of the window used is in bold.

The middle row is three limits and the cache. Current session is the 5-hour window, Weekly the 7-day one, and Fable the model-specific weekly window. Each has the double bar described above, the two percentages and the reset time. Then the cache. Warm, Cooling or Cold, a temperature bar, how warm it is as a percentage of its time-to-live, the last reply's cache hit rate, and minutes left.

The bottom row is a one-line notice about the cache with three buttons. Clear runs `/clear`. Compact compacts the conversation. The notice puts a price on the next message, for example "Cache cold: next message re-reads 452k for ≈$3.62". After a Clear or Compact it turns green and says what was taken out and what that saves, for example "Cleared 452k. Next message costs ≈$3.57 less, or ≈$0.09 less while the cache is warm." That message stays until the next reply lands. In a narrow terminal the notice takes the longest wording that fits its line, so it never cuts off.

Warm keeps the cache from going cold while you're away. 55 minutes after the last reply it sends a hidden one-line ping over the conversation. The ping pays the cache-read price and resets the cache's hour. Going cold would instead pay twice the input price to write the 1-hour cache again, so a ping costs a twentieth of that on Sonnet 5, a fortieth on Opus 5.5 and an eightieth on Fable 5.1. Pressing Warm says the figure for your session's model. Nothing is added to the chat. While it runs, the notice line says when the next ping is due and what the last one read. The button becomes Stop while it runs, and warming stops on its own when you send a message, after 8 hours, after `/clear`, a compaction or a model switch, or if a ping misses the cache. It only works with the 1-hour cache. With the 5-minute cache, pinging that often would cost more than letting it go cold.

Warm can also switch itself on. `/cache-autowarm 300` turns it on by itself once you've been quiet for 55 minutes with more than 300k in the context, the size where going cold starts to hurt. It's off until you set it. Pressing Stop holds it off until the next reply.

If nothing will keep the 1-hour cache, you hear about it with 5 minutes left, as a notification through your terminal ("Cache cold in 5m, ≈$3.62 to rebuild"), once per reply. The desktop app has no notification channel for mods, so there it's a toast.

As a limit reaches 90%, a toast says so once per window, for example "Weekly at 90%, resets Sat 11:00 pm". When a bar turns amber or red it flashes lighter twice, so the change catches your eye.

Switching model throws the cache away, because each model keeps its own. When the cache is still warm, `/model` or the model picker asks first: "Switching model throws away the warm cache: the next message re-writes 452k for ≈$9.04. Switch anyway?" A switch Claude Code makes on its own, such as a fallback, gets a toast with the same figures afterwards. Claude Code itself supplies the price.

The row never hides, whatever the cache holds, so the buttons are always there. With nothing cached yet, in a fresh session or after `/clear` or a compaction, it says how much the next message will write to the cache.

![900 px, nothing cached yet, drawn from the mod's layout code](docs/empty-900.png)

## Four widths

The card re-lays itself as the window changes. Columns down to about 500 px, rings below that, and the legend drops at about 360 px. Below the widest layout the notice switches to a shorter wording, so it stays on one line. The widest layout is the screenshot at the top. These are the other three, from the same live session.

![About 620 px, columns](docs/medium-real.png)

![About 420 px, rings with the legend](docs/narrow-real.png)

![About 320 px, rings without the legend](docs/phone-real.png)

## Install

```
claude plugin marketplace add Christandoh/context-cache
claude plugin install context-cache@chris-mods
```

Inside a session, `/plugin marketplace add Christandoh/context-cache` and then `/plugin install context-cache@chris-mods` do the same. Installed at the user scope, it loads in every Claude Code session, including the desktop app's Code tab. Start a new session and the card is there.

Installing puts a copy in your plugin cache. `claude plugin update context-cache@chris-mods` fetches a new release whenever `version` in `plugin.json` has changed.

Two limits of the platform worth knowing. The desktop app's ordinary chat has no plugin surface, so the card can't appear there. And the panel's figures for the weekly and Fable limits come from an endpoint Anthropic hasn't documented (`/usage` reads the same one). If that endpoint changes, the Fable column shows "No data" and everything else keeps working.

## Commands

`/cache` hides or shows the card.

`/cache-status` prints a diagnostics report. It lists which apps are attached, what the mod has drawn, where each figure came from, whether warming is on, and how the last account usage request went, down to the HTTP status and which window matched Fable. It also totals what was saved, today and over the last 7 days: the tokens Clear and Compact took out, and the Warm pings that kept the cache, with what they saved at list price: one cache re-write for each stretch of warming, less the cost of its pings. While Warm is on it adds the run itself: when it started, when it ends, the time of each ping, what one ping costs, and what the run has saved. A Prices line names the list prices the money comes from, or says your model is missing from the list in `hooks/model.ts`, which is why the panel would then show tokens without money. The full report also lands in `context-cache-status.json` in the session's working directory.

`/cache-pane` opens the card as a pane, on any device.

`/cache-refresh` re-reads usage now instead of waiting for the next poll.

`/cache-scale` sets how many CSS pixels the desktop draws per band cell. The default is 8. `/cache-scale 8.5` sets a value; a bare `/cache-scale` steps it up by a half, from 7 round to 9.5. You only need it if the card comes out narrower or wider than the composer.

`/cache-mini` draws the card as one line, "Context 45% · Cache warm, 59m left · Next message ≈$0.09", shortened to fit the band. Run it again for the whole card. The choice carries over to new sessions.

`/cache-autowarm` sets the context size above which Warm switches itself on, in thousands of tokens. `/cache-autowarm 300` sets 300k, `/cache-autowarm 0` turns it off, and a bare `/cache-autowarm` steps through off, 200k, 300k and 500k.

These are seven separate commands rather than one with arguments because the desktop composer drops anything typed after a slash command's name. That's also why the two that take a number step through values when given none.

## Where the numbers come from

Every figure has a named source. One is worked out rather than reported. Files is the share of the conversation that is `Read` output, by character count, because Claude Code folds file reads into Messages.

| Figure | Source |
|---|---|
| Context used, window, auto-compact point | `$.session.usage()`, the same figures as the status line and `/context` |
| System / Tools / Messages split | the `/context` breakdown, scaled to the real token count |
| Files | the share of Messages that is `Read` output, by character count |
| Session and weekly limits | the rate-limit headers of every reply, so they move with each message. The headers can trail the account endpoint by a point, so when both describe the same window the panel shows the higher of the two, which matches `/usage` |
| Fable, and any reset time a header lacks | Anthropic's account usage endpoint (`api.anthropic.com/api/oauth/usage`), called through Claude Code with your session's own login, so the mod never sees the token. Asked at most once every 5 minutes across all your open sessions, and on `/cache-refresh`. The first session to ask leaves a note in the mod's store, and the others use the reading it saves rather than asking too. A 429 holds them all back for as long as the endpoint says. Each good reading is saved, so a reopened chat that has not had a reply yet, and whose request is turned away (the endpoint answers 429 when many sessions ask), shows the last saved figures instead of nothing; windows that have reset since are left out. Fable is the `limits[]` item whose scope names Fable, matched by name so a moved key still works |
| Time % | worked out from each window's reset time and its length (5h or 7d) |
| Cache TTL (5m or 60m) | read from each reply's usage, from the transcript when a session opens, or from Claude Code's own report when you switch model; remembered across sessions |
| Last cache write | each reply in the main conversation as it arrives, mid-turn included (or, on resume, how long ago the last response was) |
| Prices (≈$) | the session's model from Claude Code, priced from a list in `hooks/model.ts`: input and cache-read list prices, with a cache write at 2× input for the 1-hour cache and 1.25× for 5 minutes. Haiku 5.5 costs more above 100k tokens, and the list allows for that. On a subscription you don't pay per token, so read it as how much of your limits the tokens would use. An unknown model shows tokens only |
| What Clear or Compact saved | the context before, and again once Claude Code reports the new size |
| Hit % | cache reads divided by (cache reads + cache writes + uncached input), for the last reply during a turn and for the whole turn once it ends |

Warmth is remaining TTL divided by TTL. Warm above 25%, Cooling between 1 and 25%, Cold at 0%. A `/clear`, a compaction or a model switch empties the cache, and the card shows "Nothing cached yet" until the first reply of the next turn arrives.

## Working on it

```
git clone https://github.com/Christandoh/context-cache
claude plugin marketplace add ./context-cache
claude plugin install context-cache@chris-mods
```

A warning from experience. `claude plugin list` will say the plugin is read from your folder, but the engine runs a copy under `~/.claude/plugins/cache/chris-mods/context-cache/<version>` taken at install time. Edits to the folder never reach the running mod, and `/reload-plugins` only reloads the stale copy. After editing, refresh the copy:

```
claude plugin uninstall context-cache@chris-mods
claude plugin install context-cache@chris-mods
```

then `/reload-plugins` in an open session. Slash commands register when a session starts, so a brand-new command needs a new session. For a single terminal session, `claude --plugin-dir ./context-cache` skips the install.

Check it with:

```
claude plugin validate .
bun scripts/replay.ts
```

The second replays the hooks against a simulated engine, with no network and no paid pings, through situations that once went wrong: prices per model, missed pings, a slow account request, `/resume`, a message sent mid-ping.

`hooks/register.tsx` holds the hooks: data collection, the commands and the band. `hooks/model.ts` is the maths, thresholds and copy, with no drawing in it. `hooks/view.tsx` draws the terminal version in cells and the desktop version as the SVG panel plus the host's buttons. `hooks/panel-svg.ts` lays the design out as SVG at its real pixel sizes, measuring text with the font widths in `hooks/metrics.ts`. `types/index.d.ts` is the mod's `$.state` contract.

## Licence

MIT. See `LICENSE`.

## Installs

The installs badge and the chart below count clones of this repo. Adding the marketplace clones it, so each install shows up as one. Reinstalls and updates clone it too, so the number runs a little high. Nothing is sent from your machine.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Christandoh/context-cache/traffic/line-dark.svg">
  <img alt="Installs over time" src="https://raw.githubusercontent.com/Christandoh/context-cache/traffic/line-light.svg" width="100%">
</picture>
