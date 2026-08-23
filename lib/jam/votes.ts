const PICKS_PER_PARTICIPANT = 3;

export function canAddPick(existingDirectionIds: string[], directionId: string) {
  if (existingDirectionIds.includes(directionId)) {
    return false;
  }

  return existingDirectionIds.length < PICKS_PER_PARTICIPANT;
}

export function getRemainingPicks(existingDirectionIds: string[]) {
  return Math.max(0, PICKS_PER_PARTICIPANT - existingDirectionIds.length);
}
