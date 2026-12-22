# Inspire for Pi Coding Agent

Start a task in your terminal, open the same Pi session in a browser, and review the diff while Pi works.
Inspire uses your [installed Pi](https://pi.dev/), including its models, credentials, extensions and session files.

[Watch the demo](https://github.com/XWIlluDelu/pi-inspire/releases/download/v1.0.0/inspire-1.0.0.mp4) ·
[Install](#run-locally) · [Share a terminal session](#share-a-terminal-session) ·
[Host guide](docs/host.md) · [Feedback](https://github.com/XWIlluDelu/pi-inspire/issues)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/XWIlluDelu/pi-inspire/main/docs/screenshots/conversation-dark.png">
  <img src="https://raw.githubusercontent.com/XWIlluDelu/pi-inspire/main/docs/screenshots/conversation-light.png" alt="A Pi session explaining a failing test beside the Git diff for median.js">
</picture>

## Run locally

Use **Node.js 22.19+** and **Pi** on your `PATH`. If you already use Pi, try Inspire with one command.

```sh
npx pi-inspire
```

For regular use, install the [npm package](https://www.npmjs.com/package/pi-inspire) globally.

```sh
npm install -g pi-inspire
inspire
```

New to Pi? Install it first with `npm install -g --ignore-scripts @earendil-works/pi-coding-agent`.
On Windows, install PowerShell 7 (`pwsh`). If PowerShell blocks scripts, use `npm.cmd`, `npx.cmd`,
`pi.cmd` and `inspire.cmd`.

The launcher starts a local **Host** and opens the browser. Keep that terminal open.
Pi, project files and shells stay on the Host machine. Reopen the browser with the same launcher.
For a persistent Linux installation, see [Linux user services](docs/host.md#linux-user-services).

### Share a terminal session

With Inspire installed globally and the Host running, open a second terminal in your project and run
`inspire pi`. This starts Pi's native terminal UI with session sharing enabled.

1. Give Pi a task. Select that session in the browser.
2. If Pi is busy, choose **Take over**. The terminal process keeps running. Use **Steer** to guide
   the current task or **Queue** to send a follow-up when it finishes.
3. Open **Changes** to inspect the Git diff. Choose **New terminal** to run your own checks.

To share sessions started with plain `pi`, install the optional
[attach-control extension](docs/extensions.md#share-sessions-with-terminal-pi).

### Your first session

You can also start in the browser. On **New session**, choose a project folder on the Host, select
a model, enter a message and choose **Start session**. For a new provider, use
**Settings → Models → Login & API keys → Connect provider**. See [model setup](docs/pi-commands.md#model-settings-and-login).

- **Work across projects.** Search saved conversations, switch sessions while Pi runs, or
  [fork a branch](docs/pi-commands.md) into another folder. Drafts stay with their sessions.
- **Follow the work.** Expand tool output, search the transcript, jump between prompts and read
  code, mathematics, tables and Mermaid diagrams. Attach images or reference project files.
- **Inspect results.** Preview source, notebooks, HTML, Markdown, PDFs and media beside the chat.
  Project terminals survive browser disconnects. [Task notifications](docs/host.md#task-notifications)
  can alert you on a paired browser or phone.

Use `inspire status` to get a fresh [pairing link](docs/host.md#browser-pairing) and
`inspire stop` to stop a global installation. Stopping the Host ends its Pi workers and project
terminals. See [Host lifecycle](docs/host.md#lifecycle) and [updating Inspire](docs/host.md#updating-inspire).

### Platform support

For the full desktop workbench, use a current Chromium-based browser such as Chrome or Edge.
Firefox supports common workflows. Mobile browsers and Safari receive targeted compatibility
fixes, with platform-specific differences in features such as installation and notifications.

| Capability | Linux | macOS | Windows |
| --- | --- | --- | --- |
| Host, Pi sessions, launcher, project terminals | Supported | Supported | Supported |
| Page Restart (launcher-owned or installed service) | Supported | Supported | Supported |
| Native session Trash | Freedesktop Trash | `~/.Trash` | Recycle Bin |
| Persistent systemd services | Yes | — | — |
| Managed reverse SSH | Yes | — | — |

### From source

```sh
git clone https://github.com/XWIlluDelu/pi-inspire.git
cd pi-inspire
npm run inspire
```

The launcher installs dependencies and builds the web client as needed. Use
`npm run inspire -- status` or `npm run inspire -- stop` in the checkout.
[Host operations](docs/host.md#build-and-install-a-package) also covers release tarballs.

## Pi commands and customization

- [Pi commands](docs/pi-commands.md): browser controls, compaction/export/reload, and terminal-only commands.
- [Extension adaptation](docs/extensions.md): supported RPC UI, session lifecycle, text-widget recipes, and source customization.
- [MCP configuration](docs/mcp.md): scoped native server forms, protected values, and explicit Reload.
- [Tool presentations](docs/tool-presentations.md): local JSON rules for custom tools and Thinking cards, including exact tool-name overrides. See the [adapter examples](docs/examples/adapters/).

## Remote access

[Reverse SSH](docs/ssh-reverse.md) connects a Linux Host to a user-controlled HTTPS edge. The browser and terminal use the same tunnel; Pi, session files, and project processes stay on the Host.

### Access and trust

Pairing grants full control of the installation, including a shell with the Host user's permissions. On shared or untrusted devices, uncheck **Remember this browser** on the pairing screen for a one-time session, or use **Sign out** in **Settings → System → Host** (or the command palette) to forget the browser key. Use HTTPS remotely; a remote HTTPS edge can observe application traffic, so it must also be trusted.

Provider credentials stay on the Host. Conversation Markdown is sanitized. HTML previews are static by default; **Enable interaction** runs a trusted file's scripts and loads its resources in an isolated frame, and **Stop interaction** returns to static viewing. Local file previews are authorized against the selected session and workspace.

## Feedback

[Open a GitHub issue](https://github.com/XWIlluDelu/pi-inspire/issues) with what you tried and what
happened. For bugs, include your OS, browser and Pi version. Remove pairing links, tokens and private
session content from screenshots and logs. The [changelog](CHANGELOG.md) lists changes and upgrade notes.

## Development

`auto-dev` records day-to-day changes. On `main`, the net changes since the previous release
are organized into reviewed commits. At each release, a `sync: jump` commit on `auto-dev`
uses the exact file tree from the `main` release. Its only parent is the previous `auto-dev`
commit, so each branch keeps its own history.

```bash
npm run dev            # Host and Vite development servers
npm run check          # Static checks, build and non-browser tests
npm run ci             # Also runs key workflows in Chromium
npm run format:check   # Check formatting on demand
```

Inspire targets the current Pi release. The development dependency in `package.json` pins the
version used by compatibility checks. The Host loads the SDK and RPC worker from your external Pi.
See [development checkout](docs/host.md#development-checkout) for ports and pairing.

The [design overview](https://github.com/XWIlluDelu/pi-inspire/blob/main/docdoki/overview.md) links to the design contracts and open work.

## License

[MIT](LICENSE). Release builds include third-party notices at `dist/THIRD_PARTY_NOTICES.txt`; bundled font licenses are under `src/assets/licenses/`.
