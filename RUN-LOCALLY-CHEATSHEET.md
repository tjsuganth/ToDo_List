# Run a Downloaded Project Locally — Cheat Sheet (Windows)

## One-time setup
1. Install Node.js LTS from nodejs.org.
2. Check it works in Command Prompt:
   ```
   node -v
   npm -v
   ```

## Steps to run any project
1. **Extract the zip.** In File Explorer, right-click the zip, then click **Extract All...** (or **Extract to "name\"**).
2. **Find the project folder.** It is the one with `package.json` inside. Zips often have a folder inside a folder.
3. **Open a terminal there.** Click the folder address bar, type `cmd`, press Enter.
   Or open Command Prompt from Start and move to the folder:
   ```
   cd %USERPROFILE%\Downloads\PROJECT-NAME
   ```
   If that folder holds only another folder, go in:
   ```
   cd PROJECT-NAME
   ```
4. **Check you are in the right place.** You must see `package.json`, `app` or `src`, and `lib`:
   ```
   dir
   ```
5. **Install packages** (once per project):
   ```
   npm ci
   ```
   Use `npm install` instead if there is no `package-lock.json`.
6. **Add keys if needed.** If you see `.env.example`, copy it to `.env`, open it in Notepad, and fill in the values. No keys needed? Skip this step.
7. **Start the app:**
   ```
   npm run dev
   ```
   The terminal prints an address, often http://localhost:3000. Open it in your browser.
8. **Stop the app:** click the black window and press `Ctrl+C`.
9. **Check before deploy:**
   ```
   npm run build
   npm start
   ```
   `npm run build` must finish with no errors. Then try the built app at the printed address.

Other commands are listed in `package.json` under `"scripts"`. The README has the project's own steps.

## When a command fails
- **`npm` is not recognized** — Node.js is not installed, or the window was opened before install. Install Node.js LTS, close the terminal, open a new one.
- **`Cannot find module` or `No such file`** — you are in the wrong folder. Run `dir`. Move to the folder with `package.json`.
- **`Missing script: dev`** — that script name does not exist. Check `"scripts"` in `package.json` and use `npm start` or the name shown there.
- **Port already in use** — another app is using that port. Stop the other black window with `Ctrl+C`, or open the address the new terminal prints.
- **`node-gyp rebuild` fails, `Could not find any Python installation`** — `better-sqlite3` ships a ready-made Windows file, so skip the compile step:
  ```
  npm ci --ignore-scripts
  ```
  Close any running app window first. If `node_modules` is locked (`EPERM`), delete it with `rmdir /s /q node_modules`, then run the command again. If you still want the normal install to compile, install Python 3 and Visual Studio Build Tools with the **Desktop development with C++** workload.
- **Page is blank or shows an error** — read the black terminal window. Fix the first error, save, try again.
- **It worked, but a feature does nothing** — it may need keys in `.env`. Check the README.
- **Still stuck** — copy the full error text from the terminal, or take a screenshot, and ask for help.

## Good to know
- `localhost` means your own computer. It works only while the terminal is running.
- `npm ci` / `npm install` is done once. Later you only need `npm run dev` or `npm start`.
- Keys go in your host's settings when you deploy. Never put keys in the code.
