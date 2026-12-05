# SZ - »SynthelicZ« Desktop Environment

A browser-based desktop operating system built entirely in-browser. Works like Windows, customizable like Linux, re-uses assets from Stardock WindowBlinds/Object Desktop, smooth and fast like macOS.

Originally created 2004-2006, this is a complete ground-up rewrite using modern JavaScript (classes, private fields, pointer events) and CSS (grid, custom properties, GPU-composited transforms). The system loads WindowBlinds `.uis`/`.wba` skins at runtime -- title bars, window frames, title buttons, start button, form controls (checkboxes, radio buttons, push buttons, combo dropdowns) -- all skinned from the same assets that power the native Windows desktop. Applications are self-contained HTML pages or directly-hosted script classes running inside skinned windows.

**No build step, no bundler, no framework.** Works offline from `file://` -- just open `index.html` in a browser.

Live: `https://hawkynt.github.io/sz/`

---

## How It Works

The system renders a full desktop environment inside a single browser tab. A **window manager** handles creation, movement, resizing, z-ordering, and state transitions of windows. Each window's chrome (title bar, borders, buttons) is rendered from a **skin** -- a set of frame images and metadata originally from the WindowBlinds `.wba`/`.uis` format, now parsed on the fly in the browser. Desktop icons launch **applications**, which are self-contained HTML pages loaded into iframes inside windows.

### Boot Sequence

1. `index.html` loads and shows the **boot screen** (an animated overlay)
2. The boot screen displays a CSS animation (pulsing SZ logo + progress bar), or a custom boot logo (animated GIF or frame sequence of BMPs/PNGs at configurable FPS)
3. While the boot animation plays, the system:
   - Loads the default skin (LUNAX) and pre-loads all BMP frame images into the browser cache
   - Initialises the theme engine and generates CSS custom properties
   - Sets up the desktop background
   - Fetches the application manifest and creates desktop icons
   - Initialises the common file dialogs and VFS
   - Wires up the window manager, taskbar (MRU + All Programs), and postMessage bridge
4. The boot screen fades out over 500ms and the desktop becomes interactive

Boot logo configuration:

- **No config** (default): Pure CSS fallback animation with pulsing "SZ" letters, bouncing dots, and progress bar
- **GIF**: `{ type: 'gif', src: 'assets/boot/logo.gif' }` -- single animated GIF
- **Frame sequence**: `{ type: 'frames', folder: 'assets/boot/frames', fps: 24, fileList: ['001.png', '002.png', ...] }` -- folder of BMP/PNG images played at X FPS, ordered alphabetically by filename

### Opening an Application

Applications can be hosted two ways. The choice depends on whether the app needs OS runtime access:

- **Iframe apps** (`index.html`): For apps that can run standalone in a browser tab (calculator, text editor, games, encryptor). Communicate with the OS via `postMessage`.
- **Hosted apps** (`app.js`): For system utilities that require direct access to `SZ.system.*` (explorer, task manager, control panel, about). Run in the same document context.

**Iframe-based** (default, `"type": "iframe"` in manifest):

1. User double-clicks a desktop icon
2. The window manager creates a new window with the current skin applied
3. An `<iframe class="sz-app-frame">` is created inside the window's content area
4. The iframe loads the application's HTML from `Applications/{app}/index.html`
5. The theme engine injects a `<style id="sz-theme">` into the iframe's `<head>` so form controls match the skin
6. The app communicates with the desktop via `postMessage`

**Hosted app.js** (`"type": "hosted"` in manifest):

1. User double-clicks a desktop icon
2. The window manager creates a new window
3. Instead of an iframe, the entry script (`Applications/{app}/app.js`) is injected via `<script>` tag
4. The script must register on the global namespace:

   ```js
   ;(function() {
     const SZ = window.SZ || (window.SZ = {});
     SZ.Apps = SZ.Apps || {};
     SZ.Apps['my-app'] = {
       Application: class {
         constructor(container, params) { /* render into container element */ }
         onAttach(win) { /* called after window is created -- set title, wire close, etc. */ }
         destroy() { /* cleanup when window closes */ }
       }
     };
   })();
   ```

5. The class is instantiated with the window's content `<div>` as its container and any launch `params` (URL parameters)
6. After the window is created, `onAttach(win)` is called so the app can set its title and access the window
7. Since the app runs in the same document context, it inherits all CSS custom properties directly -- no theme injection needed
8. Hosted apps access OS services via `SZ.os` (kernel, windowManager, appLauncher, taskbar, themeEngine, settings)

---

## Project Structure

```
sz/
  index.html                    Entry point (boot overlay + desktop + taskbar)
  update-versions.sh            Generates Applications/versions.js from git history
  changelog.txt                 Full project changelog (parsed by About app)
  css/
    boot.css                    Boot screen overlay, animations, progress bar
    desktop.css                 Desktop, background, icon grid layout
    window.css                  Window chrome, frames, buttons, states
    taskbar.css                 Taskbar, start button, start menu, system tray
    animations.css              Transitions for minimize, maximize, close, roll up/down
    snap-overlay.css            Translucent blue snap preview overlay
    common-dialogs.css          OS-level common file dialogs (Open/Save As)
    context-menu.css            Windows XP-style context menus (including disabled items)
  js/
    main.js                     Bootstrap, boot sequence, postMessage bridge, MRU tracking
    boot-screen.js              Boot screen manager (GIF / frames / CSS fallback)
    window-manager.js           Window lifecycle, z-order, focus, state
    window.js                   Window class (create, move, resize, skin rendering)
    desktop.js                  Desktop surface, icon placement, layered background (color + pattern + image/slideshow/video/online), uses shared transition engine
    icon.js                     Icon class (render, click, drag)
    taskbar.js                  Taskbar with XP-style start menu (MRU + All Programs), window list, clock
    skin-loader.js              UIS parser, skin registry (getSkin/getAvailableSkins)
    theme-engine.js             Generate + inject control theme CSS into app iframes
    app-launcher.js             Read manifest, create icons, launch iframe/hosted apps
    pointer-handler.js          Unified pointer events for drag, resize, snap, tab merge
    snap-engine.js              Pure calculation module for edge snap, magnet, stretch
    tab-manager.js              TidyTabs-style tab group management
    transition-engine.js        Shared slideshow transition engine (60+ effects) used by desktop and presentations app
    settings.js                 Persistent user preferences (localStorage)
    vfs.js                      Virtual File System (VFS) with localStorage, read-only object, and File System Access API mounts
    common-dialogs.js           OS-level Open/Save file dialogs (used by apps via postMessage)
    context-menu.js             Desktop + taskbar context menus (XP-style with submenus)
    filesystem.js               Shell folder abstraction (Desktop, StartMenu, Programs categories)
  skins/
    LUNAX/                      Default skin (101 BMPs, Luna Extended by scratch)
      skin.js                   Self-registering skin data (IIFE -> SZ.skins.LUNAX)
    AQUARIUM/                   Animated skin (61 BMPs, 15-frame borders, 300ms cycle)
      skin.js                   Self-registering skin data (IIFE -> SZ.skins.AQUARIUM)
    APOLLO/                     Apollo (125 BMPs)
    APPLIED SCIENCE/            Applied Science (85 BMPs)
    BLUECURVE/                  Blue Curve: Red Hat Linux 8.0 (106 BMPs)
    CYRIX/                      Cyrix (89 BMPs)
    DINKSDX_BLUE/               dinksDX Blue (182 BMPs)
    G-POD/                      G-Pod (86 BMPs)
    IRIXOS/                     Irix OS (23 BMPs)
    LCARS/                      LCARS Red Vision (71 BMPs)
    LCARS TERMINAL COMPANION/   Star Trek LCARS (19 BMPs)
    LINUX/                      Linux-KDE (21 BMPs)
    MACOSXDP2/                  MacOS X DP2/Server (54 BMPs)
    MACOSXSERVER/               MacOSXServer (14 BMPs)
    MDNATURE/                   MdNature (26 BMPs)
    MOREWINDOWS/                More Windows (24 BMPs)
    NEWTECH/                    NewTech (74 BMPs)
    WIN10/                      Windows 1.0 (36 BMPs)
    WIN98/                      Windows 98 (19 BMPs)
    WINDOWSXL/                  Windows XL (647 BMPs)
    XPNATURE/                   XP Nature (60 BMPs)
  libs/
    formats/
      format-core.js            Shared format registry (SZ.Formats) + binary I/O utilities
      format-utils.js           Shared utilities: BitstreamReader, NAL start code scanner, emulation prevention removal
      wasm-loader.js            Lazy WASM engine loader (ffmpeg.wasm + wasm-imagemagick), returns null on file://
      disk-commodore.js         C64 1541/1571/1581 disk image parsers (D64/D71/D81/T64)
      disk-amiga.js             Amiga Disk File (ADF) parser
      graphics-ico.js           Full ICO/CUR codec (parse, decode BMP entries, write) shared by icon-editor and metadata-viewer
      graphics-bmp.js           BMP image codec (pure JS decode/encode, 1/4/8/16/24/32-bit)
      graphics-png.js           PNG image codec (JS chunk parser, browser canvas decode/encode)
      graphics-jpeg.js          JPEG image codec (marker parser, EXIF-aware, browser canvas decode/encode)
      graphics-gif.js           GIF image codec (frame count/delay metadata, browser canvas decode)
      graphics-webp.js          WebP image codec (RIFF parser, browser canvas decode/encode)
      graphics-avif.js          AVIF image codec (ISOBMFF ftyp detection, browser canvas decode)
      graphics-svg.js           SVG image codec (text-based detection, browser Image decode)
      graphics-tga.js           TGA image codec (pure JS uncompressed + RLE decode/encode)
      graphics-tiff.js          TIFF image codec (IFD metadata parser, wasm-imagemagick decode)
      graphics-ppm.js           PPM/PGM/PBM family codec (pure JS P1-P6 decode, P6 encode)
      graphics-pcx.js           PCX image codec (RLE decode, 8-bit palette + 24-bit)
      graphics-dds.js           DDS surface codec (DXT1/DXT5 block decode)
      codec-mp3.js              MP3 frame scanner, Xing/LAME/VBRI header parsers
      codec-aac.js              AAC ADTS frame scanner
      codec-flac.js             FLAC frame header parser
      codec-pcm.js              WAV/PCM analyzer + statistics (RMS/peak/clipping/silence)
      codec-ogg.js              Ogg container page parser (Vorbis/Opus/FLAC/Theora detection)
      codec-opus.js             Opus audio header parser (OpusHead inside Ogg)
      codec-midi.js             MIDI header/track parser (format, tracks, timing)
      codec-aiff.js             AIFF/AIFF-C chunk parser (COMM, sample rate, duration)
      codec-h264.js             H.264/AVC NAL unit + SPS parser (profile, level, resolution)
      codec-h265.js             H.265/HEVC NAL unit + SPS parser
      codec-vp8.js              VP8 frame header parser
      codec-vp9.js              VP9 frame header parser
      codec-av1.js              AV1 OBU + sequence header parser
      codec-video-identify.js   Video codec identification heuristic (tries H.264/H.265/VP9/AV1)
    wasm/                       WASM binaries (loaded lazily by wasm-loader.js)
      ffmpeg/                   ffmpeg.wasm single-thread core (not shipped yet — add @ffmpeg/core files)
      magick/                   wasm-imagemagick UMD bundle (not shipped yet — add magick.js + magick.wasm)
  Applications/
    manifest.js                 Inline app registry with file type associations (sets SZ.manifest)
    versions.js                 Generated per-app version data, git hash, changelog (sets SZ.appVersions)
    sz-app-bootstrap.js         DLL-like API library: SZ.Dlls.User32/Kernel32/GDI32/Shell32/ComDlg32/Advapi32, theme injection, WindowProc dispatch, standalone redirect
    zoom-control.js             Reusable SZ.ZoomControl component (slider + buttons + text input) used by 9 apps
    shared/
      ribbon.css                Shared ribbon UI styles (QAT, tab bar, backstage, panels, buttons)
      ribbon.js                 SZ.Ribbon class (tab switching, backstage, action dispatch)
      menu.css                  Shared menu bar styles (items, dropdowns, entries, separators)
      menu.js                   SZ.MenuBar class (open/close/hover, action dispatch)
      dialog.css                Shared modal dialog styles (overlay, box, title, body, buttons)
      dialog.js                 SZ.Dialog object (show/close/wireAll, Promise-based results)
      syntax-highlighter.css    Token color classes for syntax highlighting (26 token types)
      syntax-highlighter.js     SZ.SyntaxHighlighter (tokenizer for 19 languages, highlightBlock/highlightLine)
      game-effects.js           SZ.GameEffects (ParticleSystem, ScreenShake, FloatingText, drawGlow)
      game-goals.js             SZ.GameGoals (achievements, daily quests, streak, festivals, cosmetics, Daily recipe, Goals panel)
      game-story.js             SZ.GameStory (letterboxed dialogue scenes with pixel portraits)
      game-music.js             SZ.GameMusic (procedural soundtrack: styles, an endless arranger, level variants, crossfades, intensity, stingers)
    libs/                       Vendored third-party libraries (offline-capable)
      mammoth.browser.min.js    DOCX→HTML converter (BSD-2)
      jszip.min.js              ZIP creation for DOCX export (MIT)
      xlsx.full.min.js          XLSX read/write — SheetJS Community Edition (Apache 2.0)
    about/                      About »SynthelicZ« (Accessories)
    calculator/                 Classic calculator (Accessories)
    control-panel/              System configuration (hidden, launched via start menu)
    encryptor/                  Data encryption tool (Accessories)
    explorer/                   File manager with VFS operations + object tree browser
    image-viewer/               Image viewer with zoom/rotate/navigate (Accessories)
    media-player/               Audio/video player with visualization (Entertainment)
    minesweeper/                Minesweeper: The Bloomfield Expedition - story of logic-proven fields, guardians, faithful Classic, Daily, Zen, Rush, Gauntlet, Versus CPU, tech tree (Games)
    notepad/                    Plain text editor with VFS integration (Accessories)
    paint/                      Paint.NET-class bitmap editor with layers, effects, ribbon UI (Accessories)
    solitaire/                  Klondike solitaire card game (Games)
    task-manager/               Task manager with event-loop lag + NT-style graphs (hidden)
    terminal/                   Multi-shell terminal: cmd.exe + bash with VFS (System Tools)
    tetris/                     The Spire of Lumen -- block puzzle with a 5-realm story, guardians, 7 modes, powers, tech tree, skins, festivals (Games)
    web-browser/                Iframe-based web browser with bookmarks (Internet)
    wordpad/                    Rich text editor with formatting toolbar (Accessories) — modular: docx-engine, rtf-engine, comments-tracking, toc-footnotes, image-tools, spell-check, styles-gallery, equation-editor, auto-correct, field-codes, sections, bibliography, auto-text
    color-picker/               Advanced color picker with multiple colorspaces (Accessories)
    markdown-editor/            Markdown editor with live preview (Accessories)
    hex-editor/                 Binary file editor with hex/ASCII view (Accessories)
    presentations/              PowerPoint-like presentation editor (Office) — modular: slide-renderer, pptx-engine, animation-engine, slideshow-mode
    spreadsheet/                Excel-like spreadsheet with formulas (Accessories) — modular: formula-engine, chart-engine, xlsx-engine, pivot-engine, data-tools, goal-seek, protection, print-layout
    freecell/                   FreeCell card game (Games)
    spider-solitaire/           Spider solitaire card game (Games)
    snake/                      Classic Snake game with particle effects (Games)
    breakout/                   Prism Run -- brick breaker with a 5-fortress story, guardians, 5 modes, 12 power-ups, tech tree, skins, festivals (Games)
    space-invaders/             Space Invaders with shields and UFO bonus (Games)
    asteroids/                  Asteroids Enhanced -- 7 rock types, 6 enemy types, bosses, allies, zones, powerups, 4 modes, resizable field (Games)
    pacman/                     Pac-Man with 4-ghost AI and maze chase (Games)
    space-combat/               Space Combat with 9 weapons, 7 persistent upgrades, 11 enemy types, boss fights every 5 waves (Games)
    late-line/                  Late Line -- seven nights to catch the last train through a dark city, letters that arrived years late (Games)
    card-games/                 Card Games Suite — card games with AI opponents (Games)
    function-plotter/           Mathematical function plotter with analysis (Office)
    readme-generator/           Template-based README.md builder (Development)
    resume-builder/             Resume builder with templates, wizard, and multi-format export (Office)
    display-tester/             Display quality testing utility with 51 tests, WebGL2 HDR, and calibration tools (System Tools)
    archiver/                   WinRAR-style archive manager with 69 format handlers (System Tools)
  assets/
    icons/
      recycle-bin.svg           Recycle Bin desktop icon
    backgrounds/
      default.jpg               Default desktop background
    boot/                       Custom boot logos (optional)
      logo.gif                  Animated GIF boot logo
      frames/                   Frame-sequence boot animation
        001.png ... NNN.png     Ordered by filename, played at configured FPS
    cursors/
      default/                  Default cursor set
    icon-packs/
      default/                  Default icon pack
  docs/
    skin-format-reference.md    Complete WBA/WSZ/UIS1/UIS2/skin.js format spec
    appideas.md                 Application ideas with hosting format + status
  Old.bak/                      Original 2004-2006 code (reference only)
  CLAUDE.md
  ReadMe.md
```

---

## Architecture

### Window Manager (`js/window-manager.js`)

Central orchestrator. Maintains a registry of all open windows and handles:

- **Z-order stack**: Array of window references sorted by depth, split into two bands: normal windows (base 100) and always-on-top windows (base 10000). Focus moves a window to the top of its band.
- **Window states**: Each window is in exactly one state: `normal`, `minimized`, `maximized`, `rolled-up`, `closed`. State transitions trigger CSS animations defined in `animations.css`.
- **Focus management**: Exactly one window is "active" at a time. The active window gets the skin's active title bar colors; all others get inactive colors.
- **Cascading placement**: New windows are offset from the last-opened window by a fixed step (32px right, 32px down), wrapping when they would go off-screen.
- **AquaSnap-style edge snapping**: Drag a window to screen edges or corners to snap it into half/quarter/full-screen zones. A translucent blue overlay previews the snap target. Dragging away restores to pre-snap size. Modes: AeroSnap (edge only), AquaSnap (corners + bottom half), or disabled.
- **Magnetic alignment**: During drag, windows snap to nearby edges of other windows and screen edges within a configurable pixel threshold. Optionally disabled during fast cursor movements.
- **Stretching**: Double-click a resize handle to stretch a window to fill available space in that direction. AquaStretch mode stops at the nearest window edge; AeroStretch mode stretches to the screen edge.
- **Move-together (AquaGlue)**: Hold Ctrl during drag to move adjacent windows in unison. Hold Ctrl during resize to inversely resize adjacent windows.
- **TidyTabs-style window tabbing**: Drag a window onto another window's title bar to merge them into a tab group. A compact tab bar appears above the title bar on hover, showing icons and truncated titles. Click tabs to switch, drag tabs out to detach. Close button on each tab.
- **Title bar icon context menu**: Click the title icon to open a system menu with Restore, Move, Size, Minimize, Maximize, Roll Up/Down, Always on Top, Set Transparency, Restart, and Close. Double-click the icon to close the window.
- **Roll up/down (window shade)**: Collapse a window to just its title bar, hiding content and bottom frame. Roll down to restore.
- **Always on top**: Pin a window above all others (indicated by an orange dot).
- **Window transparency**: Set per-window opacity from 25% to 100%.

### Window (`js/window.js`)

Each window is a class instance that owns a DOM subtree rendered as a 5-column × 3-row CSS grid. The extra columns (`nw-ext`, `ne-ext`) allow top/bottom border corner zones to extend beyond the side border width — necessary for skins like AQUARIUM where TOP zone A (52px) is much wider than the LEFT border (7px):

```
div.sz-window [data-state="normal|minimized|maximized"]
  CSS grid: "nw nw n  ne ne"     ← corners span border + extension columns
            "w  c  c  c  e"      ← content spans extensions + flexible middle
            "sw s  s  s  se"
  Columns: [left-w] [nw-ext] [1fr] [ne-ext] [right-w]
  div.sz-frame-nw                  Top-left corner (from skin)
  div.sz-frame-n                   Top edge (title bar inside)
    div.sz-title-bar
      span.sz-title-text           Window title
      div.sz-title-buttons         Minimize, maximize/restore, close
  div.sz-frame-ne                  Top-right corner
  div.sz-frame-w                   Left edge
  div.sz-window-content            Application content area
    iframe.sz-app-frame            Application content
  div.sz-frame-e                   Right edge
  div.sz-frame-sw                  Bottom-left corner
  div.sz-frame-s                   Bottom edge
  div.sz-frame-se                  Bottom-right corner
  div.sz-resize-handle x8          8 invisible resize grip zones
```

Frame images for all 8 border cells are set entirely via CSS by the skin CSS generator — no JS animation or canvas manipulation at runtime. Extension column widths (`--sz-frame-nw-ext`, `--sz-frame-ne-ext`) are computed from the difference between zone A/C widths and border widths.

Window properties:

- `id` -- unique identifier (auto-incrementing HWND counter)
- `title` -- displayed in title bar and taskbar
- `x`, `y`, `width`, `height` -- position and dimensions in pixels
- `state` -- `normal` | `minimized` | `maximized` | `rolled-up` | `closed`
- `skin` -- reference to the skin object used for rendering
- `datasource` -- URL of the application HTML loaded into the iframe
- `zIndex` -- managed by window manager (100+ normal, 10000+ always-on-top)
- `resizable`, `minimizable`, `maximizable` -- boolean flags from manifest
- `alwaysOnTop` -- boolean, keeps window above all normal windows
- `opacity` -- 0.1 to 1.0, per-window transparency
- `isRolledUp` -- boolean, window collapsed to title bar only

### Skin Loader (`js/skin-loader.js`)

Provides a **skin registry** and UIS parser. Skins self-register by placing a `skin.js` IIFE in their folder (e.g., `skins/LUNAX/skin.js`) that writes to `SZ.skins.LUNAX`. These scripts are loaded via `<script defer>` before the engine scripts. The loader provides:

- `SZ.getSkin(name)` -- case-insensitive lookup from the registry
- `SZ.getAvailableSkins()` -- returns all registered skin names
- `SZ.parseUIS(text, basePath)` -- parse a raw UIS INI string into a skin object
- `SZ.loadSkinFromFolder(basePath)` -- fetch and parse a skin.uis from a URL
- `SZ.resolveSkin(skin, subSkinId)` -- shallow-copy a skin with sub-skin color overrides merged in

**Supported input formats:**

1. **Self-registering skin.js** -- Each skin folder contains a `skin.js` that populates `SZ.skins` with a pre-built skin object. All 21 bundled skins use this format.

2. **UIS directory** -- A folder containing a `.uis` text file and its companion BMP/image files. The `.uis` file is fetched, parsed as INI, and image paths are resolved relative to the skin folder.

3. **WBA archive** -- A WindowBlinds `.wba` file (RAR archive). Loaded via `<input type="file">`, decompressed using a WASM-based unrar library, and the contained `.uis` + images are extracted into memory as blob URLs. This enables drag-and-drop skin installation.

**UIS parsing** produces a skin object:

```js
{
  name: 'Luna Extended',
  author: 'scratch',
  personality: {
    top: { src, topHeight, bottomHeight, stretch, frames },
    left: { src, topHeight, bottomHeight, stretch, frames },
    right: { src, topHeight, bottomHeight, stretch, frames },
    bottom: { src, topHeight, bottomHeight, stretch, frames },
    titleText: { alignment, shiftX, shiftY, rightClip },
    transparency: false,
    mouseoverButtons: true,
    tripleImages: true,    // 6-state buttons (normal/hover/pressed x active/inactive)
  },
  buttons: [
    { src, x, y, align, action, visibility, linkedTo },
    ...
  ],
  colors: {
    activeTitle, inactiveTitle, titleText, inactiveTitleText,
    window, windowText, menu, menuText, highlight, highlightText,
    buttonFace, buttonShadow, buttonHighlight, ...
  },
  fonts: {
    title: { family, size, weight, italic, antialiased },
    menu: { ... },
  },
  controls: {
    pushButton: {
      src, mask,                         // BUTTONS.BMP + BUTTONSM.BMP
      topHeight, bottomHeight,           // 9-slice parameters
      leftWidth, rightWidth,
      mouseover,                         // hover state enabled
      frameCount,                        // animation frames (default 1)
      tile,                              // 0=stretch, 1=tile
      normalFont, pressedFont,           // font style index
      disabledFont, focusFont,
      mouseoverFont,
    },
    checkbox: {
      src, mask,                         // CHECK.BMP + CHECKM.BMP
      topHeight, bottomHeight,
      leftWidth, rightWidth,
      mouseover,
    },
    radio: {
      src, mask,                         // RADIO.BMP
      topHeight, bottomHeight,
      leftWidth, rightWidth,
      mouseover,
    },
    comboButton: {
      src,                               // COMBOBUTTON.BMP
      leftWidth, rightWidth,
      topHeight, bottomHeight,
      mouseover, tile,
    },
    startButton: { src },
  },
  menubar: { src, borderSrc },
  dialog: { src },
  explorer: { src },
  subSkins: [                     // optional color scheme variants
    { id: 'default', name: 'Blue (Default)' },
    { id: 'olive', name: 'Olive Green', colors: { activeTitle, ... } },
  ],
}
```

### Skin CSS Generator (`js/skin-css-generator.js`)

`SZ.generateSkinCSS(skin)` runs once per skin load and generates a `<style id="sz-skin-frames">` element that drives all 9-cell window frames via pure CSS:

- **Frame borders**: Each border BMP (top/left/right/bottom) is loaded into canvas, split into animation frames, processed for magenta transparency (`usestran=1`) and mask BMPs (greyscale alpha), then cut into 3 zones: Zone A (fixed start), Zone B (tiled/stretched middle), Zone C (fixed end). Each zone maps to a CSS grid cell (nw/n/ne/w/e/sw/s/se). Static skins (frameCount <= 2) get simple `.sz-window-active` / `:not(.sz-window-active)` rules. Animated skins (frameCount >= 3) use `@keyframes` with `steps(1)` for active state, static last-frame for inactive state. No `setInterval` — all animation is CSS-driven.
- **Corner extension columns**: When a skin's TOP/BOTTOM zone A or zone C width exceeds the LEFT/RIGHT border width (common with ornamental skins like AQUARIUM), the generator computes extension column widths (`--sz-frame-nw-ext`, `--sz-frame-ne-ext`) so corner cells can be wider than side border cells without distorting the layout.
- **Title bar buttons**: Each button image contains 3 or 6 states in a horizontal strip. CSS `object-fit` and `object-position` clip to the active state. Hover and pressed states are applied via CSS classes toggled by pointer events. Button visibility is controlled by the window's state (maximized, minimized, normal) using the skin's visibility bitmask.
- **Colors and fonts**: Mapped to CSS custom properties on the window element (`--sz-title-color`, `--sz-title-font`, etc.) so they cascade naturally.

**Button actions** (from UIS spec):

| Code | Action                    |
| ---- | ------------------------- |
| 0    | Close                     |
| 1    | Maximize                  |
| 2    | Minimize                  |
| 3    | Help                      |
| 22   | Maximize / Restore toggle |
| 23   | Minimize / Unroll toggle  |

**Button alignment**: `align=0` positions from top-left, `align=1` from top-right. Coordinates are pixel offsets from the respective corner.

**Button visibility bitmask** (5-bit):

- Bit 0: Show when normal
- Bit 1: Show when minimized
- Bit 2: Show when maximized
- Bit 3: Show when rolled up
- Bit 4: Show when restored from maximize

### Theme Engine (`js/theme-engine.js`)

Responsible for making applications inside windows look native to the current skin. When a skin is loaded, the theme engine generates a CSS stylesheet from the skin's color palette, control images, and font definitions. This stylesheet is injected into every application iframe so that standard HTML form controls (buttons, checkboxes, radio buttons, select dropdowns, text inputs, scrollbars) are styled to match the active skin -- just like a native OS theme.

**How it works:**

1. **Skin loaded/changed** -> `theme-engine.js` receives the parsed skin object
2. **CSS generation** -> Builds a `<style>` element containing:
   - CSS custom properties for all 29 Windows system colors
   - Override rules for standard HTML controls using skin images and colors
   - Scrollbar theming
   - Font definitions
   - Cursor theme references
3. **Injection into iframes** -> For each open window's iframe (same-origin access via `iframe.contentDocument`), the generated `<style>` element is inserted into `<head>`, replacing any previously injected theme style
4. **New windows** -> When a window opens and its iframe finishes loading, the current theme is injected immediately
5. **Skin change** -> All existing iframes are re-injected with the new theme. Since it's pure CSS replacement, the change is instantaneous.

**Generated CSS structure:**

