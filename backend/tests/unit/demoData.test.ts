import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  accountTable,
  demoPeople,
  guardTarget,
  isPlaceholder,
  nimFor,
  parseDemoLabs,
  plusAddress,
  todayWindow,
  tomorrowWindow,
  TRANSFER_DEMO_NOTE,
} from '../../scripts/demoData';

const lab = (over: Record<string, unknown> = {}) => ({
  code: 'LAB-RPL',
  name: 'Lab RPL',
  locationLabel: 'Gedung E lt 2',
  latitude: -7.0489,
  longitude: 110.4381,
  ...over,
});

describe('demo people', () => {
  it('uses the unused NIM range 2406012419xxxx, unique per person', () => {
    const people = demoPeople(3);
    expect(people.every((p) => /^2406012419\d{4}$/.test(p.nim))).toBe(true);
    expect(new Set(people.map((p) => p.nim)).size).toBe(people.length);
    expect(new Set(people.map((p) => p.emailTag)).size).toBe(people.length);
    expect(nimFor(7)).toBe('24060124190007');
    expect(() => nimFor(10_000)).toThrow();
  });

  it('has one Aslab, a main Asprak per lab, one transfer-demo Asprak on no session, and ~10 Praktikan', () => {
    const people = demoPeople(3);
    expect(people.filter((p) => p.role === 'aslab')).toHaveLength(1);
    const asprak = people.filter((p) => p.role === 'asprak');
    expect(asprak.filter((p) => p.runsSessions).map((p) => p.labIndex)).toEqual([0, 1, 2]);
    const extra = asprak.filter((p) => p.note === TRANSFER_DEMO_NOTE);
    expect(extra).toHaveLength(1);
    expect(extra[0]).toMatchObject({ labIndex: 0, runsSessions: false });
    const praktikan = people.filter((p) => p.role === 'praktikan');
    expect(praktikan).toHaveLength(10);
    expect(new Set(praktikan.map((p) => p.labIndex))).toEqual(new Set([0, 1, 2]));
  });

  it('with fewer labs, every lab still has exactly one session-running Asprak', () => {
    const runners = demoPeople(1).filter((p) => p.runsSessions);
    expect(runners).toHaveLength(1);
    expect(runners[0]?.labIndex).toBe(0);
  });
});

describe('plusAddress', () => {
  it('adds a Gmail plus tag to the base address', () => {
    expect(plusAddress('demo.owner@gmail.com', 'aslab')).toBe('demo.owner+aslab@gmail.com');
    expect(plusAddress(' Demo@Gmail.com ', 'praktikan.budi')).toBe('demo+praktikan.budi@gmail.com');
    expect(plusAddress('demo+old@gmail.com', 'asprak.nadia')).toBe('demo+asprak.nadia@gmail.com');
  });

  it('rejects a missing or invalid base and unsafe tags', () => {
    expect(() => plusAddress('', 'aslab')).toThrow('SEED_EMAIL_BASE');
    expect(() => plusAddress('not-an-email', 'aslab')).toThrow('SEED_EMAIL_BASE');
    expect(() => plusAddress('demo@gmail.com', 'Bad Tag')).toThrow();
  });
});

describe('demo-labs.json', () => {
  it('defaults grace to 10 minutes and accepts a per-lab grace', () => {
    const [a, b] = parseDemoLabs([lab({ gracePeriodMin: 1 }), lab({ code: 'LAB-2' })], false);
    expect(a?.gracePeriodMin).toBe(1);
    expect(b?.gracePeriodMin).toBe(10);
  });

  it('rejects placeholders on a real project but allows them on the emulators', () => {
    const placeholder = lab({ code: 'TODO-LAB-1', name: 'TODO Nama lab' });
    expect(isPlaceholder(placeholder)).toBe(true);
    expect(() => parseDemoLabs([placeholder], false)).toThrow('TODO');
    expect(parseDemoLabs([placeholder], true)).toHaveLength(1);
  });

  it('rejects unknown keys, bad coordinates, duplicate codes and empty lists', () => {
    expect(() => parseDemoLabs([lab({ radiusM: 70 })], false)).toThrow('invalid');
    expect(() => parseDemoLabs([lab({ latitude: 95 })], false)).toThrow('invalid');
    expect(() => parseDemoLabs([lab(), lab({ code: 'lab-rpl' })], false)).toThrow('duplicate');
    expect(() => parseDemoLabs([], false)).toThrow('invalid');
  });

  it('the committed file parses (with placeholders allowed) and its demo lab has grace 1', () => {
    const raw: unknown = JSON.parse(readFileSync(path.join(__dirname, '../../scripts/demo-labs.json'), 'utf8'));
    const labs = parseDemoLabs(raw, true);
    expect(labs).toHaveLength(3);
    expect(labs[0]?.gracePeriodMin).toBe(1);
  });
});

