# pin

A Claude Code mod that pins any of Claude's recent messages to a pane beside the chat.

When Claude replies with a numbered list (review findings, options) and you dig into each item one by one, the original list scrolls away. `pin` lets you go back, pick that message, and keep it in view while you work through it.

Unlike pin tools that only pin the latest reply, `pin` lets you choose from recent messages, by position or by keyword.

![pin demo](docs/demo/pin-demo.gif)

Full-resolution video: [docs/demo/pin-demo.mp4](docs/demo/pin-demo.mp4)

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

## License

MIT