```css
/* ===== SZ Theme: Luna Extended ===== */

:root {
  /* Windows system colors from [Colours] section */
  --sz-color-window: rgb(255, 255, 255);
  --sz-color-window-text: rgb(0, 0, 0);
  --sz-color-button-face: rgb(238, 237, 227);
  --sz-color-button-text: rgb(0, 0, 0);
  --sz-color-button-shadow: rgb(202, 198, 175);
  --sz-color-button-highlight: rgb(255, 255, 255);
  --sz-color-button-dark-shadow: rgb(128, 128, 128);
  --sz-color-button-light: rgb(250, 250, 245);
  --sz-color-highlight: rgb(49, 106, 197);
  --sz-color-highlight-text: rgb(255, 255, 255);
  --sz-color-gray-text: rgb(202, 198, 175);
  --sz-color-menu: rgb(238, 237, 227);
  --sz-color-menu-text: rgb(0, 0, 0);
  --sz-color-scrollbar: rgb(210, 225, 249);
  --sz-color-info-text: rgb(0, 0, 0);
  --sz-color-info-window: rgb(255, 255, 225);
  --sz-color-active-title: rgb(0, 82, 222);
  --sz-color-inactive-title: rgb(72, 111, 177);
  --sz-color-hot-tracking: rgb(0, 0, 255);
  /* ... all 29 entries ... */

  /* Font from skin */
  --sz-font-family: 'Trebuchet MS', Tahoma, sans-serif;
  --sz-font-size: 12px;
  --sz-font-weight: 400;

  /* Cursor theme */
  --sz-cursor-default: url('../assets/cursors/default/normal.cur'), default;
  --sz-cursor-pointer: url('../assets/cursors/default/pointer.cur'), pointer;
  --sz-cursor-move: url('../assets/cursors/default/move.cur'), move;
  --sz-cursor-text: url('../assets/cursors/default/text.cur'), text;
}

/* Base document styling — zero specificity via :where() */
/* Any app CSS (even bare element selectors) naturally overrides these defaults */
:where(body) {
  background: var(--sz-color-button-face);
  color: var(--sz-color-window-text);
  font-family: var(--sz-font-family);
  font-size: var(--sz-font-size);
  margin: 0;
}

/* Push buttons - 9-slice from skin's BUTTONS.BMP */
button, input[type="button"], input[type="submit"], input[type="reset"] {
  background-color: var(--sz-color-button-face);
  color: var(--sz-color-button-text);
  border: 2px outset var(--sz-color-button-highlight);
  border-color: var(--sz-color-button-highlight) var(--sz-color-button-dark-shadow)
                var(--sz-color-button-dark-shadow) var(--sz-color-button-highlight);
  font-family: var(--sz-font-family);
  /* When skin provides BUTTONS.BMP: */
  border-image: url('...blob or data URL...') <top> <right> <bottom> <left> fill stretch;
}
button:hover {
  /* Shift to hover frame in sprite */
  border-image-source: url('...hover slice...');
}
button:active {
  border-image-source: url('...pressed slice...');
}
button:disabled {
  color: var(--sz-color-gray-text);
  border-image-source: url('...disabled slice...');
}

/* Checkboxes - sprite from skin's CHECK.BMP */
input[type="checkbox"] {
  appearance: none;
  width: 13px; height: 13px;
  background-image: url('...checkbox sprite blob...');
  background-position: 0 0;           /* unchecked-normal */
}
input[type="checkbox"]:checked {
  background-position: -13px 0;       /* checked-normal */
}
input[type="checkbox"]:hover {
  background-position: 0 -13px;       /* unchecked-hover */
}
input[type="checkbox"]:checked:hover {
  background-position: -13px -13px;   /* checked-hover */
}

/* Radio buttons - sprite from skin's RADIO.BMP */
input[type="radio"] {
  appearance: none;
  width: 13px; height: 13px;
  background-image: url('...radio sprite blob...');
  background-position: 0 0;
}
input[type="radio"]:checked {
  background-position: -13px 0;
}

/* Select / combo box */
select {
  background-color: var(--sz-color-window);
  color: var(--sz-color-window-text);
  border: 1px solid var(--sz-color-button-shadow);
}

/* Text inputs */
input[type="text"], input[type="password"], textarea {
  background-color: var(--sz-color-window);
  color: var(--sz-color-window-text);
  border: 2px inset var(--sz-color-button-shadow);
  border-color: var(--sz-color-button-shadow) var(--sz-color-button-highlight)
                var(--sz-color-button-highlight) var(--sz-color-button-shadow);
  font-family: var(--sz-font-family);
}

/* Focus ring */
:focus-visible {
  outline: 1px dotted var(--sz-color-window-text);
  outline-offset: -1px;
}

/* Selection */
::selection {
  background: var(--sz-color-highlight);
  color: var(--sz-color-highlight-text);
}

/* Scrollbars (Webkit + Firefox) */
::-webkit-scrollbar { width: 16px; height: 16px; }
::-webkit-scrollbar-track { background: var(--sz-color-scrollbar); }
::-webkit-scrollbar-thumb { background: var(--sz-color-button-face);
  border: 1px solid var(--sz-color-button-shadow); }
::-webkit-scrollbar-button { background: var(--sz-color-button-face); }
* { scrollbar-color: var(--sz-color-button-face) var(--sz-color-scrollbar); }

/* Tooltips */
[title]:hover::after {
  background: var(--sz-color-info-window);
  color: var(--sz-color-info-text);
}

/* Links */
a { color: var(--sz-color-hot-tracking); }

/* Disabled state */
:disabled {
  color: var(--sz-color-gray-text);
  cursor: var(--sz-cursor-default);
}

/* Cursor overrides */
a, button, [role="button"] { cursor: var(--sz-cursor-pointer); }
input[type="text"], textarea { cursor: var(--sz-cursor-text); }
```

**Control image processing:**

When the skin provides BMP images for controls (BUTTONS.BMP, CHECK.BMP, RADIO.BMP, COMBOBUTTON.BMP), the theme engine:

1. Loads each BMP into an offscreen `<canvas>`
2. Reads the skin's slice parameters (`topHeight`, `bottomHeight`, `leftWidth`, `rightWidth`) and frame count
3. For multi-state sprites, cuts individual state frames (normal, hover, pressed, disabled) into separate canvas regions
4. Exports each as a data URL or blob URL
5. References them in the generated CSS via `background-image` or `border-image`

If a skin does not provide control images, the theme engine falls back to pure CSS styling using the skin's color palette (the 3D border approach shown above). This graceful fallback ensures every skin provides at minimum a color-matched UI, even without custom control bitmaps.

**Injection mechanics:**

```js
// theme-engine.js (simplified)
class ThemeEngine {
  #styleText = '';

  generateFromSkin(skin) {
    this.#styleText = this.#buildCSS(skin);
  }

  injectInto(iframe) {
    const doc = iframe.contentDocument;
    let el = doc.getElementById('sz-theme');
    if (!el) {
      el = doc.createElement('style');
      el.id = 'sz-theme';
      doc.head.appendChild(el);
    }
    el.textContent = this.#styleText;
  }

  updateAll(windowManager) {
    for (const win of windowManager.windows)
      if (win.iframe?.contentDocument)
        this.injectInto(win.iframe);
  }
}
```

The window manager calls `themeEngine.injectInto(iframe)` on each iframe's `load` event and `themeEngine.updateAll(windowManager)` on every skin change.

**Desktop-level theming:**

The same CSS custom properties are also set on the main document's `:root`. This themes the taskbar, desktop context menus, and any other UI chrome outside of windows. The desktop also applies cursor theme properties globally:

```css
/* Applied to main document */
html { cursor: var(--sz-cursor-default); }
.sz-window .sz-resize-n, .sz-window .sz-resize-s { cursor: var(--sz-cursor-resize-ns); }
.sz-window .sz-resize-e, .sz-window .sz-resize-w { cursor: var(--sz-cursor-resize-ew); }
/* etc. */
```

### Control Panel — Display Properties (`Applications/control-panel/`)

A built-in application modeled after the Windows XP Display Properties dialog. Three tabs provide theme presets, skin, and background configuration. Communicates with the desktop via `postMessage` to apply changes.

**Tabs:**

#### Themes

- **Preset list**: Curated theme combinations (skin + background) for one-click appearance changes. Includes "SynthelicZ Default" (LUNAX + default.jpg), "Classic" (WIN98), "Aquarium", "Nature" (XPNATURE), and more.
- **Color swatch**: Each theme shows a preview strip with the skin's title bar gradient colors.
- **Apply**: Sets both skin and background in one action.

#### Appearance

- **Preview monitor**: CRT-style monitor mockup showing a miniature window with the selected skin's colors applied (title bar gradient, window background, button face, taskbar gradient). Updates live when a different skin is selected.
- **Skin list**: Scrollable list of all available skins (bundled + user-installed) with color swatch strips showing the title bar gradient. Auto-scrolls to the currently active skin on load. Selecting a skin updates the preview immediately.
- **Color scheme dropdown**: Shown only when the selected skin contains sub-skins (style variants). Selecting a variant live-updates the preview monitor. Choice is sent with the skin application message and persisted to localStorage. LUNAX ships with Blue/Olive Green/Silver/Royale variants; XPNATURE has Forest/Autumn/Ocean; BLUECURVE has Blue/Green/Red; dinksDX Blue has Blue/Graphite/Green.
- **Font info**: Displays the selected skin's font family and weight.
- **Apply**: Sends `sz:setSkin` message to desktop. Desktop loads the skin, updates all window chrome, and re-injects theme CSS into all app iframes.

#### Desktop (Background)

Layered background system with two conceptual layers:
1. **Base Layer** (always visible through gaps): solid color + optional monochrome pattern overlay
2. **Content Layer** (sits on top): none / image / slideshow / video / online service

- **Preview monitor**: Enhanced CRT mockup showing base color, pattern overlay, and content layer. Updates live for all source types.
- **Base Layer group**: Color picker for the solid background color. Pattern overlay checkbox with "Edit Pattern..." button to open the pixel-grid pattern editor dialog.
- **Content Source dropdown**: None, Image, Slideshow, Video, Online — switches between sub-panels.
- **Image sub-panel**: Background list (system + user images), position dropdown (Stretch/Fit/Fill/Center/Tile), Browse button for uploading custom images.
- **Slideshow sub-panel**: Folder path selector, interval slider (5s-5min), shuffle checkbox (randomizes starting image and re-shuffles on cycle), "Include subfolders" checkbox (recursive listing via `SearchOption.BreadthFirst`), transition type dropdown with 50+ transitions organized in categories (Subtle, Push & Cover, Wipe & Reveal, Shape, Exciting, Zoom & Spin, 3D-like, Effects) plus a Random option, transition duration slider, position mode dropdown. The preview monitor cycles through real images from the selected folder at 3-second intervals with the chosen transition.
- **Video sub-panel**: Video file selector, loop checkbox, playback speed slider (0.25x-2x). Videos play muted for autoplay policy compliance.
- **Online sub-panel**: Service dropdown (Lorem Picsum, NASA APOD, Bing Daily, Giphy), search keywords input (for services that support it), Fetch Now button, thumbnail gallery grid, position mode. Disabled on `file://` with notice.
- **Pattern editor dialog**: Canvas-based pixel grid with click/drag painting, foreground color picker, width/height inputs (1-16), and ~10 built-in presets (Dots, Checker, Crosshatch, Diagonal, H/V Lines, Grid, Bricks, Weave). Bit encoding: row-major, MSB first, hex-encoded.

**Background data model** (persisted under `sz-background` in localStorage):

```js
{
  baseColor: '#3A6EA5',       // CSS hex color (also serves as pattern background)
  pattern: null,              // null or { width, height, fg, bits (hex-encoded bitmap) }
  sourceType: 'image',        // 'none' | 'image' | 'slideshow' | 'video' | 'online'
  mode: 'cover',              // 'cover' | 'contain' | 'fill' | 'center' | 'tile'
  src: '/system/wallpapers/default.jpg',
  slideshow: { folder, interval, shuffle, transition, transitionDuration },
  video: { src, loop, playbackRate },
  online: { service, cachedUrl },
}
```

Backward compatible: missing `sourceType` field auto-normalizes to `{ sourceType: 'image', src, mode }`.

**Bottom bar**: OK (apply + close), Cancel (revert + close), Apply (apply without closing).

**postMessage protocol (control panel -> desktop):**

```js
// Skin
{ type: 'sz:setSkin', skinName: 'LUNAX' }                         // default sub-skin
{ type: 'sz:setSkin', skinName: 'LUNAX', subSkin: 'olive' }       // specific sub-skin
{ type: 'sz:installSkin', wbaFile: File }                         // File object from picker

// Background (extended format)
{ type: 'sz:setBackground', baseColor: '#3A6EA5', pattern: null, sourceType: 'image',
  src: 'path/to/image.jpg', mode: 'cover' }

// Background (legacy format -- auto-normalized)
{ type: 'sz:setBackground', src: 'path/to/image.jpg', mode: 'cover' }

// Close window
{ type: 'sz:close' }
```

**postMessage protocol (desktop -> control panel):**

On load, the control panel sends `{ type: 'sz:getSettings' }` and the desktop replies with:

```js
{
  type: 'sz:settings',
  skin: 'LUNAX',
  subSkin: 'olive',              // currently active sub-skin ('' if default)
  availableSkins: [
    { id: 'LUNAX', displayName: 'Luna Extended', colors: { ... }, fonts: { ... },
      subSkins: [{ id: 'default', name: 'Blue (Default)' }, { id: 'olive', name: 'Olive Green', colors: { ... } }, ...] },
    { id: 'AQUARIUM', displayName: 'Aquarium', colors: { ... }, fonts: { ... }, subSkins: null },
  ],
  background: { baseColor: '#3A6EA5', pattern: null, sourceType: 'image',
    src: 'assets/backgrounds/default.jpg', mode: 'cover' },
  availableBackgrounds: [{ name: 'Bliss', src: 'assets/backgrounds/default.jpg' }],
  onlineServicesAvailable: true,
  cursor: { shadow: false, trail: false, trailLen: 5 },
}
```

### Application System (`Applications/`)

Each application is a self-contained folder:

```
Applications/
  manifest.json
  encryptor/
    index.html
    icon.png
  settings/
    index.html
    icon.png
```

**manifest.json** format:

```json
{
  "applications": [
    {
      "id": "encryptor",
      "title": "Data Encryption",
      "iconName": "app-encryptor",
      "icon": "encryptor/icon.png",
      "entry": "encryptor/index.html",
      "width": 512,
      "height": 412,
      "resizable": true,
      "minimizable": true,
      "maximizable": true,
      "singleton": true,
      "description": "Encrypt and decrypt text data"
    },
    {
      "id": "control-panel",
      "title": "Control Panel",
      "iconName": "app-control-panel",
      "icon": "control-panel/icon.png",
      "entry": "control-panel/index.html",
      "width": 720,
      "height": 520,
      "resizable": true,
      "minimizable": true,
      "maximizable": true,
      "singleton": true,
      "description": "System appearance, behavior, and personalization"
    },
    {
      "id": "about",
      "title": "About SynthelicZ",
      "iconName": "app-about",
      "icon": "about/icon.svg",
      "entry": "about/index.html",
      "width": 440,
      "height": 510,
      "resizable": false,
      "minimizable": true,
      "maximizable": false,
      "singleton": true,
      "description": "Version, data-privacy notice, system details, credits, licensing, and donation info"
    }
  ]
}
```

The `iconName` field maps to the active icon pack's logical name. If the icon pack contains a matching entry, that image is used. Otherwise, the `icon` field is used as a direct path fallback.

**Application HTML requirements:**

- Must be a complete HTML document (own `<head>` and `<body>`)
- The theme engine injects default styles for `body`, buttons, inputs, selects, labels, tables, and other standard form elements using `:where()` selectors (zero specificity). Apps that include no CSS of their own get a fully themed Windows-like appearance for free.
- Receives the window's content area dimensions via the iframe's size
- Uses standard HTML form controls (`<button>`, `<input>`, `<select>`, `<textarea>`) -- they get themed automatically, no classes needed
- Apps that want custom styling simply write normal CSS -- any selector (even bare `body {}` or `button {}`) naturally overrides the zero-specificity theme defaults
- A `<div class="window">` gets a raised 3D window panel look; `.sunken`, `.raised`, `.etched`, `.status-bar` utility classes are also available
- No `!important` is needed anywhere -- the theme is a baseline default, not a forced override
- Communicate with the desktop via `postMessage` when needed (title changes, close requests, settings changes)
- Should work standalone (openable directly in a browser tab for development -- controls will appear unstyled, which is expected)

**Application-to-desktop communication** (via `window.postMessage`):

```js
// From inside an application iframe:
window.parent.postMessage({ type: 'sz:setTitle', title: 'New Title' }, '*');
window.parent.postMessage({ type: 'sz:close' }, '*');
window.parent.postMessage({ type: 'sz:resize', width: 800, height: 600 }, '*');

// Control panel specific:
window.parent.postMessage({ type: 'sz:getSettings' }, '*');            // Request current state
window.parent.postMessage({ type: 'sz:setSkin', skinName: 'LUNAX' }, '*');
window.parent.postMessage({ type: 'sz:installSkin', wbaFile: File }, '*');
window.parent.postMessage({ type: 'sz:setBackground', baseColor: '#3A6EA5', pattern: null, sourceType: 'image', src: '...', mode: 'fill' }, '*');
// Legacy format also supported: { type: 'sz:setBackground', src: '...', mode: 'fill' }
window.parent.postMessage({ type: 'sz:setIconPack', packName: 'default' }, '*');
window.parent.postMessage({ type: 'sz:setCursorTheme', themeName: 'default' }, '*');
window.parent.postMessage({ type: 'sz:setSetting', key: 'animations', value: true }, '*');
window.parent.postMessage({ type: 'sz:cursorSetting', key: 'shadow', value: true }, '*');
window.parent.postMessage({ type: 'sz:cursorSetting', key: 'trail', value: true }, '*');
window.parent.postMessage({ type: 'sz:cursorSetting', key: 'trailLen', value: 7 }, '*');

// Common file dialogs (Open/Save):
window.parent.postMessage({ type: 'sz:fileOpen', filters: [{name:'Text Files', ext:['txt','md']}, {name:'All Files', ext:['*']}], initialDir: '/user/documents', requestId: 'r1' }, '*');
window.parent.postMessage({ type: 'sz:fileSave', filters: [...], defaultName: 'untitled.txt', content: '...', requestId: 'r1' }, '*');

// VFS operations (typed API — see docs/vfs.md):
window.parent.postMessage({ type: 'sz:vfs:List', path: '/user/documents' }, '*');
window.parent.postMessage({ type: 'sz:vfs:Stat', path: '/user/documents/file.txt' }, '*');
window.parent.postMessage({ type: 'sz:vfs:ReadAllText', path: '/user/documents/file.txt' }, '*');
window.parent.postMessage({ type: 'sz:vfs:ReadAllBytes', path: '/user/documents/file.txt' }, '*');
window.parent.postMessage({ type: 'sz:vfs:ReadUri', path: '/user/pictures/photo.png' }, '*');
window.parent.postMessage({ type: 'sz:vfs:ReadValue', path: '/user/desktop/My Computer.lnk' }, '*');
window.parent.postMessage({ type: 'sz:vfs:WriteAllBytes', path: '/user/documents/file.txt', bytes: [...] }, '*');
window.parent.postMessage({ type: 'sz:vfs:WriteValue', path: '/user/desktop/shortcut.lnk', value: { appId: 'notepad' } }, '*');
window.parent.postMessage({ type: 'sz:vfs:WriteUri', path: '/system/wallpapers/bg.jpg', uri: 'assets/bg.jpg' }, '*');
window.parent.postMessage({ type: 'sz:vfs:Delete', path: '/user/documents/file.txt' }, '*');
window.parent.postMessage({ type: 'sz:vfs:Mkdir', path: '/user/documents/subfolder' }, '*');
window.parent.postMessage({ type: 'sz:vfs:Move', from: '/user/documents/old.txt', to: '/user/documents/new.txt' }, '*');
window.parent.postMessage({ type: 'sz:vfs:Copy', from: '/user/documents/a.txt', to: '/user/documents/b.txt' }, '*');

// OS services:
window.parent.postMessage({ type: 'sz:messageBox', text: 'Hello', caption: 'Title', flags: 0 }, '*');
window.parent.postMessage({ type: 'sz:getSystemMetrics' }, '*');
window.parent.postMessage({ type: 'sz:regRead', key: 'myapp.setting' }, '*');
window.parent.postMessage({ type: 'sz:regWrite', key: 'myapp.setting', value: 42 }, '*');

// Desktop listens and routes to the correct window instance
```

**Desktop-to-application communication** (via `window.postMessage`):

```js
// Desktop sends to iframe's contentWindow in response to sz:getSettings:
iframe.contentWindow.postMessage({
  type: 'sz:settings',
  skin: 'LUNAX',
  subSkin: 'olive',              // currently active sub-skin ('' if default)
  availableSkins: [
    { id: 'LUNAX', displayName: 'Luna Extended', colors: { ... }, fonts: { ... },
      subSkins: [{ id: 'default', name: 'Blue (Default)' }, { id: 'olive', name: 'Olive Green', colors: { ... } }, ...] },
    { id: 'AQUARIUM', displayName: 'Aquarium', colors: { ... }, fonts: { ... }, subSkins: null },
  ],
  background: { baseColor: '#3A6EA5', pattern: null, sourceType: 'image',
    src: 'assets/backgrounds/default.jpg', mode: 'cover' },
  availableBackgrounds: [{ name: 'Bliss', src: 'assets/backgrounds/default.jpg' }],
  onlineServicesAvailable: true,
}, '*');
```

### Common File Dialogs (`js/common-dialogs.js`)

OS-level Open/Save dialogs modeled after the Windows XP comdlg32 file picker. Apps request dialogs via `postMessage`; the OS renders the dialog above all windows (z-index 9000) and returns results.

**API** (called internally by postMessage handlers):

```js
// Show Open dialog
const result = await commonDialogs.showOpen({
  filters: [{ name: 'Text Files', ext: ['txt', 'md'] }, { name: 'All Files', ext: ['*'] }],
  initialDir: '/user/documents',
  multiSelect: false,
  title: 'Open'
});
// result: { cancelled: false, path: '/user/documents/file.txt', content: '...' }

// Show Save As dialog
const result = await commonDialogs.showSave({
  filters: [...],
  initialDir: '/user/documents',
  defaultName: 'untitled.txt',
  title: 'Save As'
});
// result: { cancelled: false, path: '/user/documents/file.txt' }

// Show Browse For Folder dialog
const result = await commonDialogs.showBrowseFolder({
  initialDir: '/user/pictures',
  title: 'Select Slideshow Folder'
});
// result: { cancelled: false, path: '/user/pictures/vacation' }
```

**Dialog features**: XP-style sidebar (Documents, Desktop, Pictures, Computer), directory navigation with history (back/up), editable path bar, file type filter dropdown, keyboard shortcuts (Escape/Enter/Backspace), skinned with CSS custom properties. The Open dialog includes an **Import** button for uploading files from the user's PC (browser file picker). The Save dialog includes a **Download** button for downloading files to the user's PC (when the app passes file content). These buttons appear automatically for all apps using the common dialogs. The **Browse For Folder** dialog hides the filename input, file type filter, Import, and Download buttons — showing only directories with a "Select Folder" confirm button. Single-click selects a folder; double-click navigates into it; confirming with no selection returns the current directory.

**Apps using common dialogs**: Notepad (text files), Paint (image files), WordPad (DOCX/HTML/RTF files), Image Viewer (image files), Markdown Editor (markdown files), Hex Editor (binary files), Spreadsheet (XLSX/CSV/TSV files), README Generator (markdown files), Resume Builder (markdown files). WordPad defaults to DOCX and Spreadsheet defaults to XLSX as their native save format, with full round-trip support via JSZip/SheetJS. Both also support browser-native Import/Export for additional formats via `ComDlg32.ImportFile()`/`ComDlg32.ExportFile()`.

### FileSystem (`js/filesystem.js`)

Provides a dual-layer (System + Local) namespace for shell folders like Desktop and StartMenu. System items come from code (static, set during boot). Local items come from `localStorage` (user-added). Enumerating a folder returns the union, sorted by name.

**Classes:**

- `ShellItem` -- A single entry (shortcut, folder, separator) with name, icon, type, appId, and optional action callback
- `ShellFolder` -- A named container holding system items (added programmatically) and local items (persisted to localStorage). `getItems()` returns the merged, sorted list.
- `FileSystem` -- Top-level container with `desktop`, `startMenu` ShellFolder instances, and `programs` Map (category name -> ShellFolder) for categorized program organization

**Boot wiring:**

1. After the app manifest is loaded, the boot sequence creates a `FileSystem` instance
2. Desktop folder: only "My Computer" (launches Explorer) and "Recycle Bin" are added as system items
3. Start Menu folder: all non-hidden apps from the manifest are added as system items
4. Desktop icons are created from `fileSystem.desktop.getItems()`
5. Start menu is populated from `fileSystem.startMenu.getItems()`

This separates "which apps exist" (manifest) from "what appears on the desktop" (FileSystem), allowing the desktop to show only a curated set of icons while the start menu shows everything.

### Desktop (`js/desktop.js`)

Layered background model with two conceptual layers:

1. **Base Layer** — Solid `backgroundColor` on the desktop element + optional monochrome pattern overlay (`#sz-bg-pattern` div with tiled data URI from a tiny canvas rendered at pattern dimensions, 3x CSS scaling, `image-rendering: pixelated`)
2. **Content Layer** — One of:
   - **none** — no content, base layer shows through
   - **image** — `<img>` with configurable display modes:
     - **cover** (Stretch) — `object-fit: cover`, fills viewport
     - **contain** (Fit) — `object-fit: contain`, letterboxed
     - **fill** (Fill) — `object-fit: fill`, distorts to fill
     - **center** — natural size, centered via CSS transform
     - **tile** — hides `<img>`, uses CSS `background-image` with `repeat` on the desktop element
   - **slideshow** — Two alternating `<img>` elements (`#sz-background` and `#sz-background-alt`) with 50+ CSS/JS transition effects organized in categories (Subtle, Push & Cover, Wipe & Reveal, Shape, Exciting, Zoom & Spin, 3D-like, Effects) plus Random. Fisher-Yates shuffle when shuffle mode is on; shuffle also randomizes the starting image. **Persistent dual-slot cache**: two compressed JPEG data URIs (slots A/B) are kept in localStorage so the last-displayed image appears instantly on page reload — no VFS or mount-permission round-trip needed. Each tick transitions to the pre-loaded other slot, then resolves + compresses the next image into the freed slot in the background (ping-pong). Images are canvas-compressed to screen dimensions at JPEG quality 0.85 to stay within localStorage limits. Cache is invalidated when the source folder changes or background mode switches away from slideshow.
   - **video** — `<video>` element (`#sz-bg-video`) with `muted`, `loop`, `autoplay`, `playsinline`. Configurable playback rate. Graceful autoplay failure handling.
   - **online** — Cached URL from online services (Lorem Picsum, NASA APOD, Bing Daily, Giphy) rendered as image.

- Places desktop icons in a grid layout (CSS grid, auto-flowing top-to-bottom then left-to-right)
- Click on empty desktop area deactivates the focused window

### Taskbar (`js/taskbar.js`)

A bottom-anchored bar (default 35px, adapts to start button height) with:

- **Start button**: Skinned from WindowBlinds START.BMP (3-frame sprite: normal/hover/pressed). CSS `background-position` switches frames on hover and press. Taskbar height auto-adapts to the start button image height. Opens an XP-style two-column start menu.
- **Taskbar gradient**: Derived from the skin's `activeTitle`/`gradientActiveTitle` colors. Auto-contrast text color (white on dark taskbars, black on light) via luma calculation.
- **Window list**: One button per open (non-closed) window. Translucent buttons with CSS custom properties for bg/border/text colors set per-skin. Active window is highlighted. Clicking a minimized window's button restores it. Clicking the active window's button minimizes it. **Overflow handling**: when buttons exceed available width, the `.sz-overflow` class activates (scrollbar hidden, mouse wheel scrolls horizontally, `ResizeObserver` re-evaluates on resize). **Per-button context menu**: right-click a taskbar button for Close, Close All Windows, Close All of Same App (when multiple instances of the same app are open), plus window arrangement options (Cascade, Tile Horizontally/Vertically/Grid, Show Desktop).
- **System tray**: Clock showing time (HH:MM:SS), date, and ISO calendar week. Updates every second.

**Start menu (XP two-column layout):**

