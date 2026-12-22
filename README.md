# Tide

Static front end for Tide. Upload these files to a web host:

- `index.html` — landing page. Opens `app.html`.
- `app.html` — the app (Tide Games, GN-math Games, Minecraft Launcher, Leaderboard, Movies, Friends, Community, Settings).
- `launcher/` — the Minecraft Launcher page, scripts, styles, fonts and client builds.

Put `index.html`, `app.html` and the `launcher/` folder side by side in the same folder on the host.

## Minecraft Launcher

The **Minecraft Launcher** tab loads `launcher/` from the same site. Every client file is inside `launcher/play/clients/`, and `launcher/play/clients/clients.json` lists the clients. All paths are relative, so the launcher works on any host and in any subfolder. The launcher does not call the home server.

Some hosts limit the size of one file. The biggest client pages are 54–82 MB (`launcher/play/clients/.../index.html`), so the host must allow files that size.
