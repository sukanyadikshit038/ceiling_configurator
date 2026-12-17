// What the two "View in detail" viewers (TileRangeViewer, CloudSeriesViewer)
// share about their cards.

// THE CHOSEN CARD IS A LITTLE BIGGER: "in view in detail modal, enlarge the
// selected textures a lil". Scaled, so it grows into the gap round it and
// nothing else moves; above its neighbours (z-10), and eased by the card's
// own transition, so a new pick visibly takes over. 6%, a card's or a whole
// set's; one panel picked out of a set is 8% (in TileRangeViewer), being small
// and among its three siblings.
export const CHOSEN_CARD = 'relative z-10 scale-[1.06]'
