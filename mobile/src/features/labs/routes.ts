import type { Href } from 'expo-router';

// The generated typed routes name the lab detail screen "/aslab/lab/[labId]/index", which does
// not resolve at runtime (verified on the emulator: "Unmatched Route"). The real URL is
// /aslab/lab/<id>, so the href is built here and cast once.
export const labHref = (labId: string) => `/aslab/lab/${encodeURIComponent(labId)}` as Href;
