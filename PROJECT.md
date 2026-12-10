# NZ Poll of Polls

- **Board:** https://claude.ai/artifact/Ti3uUQQ3wcEG4wzEZQt9tY, project id `nzpolls` (pick "NZ Polls" at the top of the board).
  Cards for this project carry `project: "nzpolls"`. The board's rules and data model: labo49/MyBoard `CLAUDE.md`.
- **Repo:** https://github.com/labo49/nzpolls

## Links
- Live site: https://nzpolls.vercel.app (Vercel).
- Data source: https://en.wikipedia.org/wiki/Opinion_polling_for_the_2026_New_Zealand_general_election
- Data refresh: `.github/workflows/refresh-polls.yml` (daily, opens a pull request when polls change); social posts:
  `.github/workflows/post-custom-message.yml`, `test-post-social.yml`.

## Notes for managing this project
- How it works and how to run it: `README.md`.
