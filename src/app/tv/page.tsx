'use client';

import { BrowseGrid } from '@/components/Browse';
import { useApp } from '@/components/Providers';
import { DemoNotice, Empty, PageHeader } from '@/components/ui';

export default function TvPage() {
  const { catalog } = useApp();
  const has = catalog.titles.some((t) => t.kind === 'tv');
  return (
    <>
      <PageHeader title="Television" sub="Series, miniseries and documentaries: with seasons, episodes and progress tracking." />
      <DemoNotice />
      {has ? <BrowseGrid kind="tv" /> : <Empty title="No television in your catalogue yet">Search in Discover to add series from TVmaze or TMDB, or turn the demonstration catalogue on in Settings.</Empty>}
    </>
  );
}
