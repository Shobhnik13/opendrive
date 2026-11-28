# open-drive-mcp

MCP server for [Open Drive](https://github.com/Shobhnik13/open-drive), a self-hosted file drive. It lets Claude Code, Codex, Cursor, OpenCode and other MCP clients list, upload, share, rename and delete files, and read per-file analytics and storage usage.

## Setup

Create an agent key in your drive under **Agents**, then:

```sh
claude mcp add open-drive --scope user \
  -e OPEN_DRIVE_URL=https://files.example.com \
  -e OPEN_DRIVE_KEY=od_live_... \
  -- npx -y open-drive-mcp
```

| Variable         | What it is                                   |
| ---------------- | -------------------------------------------- |
| `OPEN_DRIVE_URL` | Your drive, e.g. `https://files.example.com` |
| `OPEN_DRIVE_KEY` | An agent key from the Agents page            |

## Tools

`list_files`, `get_file`, `upload_file`, `rename_file`, `share_file`, `unshare_file`, `new_share_link`, `delete_file`, `get_file_analytics`, `get_usage`.

Delete, rename, new link and making a file private ask the user first, through MCP elicitation when the client supports it, or a one-time confirmation token otherwise.

## License

MIT
