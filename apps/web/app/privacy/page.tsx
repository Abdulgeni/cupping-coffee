import type { Metadata } from 'next';
import { Brand } from '@/components/brand';

export const metadata: Metadata = { title: 'Privacy' };

/** Says what the code does. When the code keeps something new, this page has to change too. */
export default function PrivacyPage() {
  return (
    <main className="privacy">
      <Brand dark />
      <h1>Privacy</h1>
      <p>
        This page is about the cupping website and the Android app of Addis Exporter. They are a
        tool for one coffee lab and the people it invites. There is no advertising in them, and
        nothing that follows you to other websites.
      </p>

      <h2>What is kept about you</h2>
      <ul>
        <li>Your name, your email address and your role in the lab.</li>
        <li>
          Your password, only in a scrambled form that nobody can read back. If you sign in with
          Google, Google gives us your name, your email address and the address of your profile
          picture instead.
        </li>
        <li>
          For every sign-in, the time, the internet address and the kind of browser or phone. They
          protect the accounts.
        </li>
        <li>
          Your work: the scores, flavors, gradings, roasts and decisions that you enter, with your
          name and the time.
        </li>
        <li>A guest of one table gives only a name, without an email address.</li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li>Your team sees your name, and your scores after a table is revealed.</li>
        <li>Admins also see your email address and can change your role.</li>
        <li>
          A buyer who gets a report link sees the coffee and the average of the panel. Reports do
          not name the cuppers.
        </li>
        <li>Your information is not sold.</li>
      </ul>

      <h2>Where it is</h2>
      <p>
        The website runs at Render and the database at Neon, both in Frankfurt, Germany. Google
        takes part only if you choose to sign in with it. The Android app is downloaded from GitHub.
      </p>

      <h2>On your phone and computer</h2>
      <p>
        One cookie keeps you signed in. The website and the app also keep your unsent work on your
        own device, so that nothing is lost without internet. Signing out of the app removes it.
      </p>

      <h2>How long it is kept</h2>
      <p>
        A sign-in ends after 30 days without use. When you leave the team, your sign-ins and your
        password are deleted at once. Your name, your email address and your scores stay, because
        the history of a coffee depends on who scored it.
      </p>

      <h2>Your choices</h2>
      <p>
        Ask your lab admin to see, correct or delete what is kept about you. The admin is also the
        person to ask about anything on this page.
      </p>
      <p className="quiet">Last changed on 31 December 2026.</p>
    </main>
  );
}
