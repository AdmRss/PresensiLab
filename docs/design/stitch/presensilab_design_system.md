---
name: "PresensiLab — Stempel Risograph"
description: "Risograph-printed campus paper design system for PresensiLab featuring tickets, rubber stamps, receipts, and memo slips."
---

## Overview

PresensiLab is an Android practicum app for university Informatika laboratories built around the **"Stempel"** concept—attendance as getting your lab card stamped on campus paper objects printed on a risograph.

Newsprint paper (`#F4EFE4`) with subtle paper grain grounds crisp `#FFFDF8` ticket cards, zigzag receipt strips, and halftone-textured stat blocks framed by `1.5dp` ink outlines (`#1A1A1A`). Risograph spot inks—riso blue (`#0078BF`), fluorescent pink (`#FF48B0`), and riso yellow (`#FFE800`)—create vivid, readable contrast without soft shadows, gradients, or cartoon mascots.

## Colors

Dark ink (`#1A1A1A`) on newsprint (`#F4EFE4`), warm paper (`#FFFDF8`), and risograph spot tints ensures high legibility across all surfaces.

- **Risograph Spot Inks:** Riso blue `#0078BF` (primary), fluorescent pink `#FF48B0` (accent/izin/error), and riso yellow `#FFE800` (highlight/terlambat), paired with light paper tints (`#D6ECF8`, `#FFD8EE`, `#FFF7B2`) for backgrounds.
- **Status System:** Hadir uses riso blue ink stamp styling; Terlambat uses riso yellow block with ink text; Izin uses fluorescent pink stamp; Belum hadir uses paper grey (`#E4E0D5`) outline stamp; Error uses pink block with ink text and an `✕` mark.

```yaml
colors:
  background: "#F4EFE4"
  on-background: "#1A1A1A"
  surface: "#FFFDF8"
  on-surface: "#1A1A1A"
  ink: "#1A1A1A"
  text-secondary: "#5E5A52"
  primary: "#0078BF"
  on-primary: "#FFFFFF"
  primary-tint: "#D6ECF8"
  on-primary-tint: "#1A1A1A"
  accent: "#FF48B0"
  on-accent: "#1A1A1A"
  accent-tint: "#FFD8EE"
  on-accent-tint: "#1A1A1A"
  highlight: "#FFE800"
  on-highlight: "#1A1A1A"
  highlight-tint: "#FFF7B2"
  on-highlight-tint: "#1A1A1A"
  paper-grey: "#E4E0D5"
  on-paper-grey: "#1A1A1A"
```

## Typography

**Archivo Black** gives headings and seat numbers bold risograph headline weight. **Plus Jakarta Sans** keeps body copy (`>= 14sp`) and UI labels clean and readable, while **DM Mono** renders all distances, NIMs, timestamps, seat codes, and Rupiah amounts with crisp tabular alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Archivo Black"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.3px
  headline-lg:
    fontFamily: "Archivo Black"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Archivo Black"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "DM Mono"
    fontSize: 28px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: -0.5px
  mono-md:
    fontFamily: "DM Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "DM Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

Designed for a `360×800 dp` Android viewport with `16px` horizontal margins, `12px`–`16px` vertical rhythm, and minimum `48px` (`48dp`) touch targets across all buttons, shortcut blocks, filter chips, and list rows.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  page-margin: 16px
  touch-target: 48px
```

## Elevation & Depth

Flat risograph print. No blurred drop shadows, no glassmorphism, and no sticker shadows on cards. Only primary action buttons carry a crisp `2dp` solid ink offset (`2px` right, `2px` down, `#1A1A1A`).

## Shapes

Restrained `6–10 dp` corner radii paired with physical paper details: `1.5dp` solid ink outlines, dashed ticket perforation lines, half-circle side notches, zigzag receipt bottom edges, and tilted rubber stamps (`-6deg` to `-10deg`) used strictly for status moments.

```yaml
rounded:
  none: 0px
  sm: 6px
  DEFAULT: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Crisp mechanical press on primary buttons (`100ms` ease-out) and instant stamp-in transitions (`200ms`).

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Concise, printed-slip Indonesian with WIB timestamps (`SENIN · 7 DES 2026`, `HADIR · 08.04 WIB`, `Rp10.000`). Status stamps use uppercase ink labels (`SESI DIBUKA`, `HADIR`, `TERLAMBAT`, `IZIN`, `BELUM`).
