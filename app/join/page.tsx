import { Suspense } from "react";

import { JoinFlow } from "@/components/participant/JoinFlow";
import { LoadingBlock } from "@/components/ui/LoadingBlock";

export default function JoinPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Opening join" />}>
      <JoinFlow />
    </Suspense>
  );
}