- Header: Blue gradient banner with user avatar and username
- Left column (white): **MRU view** (default) showing up to 6 most recently used apps, separator, and "All Programs" button. Seeds with Calculator, Notepad, Explorer on first boot.
- **All Programs view**: Click replaces left column with categorized program folders (Accessories, Entertainment, Games, Internet, System Tools). Hovering a category opens a **flyout submenu** to the right showing that category's apps. "Back" button returns to MRU view.
- Right column (beige): System items -- My Computer, My Documents, Control Panel, Task Manager, Search, Run
- Footer: Blue gradient strip with Log Off and Turn Off buttons
- MRU auto-updates when apps are launched (most recent at top, capped at 6)
- **Long lists:** a flyout taller than the space above the taskbar flows into columns (150-200 px each), so a whole category is visible at once. Only columns wider than the screen scroll sideways, which matters on phones.
- **Scrolling:** resting the mouse near the top or bottom edge of an overflowing list scrolls it, faster the closer to the edge, and sideways for a flyout in columns. Hovering the scroll arrows scrolls too, as on classic Windows. Fingers scroll as usual.
- **Touch:** a tap opens the menu and categories. Scrolling with a finger never opens or closes anything. A tap outside the menu closes it, and a tap elsewhere inside it folds the flyout away.

### Context Menu (`js/context-menu.js`)

Windows XP-style right-click context menus with nested submenus:

**Desktop context menu:**

- Arrange Icons By (submenu: Name, Size, Type, Auto Arrange)
- Refresh
- New (submenu: Folder, Shortcut, Text Document)
- Properties (opens Control Panel)

**Taskbar context menu:**

- Toolbars (submenu)
- Cascade Windows / Tile Windows Horizontally / Tile Windows Vertically / Tile Windows Grid
- Show the Desktop / Undo Minimize All
- Task Manager (launches hidden task-manager app)
- Properties

### Standalone App Bootstrap (`Applications/sz-app-bootstrap.js`)

Shared library included by each application. When an app's `index.html` is opened directly (not inside the OS iframe), the bootstrap:

1. Detects that `window.parent === window` (not in an iframe)
2. Extracts the app ID from the URL path
3. Redirects to the OS `index.html?app={appId}&maximized=1`
4. The OS auto-launches the app maximized after boot

Provides Windows DLL-like API namespaces for all OS communication:

- `SZ.Dlls.User32` -- window management (SetWindowText, DestroyWindow, MoveWindow, SetFrameless, MessageBox, GetSystemMetrics, RegisterWindowProc)
- `SZ.Dlls.Kernel32` -- VFS file operations (ReadFile, ReadAllText, ReadAllBytes, ReadUri, ReadValue, WriteFile, WriteAllBytes, WriteValue, WriteUri, FindFirstFile, DeleteFile, CreateDirectory, MoveFile, CopyFile, GetFileAttributes, GetCommandLine, MountLocalDirectory, UnmountDirectory, ListMounts, SearchOption)
- `SZ.Dlls.GDI32` -- system colors and fonts (GetSysColor, GetSysColorBrush, GetSystemFont)
- `SZ.Dlls.Shell32` -- app launching and special folders (ShellExecute, SHGetFolderPath, SHFileOperation, SHGetFileTypeAssociations)
- `SZ.Dlls.ComDlg32` -- file open/save dialogs (GetOpenFileName, GetSaveFileName, BrowseForFolder, ImportFile, ExportFile)
- `SZ.Dlls.Advapi32` -- settings/registry (RegQueryValue, RegSetValue)

### Zoom Control (`Applications/zoom-control.js`)

Shared reusable component providing a unified status-bar zoom UI across nine applications. Attaches `SZ.ZoomControl` to the global namespace.

**DOM created**: `<span class="sz-zoom-control">` containing a `-` button, range slider, `+` button, and editable text input.

**API**:
- `new SZ.ZoomControl(containerEl, { min, max, step, value, formatLabel, parseLabel, onChange, onZoomIn, onZoomOut })`
- `ctrl.value = n` -- programmatic update (does not fire onChange)
- `ctrl.destroy()` -- cleanup

**CSS**: Injected once via `:where()` selectors (zero specificity) using `--sz-color-*` theme variables. Apps can override styles without `!important`.

**Used by**: Spreadsheet, WordPad, Function Plotter, Markdown Editor, Notepad, Paint, Image Viewer, SVG Editor, Icon Editor.

### Shared UI Modules (`Applications/shared/`)

Extracted shared CSS and JS modules used by all applications. Apps include them via `<link>` and `<script>` tags before their own `styles.css` and `controller.js`. Shared CSS loads first so app-specific styles naturally override via cascade. Works on `file://` with no bundler.

**Ribbon** (`ribbon.css` + `ribbon.js`):

Provides the Office-style ribbon interface used by 10 apps. CSS defines QAT toolbar, tab bar, backstage overlay/sidebar, ribbon panels/groups, and button variants (large/small/format/check/radio). JS provides `SZ.Ribbon` class:

- `new SZ.Ribbon({ onAction })` -- auto-wires `.ribbon-tab[data-tab]` switching, `.ribbon-file-btn` → backstage, `.backstage-item[data-action]` / `.qat-btn[data-action]` / `.rb-btn[data-action]` → `onAction(action)`
- `selectTab(name)` -- programmatic tab switch
- `openBackstage()` / `closeBackstage()` -- programmatic backstage control

Used by: Notepad, Paint, WordPad, Spreadsheet, Markdown Editor, SVG Editor, Icon Editor, Explorer, E-Mail Signature Generator, Font Pairing Tool, Font Viewer.

**Menu Bar** (`menu.css` + `menu.js`):

Provides the classic menu bar interface used by ~30 apps. CSS defines `.menu-bar`, `.menu-item`, `.menu-dropdown`, `.menu-entry`, `.menu-separator`, and states (hover, checked, radio, disabled). JS provides `SZ.MenuBar` class:

- `new SZ.MenuBar({ onAction })` -- auto-wires menu open/close/hover-switch, dispatches `data-action` from `.menu-entry` clicks
- `closeMenus()` -- programmatic close

Used by: Calculator, Clock, Minesweeper, Solitaire, FreeCell, Spider Solitaire, Tetris, Snake, Breakout, Space Invaders, Asteroids, Pac-Man, JSON Viewer, Hex Editor, Diff Viewer, Regex Tester, Cron Visualizer, Subnet Calculator, Cookie Banner Generator, Gradient Generator, README Generator, QR Generator, Mock Data Generator, Image Viewer, Resume Builder, Color Picker, Display Tester, Function Plotter, Media Player, Web Browser, Archiver, Encryptor, Control Panel, Skin Tester, Task Manager, Metadata Viewer.

**Dialog** (`dialog.css` + `dialog.js`):

Provides modal dialog infrastructure used by ~42 apps. CSS defines `.dialog-overlay`, `.dialog`, `.dialog-title`, `.dialog-body`, `.dialog-buttons`. JS provides `SZ.Dialog` object:

- `SZ.Dialog.show(dialogId)` -- returns `Promise<string>` resolved with the `data-result` value of the clicked button
- `SZ.Dialog.close(dialogId)` -- programmatic close
- `SZ.Dialog.wireAll()` -- auto-wire all `.dialog-overlay` elements for click-outside-to-close

**Syntax Highlighter** (`syntax-highlighter.css` + `syntax-highlighter.js`):

Tokenizer with 19 language grammars extracted from Notepad. CSS defines 26 token color classes (`.sh-keyword`, `.sh-string`, `.sh-comment`, `.sh-number`, etc.). JS provides `SZ.SyntaxHighlighter` object:

- `highlightBlock(text, lang)` -- full text → highlighted HTML
- `highlightLine(text, rules)` -- single line → HTML with `<span class="sh-*">`
- `buildRules(lang)` -- returns `[{re, cls}]` array for a language
- `detectLanguage(filename)` -- filename → language key
- `escapeHtml(str)` -- HTML-entity escaping
- `LANG_NAMES` -- `{ js: 'JavaScript', py: 'Python', ... }`
- `EXT_TO_LANG` -- `{ js: 'js', py: 'python', ... }`

Languages: JavaScript, TypeScript, Python, HTML, CSS, JSON, XML, C/C++, Java, SQL, Markdown, Shell, PHP, Ruby, Perl, Go, Rust, C#, Plain Text.

Used by: Notepad (full editor highlighting), Mock Data Generator (JSON/SQL/XML output), Cookie Banner Generator (HTML/CSS/JS code export).

**Game Effects** (`game-effects.js`):

Shared visual effects library for canvas-based games. JS provides `SZ.GameEffects` object:

- `new ParticleSystem()` -- particle manager with `burst(x,y,count,opts)`, `trail(x,y,opts)`, `sparkle(x,y,count,opts)`, `confetti(x,y,count,opts)`, `update()`, `draw(ctx)`, `clear()`
- `new ScreenShake()` -- `trigger(intensity,duration)`, `update(dt)`, `apply(ctx)` (translates canvas context)
- `new FloatingText()` -- `add(x,y,text,opts)`, `update()`, `draw(ctx)`, `clear()` (score popups that float and fade)
- `drawGlow(ctx,drawFn,color,blur)` -- shadow-based glow wrapper (double-draw for intensity)

Used by: Snake, Breakout, Space Invaders, Asteroids, Pac-Man, Bomberman, Space Combat.

**Game Music** (`game-music.js`):

Procedural background music for the games, no sound files. A song is data - `{ id, style, bpm, root, scale, prog, swing, seed, layers }`. A song with a **style** (`house`, `trance`, `electro`, `dnb`, `dubstep`, `chip`, `synthwave`, `funk`, `epic`, `ambient`, and the 16-bit console styles `fm16calm`, `fm16`, `fm16war`) is *arranged*: the style brings tempo, sounds and drum kits and one of three forms, and the song runs forever in passes - the first opens with an intro, then groove, build-up (riser, snare roll speeding up, the filter opening, a held breath before the drop), drop (crash, full kit, supersaw hook, chord stabs, the band pumping against the kick) and breakdown. Every pass changes something - a new verse melody, sometimes new harmony, a longer groove, a second drop melody, a half-time drop, a key change - while the hook stays, so a song is recognisable without looping. Calm styles (`ambient`, `fm16calm`) never build or drop; song styles (`chip`, `synthwave`, `funk`, `epic`, `fm16`, `fm16war`) use verse, pre-chorus, chorus and bridge. The `fm16` family plays two-operator FM voices in the manner of the Mega Drive's YM2612 - slap bass, swelling brass, a vibrato lead, pads and metallic bells - with PSG square arpeggios that step down in volume per frame and a march kit with tom fills, as a calm, a song and a war arrangement, so one theme can follow a game from quiet work into battle. Melodies come from rhythm templates with step-wise contours and land on chord tones on strong beats. Instruments: supersaw, pluck, wobble, reese and sub basses, FM bass, brass, lead, pad and bell, the PSG square, bells, kick, snare, clap, closed and open hats, crash, toms and the riser; the band runs through a section filter, the kick's sidechain duck, a level per section and a glue compressor. A song without a style still plays as a plain loop exactly as before (`{ pad, bass, arp, lead, bells, drums }` layers, A A' B A' phrases). JS provides `SZ.GameMusic`:

- `play(song, opts)` -- start or crossfade to a song (`null` fades out); bars are scheduled ahead on the shared `SZ.GameAudio` context; `{ onBar: true }` switches on the next bar line instead, `{ from: 'build' }` enters the song at the first section of that name, `{ bar: n }` that many bars past it (the Rhythm Game rejoins a song after a pause); `schedule` gives the audio time the playing song started and which song it is, so a game can lock its clock to the music
- `setIntensity(0..1)` -- layers come in as it rises; at full intensity breakdowns are skipped and a groove jumps into a build-up and on into the drop
- `variant(theme, key)` -- a song of its own for a level (`key`): same style, a nearby key and tempo, its own progression, melody and arpeggio; the same object for the same key, so games can compare songs by identity
- `stinger(name)` -- a short phrase in the current key (`win`, `unlock`, `lose`, `level`, `rare`), rung as FM bells over an `fm16` song
- `enabled` / `toggle()` / `onChange(fn)` -- the music switch, remembered and shared by every game; the shared sound switch mutes it too
- `compose(song, bar, intensity, pos)` -- the notes of one bar, pure and deterministic; `planCycle`, `start`, `advance`, `sectionOf` expose the arranger, `position` where the player is (pass, section, bar)
- `render(song, seconds, intensity)` -- renders offline into a buffer with its peak and loudness (browsers), used by the browser test to check levels and save WAVs

Tests: `node sz/Applications/shared/tests/game-music.test.js` (arranger, sections, variants, every style scheduled on a stand-in audio context); `node sz/Applications/Games/e2e/run.js music` renders every style in a real browser, checks clipping and loudness and writes WAVs.

Used by every game: the Rhythm Game (its charts are the composed bars themselves), Tetris, Breakout, Bubble Bobble, Minesweeper, Cookie Clicker, Space Mining, Endless Runner, Snake, Pac-Man, Asteroids, Bomberman, Boulder Dash, Flappy Bird, Tower Defense, Dome Keeper, Space Combat, Space Invaders, Platformer, Physics Puzzle, Fantasy Puzzle, Cooking Game, Space Racing, Space Farming, Card Games, Fantasy Cards, Space Puzzle, Mind Puzzle, Illusion Puzzle and Tactical Realms.

**Game Goals** (`game-goals.js`):

The keep-coming-back layer, configured per game and saved under the game's own key (`sz-goals-<id>`), so no game's save format changes. `SZ.GameGoals.create({ id, title, accent, currency, pay(n), achievements, quests, tokens, cosmetics, cosmeticLabel, onEquip(id), twists, daily: { describe, start }, story, pause, resume })`:

- deeds grow lifetime statistics (`deed(kind, n)`, `record(stat, value)`); achievements unlock once and pay the game's own currency through `pay`
- three daily quests of different kinds, the same for everyone each day, and a day streak
- the six real-date festivals (Frostfall, Bloom Festival, Sunfest, Harvest Moon, Hollow Night, Starfall Eve) with a six-tier token track paying currency and a festival cosmetic
- cosmetics unlocked by deeds or festivals; `equip(id)` tells the game, which paints them
- a Daily recipe (seed and twist from the date) with today's best result (`dailyRecipe()`, `dailyResult(score)`)
- small unlock toasts and a Goals panel (Today, Achievements, cosmetics, Daily, Story) in plain DOM over the game's canvas; it pauses the game and keeps the keyboard while open

**Game Story** (`game-story.js`):

Story scenes over the paused game: letterboxed dialogue, a pixel portrait per speaker drawn from a few colours and a headpiece (or by the game), the lines typed out; a click, Space or Enter turns the page, Esc skips the scene. `SZ.GameStory.create({ id, cast, scenes, pause, resume })` - `play(key)` shows a scene once per save (`sz-story-<id>`), `replay(key)` from the Goals panel's Story tab.

Used by: Dome Keeper, Space Combat, Space Invaders, Platformer, Physics Puzzle, Fantasy Puzzle, Cooking Game, Space Racing, Space Farming and Card Games. Tests: `node sz/Applications/shared/tests/game-goals.test.js`; every game has an `e2e/<game>.e2e.js` scenario.

**Spell Check Core** (`spell-check-core.js`):

Shared dictionary-based spell checking extracted from WordPad and Presentations. JS provides `SZ.SpellCheckCore` class:

- `new SpellCheckCore({ storageKey, activeLanguage })` -- loads `SZ_DICT_EN`/`SZ_DICT_DE` globals, custom dictionary from localStorage
- `isWordMisspelled(word)` -- case normalization, number/acronym skip, custom dict check
- `levenshtein(a, b)` -- edit distance calculation
- `getSuggestions(word, max)` -- Levenshtein-sorted candidates (distance <= 2)
- `addToCustomDictionary(word)` / `removeFromCustomDictionary(word)` / `customWords`

Used by: WordPad, Presentations.

**Format Painter** (`format-painter.js`):

Shared format painter state machine extracted from all 3 Office apps. JS provides `SZ.FormatPainter` class:

- `new FormatPainter({ buttonEl, cursorTarget, cursorClass, activeClass, onCapture, onApply, onDeactivate })` -- wires click/dblclick on button, Escape to cancel
- `activate(sticky)` / `deactivate()` / `tryApply()` -- state transitions
- `isActive` / `isSticky` -- read-only getters
- Apps provide `onCapture()` → format data and `onApply(data)` callbacks

Used by: WordPad, Spreadsheet, Presentations.

**Color Palette** (`color-palette.css` + `color-palette.js`):

40-color Office-compatible color picker with recent colors. JS provides `SZ.ColorPalette` class:

- `new ColorPalette(containerEl, { storageKey })` -- builds 5x8 swatch grid + recent row
- `show(anchorEl, callback)` / `hide()` -- positioned popup
- "More Colors..." opens native `<input type="color">`
- Recent colors (last 10) persisted to localStorage

Used by: Spreadsheet, Presentations (shape fill/stroke/font colors, table borders).

**Font Picker** (`font-picker.js`):

Shared font family/size dropdown population. JS provides `SZ.FontPicker` class + `SZ.FONT_FAMILIES` + `SZ.FONT_SIZES`:

- `new FontPicker({ familySelectEl, sizeSelectEl, defaultFamily, defaultSize, onFamilyChange, onSizeChange })` -- populates existing `<select>` elements with 15 families and 16 sizes
- Font preview: each option's `style.fontFamily` set to its own typeface
- `family` / `size` getters/setters for programmatic updates

Used by: WordPad, Spreadsheet.

**Find & Replace** (`find-replace.js`):

Shared find/replace panel state machine. JS provides `SZ.FindReplace` class:

- `new FindReplace({ panelEl, callbacks })` -- wires elements via `data-fr` attributes
- `show(mode)` / `hide()` -- mode = 'find' or 'replace'
- `findNext()` / `findPrev()` / `replaceOne()` / `replaceAll()`
- `matchCount` / `currentMatch` -- read-only state
- `buildRegex(flags)` -- builds regex from search term with case/whole-word/regex options
- Apps provide callbacks: `search(term, opts)`, `highlightMatch(match)`, `replaceMatch(match, text)`, `replaceAll(term, text, opts)`

Used by: WordPad, Spreadsheet, Presentations.

**Border Picker** (`border-picker.css` + `border-picker.js`):

Shared border position/style/color picker. JS provides `SZ.BorderPicker` class + `SZ.BORDER_STYLES`:

- `new BorderPicker(containerEl)` -- builds position grid (7 positions) + style selector (7 styles) + color picker
- `show(anchorEl, callback)` / `hide()` -- positioned popup
- `static toCss(borderObj)` -- converts `{ style, color }` to CSS border string
- Uses `SZ.ColorPalette` for border color selection

Used by: Spreadsheet, Presentations (table borders).

### Pointer Handler (`js/pointer-handler.js`)

Unified input handling using `pointerdown` / `pointermove` / `pointerup`:

- **Window dragging**: Initiated by pointerdown on title bar. Uses `setPointerCapture` for reliable tracking. Moves the window element via `translate3d` for GPU-composited movement.
- **Window resizing**: Initiated by pointerdown on resize handles (8 zones: N, NE, E, SE, S, SW, W, NW). Cursor changes to appropriate resize cursor. Minimum window size enforced (200x100).
- **Icon selection**: Single-click selects, double-click launches.
- **Desktop rubber-band selection**: Click-drag on desktop draws selection rectangle, selects enclosed icons.

### Cursor Effects (`js/cursor-effects.js`)

Mouse cursor enhancements managed by the `CursorEffects` class:

- **Mouse shadow**: A semi-transparent dark silhouette of the cursor that follows with a slight offset (3px X/Y). Implemented as an absolutely-positioned div with a blurred, darkened cursor image. Toggled via settings.
- **Mouse trail**: A series of fading cursor images trailing behind the pointer as it moves. Each trail element is an absolutely-positioned div that fades from 0.4 opacity to near-zero. The number of trail elements is configurable (3-10). Positions are captured at 50ms intervals on `pointermove`.
- **Custom cursors**: Supports setting custom cursor images (PNG, CUR). When no custom image is set, a built-in SVG arrow is used for shadow/trail rendering.
- **Overlay container**: All effect elements live in a fixed, pointer-events-transparent `#sz-cursor-effects` div at z-index 99999.

Settings are stored in localStorage via `SZ.Settings`:
- `cursor.shadow` (boolean) -- enable/disable mouse shadow
- `cursor.trail` (boolean) -- enable/disable mouse trail
- `cursor.trailLen` (number) -- trail length (3-10 elements)

The Control Panel's Pointers tab provides checkboxes for shadow/trail and a slider for trail length, with a live preview area.

### Settings Persistence (`js/settings.js`)

User preferences stored in `localStorage`:

- `sz-skin` -- name of active skin
- `sz-subSkin` -- ID of active sub-skin / color scheme (empty string for default)
- `sz-background` -- JSON: `{ baseColor, pattern, sourceType, src, mode, slideshow, video, online }` (layered background settings)
- `sz-icon-pack` -- name of active icon pack
- `sz-cursor-theme` -- name of active cursor theme
- `sz-cursor.shadow` -- boolean: enable/disable mouse shadow effect
- `sz-cursor.trail` -- boolean: enable/disable mouse trail effect
- `sz-cursor.trailLen` -- number (3-10): mouse trail length
- `sz-behavior` -- JSON: `{ animations, edgeSnapping, taskbarPosition, taskbarAutoHide, doubleClickSpeed }`
- `sz-icon-layout` -- serialized icon positions (if user rearranged)
- `sz-window-prefs` -- per-application last-used size/position
- `sz-ss-a` / `sz-ss-b` -- JPEG data URIs for the two slideshow cache slots (A/B ping-pong)
- `sz-ss-front` -- `'a'` or `'b'`: which cache slot is the currently displayed image
- `sz-ss-idx` -- last-shown image index (for resume on reload)
- `sz-ss-dir` -- source folder path (cache invalidation key)

---

## Skin Format Reference

See [docs/skin-format-reference.md](docs/skin-format-reference.md) for the comprehensive specification covering WBA, WSZ, UIS1, UIS1+, UIS2, compound skins (SSD/SSS), and the SZ native skin.js format.

### UIS File Structure (Summary)

The `.uis` file is a plain-text INI file with these sections:

```ini
[TitlebarSkin]
SkinName=Luna Extended
SkinAuthor=scratch
AuthorsURL=http://...
AuthorEmail=author@example.com
WBVer=200                          ; WindowBlinds version (200 = v2.0)

[Personality]
; Frame images (paths relative to skin folder)
Top=frametop.bmp
Left=frameleft.bmp
Right=frameright.bmp
Bottom=framebottom.bmp

; Optional transparency masks
TopMask=frametopmask.bmp
LeftMask=frameleftmask.bmp
RightMask=framerightmask.bmp
BottomMask=framebottommask.bmp

; 9-slice parameters (pixels)
TopTopHeight=10                    ; Height of top row in top frame image
TopBotHeight=10                    ; Height of bottom row in top frame image
LeftTopHeight=20                   ; Top section of left frame
LeftBotHeight=20                   ; Bottom section of left frame
RightTopHeight=20
RightBotHeight=20
BottomTopHeight=6
BottomBotHeight=6

; Stretch vs tile (0=tile, 1=stretch)
TopStretch=1
LeftStretch=1
RightStretch=1
BottomStretch=1

; Animation frames per direction (1 = static)
TopFrame=2                         ; Image width / TopFrame = single frame width
LeftFrame=2
RightFrame=2
BottomFrame=2

; Title text positioning
TextAlignment=0                    ; 0=left, 1=center, 2=right
TextShift=20                       ; Horizontal offset (px)
TextShiftVert=4                    ; Vertical offset (px)
TextRightClip=80                   ; Reserve space for buttons (px)

; Button behavior
ButtonCount=18
MouseOver=1                        ; Hover effects enabled
TripleImages=1                     ; 6-state buttons (2 rows x 3 cols)

; Title text colors (RGB 0-255)
ActiveTextR=255
ActiveTextG=255
ActiveTextB=255
InactiveTextR=180
InactiveTextG=180
InactiveTextB=180

; Features
UsesTran=0                         ; Uses transparency masks
RollupSize=26                      ; Height when rolled up (px)

[Button0]
ButtonImage=close.bmp
XCoord=25                          ; Offset from aligned corner
YCoord=4                           ; Offset from top
Align=1                            ; 0=left, 1=right
Action=0                           ; 0=close, 1=max, 2=min, 22=max/restore
Visibility=31                      ; 5-bit mask (see below)

[Button1]
; ... more buttons ...

[Colours]                          ; All 29 Windows system colors (space-separated RGB)
Scrollbar=210 225 249              ; Scrollbar track background          -> --sz-color-scrollbar
Background=15 92 190               ; Desktop background                  -> --sz-color-background
ActiveTitle=0 82 222               ; Active title bar gradient start     -> --sz-color-active-title
InactiveTitle=72 111 177           ; Inactive title bar gradient start   -> --sz-color-inactive-title
Menu=238 237 227                   ; Menu/toolbar background             -> --sz-color-menu
Window=255 255 255                 ; Window/input background             -> --sz-color-window
WindowFrame=127 157 185            ; Window border/frame                 -> --sz-color-window-frame
MenuText=0 0 0                     ; Menu text                           -> --sz-color-menu-text
WindowText=0 0 0                   ; Window/body text                    -> --sz-color-window-text
TitleText=255 255 255              ; Active title bar text               -> --sz-color-title-text
ActiveBorder=238 237 227           ; Active window border fill           -> --sz-color-active-border
InactiveBorder=238 237 227         ; Inactive window border fill         -> --sz-color-inactive-border
AppWorkspace=112 145 224           ; MDI/workspace background            -> --sz-color-app-workspace
Hilight=49 106 197                 ; Selection/highlight background      -> --sz-color-highlight
HilightText=255 255 255            ; Selection/highlight text            -> --sz-color-highlight-text
ButtonFace=238 237 227             ; Button/control face color           -> --sz-color-button-face
ButtonShadow=202 198 175           ; Button shadow (3D bottom-right)     -> --sz-color-button-shadow
GrayText=202 198 175               ; Disabled/grayed text                -> --sz-color-gray-text
ButtonText=0 0 0                   ; Button label text                   -> --sz-color-button-text
InactiveTitleText=189 204 228      ; Inactive title bar text             -> --sz-color-inactive-title-text
ButtonHilight=255 255 255          ; Button highlight (3D top-left)      -> --sz-color-button-highlight
ButtonDkShadow=128 128 128         ; Button dark shadow (outer edge)     -> --sz-color-button-dark-shadow
ButtonLight=250 250 245            ; Button light edge                   -> --sz-color-button-light
InfoText=0 0 0                     ; Tooltip text                        -> --sz-color-info-text
InfoWindow=255 255 225             ; Tooltip background                  -> --sz-color-info-window
ButtonAlternateFace=242 240 240    ; Alternate button face               -> --sz-color-button-alt-face
HotTrackingColor=0 0 255           ; Hot-tracked links/items             -> --sz-color-hot-tracking
GradientActiveTitle=0 0 255        ; Active title gradient end           -> --sz-color-gradient-active-title
GradientInactiveTitle=192 192 192  ; Inactive title gradient end         -> --sz-color-gradient-inactive-title

[Font0]
FontName=Trebuchet MS
FontHeight=19
FontWeight=600                     ; 400=normal, 700=bold
AntiAlias=1

[Buttons]                          ; Form control widgets (NOT window title bar buttons)
CheckButton=checkbox.bmp           ; Checkbox sprite (states: unchecked/checked x normal/hover/pressed)
CheckButtonMask=checkboxm.bmp      ; Optional alpha mask
RadioButton=radio.bmp              ; Radio button sprite (states: unselected/selected x normal/hover/pressed)
Bitmap=buttons.bmp                 ; Push button 9-slice sprite (states in horizontal strip)
BitmapMask=buttonsm.bmp            ; Optional alpha mask
TopHeight=3                        ; 9-slice top cap (px)
BottomHeight=3                     ; 9-slice bottom cap (px)
LeftWidth=3                        ; 9-slice left cap (px)
RightWidth=3                       ; 9-slice right cap (px)
MouseOver=1                        ; Hover state enabled
FrameCount=5                       ; Number of state frames in push button sprite
Tile=0                             ; 0=stretch, 1=tile the middle section
NormalFont=0                       ; Font style index for normal state
PressedFont=0                      ; Font style index for pressed state
DisabledFont=0                     ; Font style index for disabled state
FocusFont=2                        ; Font style index for focused state
MouseOverFont=2                    ; Font style index for hover state

[ComboButton]                      ; Dropdown/combo box button
Image=combo.bmp
LeftWidth=1
RightWidth=1
TopHeight=1
BottomHeight=1
MouseOver=1
Tile=0
```

### 3-Zone Frame Rendering

Each frame direction image contains animation frames stacked in the image. **TOP/BOTTOM** borders stack frames **vertically** (divide image height by frameCount). **LEFT/RIGHT** borders stack frames **horizontally** (divide image width by frameCount).

