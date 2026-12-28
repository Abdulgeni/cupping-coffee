'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { isOpen, type MenuItem } from '@/lib/menu';
import { Icon } from './icon';

/** The places of the website. `others` are the ones behind "More" on a phone. */
export function Menu({ items, others = [] }: { items: MenuItem[]; others?: MenuItem[] }) {
  const path = usePathname();
  return (
    <ul>
      {items.map((item) => {
        const isMore = item.icon === 'more';
        const isHere =
          isOpen(item.href, path) || (isMore && others.some(({ href }) => isOpen(href, path)));
        return (
          <li key={item.href}>
            <Link href={item.href} aria-current={isHere ? 'page' : undefined}>
              <Icon name={item.icon} />
              <span>{item.name}</span>
              <Loading />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** On a slow connection this shows at once that the click was heard. */
function Loading() {
  const { pending } = useLinkStatus();
  return <i className="menu-loading" data-on={pending} aria-hidden="true" />;
}
