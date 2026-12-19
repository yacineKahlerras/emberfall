// Which frame the once-a-frame upkeep (tickLife) last ran on. bark() clears it so a new bubble
// is placed on the frame it was spoken.
export const lifeTick = { frame: -1 };
