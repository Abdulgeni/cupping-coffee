import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ScoreSheet } from '@/components/score-sheet';
import { getProtocol, requireMember } from '@/lib/api';

export const metadata: Metadata = { title: 'Practice sheet' };

export default async function ScorePage({ params }: { params: Promise<{ protocolId: string }> }) {
  const { protocolId } = await params;
  await requireMember(`/score/${encodeURIComponent(protocolId)}`);
  const protocol = await getProtocol(protocolId);
  if (!protocol) notFound();
  return <ScoreSheet protocol={protocol} />;
}
