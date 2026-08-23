import { PlayController } from "@/components/participant/PlayController";

type PageProps = {
  params: Promise<{
    roomCode: string;
  }>;
};

export default async function PlayPage({ params }: PageProps) {
  const { roomCode } = await params;

  return <PlayController roomCode={roomCode} />;
}
