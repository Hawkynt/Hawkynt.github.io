'use strict';

/* Shatterbelt (app id asteroids, saves unchanged) in a real browser: the window title and About carry the store name. */
exports.ns = 'Asteroids';

exports.run = async (t) => {
  await t.open();
  await t.wait(2500);
  await t.shot('00-title');
  t.check('the game is called Shatterbelt (store name)', await t.run(() => W.document.title === 'Shatterbelt' && /About Shatterbelt/.test(W.document.body.innerHTML) && !/About Asteroids/.test(W.document.body.innerHTML)));
};
