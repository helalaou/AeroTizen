"""Regenerate the maintainer and contributor avatars in README.md.

  python3 tools/update_contributors.py [OWNER/REPO]

Maintainers come from MAINTAINERS below, in that order. Contributors are everyone else who has
had a pull request merged (bots excluded), in order of their first merged PR. People whose work
was merged through someone else's pull request are listed in CREDITED.
Set GITHUB_TOKEN to avoid API rate limits.
CI runs this after each merge and opens a pull request when someone new appears.
"""

import json
import os
import re
import sys
import urllib.request
from pathlib import Path

README = Path(__file__).resolve().parent.parent / "README.md"
START, END = "<!-- contributors:start -->", "<!-- contributors:end -->"
MAINTAINERS = ("helalaou", "metacurb", "motorgrid-ita", "DmzTheo")
# (login, merged_at) for work merged through a pull request someone else opened.
CREDITED = (("saelyne", "2026-12-24T20:46:29Z"),)  # Korean translation, #542
MAINTAINERS_TEXT = "They manage issues, work on branches in this repo, and review and merge pull requests."
CONTRIBUTORS_TEXT = "They've had at least one pull request merged. Anyone can become one."


def merged_pull_authors(repo):
    """Return [(login, merged_at)] for every merged, non-bot pull request."""
    token = os.environ.get("GITHUB_TOKEN")
    found, page = [], 1
    while True:
        url = f"https://api.github.com/repos/{repo}/pulls?state=closed&per_page=100&page={page}"
        req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json"})
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        with urllib.request.urlopen(req, timeout=30) as r:
            pulls = json.load(r)
        if not pulls:
            return found
        for pr in pulls:
            user = pr.get("user") or {}
            if pr.get("merged_at") and user.get("type") == "User":
                found.append((user["login"], pr["merged_at"]))
        page += 1


def contributors(repo):
    first = {}
    for login, merged_at in [*merged_pull_authors(repo), *CREDITED]:
        if login in MAINTAINERS:
            continue
        if login not in first or merged_at < first[login]:
            first[login] = merged_at
    return sorted(first, key=lambda login: (first[login], login.lower()))


PER_ROW = 7


def table(logins, size):
    rows = []
    for i in range(0, len(logins), PER_ROW):
        cells = "\n".join(
            f'    <td align="center"><a href="https://github.com/{login}">'
            f'<img src="https://github.com/{login}.png?size=100" '
            f'width="{size}" height="{size}" alt="{login}">'
            f"<br><sub>{login}</sub></a></td>"
            for login in logins[i : i + PER_ROW]
        )
        rows.append(f"  <tr>\n{cells}\n  </tr>")
    return "<table>\n" + "\n".join(rows) + "\n</table>"


def render(logins):
    return "\n\n".join(
        [
            START,
            "### Maintainers",
            MAINTAINERS_TEXT,
            table(MAINTAINERS, 80),
            "### Contributors",
            CONTRIBUTORS_TEXT,
            table(logins, 64),
            END,
        ]
    )


def update(text, logins):
    pattern = re.compile(re.escape(START) + ".*?" + re.escape(END), re.S)
    if not pattern.search(text):
        raise SystemExit(f"README.md has no {START} … {END} block")
    return pattern.sub(lambda _: render(logins), text)


def main():
    repo = sys.argv[1] if len(sys.argv) > 1 else "helalaou/aerotizen"
    text = README.read_text()
    new = update(text, contributors(repo))
    if new != text:
        README.write_text(new)
        print("README.md updated")
    else:
        print("README.md already up to date")


if __name__ == "__main__":
    main()
