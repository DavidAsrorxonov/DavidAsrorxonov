# Install the profile dashboard

1. Use the public profile repository `DavidAsrorxonov/DavidAsrorxonov` (the repository name must match the username).
2. Copy `README.md`, `assets/`, `scripts/`, and `.github/workflows/update-dashboard.yml` into its root. Preserve the hidden `.github` directory. If you already have a profile README or workflow, back it up and merge rather than overwriting unrelated files.
3. Commit and push. The supplied SVG assets render immediately without any external services or tokens.
4. Enable GitHub Actions if required and allow the workflow to write repository contents. In Actions, choose **Refresh profile dashboard** and **Run workflow**. It is scheduled daily at 20:17 UTC (05:17 JST the following day), subject to GitHub scheduling and inactivity policies.
5. Check the resulting commit and the rendered profile in both GitHub themes.

The workflow paginates the public repositories API, checks that the unique public repository count matches the profile response, and writes only SVG assets. It uses the built-in `GITHUB_TOKEN` for REST and GraphQL. If the contribution GraphQL query is unavailable to that token, the existing contribution graphic is preserved. The starter graphic explicitly says the calendar is unavailable; there are no fabricated contribution counts. If necessary, create a dedicated minimally scoped GitHub token that can read the intended public contribution calendar, store it as an Actions secret named `PROFILE_READ_TOKEN`, and change the workflow's `GITHUB_TOKEN` environment expression to `${{ secrets.PROFILE_READ_TOKEN || github.token }}`. Do not commit credentials. Avoid granting private repository access if the intent is a public-only dashboard. Verify the returned calendar's visibility before publishing.

Local usage (Node.js 22 or later):

```sh
node --experimental-strip-types scripts/update.mts
```

Or regenerate from the supplied original exports (not included in this package):

```sh
node --experimental-strip-types scripts/update.mts /path/to/user.json /path/to/repos.json
```

Initial assets were generated from the uploaded 103-repository snapshot; these include 5 forks, 33 total stars (31 on non-forks), and 9 repositories with no specified primary language. The repository activity chart uses actual creation dates, not commits. Project descriptions are curated from the metadata and previously discussed project details; verify links and wording before publishing. No LinkedIn or email address was invented. No remote files have been changed.

The local snapshot generation was executed and SVG XML checked. Live API requests, GitHub Actions permissions, and GitHub's actual rendering have not been tested in the target repository. The contribution calendar requires a successful authorized GraphQL request. A failed calendar refresh intentionally retains the last available graphic, which includes its date range.
