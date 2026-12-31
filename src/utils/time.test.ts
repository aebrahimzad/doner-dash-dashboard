// Unit tests for the Bali-time helpers used by Sales Sync and its Excel export.
// Run with: node --test src/utils/time.test.ts

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TRADING_DAY_CUTOFF_HOUR, addDays, parseOrderTimestamp, tradingDate, witaWallClockToEpoch } from './time.ts';

test('trading day starts at 06:00 WITA', () => {
  assert.equal(TRADING_DAY_CUTOFF_HOUR, 6);
});

test('tradingDate covers the 12:00 – 06:00 trading window (WITA)', () => {
  // iSeller timestamps without a zone are UTC.
  assert.equal(tradingDate('2026-12-22 04:00:00'), '2026-12-22'); // 12:00 opening → same day
  assert.equal(tradingDate('2026-12-22T08:00:00Z'), '2026-12-22'); // 16:00 → same day
  assert.equal(tradingDate('2026-12-22T15:59:59Z'), '2026-12-22'); // 23:59:59 → same day
  assert.equal(tradingDate('2026-12-22T16:00:00Z'), '2026-12-22'); // 00:00 → previous day
  assert.equal(tradingDate('2026-12-22T21:59:59Z'), '2026-12-22'); // 05:59:59 close → previous day
  assert.equal(tradingDate('2026-12-22T22:00:00Z'), '2026-12-23'); // 06:00 → new trading day
  assert.equal(tradingDate('2026-12-31T18:00:00Z'), '2026-12-31'); // 02:00 on 1 Jan → still 31 Dec
});

test('tradingDate rejects unparseable timestamps', () => {
  assert.throws(() => tradingDate('--'));
});

test('Full Operating Day preset spans 18 hours', () => {
  const start = witaWallClockToEpoch('2026-12-22T12:00');
  const end = witaWallClockToEpoch('2026-12-23T06:00');
  assert.equal((end - start) / 3_600_000, 18);
  // Both ends fall in the same trading day; 06:00 itself starts the next one.
  assert.equal(tradingDate(new Date(start).toISOString()), '2026-12-22');
  assert.equal(tradingDate(new Date(end - 1000).toISOString()), '2026-12-22');
});

test('addDays rolls over month and year end', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-31', 1), '2027-02-01');
});

test('Sales Sync range keeps 31 Dec 12:00 – 1 Jan 06:00 orders on any device', () => {
  const startMs = witaWallClockToEpoch('2026-12-31T12:00');
  const endMs = witaWallClockToEpoch(`${addDays('2026-12-31', 1)}T06:00`);
  const inRange = (raw: string) => {
    const ms = parseOrderTimestamp(raw);
    return ms !== null && ms >= startMs && ms <= endMs;
  };
  assert.equal(inRange('2026-12-31 04:00:00'), true);  // 12:00 Bali, opening
  assert.equal(inRange('2026-12-31T15:59:00Z'), true); // 23:59 Bali, New Year's Eve
  assert.equal(inRange('2026-12-31 21:30:00'), true);  // 05:30 Bali, last order
  assert.equal(inRange('2026-12-31 03:59:00'), false); // 11:59 Bali, before opening
  assert.equal(inRange('2026-12-31 22:01:00'), false); // 06:01 Bali, after the shift
  assert.equal(tradingDate('2026-12-31 21:30:00'), '2026-12-31');
});
