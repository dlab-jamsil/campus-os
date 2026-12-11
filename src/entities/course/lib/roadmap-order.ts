export const nextTrackOrder = (tracks: ReadonlyArray<{ order: number }>) =>
  tracks.reduce((maximum, track) => Math.max(maximum, track.order), -1) + 1;

export const nextStageSequence = (stages: ReadonlyArray<{ sequence: number }>) =>
  stages.reduce((maximum, stage) => Math.max(maximum, stage.sequence), 0) + 1;