describe('guardTarget', () => {
  const base = {
    project: 'presensilab',
    configuredProject: 'presensilab',
    emulatorFlag: false,
    firestoreEmulatorHost: undefined,
    authEmulatorHost: undefined,
  };

  it('allows the configured real project without emulator hosts', () => {
    expect(guardTarget(base)).toBeNull();
  });

  it('refuses a missing or mismatched --project', () => {
    expect(guardTarget({ ...base, project: undefined })).toContain('--project');
    expect(guardTarget({ ...base, project: 'other' })).toContain('does not match');
  });

  it('refuses emulator hosts without --emulator, and --emulator without both hosts', () => {
    expect(guardTarget({ ...base, firestoreEmulatorHost: '127.0.0.1:8080' })).toContain('--emulator');
    expect(guardTarget({ ...base, authEmulatorHost: '127.0.0.1:9099' })).toContain('--emulator');
    expect(guardTarget({ ...base, emulatorFlag: true, firestoreEmulatorHost: '127.0.0.1:8080' })).toContain('both');
    expect(
      guardTarget({ ...base, emulatorFlag: true, firestoreEmulatorHost: '127.0.0.1:8080', authEmulatorHost: '127.0.0.1:9099' }),
    ).toBeNull();
  });
});

describe('session windows (WIB)', () => {
  it('today starts --start-in minutes from now, rounded up to the next minute, 100 minutes long', () => {
    const now = new Date('2026-12-07T02:00:30Z'); // 09.00.30 WIB
    const w = todayWindow(now, 4);
    expect(w?.startAt.toISOString()).toBe('2026-12-07T02:05:00.000Z');
    expect(w?.endAt.toISOString()).toBe('2026-12-07T03:45:00.000Z');
  });

  it('is trimmed at WIB midnight and skipped when less than 30 minutes remain', () => {
    const late = todayWindow(new Date('2026-12-07T15:30:00Z'), 15); // 22.30 WIB -> 22.45–24.00
    expect(late?.endAt.toISOString()).toBe('2026-12-07T17:00:00.000Z');
    expect(todayWindow(new Date('2026-12-07T16:20:00Z'), 15)).toBeNull(); // 23.20 WIB
    expect(todayWindow(new Date('2026-12-07T16:55:00Z'), 15)).toBeNull(); // start would be tomorrow
    expect(() => todayWindow(new Date(), 0)).toThrow();
  });

  it('tomorrow runs 08.00–09.40 WIB on the next WIB day', () => {
    const w = tomorrowWindow(new Date('2026-12-07T16:30:00Z')); // 23.30 WIB on 7 Dec
    expect(w.startAt.toISOString()).toBe('2026-12-08T01:00:00.000Z');
    expect(w.endAt.toISOString()).toBe('2026-12-08T02:40:00.000Z');
  });
});

describe('account table', () => {
  it('renders role, name, NIM, email, lab and note, and has no password column', () => {
    const table = accountTable([
      { role: 'Asprak', name: 'Fajar Nugroho', nim: '24060124190014', email: 'x+asprak.fajar@gmail.com', lab: 'LAB-1', note: TRANSFER_DEMO_NOTE },
    ]);
    expect(table.split('\n')[0]).toBe('| Peran | Nama | NIM | Email | Lab | Catatan |');
    expect(table).toContain('untuk demo pindah Asprak');
    expect(table.toLowerCase()).not.toContain('password');
    expect(table.toLowerCase()).not.toContain('sandi');
  });
});
