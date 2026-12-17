/* Screen switching: entering a screen resets the cursor and timers and saves; the tech tree and
   help remember where they were opened from (title, station, map or the pause menu); pausing
   and resuming a trip, starting a career or mode run (with its launch cinematic), toasts and
   achievement pop-ups. Owns G.screen and the return targets. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.SpaceMining || (SZ.SpaceMining = {});
  const G = NS.state;
  const { sfx } = NS.audio;

  const MENU_SCREENS = { title: 1, station: 1, map: 1, tree: 1, help: 1, results: 1 };

  function isMenu(s) {
    return !!MENU_SCREENS[s || G.screen];
  }

  /* a trip is open (playing, paused, or a screen opened from the pause menu) */
  function inRun() {
    return !!G.run && (G.screen === 'playing' || G.screen === 'paused' || G.screen === 'supply' ||
      (G.screen === 'tree' && G.treeReturn === 'paused') || (G.screen === 'help' && G.helpReturn === 'paused'));
  }

  function setScreen(name) {
    if (name === 'title' || name === 'station' || name === 'map') {
      if (name === 'title') {
        G.cine = null;
        if (G.run) {
          G.run = null;
          G.ship = null;
        }
      }
      if (name !== 'map') NS.backdrop.setZone(name === 'station' ? 0 : NS.backdrop.current());
    }
    G.screen = name;
    G.screenT = 0;
    G.menuCursor = 0;
    G.hitAreas.length = 0;
    G.input.mouseDown = false;
    G.input.firing = false;
    if (name !== 'playing' && name !== 'cine') NS.save.writeSave();
    NS.statusBar.update();
    if (name === 'station' && !G.cine) {
      const ch = NS.events.pendingLog();
      if (ch) NS.events.playLog(ch, () => setScreen('station'));
      /* news the save migration left for the player, once */
      else if (G.save.notices.length) {
        toast(G.save.notices.shift(), '#ffd25a');
        NS.save.writeSave();
      }
    }
  }

  function pause() {
    if (G.screen !== 'playing' || (G.cine && G.cine.kind === 'docking')) return;
    if (G.run && !G.run.ending) NS.resume.save();
    setScreen('paused');
    sfx('blip', { pitch: 0.7 });
  }

  function resume() {
    if (G.screen !== 'paused') return;
    setScreen('playing');
    sfx('blip');
  }

  function openTree(from) {
    G.treeReturn = from || G.screen;
    setScreen('tree');
  }

  function openHelp(from) {
    G.helpReturn = from || G.screen;
    G.ui.helpPage = 0;
    setScreen('help');
  }

  /* Career: the intro the first time, then the station */
  function career() {
    if (!G.save.seenIntro) {
      G.save.seenIntro = true;
      NS.save.writeSave();
      setScreen('station');
      NS.cinematics.play('intro', {}, () => setScreen('station'));
      return;
    }
    setScreen('station');
  }

  /* Launch into a belt (career from the map, or a mode from the title) */
  /* opts: { op } launches an operation */
  function launch(mode, zoneIndex, opts) {
    if (mode === 'career' || mode === 'siege') G.save.resume = null;
    const z = mode === 'daily' ? null : NS.ores.ZONES[zoneIndex];
    NS.cinematics.play('launch', { zone: z || NS.ores.ZONES[NS.rng.hashString(NS.rng.dayKey()) % 3 + 1] }, () => NS.trip.startTrip(mode, zoneIndex, opts));
  }

  /* the autosaved trip, right where it was */
  function continueRun() {
    const snap = G.save.resume;
    if (!NS.resume.valid(snap)) {
      G.save.resume = null;
      return false;
    }
    NS.trip.startTrip(snap.mode, snap.zone, { resume: snap });
    return true;
  }

  function toast(text, color) {
    G.ui.toast = { text: text, color: color || '#ffd25a', t: 0 };
  }

  function achievements(list) {
    for (let i = 0; i < list.length; ++i) {
      G.ui.popups.unshift({ name: list[i].name, desc: list[i].desc, rd: list[i].rd, t: 0 });
      sfx('levelup', { volume: 0.6 });
    }
    if (G.ui.popups.length > 3) G.ui.popups.length = 3;
  }

  Object.assign(NS.screens, {
    isMenu, inRun, setScreen, pause, resume, openTree, openHelp, career, launch, continueRun, toast, achievements
  });
})();
