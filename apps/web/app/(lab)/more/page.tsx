import type { Metadata } from 'next';
import Link from 'next/link';
import { GetApp } from '@/components/get-app';
import { Icon } from '@/components/icon';
import { PageTop } from '@/components/page-top';
import { Face } from '@/components/shell';
import { SignOut } from '@/components/sign-out';
import { requireMember } from '@/lib/api';
import { menuFor } from '@/lib/menu';
import { ROLES } from '@/lib/words';
import photo from '@/photos/steam.jpg';

export const metadata: Metadata = { title: 'More' };

/** On a phone the menu has no room for everything, and the rest is here. */
export default async function MorePage() {
  const member = await requireMember('/more');
  return (
    <main>
      <PageTop photo={photo} focus="50% 36%" isCup title="More" />
      <div className="page more">
        <div className="more-me">
          <Face name={member.name} />
          <p>
            <strong>{member.name}</strong>
            {member.email}
            <br />
            {ROLES[member.role]}
          </p>
        </div>
        <ul className="rows">
          {menuFor(member.role).rest.map(({ href, name, icon }) => (
            <li key={href}>
              <Link href={href}>
                <span className="row-icon">
                  <Icon name={icon} />
                </span>
                <span className="row-name">
                  <strong>{name}</strong>
                </span>
                <Icon name="forward" size={20} />
              </Link>
            </li>
          ))}
        </ul>
        <SignOut />
        <GetApp />
      </div>
    </main>
  );
}
