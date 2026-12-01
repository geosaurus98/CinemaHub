'use client';

import { usePathname } from 'next/navigation';
import { Tabs } from './ui';

export function DiscoverTabs() {
  const p = usePathname();
  return <Tabs current={p} tabs={[
    { href: '/discover', label: 'Search & browse' }, { href: '/discover/watch', label: 'What should I watch?' }, { href: '/discover/for-you', label: 'For you' },
    { href: '/discover/group', label: 'Group night' }, { href: '/discover/calendar', label: 'Release calendar' },
  ]} />;
}
