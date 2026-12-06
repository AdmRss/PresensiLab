import type { ReactNode } from 'react';

import { StatusChip } from '@/components/StatusChip';
import { TicketCard } from '@/components/TicketCard';
import { formatDate, formatTimeRange } from '@/lib/time';

import { seatLabel, sessionPhase, type Session } from './types';

type Props = {
  session: Session;
  labName?: string;
  locationLabel?: string;
  viewer: 'praktikan' | 'staff';
  now: Date;
  stub?: ReactNode;
};

// A session as a TicketCard: date, title, lab and time, the seat slot ("P8" or class) and the
// session status chip for this viewer.
export function SessionTicket({ session, labName, locationLabel, viewer, now, stub }: Props) {
  const snap = session.policySnapshot;
  const lab = snap?.labName ?? labName;
  const place = snap?.locationLabel ?? locationLabel;
  return (
    <TicketCard
      eyebrow={formatDate(session.startAt)}
      title={session.title}
      lines={[
        [lab, place].filter(Boolean).join(' · '),
        `${formatTimeRange(session.startAt, session.endAt)} · ${session.classLabel}`,
      ].filter(Boolean)}
      seat={seatLabel(session)}
      chip={<StatusChip kind="session" status={sessionPhase(session, now)} viewer={viewer} />}
      stub={stub}
    />
  );
}
