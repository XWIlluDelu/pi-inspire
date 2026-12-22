# Adapter examples

This profile customizes how Inspire shows activity from Pi extensions.

From the repository root, launch Inspire with the example profile:

```sh
INSPIRE_TOOL_PRESENTATIONS_PATH="$PWD/docs/examples/adapters/profiles/personal.json" inspire
```

If your npm installation includes `docs/examples/adapters/`, use the profile from that directory. Otherwise, copy `profiles/` and `modules/` together from this example and set `INSPIRE_TOOL_PRESENTATIONS_PATH` to the absolute path of the copied `profiles/personal.json`. The profile uses relative paths to find its modules.

| Adapter | What it shows |
| --- | --- |
| FFF | File and content searches |
| Intercom | Local messages labeled by sender |
| Web tools | Web searches, source checks, and retrieved content |
| Magic Context | Context tools and compaction checkpoints |
| Better OpenAI (optional) | Service-tier choices in Thinking; requires the extension's `/openai-tier` command and status |

Toggle individual modules under **Settings → Adapters**. See the [tool presentations guide](../../tool-presentations.md) for the file format.
