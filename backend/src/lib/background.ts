// Work that runs after a response has been sent (e.g. leave AI analysis after commit).
// Failures are logged by code only. Tests inject a collector so they can await the work.
export type Background = (name: string, task: () => Promise<void>) => void;

export const runInBackground: Background = (name, task) => {
  task().catch((error: unknown) => {
    console.warn(`[background] ${name} failed: ${error instanceof Error ? error.name : 'unknown error'}`);
  });
};
