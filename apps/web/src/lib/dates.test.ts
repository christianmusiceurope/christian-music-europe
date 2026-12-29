import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventCalendarDate, formatEventWhen } from './dates.ts';

test('event dates omit the clock time and timezone label', () => {
  assert.equal(formatEventWhen('2026-12-31T00:00:00+02:00', 'Europe/Helsinki'), 'Thu 31 Dec 2026');
  assert.equal(formatEventWhen('2027-01-05T18:00:00+02:00', 'Europe/Helsinki'), 'Tue 5 Jan 2027');
});

test('a midnight event keeps its calendar day in the event timezone', () => {
  assert.equal(eventCalendarDate('2026-12-31T00:00:00+02:00', 'Europe/Helsinki'), '2026-12-31');
  assert.equal(formatEventWhen('2026-12-31T00:00:00+02:00', 'Europe/Helsinki'), 'Thu 31 Dec 2026');
  assert.equal(eventCalendarDate('2026-12-31T00:00:00+02:00', 'UTC'), '2026-12-30');
});
