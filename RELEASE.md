# Typing Cat Studio: how updates work

Installed apps check your GitHub Releases page for a newer version, download it in the background and install it on the next restart
(or when the user presses "Restart & update" in Studio > Advanced > Updates). Nobody has to download the app again.

## One-time setup (about 5 minutes)
1. Create a free GitHub account, then a new PUBLIC repository, for example `typing-cat-studio`.
2. Upload everything in this folder to it (including the hidden `.github` folder).
   Easiest: install GitHub Desktop, "Add local repository", then Publish.
3. That is all. The workflow writes your repository name into the app by itself.

## Every time you want to ship a new version
1. Change `"version"` in `package.json` (for example 2.2.0 to 2.3.0). It must be higher than the last one.
2. Commit and push, then create a tag with the same number: `git tag v2.3.0` and `git push --tags`
   (GitHub Desktop: Repository > Create tag).
3. GitHub builds the Windows installer (about 5 minutes) and publishes it under Releases.
4. Every installed app picks it up within hours (or immediately via "Check for updates").

## What buyers download
The first time: `Typing-Cat-Studio-Setup-<version>.exe` from your Releases page
(link: https://github.com/<you>/<repo>/releases/latest). It is far larger than Etsy's 20 MB limit, so put this link in the PDF you deliver on Etsy.
After that they never download it again.

## Notes
- The repository must be public, otherwise installed apps cannot read the releases.
- The installer is not code-signed, so Windows SmartScreen shows "More info > Run anyway" on first install. A code-signing certificate removes this.
- Updates only run in the installed app, not when running with `npm start`.
- The app contacts GitHub only to read the latest version and download the update. It sends nothing you type.
