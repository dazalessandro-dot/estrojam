export type CreativeMove = {
  id: string;
  label: string;
  instruction: string;
  mode: "single" | "pair";
  tags: string[];
};

export const creativeMoves: CreativeMove[] = [
  { id: "BUILD", label: "Build", instruction: "Take it further.", mode: "single", tags: ["expand"] },
  { id: "FLIP", label: "Flip", instruction: "Do the opposite.", mode: "single", tags: ["shift"] },
  { id: "REMOVE", label: "Remove", instruction: "Remove the central element.", mode: "single", tags: ["simplify"] },
  { id: "MAKE_PHYSICAL", label: "Make physical", instruction: "Make it tangible in the space.", mode: "single", tags: ["material"] },
  { id: "CHANGE_ACTOR", label: "Change actor", instruction: "Design it from another person's point of view.", mode: "single", tags: ["perspective"] },
  { id: "CHANGE_SCALE", label: "Change scale", instruction: "Make it radically larger or smaller.", mode: "single", tags: ["scale"] },
  { id: "TEMPORARY", label: "Temporary", instruction: "Make it last for only a short moment.", mode: "single", tags: ["time"] },
  { id: "PUBLIC", label: "Public", instruction: "Make it shared by the room.", mode: "single", tags: ["social"] },
  { id: "SIMPLIFY", label: "Simplify", instruction: "Remove half of it.", mode: "single", tags: ["simplify"] },
  { id: "EXAGGERATE", label: "Exaggerate", instruction: "Take the core idea to an extreme.", mode: "single", tags: ["expand"] },
];

export function getCreativeMove(moveId: string) {
  return creativeMoves.find((move) => move.id === moveId) ?? creativeMoves[0];
}

export function pickCreativeMove(seed: string, roundIndex: number) {
  const total = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), roundIndex * 17);
  return creativeMoves[total % creativeMoves.length];
}
