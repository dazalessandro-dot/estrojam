import { ControlSurface } from "@/components/organizer/ControlSurface";

type PageProps = {
  params: Promise<{
    roomCode: string;
  }>;
};

export default async function ControlPage({ params }: PageProps) {
  const { roomCode } = await params;

  return <ControlSurface roomCode={roomCode} />;
}
