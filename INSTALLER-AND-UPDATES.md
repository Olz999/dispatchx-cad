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
