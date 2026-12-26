import type { Metadata } from 'next';
import { NewPassword } from '@/components/new-password';
import { Split } from '@/components/split';
import hand from '@/photos/hand.jpg';

export const metadata: Metadata = { title: 'New password', referrer: 'no-referrer' };

export default function NewPasswordPage() {
  return (
    <Split photo={hand} alt="A sculpted hand holding a steaming cup of coffee" theme="light">
      <h1>New password</h1>
      <NewPassword />
    </Split>
  );
}