Each extracted frame is then split into 3 zones:

```
Horizontal border (TOP or BOTTOM):
 Frame extracted from sprite sheet, e.g., 220px wide x 28px tall
 TopTopHeight=10 (Zone A), TopBotHeight=10 (Zone C)

 [Zone A: 10px] [Zone B: 200px tiled/stretched] [Zone C: 10px]
  fixed left        fills remaining width         fixed right

Vertical border (LEFT or RIGHT):
 Frame extracted, e.g., 7px wide x 197px tall
 LeftTopHeight=20 (Zone A), LeftBotHeight=20 (Zone C)

 [Zone A: 20px]   <- fixed top
 [Zone B: 157px]  <- fills remaining height (tiled or stretched)
 [Zone C: 20px]   <- fixed bottom
```

The renderer uses canvas to extract each zone from each animation frame, then applies them as **CSS multiple backgrounds** (3 layers per element). Only `background-image` changes during animation; position/size/repeat remain static. On `file://` where canvas taints, falls back to a single repeating background.

### Button State Layout

When `TripleImages=1`, each button image contains a 3x2 grid:

```
[Normal      ] [Hover      ] [Pressed      ]   <- Active window
[Normal-Inact] [Hover-Inact] [Pressed-Inact]   <- Inactive window
```

When `TripleImages=0`, single row:

```
[Normal] [Hover] [Pressed]
```

State width = image width / 3. State height = image height / (tripleImages ? 2 : 1).

### Button Visibility Bitmask

5-bit mask controlling when a button is visible:

| Bit | Value | Window State      |
| --- | ----- | ----------------- |
| 0   | 1     | Normal (restored) |
| 1   | 2     | Minimized         |
| 2   | 4     | Maximized         |
| 3   | 8     | Rolled up         |
| 4   | 16    | Not maximized     |

`Visibility=31` (all bits) = always visible. `Visibility=20` (bits 2+4) = visible when maximized or not-maximized = always, but used with paired buttons. Common patterns: close button = 31, maximize = 19 (show when normal/rolled/not-maximized), restore = 4 (show only when maximized).

---

## Feature List

### Core Desktop

- [x] ~~Original 2004 implementation~~ (archived)
- [x] Desktop surface with layered background system: solid color base + optional monochrome pattern overlay + content layer (image/slideshow/video/online). Image modes: cover, contain, fill, center, tile
- [x] Desktop icon grid (auto-layout, top-to-bottom then left-to-right)
- [x] Desktop icon double-click to launch application
- [x] Desktop icon single-click to select
- [x] Desktop right-click context menu (XP-style with Arrange Icons, Refresh, New, Properties → opens Display Properties to Desktop tab)
- [x] Desktop icon drag-and-drop repositioning (free-form placement, positions saved to localStorage)
- [ ] Rubber-band selection of multiple icons on desktop
- [x] Taskbar with skinned window list buttons (translucent white on Luna gradient)
- [x] Taskbar clock with seconds, date, and ISO calendar week (updates every 1s)
- [x] Taskbar right-click context menu (Cascade/Tile, Show Desktop, Task Manager, Properties → opens Display Properties to Taskbar tab)
- [x] Taskbar auto-hide mode (configurable via Display Properties Taskbar tab)
- [x] Cascade Windows (diagonal offset arrangement via taskbar context menu)
- [x] Tile Windows Horizontally (stack windows vertically via taskbar context menu)
- [x] Tile Windows Vertically (side-by-side arrangement via taskbar context menu)
- [x] Skinned start button (from WindowBlinds START.BMP, multi-frame hover/pressed states)
- [x] XP-style two-column start menu with MRU (Most Recently Used) apps, "All Programs" with categorized flyout submenus
- [x] MRU tracking: recently launched apps appear at top of start menu, auto-updated on launch
- [x] All Programs flyout: categorized program folders (Accessories, Games, Entertainment, Internet, System Tools) with hover submenus
- [x] Small icons mode in start menu (configurable via Display Properties Taskbar tab)
- [x] OS-level common file dialogs (Open/Save As) used by Notepad, Paint, WordPad, Image Viewer, Markdown Editor, Hex Editor, Spreadsheet
- [x] Boot screen overlay during initial skin/asset loading
- [x] Boot screen: pure CSS fallback animation (pulsing SZ logo, bouncing dots, progress bar)
- [ ] Boot screen: animated GIF mode
- [ ] Boot screen: BMP/PNG frame sequence mode at configurable FPS
- [x] Skin image pre-loading with progress reporting during boot
- [x] SEO metadata on all pages (meta descriptions, Open Graph, Twitter Cards, JSON-LD, noscript fallback, robots.txt, sitemap.xml, llms.txt)
- [x] SEO-optimized app pages (hidden structured content divs with H1, description, and feature lists, removed by JavaScript at runtime for zero visual impact)

### Window Manager

- [x] Create windows with unique HWND identifiers
- [x] Cascading window placement (offset each new window by 32px)
- [x] Z-order stack with bring-to-front on focus
- [x] Click on desktop deactivates focused window
- [x] Active/inactive title bar distinction (colors from skin)
- [x] Window state: normal
- [x] Window state: minimized (with taskbar button to restore)
- [x] Window state: maximized (fills desktop area above taskbar)
- [x] Window state: closed (removed from DOM and registry)
- [x] Window close: instant removal (no animation, Windows XP style)
- [x] Window minimize: shrink/fade animation toward taskbar button
- [x] Window restore from minimize: expand from taskbar button position
- [x] Window maximize: grow animation with opacity flash
- [x] Window restore from maximize: shrink animation with opacity flash
- [x] Animations toggle in Control Panel (Taskbar > Effects) stored in localStorage
- [ ] Edge snapping (drag to left/right/top edge)
- [x] Minimum window size enforcement (200x100)

### Window Interaction

- [x] Title bar drag to move (pointer capture, GPU-composited via translate3d)
- [x] 8-direction resize handles (N, NE, E, SE, S, SW, W, NW)
- [x] Appropriate cursor on resize handles
- [x] Title bar double-click to maximize/restore toggle
- [x] Window button: close
- [x] Window button: minimize
- [x] Window button: maximize / restore toggle
- [x] Frameless window mode (app-requested via SetFrameless API, hides all chrome)
- [x] Button hover highlight (from skin states)
- [x] Button pressed state (from skin states)

### Skin System

- [x] Load UIS skin from folder (fetch .uis + resolve image paths)
- [x] Parse UIS INI format into skin object
- [x] 9-slice frame rendering from skin frame images
- [x] Frame stretch vs. tile modes
- [x] Multi-frame images (extract first frame by dividing width/height)
- [x] Title bar text positioning (alignment, shift, right clip)
- [x] Title bar font from skin (family, size, weight)
- [x] Active/inactive title text colors from skin
- [x] Button positioning (left-aligned and right-aligned)
- [x] Button visibility by window state (bitmask)
- [x] Button action mapping (close, minimize, maximize, restore, toggle)
- [x] Maximize button shows restore icon when window is maximized (uses second Action=22 base button)
- [x] 3-state buttons (normal, hover, pressed)
- [x] 6-state buttons (3 states x active/inactive)
- [x] Skin color scheme applied as CSS custom properties
- [x] Canvas taint fallback for file:// (CSS-only frame rendering when canvas.toDataURL fails)
- [x] Switch skin at runtime (re-render all open windows via Control Panel)
- [ ] Load WBA archive via file picker (WASM unrar, extract UIS + images to blob URLs)
- [x] 21 bundled skins extracted from original WindowBlinds archives (LUNAX, AQUARIUM, APOLLO, APPLIED SCIENCE, BLUECURVE, CYRIX, DINKSDX_BLUE, G-POD, IRIXOS, LCARS, LCARS TERMINAL COMPANION, LINUX, MACOSXDP2, MACOSXSERVER, MDNATURE, MOREWINDOWS, NEWTECH, WIN10, WIN98, WINDOWSXL, XPNATURE)
- [x] Self-registering skin.js files (skins register on SZ.skins namespace, carry full UIS INI data)
- [x] Complete skin data for all 17 skins: full 29-color palettes, fonts, taskButton/progressBar/tabControl sections, fixed TGA→BMP references, sub-skin color variants (LCARS Red/Blue/Green, LUNAX Blue/Olive/Silver/Royale, BLUECURVE Blue/Green/Red, DINKSDX_BLUE Blue/Graphite/Green, XPNATURE Forest/Autumn/Ocean)
- [x] Skin registry with getSkin/getAvailableSkins API
- [x] Animated window frames (CSS @keyframes-driven, no setInterval)
- [x] 9-cell window frame grid (nw/n/ne/w/c/e/sw/s/se) with 5-column CSS grid and extension columns for wide corner zones
- [x] 3-zone border model (Zone A fixed start, Zone B tiled/stretched middle, Zone C fixed end)
- [x] Corner extension columns (nw-ext/ne-ext) allow corners wider than side borders (e.g. AQUARIUM: 52px corner vs 7px border)
- [x] Magenta transparency (usestran=1: RGB(255,0,255) replaced with transparent)
- [x] Mask BMP support (greyscale alpha masks for smooth edges)
- [x] Sub-skin / color scheme support (skins define color variants via `subSkins` array; user selects via Control Panel dropdown; choice persisted to localStorage; window frame BMP images recolored via CSS mix-blend-mode overlay)

### Theme Engine (Application Control Theming)

- [x] Generate CSS stylesheet from skin's color palette (29 Windows system colors as custom properties)
- [x] Style body with `COLOR_BTNFACE` background, `COLOR_WINDOWTEXT` text, skin font family/size
- [x] Style push buttons with 3D border effect (outset/inset) via `:where()` zero-specificity selectors
- [x] Style text inputs, textareas, selects with sunken border effect and `COLOR_WINDOW` background
- [x] Style checkboxes and radio buttons via `accent-color` matching `COLOR_HIGHLIGHT`
- [x] Style labels with skin font and `COLOR_BTNTEXT` color
- [x] Style fieldsets and legends with skin border colors
- [x] Style tables (th with `COLOR_BTNFACE`, td with borders) for data grid appearance
- [x] Style horizontal rules with 3D etched effect (shadow + highlight)
- [x] Style progress bars with `COLOR_HIGHLIGHT` value color
- [x] Style range/slider inputs with `accent-color`
- [x] Style scrollbars with skin colors (Webkit pseudo-elements + Firefox scrollbar-color)
- [x] Style focus ring (dotted outline), selection highlight, disabled state from skin colors
- [x] Style links with skin's hot-tracking color
- [x] Apply skin fonts to form controls
- [x] Inject theme `<style>` into each application iframe on load
- [x] Re-inject into all open iframes instantly on skin change
- [x] Fallback to pure color-based CSS when skin lacks control BMPs
- [ ] Canvas-based BMP slicing for control state extraction (load BMP, cut states, export as data URLs)
- [ ] Style push buttons via skin's BUTTONS.BMP (9-slice with states)
- [ ] Style checkboxes via skin's CHECK.BMP sprite (unchecked/checked x normal/hover/pressed)
- [ ] Style radio buttons via skin's RADIO.BMP sprite
- [ ] Style combo/select dropdowns via skin's COMBOBUTTON.BMP
- [ ] Apply cursor theme CSS to all elements
- [x] Theme the main document (taskbar, context menus, desktop UI) with same custom properties

### Application System

- [x] Application manifest (manifest.js) defines available apps (IIFE, sets SZ.manifest)
- [x] Desktop icons managed by FileSystem (only My Computer + Recycle Bin by default)
- [x] Start menu populated from FileSystem (all non-hidden apps)
- [x] Applications loaded as same-origin iframes in window content area (`type: "iframe"`)
- [x] Hosted app.js mode: IIFE exports `Application` class, rendered directly in window DOM (`type: "hosted"`)
- [x] Application-to-desktop postMessage API (setTitle, close, resize, setFrameless, launchApp, getWindows)
- [x] Desktop-to-application postMessage API (settings, windowList)
- [x] Singleton enforcement (optional per-app, prevents duplicate windows)
- [x] Per-app default window dimensions from manifest
- [x] Standalone mode bootstrap (auto-redirect to OS with ?app=id&maximized=1) — all apps include bootstrap
- [x] Auto-launch app from URL parameter (?app=appId&maximized=1)
- [x] Theme CSS injected into app iframes automatically
- [x] Windows DLL-like API (`SZ.Dlls.User32`, `Kernel32`, `GDI32`, `Shell32`, `ComDlg32`, `Advapi32`) — familiar Win32 naming for all OS operations
- [x] WindowProc dispatch (`RegisterWindowProc`) — apps receive `WM_THEMECHANGED`, `WM_SETTINGCHANGE`, etc.
- [x] Browser-native file import/export API (`ComDlg32.ImportFile()`/`ComDlg32.ExportFile()`) for binary formats
- [x] Centralized `SendMessage` with requestId + timeout — replaces per-app `vfsSend()` wrappers
- [x] Win32 constants exposed on window scope (`WM_CLOSE`, `MB_YESNO`, `IDOK`, `COLOR_WINDOW`, etc.)
- [x] `GetCommandLine()` for reading URL parameters on startup (file associations, deep linking)
- [x] File type associations in manifest (`fileTypes` array per app, specificity-based matching)
- [x] `sz:shellExecute` handler — opens files with correct app based on extension
- [x] MessageBox dialog (`showMessageBox`) with XP-style icon/button/caption rendering
- [x] System metrics query (`GetSystemMetrics`) for screen/work area dimensions
- [x] Registry-like settings API (`Advapi32.RegQueryValue/RegSetValue`) with WM_SETTINGCHANGE broadcast
- [x] MVC app structure — each app split into index.html (loader + template), styles.css, controller.js
- [ ] Desktop icons resolved via icon pack (iconName -> pack lookup -> fallback)

### Built-in Applications

System apps (hosted / app.js -- require OS runtime):
- [x] Explorer: FilePilot-inspired file manager with Office-style ribbon UI (QAT, Home/View tabs, File backstage), multi-pane layout (split right/bottom, resizable splitters, drag-and-drop arrangement with blue drop-zone previews), navigation tabs with independent state per pane, three view modes (Icons/Details/Tiles), sortable columns with resize and column filter icons, preview pane with prev/next navigation and zoom controls, sidebar with six collapsible sections (Recents, Bookmarks, Quick Access, Storage with usage bars, Places, Tree) and filter input, VFS operations (new folder/file, delete, rename, copy, move, cut/paste), breadcrumb path bar with autocomplete, enhanced search with scope toggle and detail-format results, command palette (Ctrl+Shift+P), GoTo dialog (Ctrl+P/F4), bulk rename with pattern tokens, expand folder mode (Ctrl+E), view filtering (files/folders/both + folders-first), display toggles (hidden files, extensions, highlight recents), options dialog (font/spacing/zoom/default view), type-ahead file selection, arrow key navigation (Up/Down/Left/Right with grid-aware column stepping, Shift+arrow for extend selection), Home/End jump to first/last, PageUp/PageDown, Alt+Enter for properties, save/load layout persistence, directory change watching, folder size calculation, drag-and-drop between panes (move by default, Ctrl to copy) and from OS into VFS, upload/download files, mount/unmount local folders, context menu enhancements (Open with, Copy as Path, New Folder from Selection, Add to Bookmarks), rich status bar with load time and scroll percentage, persisted settings via registry. Also browses SZ runtime object tree (read-only mode)
- [x] Task Manager: Applications tab with multi-select (Ctrl+Click toggle, Shift+Click range select, batch End Task with count badge) + Performance tab with real event-loop lag, NT-style canvas graphs
- [x] Control Panel: Display Properties dialog with Themes (preset theme combos), Appearance (skin switching, color swatch previews, auto-scroll to current, sub-skin dropdown), Desktop (layered background: base color + pattern overlay + content source [None/Image/Slideshow/Video/Online], pattern editor with pixel grid and presets, slideshow with transitions, video background, online wallpaper services), Pointers (mouse shadow, mouse trail, trail length slider with live preview), and Taskbar (auto-hide, show clock, clear MRU) tabs
- [x] About: Tabbed dialog (General/System/Credits) with version info, data-privacy notice (local-storage-only warning with data-persistence explanation), system details (resolution, memory, browser, skin, storage usage), credits (author with GitHub link, Stardock, TidyTabs, AquaSnap, Winamp inspirations), license (free for personal/educational use, contact for commercial/corporate PID), donation appeal with clickable PayPal heart, OK/Escape/Enter to close, copy-to-clipboard, animated logo
- [x] Properties: Hosted app (first `type: "hosted"` app) — file/folder properties dialog launched from Explorer context menu via `Shell32.ShellExecute`. Shows General tab instantly (name, path, type, size, modified, location), defers metadata parsing to background promises by dynamically loading parser scripts on demand. For VFS files, parses metadata and adds category tabs (same parsers as Metadata Viewer). For VFS folders, computes item count and total size. Includes "Open in Metadata Viewer" button. Multiple instances supported (non-singleton). Accesses OS services via `SZ.os` (kernel for VFS reads, windowManager for close, appLauncher for launching Metadata Viewer). Theme-aware via CSS custom properties.
- [ ] Convert Explorer, Task Manager, About from iframe to hosted app.js format

