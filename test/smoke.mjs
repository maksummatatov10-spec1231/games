import assert from 'node:assert/strict';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { inflate } from '../node_modules/@sparticuz/chromium/build/lambdafs.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
await inflate(path.resolve('node_modules/@sparticuz/chromium/bin/al2023.tar.br'));
process.env.LD_LIBRARY_PATH = `/tmp/al2023/lib${process.env.LD_LIBRARY_PATH ? `:${process.env.LD_LIBRARY_PATH}` : ''}`;
const gameUrl = process.env.GAME_URL || 'http://127.0.0.1:8080/?test=1';
const offlineUrl = `${pathToFileURL(path.resolve('web/index.html')).href}?test=1`;
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox'],
  headless: true
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__PEREPRAVA_TEST__, { timeout: 30000 });
  await sleep(500);
  const snapshot = () => page.evaluate(() => window.__PEREPRAVA_TEST__.snapshot());
  assert.equal((await snapshot()).state, 'menu');
  assert.equal(await page.$eval('#fatal-error', (element) => element.classList.contains('hidden')), true);
  console.log('✓ меню и WebGL запущены');

  await page.click('#vehicle-armored');
  await page.click('#start-button');
  await sleep(400);
  let current = await snapshot();
  assert.equal(current.state, 'playing');
  assert.equal(current.vehicle, 'armored');
  assert.equal(current.health, 180);
  assert.equal(current.mission, 1);
  console.log('✓ выбор бронированной машины');

  await page.keyboard.press('KeyP');
  await sleep(100);
  assert.equal((await snapshot()).state, 'paused');
  await page.click('#resume-button');
  assert.equal((await snapshot()).state, 'playing');
  console.log('✓ пауза и продолжение');

  await page.keyboard.press('KeyP');
  await page.click('#pause-fast');
  current = await snapshot();
  assert.equal(current.vehicle, 'fast');
  assert.equal(current.state, 'paused');
  assert.equal(current.health, 100);
  await page.click('#resume-button');
  console.log('✓ смена машины в паузе');

  const beforeMove = (await snapshot()).player;
  await page.keyboard.down('KeyW');
  await sleep(650);
  await page.keyboard.up('KeyW');
  const afterMove = (await snapshot()).player;
  assert.ok(Math.hypot(afterMove.x - beforeMove.x, afterMove.z - beforeMove.z) > 0.5, 'WASD must move the tank');
  console.log('✓ движение WASD');

  await page.keyboard.press('KeyF');
  assert.equal((await snapshot()).optics, true);
  await page.keyboard.press('KeyF');
  assert.equal((await snapshot()).optics, false);
  await page.mouse.move(640, 400);
  await page.mouse.down({ button: 'right' });
  await sleep(100);
  assert.equal((await snapshot()).optics, true);
  await page.mouse.up({ button: 'right' });
  await page.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); });
  console.log('✓ оптика с клавиши и мыши');

  const fired = await page.evaluate(() => window.__PEREPRAVA_TEST__.fire());
  assert.equal(fired, true);
  assert.ok((await snapshot()).reload > 0);
  await page.waitForFunction(() => window.__PEREPRAVA_TEST__.snapshot().reload === 0, { timeout: 15000 });
  console.log('✓ выстрел и перезарядка');

  await page.keyboard.press('KeyR');
  await sleep(150);
  current = await snapshot();
  assert.equal(current.state, 'playing');
  assert.equal(current.mission, 1);
  assert.equal(current.kills, 0);
  console.log('✓ рестарт задания');

  // Use the explicit test hooks to exercise each mission's completion condition.
  await page.evaluate(() => { window.__PEREPRAVA_TEST__.start('armored', 0); });
  await page.evaluate(() => { window.__PEREPRAVA_TEST__.killEnemies(); window.__PEREPRAVA_TEST__.teleport(0, 0); });
  await page.waitForFunction(() => window.__PEREPRAVA_TEST__.snapshot().state === 'result', { timeout: 20000 });
  current = await snapshot();
  assert.equal(current.state, 'result');
  assert.equal(current.mission, 1);
  assert.equal(await page.$eval('#result-screen', (element) => element.classList.contains('hidden')), false);
  console.log('✓ задание 1: захват переправы');

  await page.click('#next-mission');
  await sleep(250);
  assert.equal((await snapshot()).mission, 2);
  assert.equal((await snapshot()).enemies, 4);
  await page.evaluate(() => window.__PEREPRAVA_TEST__.win());
  assert.equal((await snapshot()).state, 'result');
  console.log('✓ задание 2: оборона двора');

  await page.click('#next-mission');
  await sleep(250);
  assert.equal((await snapshot()).mission, 3);
  await page.evaluate(() => { window.__PEREPRAVA_TEST__.killEnemies(); window.__PEREPRAVA_TEST__.teleport(45, -84); });
  await page.waitForFunction(() => window.__PEREPRAVA_TEST__.snapshot().state === 'result', { timeout: 10000 });
  assert.equal((await snapshot()).state, 'result');
  console.log('✓ задание 3: северная дорога');

  await page.click('#next-mission');
  await sleep(250);
  assert.equal((await snapshot()).mission, 4);
  assert.equal((await snapshot()).targets, 0);
  await page.evaluate(() => window.__PEREPRAVA_TEST__.destroyTargets());
  await page.waitForFunction(() => window.__PEREPRAVA_TEST__.snapshot().state === 'result', { timeout: 10000 });
  current = await snapshot();
  assert.equal(current.state, 'result');
  assert.equal(current.targets, 4);
  assert.match(await page.$eval('#result-title', (element) => element.textContent), /УДЕРЖАНА/);
  console.log('✓ задание 4: полигон и общая победа');

  await page.click('#retry-button');
  await sleep(200);
  assert.equal((await snapshot()).mission, 1);
  assert.equal((await snapshot()).state, 'playing');
  await page.evaluate(() => window.__PEREPRAVA_TEST__.damage(9999));
  assert.equal((await snapshot()).state, 'defeat');
  assert.match(await page.$eval('#result-title', (element) => element.textContent), /ПОВРЕЖДЕНА/);
  await page.click('#retry-button');
  assert.equal((await snapshot()).state, 'playing');
  console.log('✓ поражение и повторный выезд');

  const offline = await browser.newPage();
  await offline.setViewport({ width: 1000, height: 700 });
  await offline.setOfflineMode(true);
  await offline.goto(offlineUrl, { waitUntil: 'domcontentloaded' });
  await offline.waitForFunction(() => !!window.__PEREPRAVA_TEST__, { timeout: 30000 });
  await offline.click('#start-button');
  await sleep(250);
  const offlineState = await offline.evaluate(() => window.__PEREPRAVA_TEST__.snapshot());
  assert.equal(offlineState.state, 'playing');
  console.log('✓ автономный HTML без сети');

  assert.deepEqual(errors, [], `Browser errors: ${errors.join('\n')}`);
  console.log('\nВсе smoke-тесты пройдены.');
} finally {
  await browser.close();
}
