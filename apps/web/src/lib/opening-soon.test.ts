import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  hostnameFromHostHeader,
  isPassThroughAsset,
  openingSoonEnabled,
  requestHostname,
  serveOpeningSoonFor,
  shouldServeOpeningSoon,
} from './opening-soon';

test('the switch accepts only the string true', () => {
  assert.equal(openingSoonEnabled('true'), true);
  assert.equal(openingSoonEnabled('TRUE'), true);
  assert.equal(openingSoonEnabled(' true '), true);
  assert.equal(openingSoonEnabled('false'), false);
  assert.equal(openingSoonEnabled('1'), false);
  assert.equal(openingSoonEnabled('on'), false);
  assert.equal(openingSoonEnabled(''), false);
  assert.equal(openingSoonEnabled(undefined), false);
  assert.equal(openingSoonEnabled(null), false);
});

test('production hosts are the apex domain and www, with or without a port', () => {
  assert.equal(shouldServeOpeningSoon('christianmusiceurope.com', 'true'), true);
  assert.equal(shouldServeOpeningSoon('www.christianmusiceurope.com', 'true'), true);
  assert.equal(shouldServeOpeningSoon('ChristianMusicEurope.com:443', 'true'), true);
  assert.equal(shouldServeOpeningSoon('www.christianmusiceurope.com:8787', 'true'), true);
  assert.equal(shouldServeOpeningSoon('www.christianmusiceurope.com.', 'true'), true);
});

test('the preview host and every other host keep the full site while the switch is on', () => {
  const flag = 'true';
  assert.equal(shouldServeOpeningSoon('cme-preview.christianmusiceurope.workers.dev', flag), false);
  assert.equal(shouldServeOpeningSoon('localhost:4321', flag), false);
  assert.equal(shouldServeOpeningSoon('127.0.0.1:8787', flag), false);
  assert.equal(shouldServeOpeningSoon('[::1]:8787', flag), false);
  assert.equal(shouldServeOpeningSoon('preview.christianmusiceurope.com', flag), false);
  assert.equal(shouldServeOpeningSoon('christianmusiceurope.com.evil.example', flag), false);
  assert.equal(shouldServeOpeningSoon(null, flag), false);
});

test('the switch off serves the full site on the public hosts too', () => {
  assert.equal(shouldServeOpeningSoon('christianmusiceurope.com', 'false'), false);
  assert.equal(shouldServeOpeningSoon('www.christianmusiceurope.com', undefined), false);
  assert.equal(shouldServeOpeningSoon('christianmusiceurope.com', ''), false);
});

test('hostname parsing drops the port and a trailing dot', () => {
  assert.equal(hostnameFromHostHeader('WWW.christianmusiceurope.com:8443'), 'www.christianmusiceurope.com');
  assert.equal(hostnameFromHostHeader('[::1]:8787'), '::1');
  assert.equal(requestHostname('localhost', null), 'localhost');
  assert.equal(requestHostname('127.0.0.1', 'christianmusiceurope.com:8787'), 'christianmusiceurope.com');
});

test('html documents are held, and static files still pass through', () => {
  assert.equal(isPassThroughAsset('/brand/logo-full-light.png'), true);
  assert.equal(isPassThroughAsset('/brand/night-europe.jpg'), true);
  assert.equal(isPassThroughAsset('/fonts/Unbounded-VariableFont_wght.ttf'), true);
  assert.equal(isPassThroughAsset('/favicon.ico'), true);
  assert.equal(isPassThroughAsset('/favicon.svg'), true);
  assert.equal(isPassThroughAsset('/robots.txt'), true);
  assert.equal(isPassThroughAsset('/_astro/app.css'), true);
  assert.equal(isPassThroughAsset('/'), false);
  assert.equal(isPassThroughAsset('/countries/'), false);
  assert.equal(isPassThroughAsset('/artists/lin-d'), false);
  assert.equal(isPassThroughAsset('/opening-soon/'), false);
  assert.equal(isPassThroughAsset('/opening-soon/index.html'), false);
  assert.equal(isPassThroughAsset('/artists/lin-d/index.HTML'), false);
});

test('only GET and HEAD on a public host are replaced, and only when the switch is on', () => {
  const on = { hostHeader: 'christianmusiceurope.com', pathname: '/artists/lin-d/', method: 'GET', flag: 'true' };
  assert.equal(serveOpeningSoonFor(on), true);
  assert.equal(serveOpeningSoonFor({ ...on, pathname: '/' }), true);
  assert.equal(serveOpeningSoonFor({ ...on, method: 'HEAD' }), true);
  assert.equal(serveOpeningSoonFor({ ...on, method: 'POST' }), false);
  assert.equal(serveOpeningSoonFor({ ...on, pathname: '/brand/night-europe.jpg' }), false);
  assert.equal(serveOpeningSoonFor({ ...on, hostHeader: 'cme-preview.christianmusiceurope.workers.dev' }), false);
  assert.equal(serveOpeningSoonFor({ ...on, flag: 'false' }), false);
  assert.equal(
    serveOpeningSoonFor({ ...on, hostHeader: 'www.christianmusiceurope.com', pathname: '/play/' }),
    true,
  );
});
