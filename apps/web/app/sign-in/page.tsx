import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { GetApp } from '@/components/get-app';
import { GoogleButton } from '@/components/google-button';
import { SignInForm } from '@/components/sign-in-form';
import { Split } from '@/components/split';
import { currentMember, loginOptions } from '@/lib/api';
import { safePath } from '@/lib/safe-path';
import teal from '@/photos/teal.jpg';

export const metadata: Metadata = { title: 'Sign in' };

const GOOGLE_ERRORS: Record<string, string> = {
  not_invited: 'This Google account is not in the team. Ask your lab admin for an invite.',
  account_not_linked: 'Google has not confirmed this email. Sign in with your password.',
  access_denied: 'You stopped the Google sign-in.',
};

type Props = { searchParams: Promise<{ next?: string | string[]; error?: string | string[] }> };

export default async function SignInPage({ searchParams }: Props) {
  const { next, error } = await searchParams;
  const target = safePath(typeof next === 'string' ? next : undefined);
  const [member, options] = await Promise.all([currentMember(), loginOptions()]);
  if (member) redirect(target);
  return (
    <Split
      photo={teal}
      alt="A steaming cup of coffee in the morning sun"
      theme="light"
      focus="50% 72%"
    >
      <h1>Sign in</h1>
      {typeof error === 'string' && (
        <p className="problem" role="alert">
          {GOOGLE_ERRORS[error] ?? 'The Google sign-in did not finish. Try again.'}
        </p>
      )}
      <SignInForm next={target} />
      {options.google && (
        <div className="other-way">
          <GoogleButton next={target} />
        </div>
      )}
      <p className="hint">New here, or forgot your password? Ask your lab admin for a link.</p>
      <GetApp />
    </Split>
  );
}
