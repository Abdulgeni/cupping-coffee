import type { Role } from '@addis/contracts';
import type { IconName } from '@/components/icon';

export type MenuItem = { href: string; name: string; icon: IconName };

/** The places of the website, for one kind of person. */
export function menuFor(role: Role): { main: MenuItem[]; rest: MenuItem[] } {
  const isCupper = role === 'cupper';
  return {
    main: [
      { href: '/', name: 'Home', icon: 'home' },
      { href: '/sessions', name: 'Sessions', icon: 'sessions' },
      ...(isCupper ? [] : [{ href: '/lots', name: 'Lots', icon: 'lots' } as const]),
    ],
    rest: [
      { href: '/panel', name: isCupper ? 'My agreement' : 'Panel agreement', icon: 'panel' },
      ...(role === 'admin'
        ? ([
            { href: '/team', name: 'Team', icon: 'team' },
            { href: '/forms', name: 'Your own forms', icon: 'score' },
          ] as const)
        : []),
      { href: '/standards', name: 'Forms and standards', icon: 'standards' },
      { href: '/account', name: 'Your account', icon: 'account' },
    ],
  };
}

/** Whether this place, or a page inside it, is open. */
export const isOpen = (href: string, path: string) =>
  href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
