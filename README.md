# slack-files-mcp

An MCP server with one tool, `upload_files`: it uploads local files to a Slack channel, DM or thread, posted as you.

It is the missing half of [slack-mcp-server](https://github.com/korotovsky/slack-mcp-server), which reads and writes messages but cannot upload. It reads the same token variables, so the two run side by side from one set of secrets.

## Run

```sh
npx -y github:mihaicrisan04/slack-files-mcp#v0.1.1
```

| Variable | Purpose |
|---|---|
| `SLACK_MCP_XOXC_TOKEN` + `SLACK_MCP_XOXD_TOKEN` | Browser session token and `d` cookie |
| `SLACK_MCP_XOXP_TOKEN` | User OAuth token, instead of the pair above (needs `files:write`) |
| `SLACK_FILES_ROOTS` | Folders files may be uploaded from, separated by `:`. Defaults to your home folder |

## Tool

`upload_files`

| Argument | Required | Purpose |
|---|---|---|
| `channel_id` | yes | Conversation ID such as `C0123ABCD` or `D0123ABCD` |
| `paths` | yes | Absolute paths of the files, shared as one message |
| `thread_ts` | no | Timestamp of the thread's parent message |
| `initial_comment` | no | Message text posted with the files |

Symlinks are resolved before the folder check, and `.env` files are never uploaded.

## With plugbay

```toml
[servers.slack-files]
command = "npx"
args = ["-y", "github:mihaicrisan04/slack-files-mcp#v0.1.1"]
env = { SLACK_MCP_XOXP_TOKEN = "xoxp-..." }
```

## Develop

```sh
npm install
npm test
```
