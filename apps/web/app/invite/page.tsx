import type { Metadata } from 'next';
import { AcceptInvite } from '@/components/accept-invite';
import { Split } from '@/components/split';
import { loginOptions } from '@/lib/api';
import hand from '@/photos/hand.jpg';

export const metadata: Metadata = { title: 'Join the lab', referrer: 'no-referrer' };

export default async function InvitePage() {
  const { google } = await loginOptions();
  return (
    <Split photo={hand} alt="A sculpted hand holding a steaming cup of coffee" theme="light">
      <h1>Join the lab</h1>
      <AcceptInvite google={google} />
    </Split>
  );
}
