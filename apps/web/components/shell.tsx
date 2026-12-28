import type { Member } from '@addis/contracts';
import type { ReactNode } from 'react';
import { menuFor } from '@/lib/menu';
import { roleName } from '@/lib/words';
import { Brand } from './brand';
import { Menu } from './menu';
import { SignOut } from './sign-out';

/** The frame around every page of the lab: the menu stays, and only the page changes. */
export function Shell({ member, children }: { member: Member; children: ReactNode }) {
  const { main, rest } = menuFor(member.role);
  return (
    <div className="shell">
      <a href="#work" className="skip">
        Skip the menu
      </a>
      <header className="side">
        <Brand />
        <nav aria-label="Menu">
          <Menu items={main} />
          <Menu items={rest} />
        </nav>
        <div className="side-me">
          <Face name={member.name} />
          <p>
            <strong>{member.name}</strong>
            {roleName(member.role)}
          </p>
          <SignOut />
        </div>
      </header>
      <div className="work" id="work" tabIndex={-1}>
        {children}
      </div>
      <nav className="bottom" aria-label="Menu">
        <Menu items={[...main, { href: '/more', name: 'More', icon: 'more' }]} others={rest} />
      </nav>
    </div>
  );
}

export function Face({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? '')
    .join('');
  return (
    <span className="face" aria-hidden="true">
      {letters.toUpperCase()}
    </span>
  );
}
