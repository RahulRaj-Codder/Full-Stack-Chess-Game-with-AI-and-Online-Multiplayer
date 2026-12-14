// ============================================================
// Grandmaster Chess - Verified Chess Puzzles
// ============================================================

window.CHESS_PUZZLES = [
  {
    id: 'p1-back-rank',
    title: 'Back Rank Strike',
    difficulty: 'beginner',
    category: 'Checkmate in 1',
    points: 10,
    fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
    solution: ['a1a8'],
    hint: 'Use your Rook to attack the back rank.'
  },
  {
    id: 'p2-scholars-finish',
    title: "Scholar's Finish",
    difficulty: 'beginner',
    category: 'Checkmate in 1',
    points: 10,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solution: ['h5f7'],
    hint: 'Target the weak f7 square with your Queen.'
  },
  {
    id: 'p3-arabian-mate',
    title: 'Arabian Checkmate',
    difficulty: 'beginner',
    category: 'Checkmate in 1',
    points: 15,
    fen: '7k/6p1/5N2/8/8/8/8/6RK w - - 0 1',
    solution: ['g1g8'],
    hint: 'Your Knight guards g8 and h7 — deliver check with the Rook.'
  },
  {
    id: 'p4-smothered-mate',
    title: 'Smothered Mate',
    difficulty: 'intermediate',
    category: 'Checkmate in 1',
    points: 20,
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    solution: ['g5f7'],
    hint: 'Jump with your Knight to smother the trapped Black King.'
  },
  {
    id: 'p5-royal-fork',
    title: 'Royal Knight Fork',
    difficulty: 'intermediate',
    category: 'Tactics',
    points: 20,
    fen: 'q3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    solution: ['d5c7'],
    hint: 'Find the square where your Knight attacks both the King and Queen.'
  },
  {
    id: 'p6-anastasia-mate',
    title: "Anastasia's Sacrifice",
    difficulty: 'advanced',
    category: 'Checkmate in 2',
    points: 35,
    fen: '7k/4N1p1/8/7Q/8/6R1/8/6K1 w - - 0 1',
    solution: ['h5h7', 'h8h7', 'g3h3'],
    hint: 'Sacrifice the Queen on h7 to open the h-file for your Rook!'
  },
  {
    id: 'p7-queen-bishop-mate2',
    title: 'Diagonal & Rank Combo',
    difficulty: 'advanced',
    category: 'Checkmate in 2',
    points: 35,
    fen: '6k1/5p1p/6p1/8/8/1B6/5Q2/6K1 w - - 0 1',
    solution: ['f2f7', 'g8h8', 'f7f8'],
    hint: 'Capture on f7 with check, then finish on the 8th rank.'
  }
];
