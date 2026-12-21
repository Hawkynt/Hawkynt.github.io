'use strict';

/* Late Line in a real browser on the desktop: the split-flap title, the first-time training round skipped with Esc, a shift started with real key presses and its
   city drawn, pause from the keyboard, the window menu's Title Screen, and the canvas fitted to the window frame. */
exports.ns = 'LateLine';

exports.run = async (t) => {
  await t.open();
  await t.wait(2600);
  t.check('the title screen comes first', await t.state('G.screen') === 'title');
  t.check('the title board is drawn', (await t.pixels(180, 60, 600, 220)).colors > 6);
  await t.shot('00-title');
  await t.clickAt(-6, 300);  // a real click into the window frame beside the canvas: the window takes the keys
  await t.key('Enter', 'Enter', 13);
  await t.wait(700);
  t.check('a first-time player starts in the training round', await t.state('G.screen === "play" && G.mode === "training" && G.play.training.step === "steer"'));
  await t.shot('00b-training');
  await t.key('Escape', 'Escape', 27);
  await t.wait(700);
  t.check('Esc skips training: the shift starts with the Night post card', await t.state('G.screen === "card" && G.mode === "shift" && G.kit.trained === true'));
  await t.key('Enter', 'Enter', 13);
  await t.wait(1200);
  t.check('the shift is on, the clock running', await t.state('G.screen === "play" && G.play.time < 45 && G.play.flags.length === 3 && G.play.stop === 1'));
  t.check('the city is drawn under the dark', (await t.pixels(80, 80, 800, 480)).colors > 8);
  await t.shot('01-shift');
  await t.key('Escape', 'Escape', 27);
  t.check('Esc pauses', await t.state('G.paused === true'));
  await t.key('Escape', 'Escape', 27);
  t.check('Esc goes on', await t.state('G.paused === false'));
  t.check('the canvas keeps 16:10 inside the window frame', await t.run((NS) => { const r = NS.view.canvas.getBoundingClientRect(); return Math.abs(r.width / r.height - 1.6) < 0.02; }));
  await t.key('F2', 'F2', 113);
  await t.wait(500);
  t.check('F2 returns to the title screen', await t.state('G.screen') === 'title' && !(await t.state('G.paused')));
  await t.shot('02-back');
};
