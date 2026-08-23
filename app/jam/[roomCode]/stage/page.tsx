import { StageDisplay } from "@/components/stage/StageDisplay";

type PageProps = {
  params: Promise<{
    roomCode: string;
  }>;
};

export default async function StagePage({ params }: PageProps) {
  const { roomCode } = await params;

  return <StageDisplay roomCode={roomCode} />;
}
