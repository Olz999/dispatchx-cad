# Building the installer and publishing updates

You only do this on your Windows PC, when you want to give the game to other people.
Playing from your desktop shortcut (`npm start`) is not affected.

## Where to type the commands
Open your DispatchX CAD folder in File Explorer (the one that contains `package.json`). Click the address bar at the top,
type `cmd` and press Enter. A black command window opens already in the right folder. Type the commands there.

## One-time set-up
1. Open your DispatchX CAD folder in the command window and run `npm install` (this adds the new update component).
2. Create a free GitHub account and a **public** repository called `dispatchx-cad`. Updates are stored there as "Releases".
3. Your GitHub user name (Olz999) is already set in `package.json`. The repository must be at github.com/Olz999/dispatchx-cad.
4. Create a GitHub access token (GitHub > Settings > Developer settings > Personal access tokens, "repo" permission).
   In the command window, before publishing, run: `set GH_TOKEN=your-token-here`

## Make an installer (to test or hand out)
`npm run dist:win`
The installer appears in the `release` folder as `DispatchX-CAD-Setup-<version>.exe`.
It installs for the current Windows user, with the DispatchX CAD icon, a desktop shortcut and a Start menu entry.
Uninstalling keeps your saves.

## Publish an update
1. Raise the version number in `package.json` (for example 0.7.2 to 0.7.3). It must go up every time.
2. Run `npm run release:win`. This builds the installer and uploads it to your GitHub Releases page.
3. Everyone who has the installed game gets the new version automatically: it is checked at start-up and every
   4 hours, downloaded quietly, and installed when they close the game (or at once with "Install and restart"
   in Settings > About & Updates > Updates).

## Windows Smart App Control
An installer that is not digitally signed can be blocked by Smart App Control. For testing with friends they can
choose "More info > Run anyway" if Windows SmartScreen shows, but Smart App Control (if switched on) gives no such
choice. For a real public release you need a code-signing certificate. This is a cost and a separate step, which we
should plan before release.


## Building releases on GitHub (recommended)

Windows Smart App Control can stop an unsigned installer from being built or run on your own PC. The release workflow
(`.github/workflows/release-windows.yml`) builds the installer on a GitHub Windows machine instead, so nothing unsigned runs on yours.

To release:
1. Raise `version` in `package.json` and push it to GitHub.
2. Push a tag that matches it, for example `v0.9.1`, or press **Run workflow** on the repository's **Actions** page.
3. After about ten minutes the installer and the auto-update files appear under **Releases**. The game's updater picks them up as before.

The workflow uses GitHub's own built-in token, so no personal access token is needed, and none is ever stored.

### Turning on code signing
An installer built this way is still **unsigned**, so Smart App Control will still block it when you run it. Signing fixes that.
Once you have a Microsoft Artifact Signing (Trusted Signing) account, add these in the repository's **Settings, Secrets and variables, Actions**:

| Kind | Name | What it is |
|---|---|---|
| Variable | `SIGN_ENDPOINT` | The signing endpoint for your region |
| Variable | `SIGN_ACCOUNT` | Your code signing account name |
| Variable | `SIGN_PROFILE` | Your certificate profile name |
| Variable | `SIGN_PUBLISHER` | The publisher name on the certificate |
| Secret | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` | The app registration that is allowed to sign |

With `SIGN_ENDPOINT` set, the next release is signed automatically. This path is prepared but has not been run against a real signing account yet.