User apps (iframe / index.html -- can run standalone):
- [x] Data Encryption: XOR cipher with hex encoding, key validation, swap/copy/clear buttons, error handling for malformed hex input, themed with skin colors
- [x] Calculator: Classic calc.exe look with Standard, Scientific (sin/cos/tan/log/exp/pow/factorial/constants), and Programmer (hex/dec/oct/bin, bitwise ops, bit-length selector) modes, memory functions, keyboard support, themed
- [x] Notepad: Notepad2-style text editor with Office-style ribbon UI (QAT, File backstage, Home/View tabs), syntax highlighting (JS, HTML, CSS, JSON, XML, Markdown, Python, SQL, C/C++, Java, Rust, Go, Ruby, PHP, Perl, YAML, TOML, INI, batch/shell), line numbers, current-line highlight, long line marker, bracket matching, auto-indent, zoom (Ctrl+scroll + ribbon/status bar slider), configurable tab width/spaces, word wrap toggle, whitespace/line-ending visualization, Find/Replace panel with regex/case/whole-word, Go To Line, multiple encoding support (UTF-8/ASCII/Latin-1), line ending detection (CRLF/LF/CR), Font dialog, VFS integration, undo/redo, dirty tracking, print support, status bar (Ln/Col/selection/encoding/EOL/INS mode/language/zoom slider), code folding (brace-based fold region detection with gutter markers, click to toggle, fold badges showing hidden line count, dimmed folded content), minimap (canvas-rendered document overview with viewport indicator, click to navigate, toggle from View tab), line bookmarks (Ctrl+F2 toggle, F2/Shift+F2 navigation, visual dot indicators in gutter, clear all), persistent settings (all editor preferences saved to localStorage and restored on load), drag-and-drop file open (drop files onto editor with visual overlay feedback, FileReader text loading with automatic language detection), sort lines (ascending/descending/case-insensitive/numeric with remove duplicates option, dialog with radio buttons), convert case (UPPERCASE/lowercase/Title Case/Sentence case/tOGGLE cASE operating on selection or full text), text statistics dialog (characters with/without spaces, words, lines, sentences, paragraphs, average word length, longest line, unique words), auto-complete (document word list with prefix matching, dropdown at caret, arrow key navigation, Tab/Enter accept, 200ms debounce), split view (top/bottom pane split with synced content, draggable splitter divider, disables minimap when active)
- [x] Minesweeper: Classic game with beginner/intermediate/expert/custom difficulty, flood fill, chording, LED counters, timer, Marks (?) toggle, best times persisted to localStorage, proper dialogs for custom field and best times, reveal cascade ripple (distance-based staggered animation), mine explosion effects (screen shake, shockwave ring, staggered mine reveal, particle burst), win confetti celebration (canvas overlay with falling colored rectangles), flag plant bounce animation, smiley button polish (scale transition + bounce on new game)
- [x] Paint: Paint.NET-class bitmap editor with Office-style ribbon UI (QAT, File backstage, Home/Image/Adjustments/Effects/View tabs), full layer system (add/delete/reorder/duplicate/merge/flatten, per-layer opacity and 12 blend modes, visibility toggles, thumbnail panel), mask-based selection (rectangular, lasso, magic wand with tolerance, add/subtract/intersect modes, marching ants, copy/cut/paste/paste-as-layer), 16 drawing tools (pencil, line, rectangle, ellipse, rounded-rect, polygon, bezier, eraser, flood fill, gradient, text, eyedropper, clone stamp, blur brush, sharpen brush, airbrush), image adjustments with live preview dialogs (brightness/contrast, hue/saturation, levels, invert, grayscale, sepia, auto levels), 26 effects with live preview in 4 ribbon groups -- Basic (Gaussian blur, sharpen, noise, pixelate, edge detect, emboss), Blurs (motion blur, radial blur, surface blur, box blur, median filter, unsharp mask), Distort (swirl, spherize, ripple, polar coordinates, frosted glass), Stylize (oil painting, posterize, threshold, solarize, relief, pencil sketch, vignette, halftone, crystallize), 28-color palette with FG/BG swap, brush size 1-100px, fill mode/brush shape/gradient mode selectors, 30-step per-layer undo/redo, image operations (flip H/V, rotate CW/CCW/180, resize, canvas size, crop to selection), 43 resamplers (nearest, box, bilinear, hermite, cosine, bicubic, Mitchell-Netravali, Catmull-Rom, B-Spline 2/3/5/7/9/11, Gaussian, Spline16/36/64, Lanczos 2/3/4, Blackman/Hann/Hamming/Kaiser/Triangular/Welch/Nuttall/Blackman-Nuttall/Blackman-Harris/Flat-Top/Bartlett-Hann/Bohman/Power-of-Cosine/Tukey/Poisson/Hanning-Poisson/Cauchy windowed sinc, Schaum 2/3, o-Moms 3/5/7) and 27 pixel-art scalers, auto-correction (auto-deskew via projection profile, auto-rotate via edge histogram, auto-keystone via perspective warp with DLT solver), zoom (1x-8x via Ctrl+scroll/slider/ribbon, pixel grid toggle, pan tool), VFS integration via common file dialog (open/save/export PNG/JPG)
- [x] Terminal: Multi-shell terminal with shell selector dropdown. **cmd.exe** mode: full batch interpreter with IF/FOR/GOTO, variables, pipes, redirection, 40+ commands. **bash** mode: 50+ built-in commands (ls/grep/sed/awk/sort/cut/tr/wc/etc.), variable expansion ($VAR, ${VAR:-default}, ${#VAR}), command substitution ($(...) and backticks), pipes/redirects/logic chains, globbing, control flow (if/for/while/case), functions, aliases, tab completion, colored prompt, .sh script execution. Both shells share VFS integration, command history (up/down arrows), themed output
- [x] Tetris: Classic Tetris with SRS rotation, 7-bag randomizer, ghost piece, hold queue, next-3 preview, scoring with levels/combos/T-spins, persistent high scores, keyboard controls, enhanced line clear effects (sparkle + dissolve animation, DOM particle burst), screen shake (hard drop + line clear with intensity scaling), floating score popups (rainbow text for Tetris), piece lock flash (glow pulse), level up effects (LED flash, border pulse, overlay text)
- [x] Media Player: Audio/video player with playlist, visualization (bars/wave/circular), transport controls, volume/seek, shuffle/repeat modes, skin-themed chrome, compact mode with Winamp classic skin support (.wsz files parsed from ZIP with BMP sprite rendering), Winamp skin selector for browsing VFS skins, streaming URL support
- [x] Solitaire: Klondike solitaire with canvas-rendered cards (suit symbols, no external assets), 7 tableau columns, 4 foundations, stock/waste, drag-and-drop, auto-complete with animated card slides, draw-1/draw-3 modes, undo, timer/move counter, enhanced win animation (bouncing cards with rotation, color trails, firework particle bursts with glow), smooth card move animation (easeOutCubic slide to foundation with sparkle landing), card flip animation (horizontal scale flip when revealing face-down cards), stock draw animation (slide + flip from stock to waste with stagger)
- [x] Image Viewer: Image viewer/browser with zoom (Ctrl+scroll), rotate CW/CCW, fit-to-window, previous/next navigation through VFS directory, toolbar and status bar, opens images via common file dialog
- [x] WordPad: Rich text editor with Office-style ribbon UI (QAT, File backstage, Home/Insert/Page Layout/View/Review tabs), contentEditable, formatting (bold/italic/underline/strikethrough, font family/size, alignment, lists, indent, text/highlight color), visual styles gallery (10 built-in styles with preview tiles, right-click modify, custom styles with localStorage persistence, replaces dropdown), page setup (size/orientation/margins), print/web/outline layout views, dynamic zoom (Page Width/Whole Page/Two Pages), VFS integration via common file dialog, native DOCX as default save format with enhanced round-trip (custom OOXML parser via JSZip + DOMParser for import, full `buildDocxPackage()` export with images/tables/lists/hyperlinks/bookmarks/headers/footers/endnotes/field-codes/watermarks/tab-stops/paragraph-flow/table-styles/docProps), RTF import/export (custom parser/generator), PDF export (via browser print dialog), image resize handles (8-handle overlay with pointer capture, proportional/free aspect ratio) and text wrapping (inline/square-left/square-right/tight/behind/front with popup menu), image crop tool (8-handle crop overlay with shading, clip-path inset application), comments system (sidebar panel, add/delete/navigate/reply with threaded display, DOCX round-trip via word/comments.xml), track changes (insertion/deletion tracking with MutationObserver + keydown intercept, accept/reject individual/all, Show Markup toggle, DOCX round-trip via w:ins/w:del), table of contents (auto-generated from h1-h6 with hierarchical numbering, dotted leaders, clickable entries, debounced auto-update), footnotes (inline superscript references, auto-renumbering, bottom container), endnotes (inline superscript roman numeral references, auto-renumbering, document-end container, DOCX round-trip via word/endnotes.xml), multi-level lists (CSS counters for 3-level numbering: 1./1.1/1.1.1, Tab/Shift+Tab indent), advanced list management (restart/continue numbering, custom numbering formats: decimal/alpha/roman upper and lower, define new list style dialog), multi-column layout (2/3 columns via CSS column-count, column breaks), paragraph flow controls (keep-with-next, keep-together, page-break-before, widow/orphan control with DOCX round-trip), tab stops with interactive ruler (click to add, click marker to cycle type L/C/R/D, double-click to remove, custom Tab key behavior, DOCX round-trip via w:tabs), table enhancements (banded rows, header row style, repeat header on new pages, nested tables, table properties dialog with width/alignment/padding/borders/styles, table formulas: SUM/AVERAGE/COUNT/MAX/MIN/PRODUCT over ABOVE/BELOW/LEFT/RIGHT), spell checker (English + German dictionaries, wavy red underline, right-click suggestions with Levenshtein distance, Ignore/Add to Dictionary, F7 trigger, auto-detect language, custom dictionary in localStorage), grammar checker (double spaces, repeated words, missing capitals after punctuation, a/an usage, green wavy underline, right-click grammar suggestions), equation editor (11 structure templates: fraction/sqrt/integral/sum/product/matrix/parentheses, Greek/operator/arrow symbol library, contenteditable preview, double-click to re-edit), format painter (single-click one-time apply, double-click sticky mode, captures 8 computed styles, Escape to cancel), character spacing (Normal/Tight/Very Tight/Loose/Very Loose via letter-spacing span wrapping), drop caps (float-left first character with 3.5em styling, toggle on/off), document properties dialog (title/author/subject/keywords/description with created/modified timestamps), word count dialog (pages/words/characters with and without spaces/paragraphs/lines), text effects (shadow/outline/glow via span wrapping with data-text-effect attribute, removable), text and image watermarks (file input via FileReader, semi-transparent centered behind text, tab UI for text/image, DOCX roundtrip via VML shapes in header XML), auto-correct module (~40 common typo corrections, smart curly quotes, auto-capitalize after sentence-ending punctuation), advanced find and replace (whole-word toggle, Find All with simultaneous yellow highlighting, regex support), bibliography and citations (source manager dialog with add/edit/delete, APA/MLA/Chicago formatting styles, insert inline citations, auto-generate bibliography section from cited sources, localStorage persistence), building blocks / quick parts (reusable HTML snippets with 3 built-in templates: Confidential Header/Meeting Notes/Professional Letter Header, save selection as custom block, manage/delete blocks, localStorage persistence), persistent header/footer editor (contenteditable zones with toolbar for 7 field code types: PAGE/NUMPAGES/DATE/TIME/FILENAME/AUTHOR/custom, DOCX field code roundtrip), print preview (full-screen paginated overlay with page numbers/headers, print/close toolbar, Escape to dismiss), modular architecture (docx-engine, rtf-engine, comments-tracking, toc-footnotes, image-tools, spell-check, styles-gallery, equation-editor, auto-correct, field-codes, sections, bibliography, auto-text modules), Word Art (8 CSS-styled presets with gradient/shadow/stroke effects, dialog with style gallery and live preview), Quick Tables (5 template presets: calendar/matrix/tabular/double/subheadings with gallery dialog), Document Inspector (word/character/paragraph/image/table/heading/link counts, reading time estimate), Reading Mode (distraction-free view with F11 toggle, serif typography, floating exit button), Form Fields (inline text/checkbox/dropdown controls for fillable documents), dirty tracking, table style gallery (12 preset styles: Plain/Grid/Light Shading/Medium Shading/Dark/Colorful 1-3/Light List/Medium List/Light Grid/Medium Grid with visual preview thumbnails, applies border-collapse/header/alternating row formatting), mail merge fields (Mailings ribbon tab with Insert Field/Preview Results/Finish & Merge, 8 default field types as styled spans, CSV data source editor, preview mode with record navigation, multi-document merge output), compare documents (Review tab Compare button, line-by-line LCS diff algorithm, split-view results with green additions/red deletions, Next/Previous Change navigation), macro recorder (Record/Stop/Play with action capture via handleAction hook, named macro storage, Macro Manager dialog with run/delete, pulsing red recording indicator), accessibility checker (Review tab, scans for images without alt text/empty hyperlinks/empty table headers/skipped heading levels/low contrast text/missing title, categorized results with severity icons, Fix buttons for common issues, WCAG contrast ratio calculation)
- [x] Web Browser: Iframe-based web browser with address bar, back/forward/refresh/home/stop navigation, bookmarks bar (persisted to localStorage), built-in home page with bookmarks grid, status bar with loading indicator
- [x] FreeCell: FreeCell solitaire with 4 free cells, 4 foundations, 8 tableau columns, canvas-rendered cards, drag-and-drop, auto-complete with animated card slides, undo, move counter, enhanced win animation (bouncing cards with rotation, color trails, firework particle bursts), smooth card move animation (easeOutCubic slide with sparkle landing), deal animation (cards slide from center to tableau columns with stagger)
- [x] Spider Solitaire: Spider solitaire with 1-suit/2-suit/4-suit difficulty modes, 10 tableau columns, 5 stock deals, canvas-rendered cards, drag-and-drop, undo, scoring, enhanced win animation (bouncing cards with rotation, color trails, firework particle bursts), card flip animation (horizontal scale flip when revealing face-down cards), stock deal animation (cards slide + flip from stock to columns with stagger)
- [x] Snake: Classic grid-based snake game on canvas with smooth interpolation between grid cells, growing snake eats food, wall/self collision death, levels every 5 foods with speed increase, visual effects via shared GameEffects module (eat burst particles, death scatter, tail trail, screen shake on death, pulsing food glow, floating score popups), snake head with directional eyes, gradient body segments with highlights, persistent high scores
- [x] Breakout: Paddle + ball brick-breaker on canvas with 5 rows x 10 columns rainbow bricks, 3 lives, level progression with speed increase, 3 power-up types (Wide paddle, Multi-ball, Slow ball) dropping from destroyed bricks, pointer lock mouse control, visual effects (brick shatter particles in brick color, ball trail, level complete confetti, screen shake on ball loss, ball glow, paddle glow, floating power-up name text), persistent high scores
- [x] Space Invaders: Classic arcade shooter on canvas with 5x11 alien grid (3 types with 2-frame animation, 10/20/30 points), player ship, 4 destructible shield bunkers (pixel-block grid), UFO bonus crossing top (50-300 points), aliens march and speed up as fewer remain, alien shooting from bottom-most per column, level progression, visual effects (alien explosion particles, shield chunk destruction, player fireball on death, screen shake, laser trail glow, pulsing UFO aura, UFO score popup), persistent high scores
- [x] Asteroids Enhanced: Modern space shooter on canvas with 4 game modes (Classic 3-lives/Survival endless/Zen 3-min timer/Hardcore 1-life 2x score), 4 selectable field sizes (520/800/1200/1600) with resizable/maximizable window, 7 rock types (Normal 1HP/Iron 2HP metallic shimmer/Crystal 3HP glowing facets/Exploding 2HP AoE chain reactions/Ice 2HP slow zones/Lava 3HP fire trails+patches/Electric 2HP arcs+EMP) with HP pips and damage cracks, zone effects system (ice slow fields, fire damage patches, proximity mines), 6 enemy ship types (UFO random+aimed shots/Drone kamikaze swarms/Gunship burst fire+strafe/Mine-Layer drops proximity mines/Stealth cloaking+ambush/Boss multi-attack HP-bar shield every 5 levels from 10), ally fighter ships (spawn every 5 levels from 5, follow player, auto-target, max 2), warp-speed star-streak level transitions with boss fight and ally announcements, drifting parallax stars, filled gradient asteroids with craters and type-specific effects (magma cracks, frost sparkles, electric surface arcs), metallic gradient ship with engine flame and cockpit light, deep space nebula background, 8 powerup types (Shield bubble/Triple Shot/Rapid Fire/Piercing/Spread Shot 5-way/Homing tracking bullets/Extra Life/Nuke), combo scoring (x2-x8 multiplier), progressive difficulty with level-gated content (level 1 starts with 1 medium rock, new types introduced through level 18+, speed +5%/level), bullet trails with directional glow (cyan player/red enemy/green ally), electric arc rendering between nearby electric asteroids, shockwave rings, screen flash, EMP disables powerups for 3s, game over stats, mode selection with field picker, active powerup HUD timers with EMP warning, auto-fire, persistent high scores
- [x] Pac-Man: Classic maze chase on canvas with 28x31 tile grid (classic symmetric layout), animated Pac-Man with opening/closing mouth and queued input, 4 ghosts with unique AI (Blinky direct chase, Pinky ambush 4 tiles ahead, Inky vector calculation via Blinky, Clyde chase/scatter threshold), scatter/chase mode alternation on timers, frightened mode after power pellets (blue ghosts with flash warning, 200/400/800/1600 ghost scoring), eaten mode with eyes returning to ghost house, fruit bonuses, tunnel passages, visual effects (dot sparkle, ghost eaten burst, death scatter, screen shake, power pellet pulse glow, frightened ghost aura, floating ghost score text), persistent high scores
- [x] Bomberman: Grid-based arcade game on canvas (15x13 arena), sprite-based visuals from "Bomb Party" sprite sheet (CC-BY 3.0) with grass tiles, stone walls, brown destructible boxes, animated player/enemy characters with 4-direction walk cycles, 6-frame bomb animation, directional explosion sprites from "BomberManEffect" sheet (CC0) with center bursts and beam segments, procedural fallback rendering when sprites unavailable, checkerboard grass tint, character drop shadows, depth lines on tiles, place bombs to destroy walls and defeat enemies, 9 power-up types with weighted drops (Bomb Up, Fire Up, Speed Up, Kick, Remote, Power Kick, Fly, Glove, Climb), chain explosions, sliding bombs, bomb throwing, wall climbing, remote detonation, 7 enemy types with level-gated progression (slow/normal/fast wander from level 1, Climbers walk over destructible walls from level 3, Chasers pursue player with Manhattan-distance AI from level 4, Tanks survive multiple hits with scaling HP from level 5, Ghosts phase through walls on a timed cycle from level 7), distinct visual identities per type (climber legs, chaser angry eyebrows, tank HP pips, ghost translucency), HP system with hit flash and damage feedback, smooth tile-to-tile movement interpolation, enhanced explosion effects (radial gradient fire cells with bloom, multi-layer particle bursts, directional sparkles, wall debris confetti), level progression with increasing density and enemy count, persistent high scores
- [x] Flappy Bird: Pipe-and-bird arcade game on canvas with progressive difficulty (wider gaps and slower pipes at start, tightening over time), gravity/flap physics, hitbox collision, scrolling ground, medal tiers (Bronze/Silver/Gold/Platinum), persistent high scores, CSS-scaled canvas for fullscreen play
- [x] Space Combat: Top-down space shooter on canvas with 5 weapon types (spread shot, laser, homing missile, plasma AOE, piercing beam), 5 persistent upgrade categories (extra projectiles, damage boost, speed boost, fire rate, shield capacity) that accumulate across waves up to level 3 each, 11 enemy types with wave-gated introduction and distinct AI (scouts wander, fighters shoot, darts dive-bomb, bombers slow/tough, snipers long-range with aim lines, carriers spawn scouts, juggernauts fire spreads, cloakers phase in/out, minelayers drop mines, swarm groups, shieldbearers protect allies), boss system every 5 waves (Commander/Destroyer/Mothership/Dreadnought with shields, enrage, spiral burst/cross beam/mine attacks), autofire on mouse hold, multi-edge enemy spawning (top/left/right/bottom), 5 path patterns (straight/sine/zigzag/arc/dive), formation spawning (V/ring/line/diamond), HP bars on multi-HP enemies, hit flash feedback, type-specific ship shapes, kill streak scoring (x2-x12 multiplier), shield system with wave recharge, wave-based progression with increasing enemy variety and speed scaling, persistent high scores
- [x] Card Games Suite: 72-game card collection in a single app — Solitaire, FreeCell, Spider, Yukon, Pyramid, Golf, TriPeaks, Forty Thieves, Canfield, Clock, Baker's Dozen, Accordion (solitaire 12), Poker, Blackjack, Baccarat, Texas Hold'em, Faro, Red Dog, Three Card Poker (casino 7), Uno, Uno Flip, Uno All Wild, Liar's Uno, Uno Extreme, Uno Party, Dos, ONO 99, 8-Color Duo, Skip-Bo, Crazy Eights, Mau-Mau, President (shedding 13), Skat, Doppelkopf, Hearts, Spades, Euchre, Pinochle, Bridge, Oh Hell, Whist, Pitch, Sixty-Six (trick-taking 11), Canasta, Gin Rummy, Rummy 500, Phase 10, Tonk, Rummy, Kalooki, Yaniv (rummy 8), War, Memory, Go Fish, Old Maid, Snap, Speed, Cheat, Egyptian Rat Screw, Sevens, Spite & Malice, Beggar My Neighbor (simple/speed 11), Schwimmen, Durak, Briscola, Scopa, Cribbage, Piquet, Bezique, Cassino, Pishti, Belote (European 10). 6-column game selection menu (12 rows), mouse-only clickable action buttons for all games, canvas "Menu" button for returning to game selection, "Back to Menu" in menu bar, hint mode toggle, auto-sort hand toggle, visual customization system with 6 table themes (Classic Green/Midnight Blue/Casino Red/Oak Table/White Marble/Royal Purple), 5 card back designs (Navy Diamonds/Red Tartan/Green Classic/Royal Gold/Custom Color), 4 card face templates (French standard/4-Color suits/German Laub-Herz-Schellen-Eichel/Minimal muted), card deal shimmer and win pulse effects, settings panel with live previews accessible from menu and during play, card-deal animations, card-flip transitions, winning-hand glow effects, chip sparkle particles, floating text, screen shake, persistent high scores per variant, persistent theme preferences
- [x] Color Picker: Advanced color picker with multiple colorspaces (RGB, HSL, HSV, CMYK), mode-specific visual pickers (RGB: SV square + hue bar, HSV: hue ring + SV square, HSL: hue ring + SL triangle, CMYK: filled color disc + K bar), hex/float/byte input modes, visual hue/saturation/lightness sliders, color preview, copy values, dual-mode eyedropper (1px native picker, circle-average sampling via screen capture with magnifier loupe)
- [x] Markdown Editor: Markdown editor with Office-style ribbon UI (QAT, File backstage, Home/Insert/View tabs), side-by-side live preview, syntax highlighting, VFS integration via common file dialog, formatting ribbon (headings, bold, italic, links, images, lists, code blocks, tables, blockquotes, horizontal rules), split/source/preview view modes, zoom (ribbon/status bar slider), Export as HTML, print support
- [x] Hex Editor: Binary file editor with hex and ASCII views, offset column, byte-level editing, VFS integration via common file dialog, go-to-offset, search, struct template system (auto-detect via magic bytes, manual apply, C/C++ header and C# struct import, Ctrl+click template rebasing), data inspector panel (BitBench-style multi-type interpretation at cursor with LE/BE toggle, inline editing, color swatches), accordion UI (Data Inspector + Structure sections), 40 format templates (PE, ELF, PNG, BMP, JPEG, GIF, TIFF, ICO, CUR, WAV, AVI, ANI, WebP, FLAC, OGG, MP3, MKV, MIDI, ZIP, GZIP, RAR, 7z, TAR, PDF, PSD, SQLite, WASM, Java Class, Mach-O, NES, Game Boy, SNES, N64, Genesis), rich type system (int8-64, float16/32/64, GUID, FourCC, IPv4, Unix/DOS/FILETIME/.NET timestamps, RGB/RGBA/BGR/BGRA/RGB565 colors, BCD, wchar)
- [x] Spreadsheet: Excel-like spreadsheet with Office-style ribbon UI (QAT, File backstage, Home/Insert/Format/Formulas/Data/View tabs), unlimited rows/columns (dynamic expansion via virtual scrolling), formula support (SUM, AVG, MIN, MAX, COUNT, IF, and arithmetic, plus XLOOKUP, XMATCH, FILTER, SORT, UNIQUE, TEXTJOIN, MINIFS, MAXIFS, CEILING.MATH, FLOOR.MATH, AGGREGATE, ROMAN, ARABIC, BASE, DECIMAL, SUBTOTAL), cell references (A1 notation, multi-letter column names), multi-cell selection, column/row resize, VFS integration via common file dialog, CSV import/export, native XLSX as default save format with enhanced round-trip (cell styles, merged cells, row heights, freeze panes via SheetJS + JSZip post-processing), TSV import/export, auto-fill drag with pattern detection (arithmetic sequences, day/month names, text+number, formula reference adjustment), data validation (list dropdown, whole-number/decimal/text-length ranges, custom error messages, validated cell dropdown arrows), pivot tables (aggregation engine with sum/count/average/min/max, config dialog with field zone assignment, banded styling, ribbon integration), 15 chart types (bar, stacked-bar, line, area, stacked-area, pie, doughnut, radar, histogram, scatter, combo, waterfall, treemap, funnel, bubble) as inline charts with editable title and axis labels (drag-to-move, corner resize, double-click to edit), sparklines (line/column/win-loss rendered in cells via canvas with high/low markers), Goal Seek solver (Newton's method with damping, max 1000 iterations, 1e-10 tolerance, undo on failure), What-If analysis / scenario manager (create/edit/delete named scenarios with cell-value sets, apply/compare, summary dialog), sheet/cell protection (lock cells with Excel-convention defaults, protect sheet with optional SHA-256 password, 11 granular permission options, protect/unprotect toggle), print area and page breaks (set/clear print area from selection or dialog, horizontal/vertical page breaks, page break preview mode with dimmed out-of-area cells, print CSS with page-break-before), array formulas (Ctrl+Shift+Enter with {=formula} display and spill mechanism), Format Painter (single-click and sticky double-click mode), Clear Formatting, full Excel-style custom number format parser (4-section codes with positive/negative/zero/text, color codes [Red]/[Blue]/etc., conditional formats [>100], date/time tokens, scientific notation, percentage, thousands separator, literal text in quotes), custom cell styles creation dialog, formula-based conditional formatting (user formula per cell with relative reference adjustment, font/bg/bold/italic format options), Manage CF Rules dialog (reorder priority with move up/down, edit/delete rules, Stop if True per rule), Text-to-Columns wizard (2-step: delimited with 5 delimiter types and text qualifier, or fixed width with clickable column breaks, live preview), Remove Duplicates dialog (per-column selection, headers option, row compaction with summary), Advanced Sort (multi-level sort with add/delete level, case sensitive, per-level column/order), Advanced Filter (criteria range with AND/OR logic, wildcard support, unique records, filter in place), row/column grouping and outline (collapsible groups with +/- buttons, level indicators 1-8, tree lines, level buttons to collapse/expand by depth), Subtotals (group-by column with SUBTOTAL formula insertion, 8 aggregation functions, replace existing option), Consolidate (combine multiple ranges by position using SUM/COUNT/AVG/MAX/MIN/PRODUCT), Trace Precedents/Dependents (SVG arrow overlay with blue arrowheads and endpoint dots), Remove Arrows, circular reference detection (#CIRC! error in recalcDependents), Error Checking panel (navigable list of all errors and circular references), Evaluate Formula dialog (step-by-step reference resolution with intermediate values and substituted formula view), formula auto-complete (positioned dropdown when typing = followed by letters, 70+ functions with descriptions, arrow key navigation, Tab/Enter acceptance), OFFSET function (cell reference offsetting with optional height/width), TRANSPOSE function (row/column swap), undo history dropdown (descriptive labels, dropdown showing recent steps with hover-highlight and click-to-undo-multiple), Format Cells Protection tab (Locked/Hidden checkboxes), sheet tab drag reorder (HTML5 drag-and-drop with visual drop indicator), HYPERLINK function (clickable links rendered as blue underlined anchors), 5 statistical distribution functions (NORM.DIST, NORM.INV, T.DIST, POISSON.DIST, BINOM.DIST), cell comment threading (threaded discussions with reply/delete, positioned popup, red triangle indicator), bubble charts (3-column X/Y/Size data with multi-series support = 15 chart types total), modular architecture (formula-engine, chart-engine, xlsx-engine, pivot-engine, data-tools, goal-seek, protection, print-layout modules), zoom (status bar slider + editable input), print support, status bar calculations (live Sum/Average/Count/Min/Max/Count Numbers for selection, right-click to toggle visible calculations), quick analysis tool (floating button at selection corner with tabbed popup: Formatting tab with top 10%/data bars/color scale/icon set, Totals tab with SUM/AVG/COUNT row insertion, Tables tab with named range creation), flash fill (pattern detection from adjacent column examples: substring/case/number/concat/split/swap transforms, ghost preview in gray, Enter to accept, Escape to dismiss, Ctrl+E shortcut), Power Query Lite / Get Data (Data tab import from CSV/JSON/HTML table sources with file drop, configurable delimiter, preview grid, column type detection, Load button), cell dropdown calendar (month grid popup for date-formatted cells with prev/next navigation, today highlight, click-to-insert formatted date)
- [x] Presentations: PowerPoint-like presentation editor with Office-style ribbon UI (QAT, File backstage, Home/Insert/Design/Transitions/Animations/Slideshow/Review/View tabs), configurable slide canvas (default 960x540, presets for 4:3/16:9/HD, custom dimensions) with 6 layout templates (title, title-content, section, blank, two-content, comparison), element types (textbox with contenteditable, image, shape with 12 SVG types including freeform polyline/polygon, table, group, video, audio, action button, chart, SmartArt, connector), 8-handle resize overlay with proportional/free aspect plus rotation handle (green circle above element, Shift snaps to 15-degree increments), slide panel with thumbnails (click to select, drag to reorder, right-click context menu) with collapsible section headers, speaker notes panel, 8 preset themes (Office, Dark, Nature, Corporate, Pastel, Modern, Classic, Vibrant), background customization (solid color, 2-stop linear gradient, image fill with apply-to-all), 60+ slide transitions from shared transition engine (fade, dissolve, push, wipe, split, reveal, cover, uncover, flip, cube, zoom, morph, clock-wipe, blinds, checkerboard, curtain, origami, and more) plus morph transition intelligence (3-pass element matching by ID/name/type+proximity, unmatched elements fade in/out, interpolated position/size/rotation/opacity/fill-color/font-size through shortest arc), transition preview and apply-to-all, animation engine with 20 presets in 4 categories (entrance: appear/fade-in/fly-in/wipe/zoom-in/bounce/float-in; emphasis: pulse/grow-shrink/spin/color-change/transparency; exit: disappear/fade-out/fly-out/shrink/zoom-out; motion path: line/arc/custom-path) with CSS keyframe generation and effect options (per-effect direction/bounce/sequence), timeline builder with 3 trigger types (on-click/with-previous/after-previous), per-animation duration/delay/direction controls, animation pane sidebar with drag-reorder and move up/down, animation preview on canvas, slideshow integration (entrance elements start hidden, click-to-advance plays next animation step before slide transition), fullscreen slideshow mode with keyboard navigation (arrows, Space, Home/End, number+Enter to jump, B/W screen toggle, Escape exit) with action button support (next/prev/first/last/end/url), auto-advance with configurable interval, loop mode, Fullscreen API integration, cursor auto-hide, presenter view (dual-window: audience window with scaled slides, presenter overlay with current/next slide, speaker notes, elapsed timer, navigation controls), PPTX import/export via JSZip + DOMParser (text shapes with formatting, images as data URIs, tables, EMU unit conversion, theme extraction, slide transitions), PNG export, 4 view modes (Normal, Slide Sorter grid, Notes Page, Outline), undo/redo (50-step slide-level snapshots), clipboard (copy/cut/paste elements), multi-select with Shift+Click, element alignment and distribution (align left/center/right/top/middle/bottom, distribute horizontally/vertically), snap-to-grid (10px grid, Alt to temporarily disable), smart guides (red dashed lines showing alignment with other elements and slide center during drag), Format Painter (single-click and sticky double-click mode, copies fill/stroke/font/color/opacity), Find and Replace (search across all slides, match case, whole word, find next/prev, replace/replace all with match counter), element grouping (group multiple elements into a single movable unit, ungroup to restore, Ctrl+G/Ctrl+Shift+G shortcuts), hyperlinks on elements (URL + tooltip, blue border indicator, clickable in slideshow), slide numbering and footer (date/footer text/slide number zones, configurable via dialog, skip title slides option), spell check (reuses WordPad dictionary, red wavy underline, right-click suggestions with ignore/add-to-dictionary), comments system (positioned markers on canvas, sidebar panel with add/resolve/delete, author/date/text per comment), ruler display with inch tick marks and draggable guide lines (horizontal and vertical, double-click to remove), slide sections (named, collapsible groups in slide panel), custom slide shows (create/edit/delete named subsets of slides, play custom show), slide timing rehearsal (slideshow with timer overlay, records per-slide timing), video/audio embedding (file picker, inline player with controls), chart elements (canvas-based bar/line/pie/scatter charts with data editor dialog, legend, grid, value labels), SmartArt diagrams (6 types: process/hierarchy/cycle/relationship/matrix/pyramid, SVG rendering with auto-layout, node text, gallery dialog with SVG thumbnail previews, double-click node editor with add/remove), connector lines (straight/elbow/curved SVG paths linking elements, arrow markers with 4 types, auto-route, properties dialog with line width/color/dash style, auto-update on connected element move/resize, PPTX export as p:cxnSp), element shadow and 3D effects (box-shadow toggle, perspective/rotateX/rotateY via CSS transforms), advanced shape fills (solid/gradient/pattern/picture fills via SVG defs), text effects (text-shadow, glow, reflection via CSS pseudo-element, 3D perspective), master slide editing (real editing mode with master thumbnails and canvas rendering, close banner, master elements as background layer on all slides), custom slide size (presets for Widescreen 16:9, Standard 4:3, Wide HD 1280x720, and custom dimensions with dialog in Design tab), table cell operations (context menu with Insert/Delete Row/Column, Merge/Split Cells), video/audio playback in slideshow (auto-play after transition, click-to-play manual, pause on slide exit), pen/laser pointer in slideshow (P/L/E keyboard shortcuts, canvas overlay drawing, red glow laser, auto-hide toolbar), animation effect options (per-effect direction/sequence/bounce settings with Effect Options dropdown), SmartArt visual node editor (text pane with indentation hierarchy, Tab/Shift+Tab promote/demote, live preview), action button dialogs (structured dialog with action type/URL/label/shape fields replacing prompt()), custom motion paths (click-to-record waypoints with dashed SVG preview and @keyframes generation), photo album mode (batch import images with thumbnail preview, configurable layout: 1/2/4 per slide or 1 with title, frame shapes: rectangle/rounded/oval, optional filename captions, background color), equation editor (10 templates with 28 math symbols, HTML/CSS rendering), Animation Painter (copy/paste animations between elements with deep-clone), transition sound effects (5 Web Audio API synthesized sounds per slide), eyedropper color picker (hit-test element color sampling for fill/text/border), image cropping (8-handle crop overlay with clip-path inset), keyboard shortcuts (Ctrl+N/O/S/Z/Y/C/V/X/F/G, F5 slideshow, Shift+F5 from current, Delete element), dirty tracking, zoom control, VFS integration via common file dialog, modular architecture (slide-renderer, pptx-engine, animation-engine, slideshow-mode, spell-check, comments, presenter-view, chart-element, smartart-engine modules), enhanced rehearsal timings (per-slide + total elapsed timer overlay, timing summary dialog with save option, auto-advance using stored timings), slide notes export (File menu Export Notes generating print-ready HTML with slide thumbnails and speaker notes in Notes Pages layout), presentation outline print (hierarchical text extraction with title/subtitle/body classification, printable HTML window), summary zoom (auto-generated summary slide with clickable thumbnails linking to sections, zoom-in navigation in slideshow with automatic return to summary), element locking (Lock/Unlock Element in context menu and Arrange ribbon, locked elements show lock icon overlay, prevent drag/resize/delete, dimmed handles, Lock All/Unlock All)
- [x] Font Viewer: Browse and preview all available fonts with Office-style ribbon UI (QAT, File backstage, Home/View tabs), customizable sample text with 5 presets (Pangram, Alphabet, Numbers, Lorem Ipsum, Custom), font size slider, weight selector, bold/italic toggles, SZ Color Picker integration for text color, category filter (All/Serif/Sans/Mono/Cursive/Fantasy/System), character grid with glyph inspector, open font file support (TTF/OTF/WOFF/WOFF2), info panel with font family/classification/weights/CSS
- [x] JSON Viewer: Tree-based JSON viewer with collapsible nodes, syntax highlighting, VFS integration via common file dialog
- [x] Regex Tester: Regular expression tester with flags (g/i/m/s/u), match highlighting, match list, replacement preview
- [x] Diff Viewer: Side-by-side text diff viewer with added/removed/changed line highlighting, merge controls
- [x] Date and Time: Clock with analog/digital display, calendar date picker, timezone selector
- [x] QR Code Generator: QR code generator with customizable size, error correction level, foreground/background colors, download as PNG
- [x] Icon Editor: Multi-image ICO/CUR editor with Office-style ribbon UI (QAT, File backstage, Home/Image/View tabs), pixel-level editing, 32-bit RGBA with per-pixel alpha, checkerboard transparency, 8 drawing tools (pencil, eraser, eyedropper, flood fill, line, rectangle, ellipse, selection), configurable brush size (1-8px for pencil/eraser), filled shapes (outline/filled/both modes for rectangle and ellipse), rectangular selection tool (select, move, cut/copy/paste regions, marching ants, crop to selection), clipboard operations (cut/copy/paste/paste as new image), FG/BG color swatches with mini palette in ribbon, image list sidebar (add/remove/duplicate entries), ICO format parser and writer (BMP + PNG entries), PE (EXE/DLL) multi-icon resource browser (browse/select/export-all icon groups from DLL/EXE), image import from PNG/BMP/SVG with multi-size generation, favicon export, image operations (flip, rotate 90°/180°, resize, shift/offset with wrapping, grayscale, invert, HSL adjust, color replace), Escape key support (cancel drawing/deselect/close dialogs), 30-step undo/redo with dimension restore, unsaved-changes guard on exit/open/import, VFS integration via common file dialog
- [x] Function Plotter: Mathematical function plotter with expression parser (42+ functions including trig, hyperbolic, logarithmic, rounding), syntax highlighting, autocomplete, function families (parameter t with range/list modes), Kurvendiskussion analysis (roots, extrema, inflection points, monotonicity, poles, limits), symbolic polynomial analysis, SZ skin theme inheritance (EnableVisualStyles), dark mode, PNG export at 2x resolution, menu bar, status bar with coordinates and zoom level (Office)
- [x] SVG Editor: Vector graphics editor with Office-style ribbon UI (QAT, File backstage with keyboard shortcuts and about, Home/View tabs), 8 drawing tools (select, rectangle, ellipse, circle, line, freehand path, text, pan), 30-step undo/redo, CSS-transform zoom with Ctrl+wheel, 8-handle element resize, copy/cut/paste/duplicate, grid overlay with snap-to-grid, arrow-key nudge (±1px, Shift ±10px), single-key tool shortcuts (V/R/E/C/L/P/T/H), layer management (visibility toggle, bring front/forward/backward/back), SVG source editing, collapsible sidebar panels, dark mode with localStorage persistence, PNG export, status bar with coordinates/tool/zoom/document size/element count, keyboard shortcuts dialog, VFS integration via common file dialog, command-line file opening (Graphics)
- [x] Subnet Calculator: IPv4 subnet calculator with real-time computation, interactive 32-bit binary view with clickable mask bits, quick CIDR prefix buttons (/8-/32), network properties (network/broadcast/wildcard/first-last host), IP class (A-E) and type detection (Private/Public/Loopback/Link-Local/Multicast/Reserved), subnet division table (2-256 subnets), hex/integer representations, copy all results (Ctrl+Shift+C), menu bar (Edit/Help), status bar with class/type/validation (Development)
- [x] Cron Visualizer: Crontab expression builder and inspector with per-field inputs (minute/hour/dom/month/dow/command), live preview, multi-line crontab editor with parsed entries table (schedule/command/human-readable meaning/next runs), quick reference panel, special aliases (@yearly, @daily, etc.), VFS integration via common file dialog, menu bar (File/Edit/Help), toolbar, status bar with entry count (Development)
- [x] Gradient Generator: CSS gradient builder with linear/radial/conic types, live preview, draggable color stop handles on a gradient track (click track to add, drag to reposition), per-stop color and position editor, Color Picker app integration for stop colors, type-specific controls (angle for linear, shape/size/position for radial, angle/position for conic), repeating gradient toggle, 8 built-in presets (sunset/ocean/rainbow/fire/forest/pastel/midnight/gold), syntax-highlighted CSS output with inline color swatches, CSS import via paste with robust parser (strips comments, finds gradients in arbitrary CSS, handles vendor prefixes, named/hex/rgb/hsl colors), copy to clipboard (Development)
- [x] Cookie Banner Generator: Visual cookie consent banner designer with live preview on simulated webpage, 5 banner positions (bottom/top bar, center modal, corner), 4 compliance presets (GDPR, CCPA, ePrivacy, Minimal), 8 design presets, text/color/style customization (border radius, font size, padding, shadows, backdrop, animations), cookie category editor with required flags, WCAG 2.1 contrast ratio checker, desktop/mobile viewport toggle, light/dark page toggle, custom CSS injection, syntax-highlighted code export (Combined/HTML/CSS/JS sub-tabs), clipboard copy and .html download, localStorage persistence, URL hash sharing, draggable splitter (Development)
- [x] Skin Tester: WindowBlinds skin inspector with drag-and-drop or file-open for WBA/ZIP/UIS skin archives, skin and sub-skin/style selector dropdowns, WYSIWYG window preview with magnifier loupe, 9-slice frame grid visualization (NW/N/NE/W/content/E/SW/S/SE cells), active/inactive state toggle, animation playback toggle, themed form control preview (buttons, text inputs, select, checkboxes, radios, textarea, slider, progress, scrollbar), info panel with skin metadata (System Tools)
- [x] Display Tester: Comprehensive display quality testing utility with 51 tests across 8 categories (dead pixel detection, color accuracy, uniformity, FPS/refresh rate, motion/response time, HDR/dynamic range, geometry/sharpness, calibration tools), fullscreen mode (F11), WebGL2 HDR gradient and highlight clipping tests, animated FPS counter with min/avg/max graph, UFO per-FPS-lane test (24/25/30/50/60/75/100/120/144/165/240 fps lanes for refresh rate detection and motion interpolation), pursuit camera test, color banding with narrow-range gradients and dithering detection for 6-bit+FRC panels, uniformity sweep with adjustable brightness slider, viewing angle reference, burn-in/retention checker, input lag flasher (click-to-flash for slow-mo camera measurement), gray-to-gray 5x5 transition matrix, scrolling text readability test, subpixel layout identifier (RGB/BGR), moir\u00e9 pattern with adjustable spacing, 1px grid and checkerboard with adjustable sizing, text sharpness and aspect ratio tests, 12 interactive calibration tools (gamma calibration with adjustable slider, RGB balance with R/G/B gain sliders, Siemens star sharpness pattern with zone plate, contrast calibration with near-black/near-white patches, brightness calibration with 20 near-black patches, keystone grid for projector alignment, overscan detection with nested colored borders, color temperature reference with Kelvin selector, convergence test with RGB crosshair grid, backlight bleed test, screen ruler with credit card reference and DPI calibration, pixel clock/phase adjustment patterns), keyboard navigation (arrow keys cycle tests, Space pauses animations, 1-8 jump to category), ResizeObserver canvas scaling with devicePixelRatio, status bar with resolution/DPR/FPS (System Tools)
- [x] README Generator: Template-based README.md builder with 5 presets (Standard Project, Minimal, Library/Package, CLI Tool, GitHub Profile), wizard and form editing modes, live markdown preview with resizable splitter, template editor (duplicate/customize/save to localStorage), quality score with warnings, markdown parser for importing existing READMEs, 11 field types (text, textarea, codeblock, list, checklist, table, tags, license, author, badges, images), badge builder with logo text input and autocomplete icon grid (full Simple Icons catalog fetched at runtime, 110-icon offline fallback), SZ Color Picker integration for precise color selection, dual-color support (label color + message color), per-badge placeholder overrides (user/repo/package) for support/sponsorship badges, VFS and browser file import/export, undo/redo, keyboard shortcuts, drag-and-drop .md import (Development)
- [x] Resume Builder: Resume builder with 6 templates (Professional, Technical, Academic CV, Creative, Minimal, Entry-Level), 5 preview layouts (single-column, sidebar-left, dense-serif, accent-bar, clean-tight), wizard and form editing modes, 8 resume-specific field types (personal-info, experience-list, education-list, skills-grouped, certifications-list, projects-list, languages-list, references-list), 4 export formats (Markdown, Plain Text, PDF via print, DOCX Flat OPC XML), Markdown resume import parser, template editor with upload/download JSON and VFS load/save, completeness score with warnings, VFS file operations, undo/redo, keyboard shortcuts, drag-and-drop import (Office)
- [x] Archiver: WinRAR/7-Zip-style archive manager with IArchiveFormat plugin architecture supporting 69 formats -- **Archive formats (26 writable)**: ZIP (Store/Deflate, ZipCrypto + AES-256), JAR/WAR/EAR, APK, EPUB, OOXML (DOCX/XLSX/PPTX), ODF (ODT/ODS/ODP), ZIPX, TAR, TAR.GZ/TGZ, TAR.BZ2/TBZ2, TAR.XZ/TXZ, TAR.ZST, TAR.LZMA/TLZ, TAR.LZ, 7z (LZMA/LZMA2/Deflate/BZip2/PPMd/AES-256 with full extraction and filename encryption), LZH/LHA (level 0/1/2 headers, -lh4- through -lh7- Huffman+LZSS compression and decompression), ARJ (methods 1-4 Huffman+LZ compression and Deflate decompression), CAB (Store/MS-ZIP creation and Store/MSZIP/LZX decompression), CPIO (newc/odc), AR (.a/.lib), Base64, UUEncode, Intel HEX; **Compression (6 writable)**: GZIP, BZIP2, XZ, ZStandard, LZMA, LZIP; **Read-only archives (13)**: RAR (CDN unrar.js + native RAR5 store extraction with timestamps), SQX (store + Huffman/LZSS/BZip2 best-effort), ACE (store + Deflate/LZ77/LZSS best-effort), ARC (SEA; methods 1-9: store/RLE/Squeezed Huffman/LZW), ZOO (methods 0-2: store/LZW/LZH), HA (methods 0-2: store/ASC arithmetic/HSC), StuffIt/StuffItX, PAK (Quake), ALZ, PEA, SHAR; **Read-only system/package (11)**: ISO 9660 (Joliet), WIM/ESD, XAR/PKG, MSI/OLE Compound, CHM, RPM, DEB, Unix Compress (.Z/LZW), NSIS, Parchive (.par/.par2), MAR (Mozilla); **Filesystem images (8)**: FAT12/16/32 (full directory listing + extraction), NTFS, EXT2/3/4, HFS+/HFSX, APFS, SquashFS, CramFS, UDF; **VM disk images (5)**: QCOW2, VHD, VHDX, VDI, VMDK; **Partition tables (2)**: GPT, MBR; **Disk images (1)**: DMG (Apple); shared decompression infrastructure (BitReader, Huffman table builder, LZW decoder); dynamic per-format options panel (compression method/level, dictionary size, solid mode, encryption type, volume splitting, recovery records), format conversion, CDN graceful degradation, magic-byte detection, drag-and-drop, keyboard shortcuts (System Tools)
- [x] E-Mail Signature Generator: Professional HTML email signature builder with Office-style ribbon UI (QAT, File backstage, Home/Template/View tabs), 4 templates (Classic Horizontal, Modern Vertical, Compact Minimal, Bold with Banner), personal/contact/social media fields (14 services: LinkedIn, Twitter/X, GitHub, Instagram, Facebook, YouTube, Mastodon, Discord, Stack Overflow, Dribbble, Behance, Medium, Twitch, TikTok), photo upload with base64 embedding, 7 photo frame shapes (circle, square, rounded square, hexagon pointy-top, hexagon flat-top, diamond, octagon) with frame selector in form and ribbon, accent color picker in ribbon, live email client preview, toggle social icons and photo visibility from View tab, table-based HTML output compatible with Outlook/Gmail/Apple Mail, Simple Icons CDN social media icons, copy HTML/plain text to clipboard, HTML file export, splitter between form and preview panels (Office)
- [x] Font Pairing Tool: Typography specimen tool with Office-style ribbon UI (QAT, File backstage, Home/Typography/View tabs), 42 Google Fonts across 5 categories (serif, sans-serif, monospace, display, handwriting), 25 curated font pairs in 5 moods (Classic, Modern, Playful, Technical, Elegant), dynamic Google Fonts loading with caching, heading/body font dropdowns in ribbon, font size/line height/letter spacing sliders in Typography tab, weight selector (400/500/700), dark/light preview toggle, weight samples toggle, editable sample text, shuffle and swap buttons, sidebar with filterable curated pairs, copy CSS (@import + font-family) and HTML (<link> + sample markup) to clipboard (Graphics)
- [x] Mock Data Generator: Fake test data generator with 40+ field types across 10 categories (Person, Contact, Address, Internet, Business, Finance, Data, Text, Color, File), configurable field list with add/remove/reorder, row count up to 10000, 5 output formats (JSON, CSV, SQL INSERT, XML, TSV), syntax-highlighted output (JSON/SQL/XML via shared SyntaxHighlighter), built-in data pools (120 first names, 100 last names, 50 cities, 30 companies, 30 job titles), realistic derived data (emails from names, Luhn-valid credit cards, UUID v4, formatted phone numbers, ISO 8601 dates), XML tag sanitization, copy to clipboard, file export (Development)
- [x] Metadata Viewer: File analysis and metadata editor with magic-byte file identification (30+ formats), format-specific metadata parsing (JPEG EXIF/JFIF/GPS, PNG chunks, MP3 ID3v1/v2 with album art, FLAC, WAV, OGG, MP4/M4A ISO BMFF, MKV/WebM EBML, PDF, ZIP, PE/ELF/Mach-O executables, Java .class, fonts, C64 D64/D71/D81/T64 disk images, Amiga ADF disk images), archive bridge for deep inspection of 40+ archive formats via archiver's IArchiveFormat plugin system (TAR, RAR, 7z, CAB, LZH, ARJ, CPIO, ISO, FAT contents with file tree, sizes, dates, compression ratios), shared format library framework (`libs/formats/` with `SZ.Formats` registry), shared ICO codec with full BMP entry decode and per-entry image previews, audio codec analysis (MP3 Xing/LAME/VBRI headers, CBR/VBR detection, frame scanning; WAV PCM statistics with RMS/peak/DC offset/clipping/silence), video codec analysis (H.264/H.265 SPS parsing from MP4 avcC/hvcC for codec-level resolution/profile/level, stream identification), 8-algorithm hash/checksum computation via Cipher project (MD5, SHA-1, SHA-256, SHA-512, SHA3-256, BLAKE3, CRC-32, Adler-32) with async chunked processing, inline metadata editing for MP3 ID3 tags and PNG text chunks with file reconstruction, embedded image extraction (EXIF thumbnails, album art, FLAC cover, ICO entries), hex preview, Shannon entropy and encoding detection, loading progress indicator during file parsing, PE embedded strings extraction (Latin-1 scoped UTF-16LE) with searchable/filterable strings tab, drag-and-drop, VFS integration, click-to-copy hashes, keyboard shortcuts, reusable parsers module shared with Properties hosted app (Development)

See [docs/appideas.md](docs/appideas.md) for the full application roadmap.

### Shell FileSystem

- [x] FileSystem abstraction for shell folders (Desktop, StartMenu, Programs categories)
- [x] ShellItem / ShellFolder / FileSystem classes (`js/filesystem.js`)
- [x] Dual-layer items: system (code-defined) + local (localStorage-persisted)
- [x] Desktop shows only curated icons (My Computer, Recycle Bin) not all apps
- [x] Start menu shows MRU apps + All Programs with categories via FileSystem
- [x] Programs categories: Accessories, Development, Entertainment, Games, Graphics, Internet, Office, System Tools
- [x] FileSystem exposed on `SZ.system.fileSystem` for hosted apps

### Virtual File System

- [x] VFS core with mount/unmount, path normalization, longest-prefix matching
- [x] LocalStorageMount: persistent user file storage with `sz-vfs:` key prefix
- [x] MemoryMount: volatile session-scoped temporary storage
- [x] ReadOnlyObjectMount: expose JS object trees as read-only filesystem
- [x] Default mounts: /user/ (localStorage), /tmp/ (memory), /system/ (read-only), /apps/ (read-only)
- [x] Default user files created on first boot (Welcome.txt, desktop/.keep)
- [x] postMessage bridge for apps (typed VFS API: sz:vfs:Stat, sz:vfs:List, sz:vfs:Mkdir, sz:vfs:Delete, sz:vfs:Move, sz:vfs:Copy, sz:vfs:ReadAllText, sz:vfs:ReadAllBytes, sz:vfs:ReadUri, sz:vfs:ReadValue, sz:vfs:WriteAllBytes, sz:vfs:WriteValue, sz:vfs:WriteUri)
- [x] OS service bridge (sz:messageBox, sz:getSystemMetrics, sz:regRead, sz:regWrite)
- [x] VFS exposed on SZ.system for hosted apps
- [x] VFS browsable in Explorer via SZ:\vfs\ path (navigate to vfs/user/documents to find saved files)
- [x] FileSystemAccessDriver: mount real local directories into VFS at /mount/<name> via File System Access API (showDirectoryPicker)
- [x] MountStore: IndexedDB persistence for directory handles — mounts survive page reloads (auto-restored when permission is granted)
- [x] Explorer Mount/Unmount toolbar buttons and context menu entries for mounting/unmounting local directories
- [x] Mounted directories appear as drive icons in Explorer sidebar tree
- [x] postMessage bridge: sz:vfs:MountLocal, sz:vfs:Unmount, sz:vfs:ListMounts
- [x] DLL API: Kernel32.MountLocalDirectory(), Kernel32.UnmountDirectory(), Kernel32.ListMounts()

### Icon Packs

- [ ] Icon pack manifest format (name, size, logical-name -> file mapping)
- [ ] Desktop icons resolve logical names from active icon pack
- [ ] Switch icon pack at runtime (re-render all desktop icons)
- [ ] Bundled default icon pack

### Cursor Themes

- [ ] Cursor theme manifest format (name, cursor-type -> file mapping)
- [ ] CSS cursor custom properties applied globally and into iframes
- [ ] Switch cursor theme at runtime
- [ ] Bundled default cursor set

### Cursor Effects

- [x] Mouse shadow effect (semi-transparent cursor silhouette with offset, toggled via settings)
- [x] Mouse trail effect (fading cursor images behind pointer, configurable length 3-10)
- [x] Custom cursor image support for shadow/trail rendering (PNG, CUR, or built-in SVG)
- [x] Pointer-events-transparent overlay container at z-index 99999
- [x] Control Panel Pointers tab with enable/disable checkboxes and trail length slider
- [x] Live preview area in Control Panel to test effects before applying
- [x] Settings persisted to localStorage (cursor.shadow, cursor.trail, cursor.trailLen)
- [x] postMessage API for cursor settings (sz:cursorSetting with key/value)

### Settings and Persistence

- [x] Background preference saved to localStorage (layered settings: base color, pattern, content type, image/slideshow/video/online config, display mode)
- [x] Active skin preference saved to localStorage
- [ ] Active icon pack preference saved to localStorage
- [ ] Active cursor theme preference saved to localStorage
- [ ] Behavior settings saved to localStorage (animations, snapping, taskbar)
- [ ] Per-application last-used window size/position remembered
- [ ] Icon layout saved if user rearranges

---

## Build / Test / Run

### Run

```
# No build step. Serve the sz/ directory or open index.html directly.
# A local server is recommended to avoid CORS issues with fetch/iframe:
npx serve .
# Then open http://localhost:3000
```

### Test

Tests use a minimal browser-based test runner (no Node dependency). Open `tests/index.html` in a browser or run headless:

```
npx playwright test
```

Test categories:

- **Unit**: UIS parser, skin object construction, window state machine, manifest parsing
- **Integration**: Skin loader + renderer, app launcher + window manager
- **Visual regression**: Screenshot comparison of rendered windows with known skins

#### Game end-to-end tests

The overhauled canvas games also have browser tests in `Applications/Games/e2e/`, with no dependencies beyond Node 18+ and a Chromium-family browser (Vivaldi, Chromium or Chrome; set `SZ_BROWSER` to pick one):

```
node Applications/Games/e2e/run.js [game ...] [--out dir]
```

The runner serves the repository over local HTTP and opens each game's page in a headless browser. The page moves into the desktop, so the game runs inside a maximized window there, as players see it. Each `<game>.e2e.js` scenario plays like a player: real clicks on the game's own hit areas and real key presses. The bot only stands in for the player's hands during long stretches. Scenarios check what is on screen by measuring regions of the game canvas, require no uncaught exceptions or console errors, and write screenshots and zoomed close-ups for a human look (default: `<tmp>/sz-e2e`). `SZ_E2E_TRACE=1` logs every DevTools Protocol call. Scenarios so far: Tetris, Breakout, Bubble Bobble, Minesweeper, the Rhythm Game (in-page key events sent to the game window's own document at the notes' times), and the desktop's start menu (mouse on a normal and a short screen, finger on a small phone). For touch, the page's window is shrunk to the phone size and fingers go through `Input.emulateTouchFromMouseEvent`, because headless Vivaldi maps `Input.dispatchTouchEvent` coordinates through its own window panels. Emulated fingers make no scroll gestures, so scenarios scroll lists in script where a swipe would.

### Lint

```
npx eslint js/
```

ESLint configured for ES2022 modules, browser globals.

---

## Planned Features

### Planned Applications

70 applications are currently implemented (5 system + 65 user apps). See [docs/appideas.md](docs/appideas.md) for the full application idea list with hosting format (iframe vs hosted) and status tracking.

### Virtual File System (VFS) — Implemented

A central filesystem with a Linux-like mounting mechanism (`js/vfs.js`). Storage is composed from multiple sources, each mounted at a path. The VFS stores typed nodes: `dir` (directories), `bytes` (binary blobs), `value` (JSON-serializable data), and `uri` (URI references). Apps access the VFS via `postMessage` using the typed API (see `docs/vfs.md`): `sz:vfs:Stat`, `sz:vfs:List`, `sz:vfs:Mkdir`, `sz:vfs:Delete`, `sz:vfs:Move`, `sz:vfs:Copy`, `sz:vfs:ReadAllText`, `sz:vfs:ReadAllBytes`, `sz:vfs:ReadUri`, `sz:vfs:ReadValue`, `sz:vfs:WriteAllBytes`, `sz:vfs:WriteValue`, `sz:vfs:WriteUri`. The bootstrap's `SZ.Dlls.Kernel32` wraps these into familiar Win32-like methods. The `/user/documents/` mount serves as **"Eigene Dateien" (My Documents)** — user personal files backed by `localStorage`.

Currently mounted:

| Mount Point        | Source                         | Description                                             |
| ------------------ | ------------------------------ | ------------------------------------------------------- |
| `/system/`         | Static OS files (bundled)      | Core OS resources, skin defaults, bundled apps          |
| `/apps/`           | Application manifest + folders | Installed applications                                  |
| `/skins/`          | Skin folders + WBA archives    | Available skins                                         |
| `/user/`           | localStorage                   | User preferences, desktop layout, saved data            |
| `/user/documents/` | localStorage or cloud          | User documents and files                                |
| `/proc/`           | Runtime state                  | Running processes (open windows), system info           |
| `/registry/`       | Settings store                 | System settings, per-app config (like Windows registry) |
| `/tmp/`            | Session memory                 | Temporary files, cleared on "reboot"                    |
| `/cloud/`          | Cloud storage API (future)     | Mounted cloud storage (Google Drive, Dropbox, etc.)     |

Each mount provides a common interface:

```js
class FileSystemMount {
  async list(path)          // -> [{name, type:'file'|'dir', size, modified}]
  async read(path)          // -> Blob | string
  async write(path, data)   // write or create
  async delete(path)        // remove
  async exists(path)        // -> boolean
  get readonly()            // true for /system/, /proc/
}
```

`Kernel.List(path, searchOption)` supports three modes via the `SearchOption` enum (`SZ.VFS.SearchOption` / `Kernel32.SearchOption`):

| Value | Name | Behavior |
|-------|------|----------|
| 0 | `TopOnly` | Default — returns direct child names (backward compatible) |
| 1 | `BreadthFirst` | BFS walk — returns relative paths from the search root (e.g. `'photo.jpg'`, `'vacation/beach.jpg'`) |
| 2 | `DepthFirst` | DFS walk — same return format, depth-first order |

The VFS enables:

- A **file manager** app that browses the unified tree
- **Scoped app storage**: each app gets `/user/apps/{appId}/` automatically
- **Cloud mounting**: plug in cloud providers at `/cloud/{provider}/`
- **Process listing**: `/proc/windows/` lists open windows, `/proc/skin/` shows active skin

### Recently Completed

**6.26** -- Tactical Realms: PRD and game folder created for a new Shining Force-style tactical RPG with D&D Forgotten Realms setting. Comprehensive design document covers 8 races, 10 classes, paper-doll sprite system, BSP dungeon generation, procedural overworld maps, Shining Force-style combat with attack cut-ins, 9 magic schools, 10 weapon categories, 13 terrain types, 40+ enemy bestiary across 5 tiers, class-based companion creatures, 12+ boss archetypes with phase transitions, time-gated daily/weekly/monthly/seasonal content rotation, 6 holiday events (Christmas, Valentine's, Easter, New Year, Chinese New Year, Halloween), and an EntitlementService stub for future monetization. No code implementation yet -- PRD only.

**6.25** -- Dome Keeper UX polish: removed unreadable ore text labels underground (replaced with resource-type emoji icons on tiles). Miner character scaled to fit within tile bounds (was overflowing 40×40 box). Upgrade tree zoom/pan state now remembered between opens (no longer resets to auto-fit each time). Resource mini-icons (emoji) added to resource HUD, upgrade tree cost display, tile/upgrade tooltips, scanner overlay, carried bag indicator, and status bar. Dome hexagon pattern brightened and thickened for better visibility. Underground rendering heavily optimized: scanner/probe/sparkle loops bounded to nearby tiles or viewport instead of iterating the full 8,800-tile grid; all per-tile `shadowBlur` and `createRadialGradient` calls removed; per-speckle highlight/shadow strips eliminated (saves ~40 fillRect calls per ore tile); ore-specific animations (streaks, ripples, facets) limited to 6-tile radius around player; dropped resources viewport-culled, rendered as flat rects instead of arcs+shadowBlur, and auto-despawn after 120 seconds.

**6.24** -- Dome Keeper expansion: tech tree doubled from 48 to 104 nodes with new abilities (Shield Regen, Damage Reflect, Emergency Shield, Ore Detector, Speed Mining, Tunnel Bore, Vein Miner, Double Jump, Wall Climb, Dash, Multi-Shot, Homing, Critical Hit, Explosive Rounds). Underground grid widened from 30 to 110 columns (55 per side). Ore vein pack-spawning with BFS flood fill for natural ore clusters (common 3-8 tiles, medium 2-5, rare 1-4, gems 1-3; deeper veins grow longer). Auto-collect loose resources when switching to underground. Internal resolution doubled to 1400x1000 for sharper visuals with CSS scaling to fill any window size. Underground depth doubled to 80 rows. Dome hex pattern enlarged and brightened. Underground rendering optimized with flat fills, cached color computations, and hoisted constants.

**6.23** -- Dome Keeper mining depth, tooltips & Space Farming fixes: 10 underground depth tiers (Sand through Bedrock) with progressively darker shading and 0.5x-4.0x mining difficulty. Depth-based resource spawn curves (metals shallow/mid, gems only at deep/very deep). Persistent per-tile mining HP with visual crack overlay -- partial progress preserved when moving away. Hover tooltips for underground blocks (type, value, depth, difficulty, HP%), enemies (type, HP, armor, shields), and tech tree nodes (effect, costs, prerequisites). Tech tree uses strict grid layout with no overlapping nodes. Space Farming: auto-harvester truly random crop selection, wind/solar credit income every 5s with fractional accumulators, auto-planter L2 per-tile random crop diversification, plot expansion cycles L/R/T/B single strips with tile-count pricing, fertility hidden on rock/water tiles.

**6.22** -- Dome Keeper resource & tech tree expansion: 11 new minable resources (copper, gold, tin, silver, lead, coal, quartz, redstone, diamond, emerald, ruby) with depth-based spawning. Tech tree doubled from 24 to 48 nodes with new abilities (Auto-Repair, Dome Expansion, Energy Shield, Magnet, Fortune, Silk Touch, Jetpack, Phase Shift, Echo Location, Chain Lightning, Freeze Ray, Plasma Cannon) and tiered resource costs. Tech tree now zoomable (mouse wheel) and pannable (right-click drag). Auto-laser repositioned to dome apex and ghost beam bug fixed. Dome visually thickens with shield level. Space Farming: max zoom out increased to 0.1x, UI click-through fixed, auto-planter two-pass diversification, wind/solar always generate base credits with surplus bonus, fertility hidden on rock/water tiles.

**6.21** -- Space Farming weather & expansion overhaul: rain and thunderstorm weather events (rain boosts growth 1.5x, thunderstorms 2x but damage crops/livestock), solar panels now day-dependent (0 at night, 2x summer, 3x solar flares), wind turbines boosted at night/autumn/thunderstorms, energy surplus sells credits only when bar is full. Plot expansion reworked to grow all 4 sides simultaneously (ring expansion) with tile-count pricing. Hoe tool supports drag-selection for multi-tile operations and converts desert sand to farmland. Building icons get dark backdrops for visibility. Auto-planter diversifies crops within ±0.15 market factor tolerance. Particle effects and floating text scale with zoom level for performance on large grids.

**6.20** -- Space Farming energy & QoL: solar panels and wind turbines generate energy significantly faster (doubled base regen, boosted per-building bonuses). Auto-harvester and auto-planter now use cached Fisher-Yates shuffle arrays (re-randomized every 60s) for even distribution without per-tick overhead. Hoe tool on water tiles fertilizes all 8 surrounding tiles at once. Livestock pens stay integrated in place during plot expansion instead of being relocated. Upgrade shop shows compact level display for infinite upgrades like Plot Expansion.

**6.19** -- Space Farming livestock rework: pens now placed on grid perimeter tiles with auto-relocation on expansion, new Auto-Collector building (300cr, L1-L6) for automated produce collection, livestock buy menu moved to popup panel (L key). Hoed plots show visible furrow lines. Bug fixes: swapped HUD tooltips, steep expansion costs (2.2x→1.5x), auto-planter crop diversification on tied market factor, randomized harvester/planter spot selection.

**6.18** -- Fixed flex layout resize bug: Space Farming (and 10 other games) menu bar/status bar no longer disappear on window maximize/resize. Root cause was missing `min-height: 0` on `.game-frame` flex items. Canvas measurement also reset before parent sizing to prevent inflation.

**6.17** -- Dome Keeper upgrade tree dialog (U key) with 24 nodes across 4 branches (Dome/Mining/Movement/Weapon), Bezier curve connections, prerequisite chains, and tiered resource costs (iron/cobalt/water). Space Farming buildings upgradeable to L6 with scaling range/efficiency/bonuses, wind turbines generating electricity. Bug fixes: rock tile planting blocked, mature crop visual toned down, auto-planter L2 market factor.

- Dome Keeper: Full upgrade tree dialog opens with U key. 24 upgrade nodes organized into 4 color-coded branches: Dome (shields, reinforcement), Mining (tools, carry capacity, drill), Movement (speed, teleporter), Weapon (fire rate, damage, blast, scanner). Nodes have tiered resource costs (basic=iron, advanced=iron+cobalt, elite=all three). Bezier curve connections show upgrade paths. Prerequisite system — must max parent nodes before unlocking children. Game pauses while dialog is open.
- Space Farming: All 11 building types upgradeable from L1 to L6 via right-click. Each upgrade costs 50% of original price. Effects scale: Sprinkler range 1→6, growth +20%→+40%. Harvester interval 2s→0.5s. Silo storage +50→+175. Solar Panel energy +25→+75, income +2cr→+7cr. Wind Turbine energy +15→+90, income +5cr→+15cr. Scarecrow radius 3x3→13x13. Fence L3+ slows animals, L5 blocks and damages. Level badges shown on tiles.
- Space Farming: Wind turbines now contribute to electricity (+15 max energy per turbine per level, +0.3 regen/s per level). Energy HUD shows regen rate.
- Bug fix: Crops and buildings can no longer be placed on rock tiles (added TILE_ROCK checks to plantCrop, hoeFertilize, placeBuilding, updateAutoPlanter).
- Bug fix: Mature crop progress bar dimmed from #0f0 to #4a4, glow effect replaced with subtle crop-colored border to keep emoji icons visible.
- Bug fix: Auto-planter L2 now plants whichever crop has the highest market factor (price multiplier) rather than highest effective price.

**6.16** -- Dome Keeper 5 unlockable tools/gadgets (Drill, Blast Mining, Scanner, Reinforced Dome, Teleporter) with keyboard shortcuts and HUD indicators. Space Farming energy system, hoe tool, auto-planter L1/L2, directional S/W/E/N land expansion, WFC biome generation, silo tooltip enhancement, storage value estimate, and animal kill improvements. Bug fixes: Wordpad color persistence on navigation keys, Dome Keeper laser nozzle ground clamping, plasma pepper visibility, Space Racing AI placement logic.

- Dome Keeper: 5 unlockable tools/gadgets integrated into the upgrade panel. Drill Gadget (25 iron, 30% faster mining in same column), Blast Mining (30 iron, clears 3x3 area, 10 iron/use, 5s cooldown), Scanner (35 iron + 10 cobalt, reveals resources in 3-tile radius), Reinforced Dome (50 iron + 25 cobalt, 25% less damage), Teleporter (30 iron + 15 cobalt, instant surface return, 30s cooldown). Keyboard shortcuts 1-5 for activation.
- Space Farming: Energy system added (100 base + 25 per Solar Panel, 1/sec regen + panel bonus). Auto-harvesters consume 1 energy per harvest, slow to 3x interval below 20% energy. Energy bar shown in HUD.
- Space Farming: Hoe tool added (press T). Left-click on farmland adjacent to water boosts fertility +0.2 (cap 1.5). Right-click on crop with hoe uproots it with 50% seed cost refund.
- Space Farming: Auto-Planter building L1 (200cr, plants user-selected crop on adjacent empty farmland every 15s) and L2 (500cr, plants highest market price crop automatically).
- Space Farming: Land expansion now alternates direction: South, West, East, North, then repeats. Each expansion adds a full strip of tiles in the chosen direction.
- Space Farming: New land tiles generated using WFC-inspired algorithm — neighbor-weighted random (water clusters, rock clusters, sand near water, farmland default).
- Space Farming: Silo tooltip now shows storage capacity increase per silo. Estimated storage value displayed in HUD.
- Space Farming: Animal kills show floating "+10cr" reward text. Crop-damaging animals highlighted in red.
- Bug fix: Wordpad font/highlight color no longer resets on End/Home/arrow key navigation. Pending color tracked and ZWS sentinel re-injected at new caret position after each navigation key.
- Bug fix: Dome Keeper laser nozzle clamped to ~8.5° above ground on both sides. No longer penetrates ground on right or snaps/jumps when mouse moves below ground on left.
- Bug fix: Space Farming plasma peppers now visible. Fixed transparent fillStyle in glow effect (replaced with save/restore and low-opacity fill), added VS16 variation selector to pepper emoji for consistent emoji rendering.
- Bug fix: Space Racing AI opponents can now properly finish races and win. AI stats rebalanced (acceleration 200→270, turn speed 2.0→2.6, max speed cap 0.82→0.93). Placement logic counts opponents with more lap/checkpoint progress.

**6.15** -- Dome Keeper time-based mining with depth scaling, mining progress bar, Mining Tools and Move Speed upgrades, resource drops when inventory full, slower strategic base movement. Space Farming right-click pan, buildings on rock, 5 new building types (Solar Panel/Wind Turbine/Compost Bin/Scarecrow/Fence), unlimited plot expansion, seasons system, day/night cycle with phase-specific crops, silo-based storage caps, wild animal system. Screen shake canvas fix across all 24 games.

- Dome Keeper: Mining is now time-based with depth scaling -- surface blocks take 0.5s, deeper blocks take up to 3x longer. Tile type multipliers (iron 1.5x, cobalt 2x, gadget 2.5x, water 0.8x). Mining progress bar rendered above the block. Mining Tools upgrade reduces time by 20% per level. Drill Speed and Orchard boosts stack.
- Dome Keeper: Resources drop to the ground when inventory is full. Dropped resources persist as colored dots, picked up by walking over them. Only what fits in inventory is collected.
- Dome Keeper: Base movement slowed from 0.06s/tile to 0.15s/tile for more strategic feel. Move Speed upgrade reduces interval by 15% per level. Total of 7 upgrades now available.
- Space Farming: Right-click drag pans the map. Short right-click (< 5px drag) still removes buildings or kills nearby animals. Middle-click and Ctrl+left-click pan also still work.
- Space Farming: Buildings can now be placed on rock tiles. Only water tiles block building and crop placement.
- Space Farming: 5 new building types -- Solar Panel (2 credits/cycle), Wind Turbine (5 credits/cycle + 10% adjacent growth), Compost Bin (+25% adjacent fertility), Scarecrow (protects 3x3 from animals), Fence (blocks animal movement). Total 9 buildings.
- Space Farming: Plot Expansion upgrade unlimited (maxLevel 99, was 3). Soil quality gradually decreases for expansion rows.
- Space Farming: Seasons cycle every 4 days (Spring +10% growth, Summer +25% growth, Autumn +15% harvest yield, Winter -40% growth). Season icon and name displayed in HUD.
- Space Farming: Day/night visual cycle (15s each). 2 new crops: Solar Vine (dayOnly, 35 grow time, 35cr) and Lunar Moss (nightOnly, 35 grow time, 28cr). Void Mushroom also nightOnly.
- Space Farming: Inventory panel shows harvested crops with storage capacity (50 base + 50 per Silo). Harvesting blocked when full with "Storage Full!" message.
- Space Farming: Wild space mice spawn every 60-120s, path toward nearest crop and eat it. Blocked by Fence tiles, scared by Scarecrows. Right-click to kill for 10 credits.
- Screen shake fix: ScreenShake.apply() now calls ctx.save(), new restore() method calls ctx.restore(). All 24 games updated to prevent cumulative canvas translation drift across frames.

**6.14** -- Dome Keeper underground expansion (30x40 grid with scrolling camera, turret nozzle along dome arc, depth-scaled resources, gadget chambers), Space Farming terrain system (4 tile types with per-tile fertility, 4 building types), Space Racing instant mouse steering, Tower Defense brightened graphics, and 3 bug fixes (Spreadsheet/Wordpad color pickers, Window Manager maximize/restore button).

- Dome Keeper underground expansion: Grid expanded from 14x10 to 30x40 tiles with scrolling camera that follows the player. Turret nozzle moves along dome arc to properly hit ground enemies on both sides. Resources scale with depth (cobalt richer deeper). 2-4 gadget chambers (golden 2x2 tiles) spread across the map with mine gadgets to discover.
- Space Farming terrain and buildings: 4 tile types (farmland/rock/water/sand) with natural clustering, per-tile fertility (0.5-1.0) replacing row-based soil quality, water tiles boost adjacent growth +15%, sand tiles reduce growth 0.7x, rock tiles unusable. Building system with 4 buildings (Sprinkler +20% adjacent growth, Harvester auto-harvests adjacent mature crops, Greenhouse protects adjacent from weather, Silo +10% global sell price stacking), building bar UI with B key toggle, right-click to remove buildings. Updated tutorial with terrain and building pages.
- Space Racing: Ship now directly follows mouse cursor while button pressed (instant steering), replacing the previous gradual angular interpolation.
- Tower Defense: Brightened all graphics (terrain, towers, enemies, UI) for better visibility.
- Bug fix: Spreadsheet font color, fill color, and tab color buttons now properly open color palette (rewired from data-action to direct click listeners).
- Bug fix: Wordpad text color no longer resets when moving cursor through differently colored text (removed foreColor tracking in selection change handler, inserted styled zero-width span for collapsed cursor coloring).
- Bug fix: Window Manager maximize/restore button now correctly swaps to restore icon using second Action=22 base button.
- Maintenance: versions.js added 23 missing apps, removed 4 stale entries (freecell, solitaire, spider-solitaire, shared).

**6.13** -- Window Manager frameless window mode, maximize button restore icon swap, Media Player Winamp compact frameless mode, SEO structured content divs for all 69 app HTML pages, and all 70 app ReadMe.md files aligned with categorized user stories.

- Window Manager: Frameless window mode -- apps can request window frame removal via SetFrameless API.
- Window Manager: Maximize button swaps to restore icon when window is maximized.
- Media Player: Winamp compact mode now uses frameless window (no title bar or borders visible).
- SEO: Hidden structured content divs added to all 69 app HTML pages for search engine indexing.
- Documentation: All 70 app ReadMe.md files aligned with categorized user stories and feature checkboxes.

**6.12** -- Office Suite Round 3 (20 new features across Notepad, WordPad, Spreadsheet, Presentations -- 5 per app), native SZ.ColorPalette integration replacing all browser color pickers in Office apps, game enhancements (Space Combat boss shields/formations/autofire/multi-edge spawning, Tower Defense 4 new tower types + sell/repair + floor effects, Space Farming upgrades/crops/weather/land expansion/market/zoom, Dome Keeper continuous turret aiming/gadgets/enemy types, Space Racing mouse steering, Bomberman powerup destruction), and 20 bug fixes including ColorPalette callback order, Spreadsheet color picker visibility, WordPad color persistence, Tower Defense 0hp enemies, Space Racing position display, Dome Keeper statusbar/turret arc. Removed 9 phantom game entries.

- Office Suite Round 3: 20 new features across all 4 Office apps (5 per app). Notepad: sort lines (ascending/descending/case-insensitive/numeric with remove duplicates), convert case (5 modes operating on selection or full text), text statistics dialog (9 metrics), auto-complete (document word list with prefix matching, dropdown at caret), split view (synced top/bottom panes with draggable splitter). WordPad: table style gallery (12 presets with visual previews), mail merge fields (Mailings tab with CSV data source, preview mode, multi-document merge), compare documents (LCS diff with split-view green/red highlighting), macro recorder (Record/Stop/Play with action capture), accessibility checker (6 issue types with Fix buttons and WCAG contrast checking). Spreadsheet: status bar calculations (live Sum/Average/Count/Min/Max with right-click toggle), quick analysis tool (floating button with Formatting/Totals/Tables tabs), flash fill (pattern detection from adjacent column examples with ghost preview), Power Query Lite / Get Data (CSV/JSON/HTML import with preview grid), cell dropdown calendar (month grid popup for date cells). Presentations: enhanced rehearsal timings (per-slide timer with save and auto-advance), slide notes export (print-ready HTML with thumbnails), presentation outline print (hierarchical text extraction), summary zoom (clickable thumbnail summary slide with section navigation), element locking (prevent move/resize/delete with lock icon overlay).
- ColorPalette fix: `#pick()` now saves callback reference before calling `hide()` -- resolves color picker callbacks never firing across all Office apps
- WordPad: text/highlight color saves and restores selection before execCommand, table cell-bg uses color palette instead of prompt(), shape click selects (dblclick enters text edit), Presentations element color callback captures selected elements at palette-open time
- Space Combat: Boss HP buffed (Commander 150, Destroyer 350, Mothership 600, Dreadnought 1000), shield mechanic (break before damage, regen after delay), 3 new attack patterns (spiral burst, cross beams, mine deployment), quadratic HP scaling per cycle, formation spawning (V/ring/line/diamond) with wave-based selection, autofire on mouse hold, multi-edge enemy spawning (top/left/right/bottom with wave-gated unlock), 5 path patterns (straight/sine/zigzag/arc/dive)
- Tower Defense: 4 new tower types (Ice freeze, Fire burn DoT, Chain Lightning, Sniper), sell/bulldozer (50% total investment), tower damage and HP repair, build during waves, 10x max speed toggle, dynamic palette button sizing, floor effects (lava tiles from fire tower, ice tiles from ice tower with slow, buildable spike traps with constant damage), 0hp enemy bug fixed (dead enemies skipped in targeting/splash/chain, cleanup sweep in update loop)
- Space Farming: Upgrade shop (growth speed/yield/weather resistance/auto-harvest/plot expansion/soil quality/market access/irrigation), 3 new crops (Void Mushroom/Plasma Pepper/Astral Flower with weather affinities), weather visual effects (solar glow particles, meteor rain streaks), enhanced particle effects on plant/grow/harvest, land expansion with soil quality tiers, price fluctuation market (60s intervals), map zoom (0.5x-2.0x) and pan (middle-click/Ctrl+drag)
- Dome Keeper: Continuous rifle aiming with visible rotating turret barrel, mouse-tracked aim, keyboard A/D aiming, muzzle-based projectile spawning, turret angle clamped below horizontal to hit ground enemies. Gadget system: 4 primary gadgets (Shield Generator absorbs first hit per wave, Repellent Field slows enemies, Orchard grows speed-boost fruits, Droneyard auto-transports resources) chosen at game start, plus 6 mine chamber gadgets (Auto Cannon, Stun Laser, Blast Mining, Probe Scanner, Dome Armor, Condenser) found as golden 2x2 tiles underground. Two enemy types: ground walkers (legs, wobble) and airborne flyers (wings, bat-like, faster/less HP). Gradual difficulty: wave 1 enemies are one-shot kills, armored from wave 9, shielded from wave 11, bosses every 5 waves from wave 15 (crown/horns, 8x HP). Mouse-based underground navigation: click empty tiles to auto-move via BFS pathfinding, click distant blocks to path-then-mine. Wave interval increased to 40s. Statusbar maximize fixed (flex layout)
- Space Racing: mouseControlActive resets on pointer release, mouse steering (ship follows cursor while button pressed, auto-accelerates), position display uses fractional checkpoint distance (no longer always shows 1st place)
- Bomberman: Sprite frame mapping rewritten with correct column assignments (stand/walk per direction) and left-facing horizontal flip, explosions destroy powerups with particle effects and floating text
- Removed 9 phantom game entries from manifest/changelog/ReadMe (fantasy-adventure, text-adventure, visual-novel, survival-horror, space-colony, space-trading, space-exploration, space-strategy, space-horror)
- Office Suite MS Office Parity: 21 features across Wordpad, Spreadsheet, and Presentations to close remaining gaps with MS Office
- Wordpad parity: Expanded shape library (~30 SVG shapes in 5 categories with categorized picker flyout and text-inside-shapes via contenteditable overlay), custom margins dialog (4-directional margins + gutter with numeric inputs), multilevel list numbering (dynamic CSS counters with Tab/Shift+Tab level promotion/demotion, 4 numbering styles: decimal/alpha/roman/bullet-mixed), grammar check enhancement (13 rules including passive voice, double negatives, run-on sentences, commonly confused words, subject-verb disagreement, redundant phrases), comments/track changes DOCX round-trip (import/export word/comments.xml with commentRangeStart/End markers and w:ins/w:del tracked changes), section-specific properties dialog (tabbed dialog for margins/layout/headers-footers per section), image effects (Picture Format contextual tab with shadow/glow/soft-edges, brightness/contrast sliders, grayscale/sepia filters stored as data attributes), auto-correct expansion (~215 entries + 22 symbol auto-format rules + URL auto-hyperlinking)
- Spreadsheet parity: Formula auto-complete (FUNCTION_CATALOG with ~70 functions showing name + description dropdown positioned below formula bar/in-cell editor, arrow key navigation, Tab/Enter acceptance), OFFSET function (parse base reference, apply row/col offsets, construct new range with optional height/width), TRANSPOSE function (swap row/col indices for referenced range), undo history dropdown (descriptive labels on undo actions, dropdown arrow next to Undo button showing recent steps with hover-highlight-all-above and click-to-undo-multiple), Format Cells dialog enhancement (Protection tab with Locked/Hidden checkboxes, sample preview on Number tab, custom format code list)
- Presentations parity: Video/audio playback in slideshow (auto-play media after transition, click-to-play for manual, pause on slide exit), table cell operations (context menu with Insert/Delete Row/Column, Merge/Split Cells via data model mutations on element.cells[]), custom slide size (presets for 16:9/4:3/HD with custom dimensions, dialog in Design tab, dynamic rendering), pen/laser pointer in slideshow (P/L/E keyboard shortcuts, canvas overlay for freehand drawing, red glow laser dot, auto-hide toolbar), animation effect options (EFFECT_OPTIONS map with per-effect direction/sequence/bounce settings, Effect Options dropdown in Animations tab), master slide editing (real editing mode with master thumbnails, editable master elements, close banner, master elements rendered as background layer on all slides), SmartArt visual node editor (text pane with indentation-based hierarchy, Tab/Shift+Tab promote/demote, live preview re-render), action button proper dialogs (structured dialog replacing prompt() calls with action type/URL/label/shape fields), custom motion paths (custom-path animation preset, click-to-record waypoints, dashed line SVG preview, @keyframes generation from waypoint array)
- Spreadsheet enhancements: Page Up/Down and Ctrl+Home/End navigation, external clipboard paste support, Ctrl+; date/time insertion, chart data binding with live updates, chart context menu (edit/type/colors/legend/labels/delete), full chart options dialog with title/axis/trendline/data labels/legend controls
- Presentations enhancements: Speaker notes panel toggle, transition duration control properly synced across slides, slide sorter drag-and-drop reordering with undo support, improved text placeholder editing with click-to-cursor positioning, transition gallery with SVG mini-thumbnails, context menu z-index fix
- Wordpad enhancements: Real-time word count in status bar with selection tracking, enhanced find/replace with live highlighting and match navigation, page break indicators in print layout mode, shape tools module (click-select/drag-move/resize shapes with 8-handle overlay), equation editor dialog fix, style gallery cursor preservation
- Office color palette: "More Colors" button launches SZ color picker app via postMessage instead of native browser color input
- Card games overhaul: Uno rewrite (black wild cards with rainbow quadrant art, color choice overlay, configurable house rules with localStorage persistence), Skat rewrite (bidding phase with bid/pass buttons, trick-based scoring with card point values, game-end detection after 10 tricks, declarer/defender role labels), green table gradient smoothly covers full canvas diagonal, standalone Solitaire/FreeCell/Spider apps removed from manifest (consolidated into card-games suite)
- Bomberman: Sprite animation fix (walkFrame reset on direction change prevents frame-direction mismatch)
- Cookie Clicker: Fixed [object Object] tooltip rendering (proper type coercion for line objects), increased tooltip offset to prevent blocking upgrade clicks
- Cooking Game: 5-type powerup system (Time Freeze pauses patience, Speed Boost, Precision widens cook zone, Double Tips, Restore Patience) with floating emoji collectibles, active powerup badges, and click-to-collect
- Dome Keeper: Canvas maximize to parent container, underground transition animation, Minecraft-style ore tile textures with 3D beveling, dome positioned at ground surface, enemy spawn restricted to left/right sides and sky only
- Endless Runner: Click-to-lane movement (clicking a different lane moves sprite there, clicking current lane jumps)
- Fantasy Cards: Mouse click to start game from menu screen
- Fantasy Puzzle: Canvas maximize to parent container, in-game instructions overlay explaining mechanics
- Tower Defense: Fixed first-click crash (restricted tower placement to STATE_PLAYING only)
- Physics Puzzle: Canvas maximize to parent container, drag-to-move already-placed objects during building phase with pointer capture
- Rhythm Game: Full mouse support (click to start, click lanes to hit notes), combo system with pulsing text display and color-coded milestones (10/30/50/100), rank-scaled particle effects (sparkles on perfect, bursts on great/good, gravity particles on miss), lane flash on hit, expanding glow rings on perfect, escalating screen shake on consecutive misses
- Space Farming: Canvas maximize, comprehensive tooltip system for crop tiles, empty plots, crop bar, sell button, livestock pens, livestock buy options, and header stats
- Space Mining: Mouse-only input mode (click-hold to fly toward cursor, auto-drill on nearby asteroids, click station to sell/shop), parallel to existing keyboard controls
- Space Racing: Gravity wells (planets/stars/black holes with inverse-square gravitational pull and visual rendering), wormhole portals (paired teleportation with particle effects and cooldown), multi-layer parallax starfield with twinkling, thrust exhaust particles and speed trail effects
- Mind-Bending Puzzle: Canvas maximize to parent container
- Asteroids: Mouse-only controls (smooth mouse-aim rotation, click to shoot, click mode cards to start)
- Game-wide tutorial system: Added 2-page tutorial overlays to 12 games (Bomberman, Boulder Dash, Bubble Bobble, Platformer, Space Combat, Space Farming, Space Racing, Dome Keeper, Endless Runner, Physics Puzzle, Space Mining, Fantasy Puzzle). Each tutorial has localStorage persistence, H key toggle, and Help menu entry.
- Bug fix: Presentations textfield editing — fixed stale DOM references after slide re-render, added double-click detection for text editing mode, added input/blur event listeners for content syncing to data model
- Bug fix: Presentations/Wordpad/Spreadsheet context menus — added right-click context menus: text editing context menu in Wordpad (Cut/Copy/Paste/Bold/Italic/Underline/Alignment), cell context menu in Spreadsheet (Cut/Copy/Paste/Delete/Insert Row-Col/Sort), general context menu in Presentations for all element types
- Bug fix: Bomberman right-facing sprites — right direction now mirrors left-facing sprites via canvas scale(-1, 1) instead of using wrong sprite columns
- Bug fix: Boulder Dash crystal transparency — gems render over cave background instead of opaque colored rectangles
- Bug fix: Flappy Bird parallax scrolling — fixed modulo wrapping to match tile spacing (60px tiles instead of canvas width)
- Bug fix: Space Combat wave 4 endless loop — swarm enemy spawning no longer double-counts waveEnemiesLeft
- Bug fix: Endless Runner obstacle timing and background — divided gap constants by scroll factor, fixed skyline wrap to match pattern width, fixed guardrail post scroll direction
- Bug fix: Mind Puzzle collision detection — added isSolid() and resolveCollisions() for solid-object collision, added interaction handlers for all 8 object types (fracture, echo, nexus orb, shadow, color tile, phantom bridge, clue, goal)
- Cooking Game overhaul: Fixed graphical glitches (background z-order, recipe button overflow, screen shake restore), added weighted recipe selection with streak prevention, completely overhauled graphics with gradients, detailed procedurally-generated character sprites, and distinct food icons
- Cookie Clicker expansion: Added hover tooltip system showing detailed info before purchase (building description, per-unit CPS, CPS delta preview, cost efficiency), 6 new buildings (Shipment through Prism), 30+ new upgrades, 34+ new achievements, scrollable buildings panel, per-building CPS display
- Dome Keeper visual overhaul: 49 visual improvements including mining animations (pickaxe swing, rock crumble, dust clouds), textured rock/dirt/ore tiles, metallic dome with rivets, distinct alien sprites, combat effects, parallax starfield, animated miner sprite, gradient HUD bars
- Fantasy Cards enhancement: Added detailed descriptions with exact numeric effects to all 55 cards, card type color coding (attack=red, defend=blue, heal=green, buff=gold, debuff=purple), card hover tooltip, How to Play tutorial, enhanced card rendering with gradient backgrounds and mana gems, improved deck builder and menu screen
- Fantasy Puzzle enhancement: Added 4-page tutorial overlay, valid move highlighting with color-coded indicators, objectives panel, level hints, tile hover tooltips
- Tower Defense expansion: Added 8 new tower types (Poison/Tesla/Mortar/Flame/Ice/Fire/Chain Lightning/Sniper = 13 total), 3 new enemy types (Healer/Swarm/Shield = 8 total), auto-wave mode, mouse-only controls, pre-wave warnings with path visualization, improved tower/enemy rendering, sell/bulldozer (50% refund), tower damage/repair system, build during waves, 10x speed toggle
- Physics Puzzle visual overhaul: Sky gradient with twinkling stars, metallic launcher, animated pulsing target, beveled structures with crack damage, gradient-filled objects (metallic ramp, wooden block, animated spring), rubber ball with motion blur
- Rhythm Game music and difficulty: Added complete Web Audio API procedural music system with per-song melody/bass/hi-hat/kick, 6 different musical scales/waveforms, hit/miss sound effects. Reduced difficulty: 57-75% wider timing windows, 35% slower notes, lower BPMs
- Space Farming drag selection: Added full drag selection system with pointer capture, per-tile highlights (green=plant, gold=harvest, red=no action), dashed selection border
- Space Mining enhancement: Added 3-layer parallax starfield with nebula patches and shooting stars, 5-upgrade shop at repair station (Drill/Cargo/Engine/Scanner/Armor), 5 powerup types (Speed/Drill/Shield/Magnet/Double Value), 4-page first-time tutorial
- Space Racing enhancement: Reduced AI difficulty (lower acceleration, reaction delay, random mistakes), 5 unique AI personalities with distinct shapes/colors/behavior, 5 selectable ships with different stats, 4-category upgrade system with 5 levels each
- Card Games Suite architecture: Extracted shared card-engine.js with common rendering/animation/utilities, extracted all 7 inline variants (Blackjack/Poker/Uno/Skip-Bo/Skat/Canasta/Doppelkopf) into separate variant files, refactored 3 existing variant files (Solitaire/FreeCell/Spider) to use shared engine, slimmed controller.js to pure orchestrator
- Office Suite shared module refactor: Extracted 6 reusable modules from 3 Office apps (WordPad, Spreadsheet, Presentations) into `Applications/shared/`: spell-check-core.js (dictionary loading, Levenshtein suggestions, custom dictionary CRUD), format-painter.js (state machine with single/sticky mode, Escape cancel), color-palette.js (40-color Office grid with recent colors and "More Colors"), font-picker.js (15 font families and 16 sizes with preview), find-replace.js (panel with case/whole-word/regex options), border-picker.js (position grid + 7 styles + color). All 3 apps rewired to delegate to shared modules, eliminating ~1500 lines of duplicated code.
- Spreadsheet new features: Text rotation (0/45/90/-45/-90/vertical with CSS transform/writing-mode and XLSX round-trip), merge & center dropdown (Merge & Center, Merge Across, Merge Cells, Unmerge), named ranges UI (Name Box dropdown with defined range navigation, Define Name dialog, Name Manager), 3 new conditional formatting icon sets (4-arrows, 3-symbols check/warning/cross, 3-stars), chart trendlines (linear/exponential/polynomial least-squares regression rendered as dashed overlay on scatter/line/bar charts), chart data labels (show value/percentage/category name with smart contrast colors positioned above bars/slices/points)
- WordPad new features: Document templates (3 built-in Letter/Report/Resume templates, template picker dialog, save-as-template to localStorage), navigation pane enhancement (hierarchical heading tree with H2 nested under H1, expand/collapse toggles, search filter), restrict editing (No restrictions/Tracked changes only/Read-only modes with optional password, contentEditable control), extended columns (1-6 columns + custom dialog with column gap control)
- Presentations new features: PDF export (render slides to hidden print container with @media print rules, page-break-after per slide, trigger window.print()), Table Design contextual ribbon tab (8 preset table styles, header row/banded rows checkboxes, border picker via SZ.BorderPicker), shape format panel (right sidebar with Fill/Line/Shadow/Size-Position/Text sections, instant apply on change), alt text for images (element.altText data model, Edit Alt Text dialog in context menu, PPTX descr/title attribute round-trip, img alt attribute on rendered images)
- WordPad Office parity batch 2: Persistent header/footer editor with 7 field code types (PAGE, NUMPAGES, DATE, TIME, FILENAME, AUTHOR, custom text) with interactive toolbar and DOCX field code roundtrip (w:fldChar/w:instrText), multi-column text flow rendering with column break support and CSS column-count layout, watermark DOCX roundtrip (text watermarks exported/imported as VML v:textpath shapes in header XML with v:shapetype WordArt, image watermarks exported/imported as VML v:imagedata with header-level relationship files), comment reply threading enhancement (reply button per comment, threaded/nested display with indentation)
- Spreadsheet Office parity batch 2: What-If analysis / scenario manager UI (create/edit/delete named scenarios with cell-value sets, apply/compare, summary dialog), chart title and axis labels (editable title and X/Y axis labels on all chart types with dedicated inputs in chart options dialog), 3 advanced chart types (waterfall with positive/negative/total color-coded bars, treemap with hierarchical sized rectangles, funnel with descending-width stages = 14 chart types total), pivot table configuration UI (field zone assignment dialog with sum/count/average/min/max aggregation, banded row styling)
- Presentations Office parity batch 2: Freeform shape drawing (click-to-add polyline/polygon vertices, close path on first vertex click, SVG polyline/polygon rendering), outline view (text-based slide outline with heading extraction from text elements), notes page printing (Print Notes option rendering slides alongside speaker notes), photo album batch import (multi-image file picker with thumbnail preview, configurable layout: 1/2/4 per slide or 1 with title, frame shapes: rectangle/rounded/oval, optional filename captions, background color picker)
- Notepad new features: Code folding (brace-based fold region detection with gutter ▶/▼ markers, click to toggle, fold badges showing hidden line count, dimmed folded content), minimap (canvas-rendered document overview with viewport indicator, click to navigate), line bookmarks (Ctrl+F2 toggle, F2/Shift+F2 navigation, visual dot indicators in gutter, clear all, ribbon Bookmarks group), persistent settings (all editor preferences saved to localStorage via debounced auto-save, restored on load with UI checkbox sync), drag-and-drop file open (drop files onto editor with dashed-border overlay feedback, FileReader text loading with automatic language detection from filename)
- WordPad new features: Word Art (8 preset styles with CSS gradients/shadows/strokes, dialog with style gallery and live preview, insert as styled div), Quick Tables (5 template presets: calendar grid, matrix, tabular list, double table, with subheadings; gallery dialog with preview tiles), Document Inspector (word/character/paragraph/image/table/heading/link counts, estimated reading time, stats grid dialog), Reading Mode (distraction-free view hiding ribbon/status bar, serif font with comfortable typography, F11 toggle, floating exit button), Form Fields (inline text input, checkbox, and dropdown form controls with contenteditable=false, dashed border styling)
- Spreadsheet new features: Sheet tab drag reorder (HTML5 drag-and-drop to rearrange sheet tabs with visual drop indicator), HYPERLINK function (returns clickable links rendered as blue underlined anchors in cells), 5 statistical distribution functions (NORM.DIST/NORM.INV/T.DIST/POISSON.DIST/BINOM.DIST with full mathematical implementations including error function, incomplete beta, and log-gamma), cell comment threading (threaded discussions with author/timestamp, reply/delete, positioned popup, red triangle indicator, context menu integration), bubble charts (3-column X/Y/Size data, normalized bubble sizing, multi-series support, grid and axis labels)
- Presentations new features: Equation editor (10 templates: fraction/sqrt/exponent/subscript/summation/integral/matrix/supSub/limit/quadratic, 28 math symbols palette, HTML/CSS rendering), Animation Painter (copy animations from selected element, click to paste with deep-clone and new IDs, crosshair cursor indicator), transition sound effects (5 synthesized sounds: applause/chime/click/drumroll/whoosh via Web Audio API OscillatorNode, per-slide sound selection, plays during slideshow transitions), eyedropper color picker (crosshair mode, hit-test element color sampling, applies to fill/text/border target), image cropping (8-handle crop overlay with darkened mask regions, drag to adjust, clip-path inset application, stored in element data model)
- Spreadsheet Phase 1-2: Formula engine expansion + core editing & formatting. 16 new formula functions (XLOOKUP, XMATCH, FILTER, SORT, UNIQUE, TEXTJOIN, MINIFS, MAXIFS, CEILING.MATH, FLOOR.MATH, AGGREGATE, ROMAN, ARABIC, BASE, DECIMAL, SUBTOTAL), array formula support (Ctrl+Shift+Enter with {=formula} display and spill mechanism), Format Painter (single-click and sticky double-click mode), Clear Formatting, full Excel-style custom number format parser (4-section codes, color codes, conditional formats, date/time tokens, scientific notation, percentage, thousands separator), custom cell styles creation dialog, "Custom" option in Number tab of Format Cells dialog
- Presentations app: PowerPoint-like presentation editor with Office-style ribbon UI (7 tabs incl. Review), slide editor with 6 layout templates, 5 element types (textbox, image, shape, table, group), 8 preset themes, background customization, 60+ slide transitions via shared transition engine, fullscreen slideshow with keyboard navigation, PPTX import/export via JSZip, PNG export, slide sorter view, speaker notes, undo/redo, modular architecture (slide-renderer, pptx-engine, slideshow-mode, spell-check). Phase 1 editing tools: element rotation, alignment/distribution, snap-to-grid, smart guides, Format Painter, Find and Replace, element grouping, hyperlinks, slide numbering/footer, spell check
- Shared transition engine: extracted 60+ slideshow transitions from desktop.js into `js/transition-engine.js` (`SZ.TransitionEngine`), consumed by both desktop background slideshow and presentations app slideshow mode. Includes fade, dissolve, push, wipe, split, reveal, cover, uncover, flip, cube, zoom, morph, clock-wipe, blinds, checkerboard, curtain, origami, and many more.
- Touch/mouse input for all games: click/tap-to-start added to 11 keyboard-only games (tetris, snake, pacman, bomberman, space-mining, space-racing, platformer, boulder-dash, bubble-bobble, asteroids, space-invaders); swipe controls for Snake, Pac-Man (swipe to change direction), and Tetris (swipe to move, tap to rotate, swipe up for hard drop); all overlay texts updated to mention tap/click
- Space Combat content expansion: 4 new weapons (shotgun, lightning, flak, railgun = 9 total), 4 new enemy types (cloaker, minelayer, swarm, shieldbearer = 11 total), boss system every 5 waves (Commander/Destroyer/Mothership/Dreadnought with enrage, shields, spiral burst/cross beam/mine attacks), formation spawning (V/ring/line/diamond patterns), quadratic HP scaling per cycle, 2 new persistent upgrades (bullet size, magnet range), max upgrade level 5, max multiplier 12
- Bug fix: Space Puzzle probe drag after losing life (state reset in resetObject)
- Bug fix: Bomberman grass sprite using correct tile coordinates
- Bug fix: Bomberman enemy-player collision now distance-based during smooth movement
- Bug fix: Bubble Bobble bubbles now collide with platforms, have level-dependent lifespan, and per-level wind/flow properties
- Taskbar improvements: overflow handling (hidden scrollbar, mouse wheel scroll, ResizeObserver), per-button right-click context menu (Close, Close All, Close All of Same App, window arrangement), appId plumbing through window creation
- Window Manager: added tileGrid() arrangement (NxM grid using ceil(sqrt(n)) columns), exposed in both taskbar and desktop context menus
- Task Manager: multi-select support (Ctrl+Click toggle, Shift+Click range select, batch End Task with dynamic count badge, min-width button to prevent label jitter)
- E-Mail Signature Generator: added flat-top hexagon frame variant (7 total shapes), replaced inline SVG social icons with Simple Icons CDN (14 services total)
- Font Viewer: migrated from menu bar to Office-style ribbon UI with File/Home/View tabs, SZ Color Picker integration for text color
- Color Picker: mode-specific visual pickers (HSV: hue ring + SV square, HSL: hue ring + rotating SL triangle, CMYK: filled color disc + K bar), increased default window height
- Function Plotter: added EnableVisualStyles() and skin-aware button theming
- README Generator: fixed badge builder logo grid (undefined variable reference)
- E-Mail Signature Generator: added 6 photo frame shapes (circle, square, rounded square, hexagon, diamond, octagon) with frame selector in both form panel and ribbon Template tab
- Paint: fixed opening mounted (FSAA) images — falls back to `ReadAllBytes` → data URL when `ReadFile` returns binary garbage instead of a data URI
- Explorer: added full keyboard navigation — arrow keys (grid-aware column stepping), Shift+arrow for extend selection, Home/End, PageUp/PageDown, Alt+Enter for properties
- Shared UI modules (`Applications/shared/`) — extracted ribbon, menu bar, dialog, and syntax highlighter infrastructure into 8 reusable modules. All 45 apps migrated from inline duplicated CSS/JS to shared module imports. Net reduction: ~8,400 lines of duplicated code. Ribbon module used by 10 apps, menu bar by ~30 apps, dialog by ~42 apps, syntax highlighter by 3 apps.
- E-Mail Signature Generator upgraded from menu bar to Office-style ribbon UI with Home/Template/View tabs, accent color picker, social icons and photo visibility toggles
- Font Pairing Tool upgraded from menu bar + controls bar to Office-style ribbon UI with Home/Typography/View tabs, weight samples toggle
- Mock Data Generator output enhanced with syntax highlighting for JSON, SQL, and XML formats
- Cookie Banner Generator code export enhanced with per-language syntax highlighting (HTML, CSS, JavaScript) via shared SyntaxHighlighter module
- Windows DLL-like API system (`SZ.Dlls.*`) — `User32`, `Kernel32`, `GDI32`, `Shell32`, `ComDlg32`, `Advapi32` namespaces
- WindowProc dispatch — apps register handlers for `WM_THEMECHANGED`, `WM_SETTINGCHANGE` broadcasts
- MessageBox dialog (XP-style modal with icons, skinned buttons, MB_OK/MB_YESNO/MB_OKCANCEL)
- File type associations — manifest-defined `fileTypes[]` per app, specificity-based matching via `sz:shellExecute`
- `GetCommandLine()` — apps read URL params on startup to auto-open files from Explorer
- Registry-like settings API (`Advapi32.RegQueryValue/RegSetValue`) with `WM_SETTINGCHANGE` broadcast
- MVC app refactoring — all apps split into index.html (loader), styles.css, controller.js
- System metrics query — screen dimensions, work area, taskbar height, caption height
- Common file dialogs (Open/Save As) with VFS navigation, upload from PC, download to PC
- Start menu MRU (most recently used) + All Programs with categories and flyout submenus
- Sub-skin / color scheme support in Control Panel (LUNAX ships with Blue/Olive Green/Silver/Royale variants via WBA data)
- Small icons mode in start menu
- Desktop icon dragging (free-form placement, positions saved to localStorage)
- Taskbar auto-hide with proper background rendering
- Theme engine styles buttons/inputs in app iframes with skin colors
- Explorer: FilePilot-inspired multi-pane file manager with ribbon UI, multi-pane split layout, navigation tabs, three view modes, preview pane, command palette, bulk rename, expand folder mode, directory watching
- VFS operations: rename, copy, move
- Transparency mask support (alpha channel from mask BMPs)
- FreeCell, Spider Solitaire, Color Picker, Markdown Editor, Hex Editor, Spreadsheet apps
- Icon Editor: multi-image ICO/CUR editor with Office-style ribbon UI, pixel-level alpha, ICO parse/write, PE multi-icon resource browser, selection tool (select/move/crop), clipboard (cut/copy/paste/paste-as-new), filled shapes, configurable brush size, rotate 180°, shift/offset, Escape key (cancel/deselect/close), undo/redo dimension restore, unsaved-changes guard on exit/open/import, image import, favicon export
- WordPad: Office parity upgrade — DOCX as native default save format with custom OOXML parser (import) and full `buildDocxPackage()` (export with images/tables/lists/hyperlinks/bookmarks/headers/footers), image resize handles (8-handle overlay with proportional/free aspect) and 6 text wrapping modes, comments system with sidebar panel and DOCX round-trip, track changes with accept/reject and Show Markup toggle, table of contents with auto-update, footnotes with auto-renumbering, multi-level lists (3-level CSS counters), multi-column layout with column breaks, Review ribbon tab
- WordPad Round 2: Modular split (docx-engine, rtf-engine, comments-tracking, toc-footnotes, image-tools), spell checker (English + German dictionaries with Levenshtein suggestions, wavy underline, F7, custom dictionary), visual styles gallery (10 built-in styles with preview tiles, right-click modify, custom styles), equation editor (11 structure templates, Greek/operator/arrow symbols, contenteditable preview)
- WordPad Sprint 1: 10 standalone features — format painter (single/sticky mode with 8 captured styles), character spacing (5 presets via letter-spacing), drop caps (float-left 3.5em first character, toggleable), document properties dialog (title/author/subject/keywords/description/dates), word count dialog (pages/words/chars/paragraphs/lines), image watermarks (file input with FileReader, tabbed watermark dialog), auto-correct module (~40 typo corrections, smart quotes, auto-capitalize), text effects (shadow/outline/glow via span wrapping), print preview (full-screen paginated overlay with headers/page numbers), image crop tool (8-handle overlay with shading and clip-path inset)
- WordPad Sprint 2-3: Field codes engine (PAGE/NUMPAGES/DATE/TIME/SEQ/REF/FORMULA field types with live evaluation, debounced auto-update), auto page numbering via field codes in headers/footers, caption management (Figure/Table/Equation labels with SEQ auto-numbering, above/below positioning, decimal/alpha/roman formats), cross-reference dialog (headings/bookmarks/figures/tables with text/page/label reference types), section model (section breaks with next-page/continuous/even-page/odd-page types, per-section properties stored as data attributes), page borders dialog (solid/dashed/dotted/double styles, apply to document/section/first-page), line numbering (CSS counter-based with ::before pseudo-elements), different first/odd-even headers-footers per section, gutter and mirror margins
- Spreadsheet: Office parity upgrade — XLSX as native default save format with enhanced style/merge/freeze round-trip, auto-fill drag with pattern detection (numbers, days, months, text+number, formulas), data validation (list/number/text-length with dropdown UI), pivot tables with aggregation engine and config dialog, 14 chart types as inline draggable/resizable charts, sparklines (line/column/win-loss) rendered in cells
- Spreadsheet Round 2: Modular split (formula-engine, chart-engine, xlsx-engine, pivot-engine, data-tools), Goal Seek solver (Newton's method with damping), sheet/cell protection (SHA-256 password, 11 granular permissions), print area and page breaks (set/clear area, H/V breaks, break preview)
- Spreadsheet Phase 1-2: 16 new formulas (XLOOKUP, XMATCH, FILTER, SORT, UNIQUE, TEXTJOIN, MINIFS, MAXIFS, CEILING.MATH, FLOOR.MATH, AGGREGATE, ROMAN, ARABIC, BASE, DECIMAL, SUBTOTAL), array formula support with Ctrl+Shift+Enter, Format Painter, Clear Formatting, custom number format parser, custom cell styles
- Spreadsheet Phase 3-5: Formula-based conditional formatting rules (relative reference adjustment per cell, format options for font/bg/bold/italic), Manage CF Rules dialog (reorder/edit/delete rules, Stop if True per rule, priority display), Text-to-Columns wizard (delimited + fixed width, multi-step with preview), Remove Duplicates dialog (column selection, headers support, row compaction), Advanced Sort (multi-level, case sensitive, A-Z/Z-A), Advanced Filter (criteria range, AND/OR logic, wildcard support, unique records), Group/Outline (row/column groups with collapsible +/- buttons, level indicators, tree lines), Subtotals (group-by column with SUBTOTAL formulas, 8 functions), Consolidate (combine multiple ranges with SUM/COUNT/AVG/MAX/MIN/PRODUCT), Trace Precedents/Dependents (SVG arrow overlay with arrowheads and dots), Remove Arrows, circular reference detection (#CIRC! error marking in recalcDependents), Error Checking panel (navigable list of all errors including circular refs), Evaluate Formula dialog (step-by-step reference resolution with substitution view)
- WordPad Sprint 4-6: Paragraph flow controls (keep-with-next, keep-together, page-break-before, widow/orphan with CSS break-* props and DOCX round-trip), interactive tab stops on ruler (drag to reposition, drag off to remove, double-click for type/leader dialog, DOCX w:tabs with leader support), Table Tools contextual ribbon tab (insert/delete rows and columns, merge/split cells, banded rows/header row/first-last column styles, repeat header, table properties dialog, table formulas: SUM/AVERAGE/COUNT/MAX/MIN/PRODUCT over ABOVE/BELOW/LEFT/RIGHT), advanced find and replace (format-aware search by bold/italic/font/color with filter panel, whole-word and regex toggles, Find All with yellow highlighting), advanced list management (outline numbering 1/1.1/1.1.1, upper/lower alpha, upper/lower roman, DOCX abstractNum export with 5 numbering definitions), endnotes (separate roman numeral counter, document-end container with separator, click-to-jump navigation, DOCX word/endnotes.xml round-trip), threaded comment replies (reply button on each comment, indented display, DOCX comments.xml export with w15:paraIdParent threading), grammar check (double spaces, repeated words, missing capitals, a/an usage, green wavy SVG underline, right-click grammar suggestions), building blocks / quick parts (3 built-in templates, save selection as custom block, manage/delete, localStorage persistence)
- Presentations Phase 1-4: Element rotation handle (green circle above element, 15° Shift-snap), alignment and distribution (6 align + 2 distribute operations), snap-to-grid (15px grid, Alt to disable), smart guides (red dashed alignment lines during drag), Format Painter (single/sticky mode), Find and Replace across all slides, element grouping/ungrouping, hyperlinks with tooltip and slideshow click handling, slide numbering and footer (date/footer/number zones), spell check with dictionary reuse, animation engine (19 presets in 4 categories with CSS keyframe generation, timeline builder, 3 trigger types, animation pane sidebar, slideshow integration), comments system (positioned markers, sidebar panel), ruler display with draggable guides, slide sections (named, collapsible), presenter view (dual-window with notes/timer), custom slide shows, timing rehearsal, action buttons, video/audio embedding, master slide editing, charts in slides (canvas-based with data editor), SmartArt diagrams (6 types with SVG rendering, auto-layout, gallery dialog with SVG thumbnail previews, double-click node editor), connector lines (straight/elbow/curved SVG paths, 4 arrow types, auto-update on element move, PPTX p:cxnSp export), morph transition intelligence (3-pass element matching by ID/name/type+proximity, fade in/out for unmatched, interpolated position/size/rotation/opacity/fill-color/font-size), element shadow and 3D effects, advanced shape fills, text effects, photo album mode (batch import, 4 layouts, 3 frame shapes, captions)
- Spreadsheet Phase 6-10: What-If Analysis (data tables for one/two-variable sensitivity, scenario manager with add/edit/delete/show/summary, Solver with gradient descent/Newton's method and constraints), Pivot enhancements (slicers with draggable filter panels and visual deselection feedback, proper Add Slicer dialog with field selector and value preview, pivot charts, field grouping via Group Field dialog with year/quarter/month/day/numeric-range options, drill-down to detail sheets), Sparkline enhancements (Sparkline Options dialog with Color/Axis/Markers tabs, color customization for line/fill/high/low/first/last/negative/marker, axis options with custom min/max and zero axis line, marker modes: all/first/last/high/low/negative/firstlast/highlow with configurable size), Sheet management (freeze top row/first column/at cursor dropdown with dirty state tracking, sheet tab context menu with rename/hide/unhide/move-copy/delete/protect/tab color), Professional output (PDF export via print CSS with page setup, Page Setup dialog with page/margins/header-footer/sheet tabs, template support with save/load and 3 built-in presets: Invoice/Budget/Calendar), Polish (status bar customization with right-click toggle for average/count/sum/min/max/numerical count, workbook themes with 4 presets: Office/Dark/Nature/Classic, JSON import/export with auto-header detection and nested object flattening)
- Office app bugfixes: Spreadsheet chart dialog now has an "Insert Chart" button that actually inserts charts onto the sheet, row auto-fit measures content and adjusts row height, validation dropdown items no longer trigger browser text selection; WordPad table grid picker inserts table immediately on click (MS Word behavior); Presentations table dialog uses correct HTML element IDs (was always defaulting to 3x3), layout dropdown wired to change slide layouts, shapes dropdown wired to all 11 shape types, bullets/numbering buttons wired to execCommand in text editing mode
- ComDlg32: browser-native ImportFile/ExportFile API for binary formats (File API + Blob download)
- Vendored offline-capable libraries (mammoth.js, JSZip, SheetJS) in Applications/libs/
- Taskbar window integration — taskbar buttons appear/disappear/highlight as windows are created/closed/focused, title changes propagate to taskbar buttons, singleton tracking on close
- Control Panel appearance tab — full skin/sub-skin selection, animation toggle, cursor effects, MRU clearing, taskbar settings
- File loading from Explorer — icon-editor, diff-viewer, paint, and font-viewer properly handle `GetCommandLine()` to load files on launch
- Task manager postMessage bridge — `sz:getWindows` and `sz:closeWindow` handlers for cross-origin (file://) compatibility
- Desktop icon launch scoping fix — MRU recording and taskbar refresh work correctly from desktop icon double-click
- Title bar icon context menu — click icon for system menu (Restore, Move, Size, Minimize, Maximize, Roll Up/Down, Always on Top, Transparency, Restart, Close), double-click to close
- Roll up/down (window shade) — collapse window to title bar only, restore with Roll Down
- Always on top — pin windows above others with z-index partitioning (normal: 100+, on-top: 10000+)
- Per-window transparency — set opacity from 25% to 100% via icon menu
- Frameless window mode — apps can request frame removal via `SetFrameless(true)` (hides title bar, borders, resize handles); used by Media Player Winamp compact mode
- Maximize/restore button swap — maximize button automatically switches to the restore icon (second Action=22 base button without linkedto) when maximized, and back to maximize icon (first Action=22 base button) when restored
- AquaSnap-style edge snapping — 8-zone snap (edges + corners) with translucent blue preview overlay, modes: AeroSnap/AquaSnap/Disabled
- Magnetic alignment — windows snap to nearby edges of other windows and screen edges, configurable distance threshold, optional speed-based disable
- AquaStretch — double-click resize handles to stretch to nearest obstacle or screen edge
- Move-together (AquaGlue) — Ctrl+drag moves adjacent windows, Ctrl+resize adjusts neighbors inversely
- TidyTabs-style window tabbing — drag window onto another's title bar to create tab group, auto-hiding tab bar with icons, click to switch, drag to detach
- Drag-away-from-maximized — drag a maximized window's title bar to restore and begin drag (proportional cursor position)
- Control Panel "Window Mgmt" tab — sub-tabbed UI (Snapping, Magnet, Stretching, Glue, Tabs) with snap mode, magnet settings (screen/outer/inner edges, corners, distance, speed), stretch mode/target, glue settings, tab settings, all persisted to localStorage and applied live
- Per-app versioning — `update-versions.sh` generates `Applications/versions.js` from git history (commit count per app folder → `1.x` version, git hash, OS version, full changelog text). Every iframe app receives `_szVersion`, `_szGitHash`, `_szOsVersion` as URL params on launch, readable via `SZ.Dlls.Kernel32.GetCommandLine()`.
- About app auto-start on version change — compares `SZ.appVersions.apps['about']` against `localStorage` last-seen version; if different, auto-launches the About app focused on the "What's New" tab showing a color-coded changelog (added/fixed/changed/removed/issue). Version saved on close to suppress re-launch until next change.

### Shared Format Library (`libs/formats/`)

Three-layer architecture for reusable file format parsing:

- **Layer 1** (Utilities): Binary I/O, CRC, string decoding — `format-core.js`
- **Layer 1.5** (Shared Utilities): `format-utils.js` (BitstreamReader, NAL helpers), `wasm-loader.js` (lazy ffmpeg.wasm + wasm-imagemagick init)
- **Layer 2** (Format Libraries): Pure parsing, no UI coupling — individual codec/graphics files (one per format), `disk-commodore.js`, `disk-amiga.js`, future `executable-pe.js`, etc.
- **Layer 3** (App Adapters): Thin wrappers converting Layer 2 output to app-specific UI models (categories/fields for metadata-viewer, ArchiveEntry[] for archiver, etc.)

Completed:
- Archive bridge: metadata-viewer consumes archiver's 40+ format handlers for deep archive inspection (TAR, RAR, 7z, CAB, LZH, ARJ, CPIO, ISO, FAT contents)
- ICO codec deduplication: `js/icon-codec.js` migrated to `libs/formats/graphics-ico.js`, shared between icon-editor and metadata-viewer with full BMP entry decode and image previews
- Audio codecs split into individual files: `codec-mp3.js` (frame scanner, Xing/LAME/VBRI), `codec-aac.js` (ADTS), `codec-flac.js` (frame headers), `codec-pcm.js` (WAV/PCM analysis), `codec-ogg.js` (Ogg pages), `codec-opus.js` (OpusHead), `codec-midi.js` (MThd/MTrk), `codec-aiff.js` (AIFF chunks)
- Video codecs split into individual files: `codec-h264.js` (NAL/SPS), `codec-h265.js` (NAL/SPS), `codec-vp8.js` (frame header), `codec-vp9.js` (frame header), `codec-av1.js` (OBU/sequence header), `codec-video-identify.js` (identification heuristic)
- Graphics codecs: `graphics-bmp.js` (full BMP r/w), `graphics-png.js`, `graphics-jpeg.js`, `graphics-gif.js`, `graphics-webp.js`, `graphics-avif.js`, `graphics-svg.js`, `graphics-tga.js` (r/w), `graphics-tiff.js`, `graphics-ppm.js` (P1-P6 r/w), `graphics-pcx.js`, `graphics-dds.js` (DXT1/DXT5)
- WASM integration infrastructure: `wasm-loader.js` for lazy-loading ffmpeg.wasm and wasm-imagemagick, graceful fallback on file://
- MP4 stream analysis: extract avcC/hvcC codec configuration from stsd sample entries, parse SPS for actual codec-level resolution/profile/level
- WAV PCM analysis: RMS level, peak with dB, DC offset, clipping detection, leading/trailing silence detection
- MP3 codec details: Xing/LAME/VBRI headers, encoder info, VBR quality, frame count, delay/padding

Planned format library modules:
- Ship ffmpeg.wasm and wasm-imagemagick WASM binaries in `libs/wasm/` for full encode/decode support
- Gradual extraction of existing app-specific parsers into shared libraries (PE, ELF, font)

### Future

- Drag-and-drop skin installation (drop .wba onto desktop)
- Common Font and Color picker dialogs (user32-style, for use across apps)
- Window minimize-to-taskbar animation with thumbnail preview
- Multi-monitor awareness (detect viewport size changes)
- Sound events (open, close, minimize) with skin-provided WAV files
- Touch and mobile gesture support
- Per-pixel alpha blending for advanced skins (CYRIX-style `perpixel=1`)
- Animated button states (multi-frame button hover/press animations)
- Font shadow/outline rendering for skins that define drawing styles
- Screensaver system (activate after idle timeout)
- Notification area popups (system tray balloon tips)
- Cloud storage mounting (Google Drive, Dropbox, WebDAV)
- Drag-and-drop file operations between VFS locations
- Clipboard system (copy/paste between apps via VFS + postMessage)
- Media Player: Winamp skin exclusive compact mode (hide all non-Winamp chrome, fully functional skinned buttons, right-click context menu)

---

## Known Limitations

- **Canvas taint on file:// protocol**: When loaded from `file://` in Chrome, `canvas.toDataURL()` throws SecurityError after drawing local images (canvas is "tainted"). The skin renderer falls back to CSS-only frame rendering using `background-size`/`background-position` to show individual frames from multi-frame BMP sprites. This works but prevents per-pixel manipulation (e.g., alpha compositing of mask images).
- **WBA loading requires WASM unrar**: The `.wba` format is RAR-compressed. Browser-native decompression is not available; a WASM library is needed. Users can alternatively extract `.wba` files manually (they are standard RAR archives) and load the extracted folder.
- **BMP transparency**: Mask BMPs and magenta transparency are supported via Canvas compositing at skin load time. On `file://` protocol in Chrome, canvas is tainted and transparency processing is skipped — frames render without alpha.
- **Same-origin requirement for theming**: The theme engine injects CSS into application iframes via `contentDocument` access, which requires same-origin. All applications must be served from the same origin as the desktop. Cross-origin iframes cannot be themed and will display with default browser styling.
- **CSS cursor format**: `.cur` and `.ani` files work in most browsers. PNG cursors with hotspot offsets require the `x y` syntax in CSS `url()`, which has inconsistent browser support. Prefer `.cur` format for maximum compatibility.
- **Control BMP state layouts vary**: Different skins use different grid layouts for checkbox/radio/button sprites (some 3-wide, some 6-wide, some with rows for focused/disabled states). The theme engine must probe image dimensions and divide by expected state count, which may not be correct for all skins. Pure color fallback is always available.
- **Online wallpaper services**: Lorem Picsum, NASA APOD, Bing Daily, and Giphy require an HTTP server (not available on `file://`). Bing Daily uses the peapix.com CORS-friendly wrapper API. The Giphy public beta API key may have rate limits.
- **Font rendering**: Skin-specified fonts (e.g., Trebuchet MS) depend on the user's system having them installed. Fallbacks are applied but may not match the original skin appearance.
- **postMessage has no enforced schema**: Applications and the desktop communicate via `postMessage` with a convention-based type field. Malformed messages are silently ignored. The control panel depends on this protocol for all settings changes.
- **Approximate performance metrics**: The Task Manager measures real event-loop lag (via `setTimeout` drift with 100ms intervals) for CPU load estimation, but this is an approximation since browsers don't expose actual CPU metrics. Memory uses `performance.memory` where available (Chrome only), otherwise estimated from DOM node counts.
