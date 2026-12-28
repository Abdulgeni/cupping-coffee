import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { currentMember } from '@/lib/api';
import '../lab.css';

/** Without a member, the start page greets and every other page asks to sign in. */
export default async function LabLayout({ children }: { children: ReactNode }) {
  const member = await currentMember();
  return member ? <Shell member={member}>{children}</Shell> : children;
}
