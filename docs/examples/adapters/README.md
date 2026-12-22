# Adapter examples

This profile customizes how Inspire shows activity from Pi extensions.

From the repository root, launch Inspire with the example profile:

```sh
INSPIRE_TOOL_PRESENTATIONS_PATH="$PWD/docs/examples/adapters/profiles/personal.json" inspire
```

For an npm install, use the same path inside the installed `pi-inspire` package. To copy the examples, keep `profiles/` and `modules/` together: the profile uses relative paths.

| Adapter | What it shows |
| --- | --- |
| FFF | File and content searches |
| Intercom | Local messages labeled by sender |
| Web tools | Web searches, source checks, and retrieved content |
| Magic Context | Context tools and compaction checkpoints |
| Better OpenAI (optional) | Service-tier choices in Thinking; requires the extension's `/openai-tier` command and status |

Toggle individual modules under **Settings → Adapters**. See the [tool presentations guide](../../tool-presentations.md) for the file format.
