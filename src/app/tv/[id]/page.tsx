'use client';

import { useParams } from 'next/navigation';
import { TitleDetail } from '@/components/TitleDetail';

export default function TvPage() {
  const { id } = useParams<{ id: string }>();
  return <TitleDetail id={decodeURIComponent(id)} expect="tv" />;
}
