# Planzy fixed server package

This revision removes native compiled dependencies (`better-sqlite3` and `bcrypt`) which were causing the Windows `node-gyp` installation failure. It uses `bcryptjs` and JSON persistence instead.

## Windows startup
1. Stop any currently running server with `Ctrl+C` in its terminal.
2. Extract this ZIP into a NEW folder (do not mix with the old folder).
3. Open the extracted `Planzy-Server` folder in VS Code.
4. Open a CMD terminal in VS Code (not PowerShell).
5. Run `npm install`
6. Once it finishes successfully, run `npm start`
7. Keep terminal open and open `http://localhost:3000` in the browser.

Users and homework are stored separately by user ID in `data/planzy-data.json`. For deployment, use persistent storage and set a long random `SESSION_SECRET`. JSON persistence is intended for a small starter project; a managed database is preferable for production scale.
