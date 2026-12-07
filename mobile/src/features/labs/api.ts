import { apiCommand, type CommandOptions } from '@/lib/api';

import type { InsertResult, Lab, LabFields, Member } from './types';

// Lab and membership commands (docs/API_CONTRACTS.md §2). The backend checks the caller's
// Aslab scope; the client never sends a role, actor or course grant.

export const createLab = (
  options: CommandOptions,
  input: LabFields & { courseId: string; code: string },
) => apiCommand<Lab>('POST', '/labs', input, options);

export const updateLab = (options: CommandOptions, labId: string, input: Partial<LabFields>) =>
  apiCommand<Lab>('PATCH', `/labs/${encodeURIComponent(labId)}`, input, options);

export const archiveLab = (options: CommandOptions, labId: string, reason: string) =>
  apiCommand<Lab>('POST', `/labs/${encodeURIComponent(labId)}/archive`, { reason }, options);

export const insertStudent = (
  options: CommandOptions,
  labId: string,
  nim: string,
  update = false,
) =>
  apiCommand<InsertResult>(
    'POST',
    `/labs/${encodeURIComponent(labId)}/students`,
    { nim, update },
    options,
  );

export const insertAssistant = (
  options: CommandOptions,
  labId: string,
  nim: string,
  update = false,
) =>
  apiCommand<InsertResult>(
    'POST',
    `/labs/${encodeURIComponent(labId)}/assistants`,
    { nim, update },
    options,
  );

export const transferStudent = (
  options: CommandOptions,
  membershipId: string,
  targetLabId: string,
  reason: string,
) =>
  apiCommand<Member>(
    'POST',
    `/memberships/${encodeURIComponent(membershipId)}/transfer`,
    { targetLabId, reason },
    options,
  );

// LAB-004 / D-037: Asprak transfer (assignment ID {labId}_{uid}).
export const transferAssistant = (
  options: CommandOptions,
  assignmentId: string,
  targetLabId: string,
  reason: string,
) =>
  apiCommand<Member>(
    'POST',
    `/assignments/${encodeURIComponent(assignmentId)}/transfer`,
    { targetLabId, reason },
    options,
  );
