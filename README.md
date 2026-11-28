# Open Drive

**Your own file drive, on your own domain.** Upload PDFs, videos, photos and anything else. Everything stays private until you flip one switch and send a short link like `files.yourdomain.com/k3x9QaBc`. You can see who opened each file, and your coding agent can run the drive for you.

![Open Drive landing page](.github/assets/landing.png)

## Why

Sharing a file usually means a long Drive or Dropbox link, someone else's logo, and no idea whether anyone opened it. Open Drive is a small drive you host yourself:

- **Private by default.** Nothing is public until you say so. A private file's link shows "not found", so nobody can even tell it exists.
- **One short link.** Your domain, eight characters, a clean viewer for PDFs, video, images and audio.
- **Take it back.** Make a file private again, or create a new link and the old one stops working.
- **See who opened it.** Views, unique visitors, downloads, where people came from and which devices they used, for every file.
- **Free to run.** Files live in your own Cloudflare R2 bucket, and most people never leave its free plan. Downloads cost nothing.
- **Works with your agent.** Claude Code, Codex, Cursor or OpenCode can upload, share, rename and tidy your files. Before anything risky, the agent asks you first.

![Connecting an agent in Open Drive](.github/assets/agents.png)

## Self-host it

You need Node.js 22.9+, a free [Neon](https://neon.tech) Postgres database and a [Cloudflare](https://dash.cloudflare.com) account with R2.

```sh
git clone https://github.com/Shobhnik13/open-drive.git
cd open-drive
npm install
cp .env.example .env   # fill in your database, R2 keys, email and password
npm run db:init        # creates the tables
npm run r2:cors        # lets your browser upload to the bucket
npm run dev            # http://localhost:5173
```

Sign in at http://localhost:5173/login with the email and password from `.env`. Every setting is explained in [`.env.example`](.env.example).

To put it on your own domain, run `npm run build && npm start` on any Node host (Render, Railway, Fly.io or a VPS), add your domain to `CORS_ORIGINS`, and run `npm run r2:cors` again.

**Rather not do it by hand?** Click **Onboard your agent** on the landing page. Your agent clones the repo, asks you for each key, starts the drive and connects itself.

## Use it with your agent

Open **Agents** in the drive, pick your agent, create a key and paste the line it gives you. Then just ask:

> "Upload ~/Downloads/resume.pdf and share it" · "Which file got the most views this week?" · "Delete old-resume.pdf"

The agent connection is an open-source [MCP server](mcp/).

## License

[MIT](LICENSE)
