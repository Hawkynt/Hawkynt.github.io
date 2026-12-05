/* Late Line on the SynthelicZ desktop: the window menu bar, the window title, pausing only when the tab is hidden
   (desktop behaviour), and the SZ.LateLine namespace the shared e2e runner reads (state, view). The game itself is
   js/core.js, js/fx.js, js/music.js and js/game.js, unchanged from the standalone build. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const LL = window.LL;
  const User32 = SZ.Dlls && SZ.Dlls.User32;
  const canvas = document.getElementById('game');

  /* the view: where the 960 x 600 game plane sits on the canvas element */
  const view = {
    canvas: canvas,
    get info() {
      const r = canvas.getBoundingClientRect();
      return { ox: 0, oy: 0, scale: r.width / 960, dpr: canvas.width / Math.max(1, r.width) };
    },
  };
  SZ.LateLine = { state: LL.S, view: view, api: LL };

  if (SZ.MenuBar) {
    new SZ.MenuBar({
      onAction(action) {
        switch (action) {
          case 'new': LL.toTitle(); break;
          case 'pause': LL.togglePause(); break;
          case 'sound': LL.toggleSound(); break;
          case 'exit': if (User32) User32.DestroyWindow(); break;
          case 'tutorial': LL.showHelp(); break;
          case 'controls': if (SZ.Dialog) SZ.Dialog.show('dlg-controls'); break;
          case 'about': if (SZ.Dialog) SZ.Dialog.show('dlg-about'); break;
        }
        canvas.focus();
      },
    });
  }

  if (SZ.GameAutoPause)
    SZ.GameAutoPause.attach({ isRunning: LL.running, pause: LL.togglePause });

  if (User32) {
    if (User32.EnableVisualStyles) User32.EnableVisualStyles();
    if (User32.SetWindowText) User32.SetWindowText('Late Line');
  }
})();
