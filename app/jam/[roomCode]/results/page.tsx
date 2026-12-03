import { ResultsView } from "@/components/organizer/ResultsView";
export default async function ResultsPage({ params }: { params: Promise<{roomCode: string}> }) {
  const { roomCode } = await params;
  return <ResultsView roomCode={roomCode} />;
}
