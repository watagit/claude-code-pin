[![reach](https://raw.githubusercontent.com/karanb192/awesome-claude-code-mods/main/badges/watagit--claude-code-pin--pin-reach.svg)](https://mods.aidojo.si/mods/watagit--claude-code-pin--pin/)
[![validates](https://raw.githubusercontent.com/karanb192/awesome-claude-code-mods/main/badges/watagit--claude-code-pin--pin-validates.svg)](https://mods.aidojo.si/mods/watagit--claude-code-pin--pin/)

# pin

A Claude Code mod that pins any of Claude's recent messages to a pane beside the chat.

When Claude replies with a numbered list (review findings, options) and you dig into each item one by one, the original list scrolls away. `pin` lets you go back, pick that message, and keep it in view while you work through it.

- **Pick any recent message**, not just the latest: from a list, by position, or by keyword.
- **Keep several pins** in one pane and remove them one at a time.
- **Pins come back with `--resume`**, because they are kept with the conversation.
- **English and Japanese** messages, following the language you type in.
- **Nothing leaves your machine**: no network requests and no telemetry.

![pin demo](docs/demo/pin-demo.gif)

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install pin --marketplace watagit/claude-code-pin
```

Answer `y` to add the marketplace, then choose a scope.

From a shell:

```
claude plugin install pin --marketplace watagit/claude-code-pin
```

## Examples

**Work through review findings one by one.** Ask Claude to review your changes, then pin the list before you dig into the first finding:

```
Review my changes and list the problems as a numbered list
/pin 1
Let's fix finding 1
```

**Bring back a plan that has scrolled away.** Pin the most recent message that mentions a word you remember:

```
/pin migration
```

**Compare two proposals.** Pin both, then remove the one you rejected:

```
/pin 1
/pin 3
/unpin
```

## Usage

| Command | What it does |
| --- | --- |
| `/pin` | Shows Claude's 4 most recent messages with a preview; the one you pick is pinned. Moving through the list with ↑↓ highlights that message in the conversation and scrolls to it. Type a number (newest = 1) or a keyword in the field below the list to reach older ones. |
| `/pin 3` | Pins the 3rd most recent message of Claude's. |
| `/pin <keyword>` | Pins the most recent message of Claude's that contains the keyword. |
| `/unpin` | Pick a pin to remove. |
| `/unpin all` | Removes every pin. |
| `/pins` | Reopens the pane. |

The pane closes when the last pin is removed or the session is cleared with `/clear`. Pins are kept with the conversation, so they come back with `--resume`.

The pane docks beside the chat when the terminal is wide enough (about 110–144 columns).

## Language

Messages are in English or Japanese. By default (`auto`), `pin` follows the language of your recent prompts: Japanese if your last prompt has kana, English otherwise.

To fix the language, open `/config` and set pin's `language` option to `en` or `ja`.

## Privacy

`pin` reads the recent messages of the current conversation to list the ones you can pin, to search them by keyword, and to detect your language. The text of a pinned message is stored on your machine with that conversation's transcript. `pin` makes no network requests, collects no data, and runs no shell commands.

## Troubleshooting

- **`/pin` is not recognized.** Check in `/plugin` that `pin` is installed and enabled, then start a new session. `pin` is a mod, so it needs a version of Claude Code that supports mods; run `claude update` if yours is old.
- **The pane is not beside the chat.** Widen the terminal, then run `/pins`.
- **A message can't be found.** `/pin` searches the 60 most recent messages of the conversation, yours included. Older ones can't be pinned.

## Support

Report bugs and request features in [GitHub Issues](https://github.com/watagit/claude-code-pin/issues).

## License

MIT
