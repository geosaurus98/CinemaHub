'use client';

import Link from 'next/link';
import { BrowseGrid } from '@/components/Browse';
import { Btn, DemoNotice, PageHeader } from '@/components/ui';

export default function MoviesPage() {
  return (
    <>
      <PageHeader title="Movies" sub="Browse and filter every film in your catalogue." actions={<><Link href="/movies/franchises"><Btn>Franchises</Btn></Link><Link href="/movies/compare"><Btn>Compare</Btn></Link></>} />
      <DemoNotice />
      <BrowseGrid kind="movie" />
    </>
  );
}
