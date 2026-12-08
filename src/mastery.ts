export interface Attempt {
  skill: string; item: string; graphemes: string[]; correct: boolean; firstTry: boolean
  hintsUsed: number; responseMs: number; episodeId: string; sceneIndex: number; timestamp: number
}
export const skills = ['Letter sounds', 'Blending', 'Spelling', 'Finding', 'Tricky words', 'Reading aloud', 'Reading for meaning']
export function mastery(attempts: Attempt[]) {
  const recent = [...attempts].sort((a,b) => b.timestamp - a.timestamp).slice(0, 10)
  if (!recent.length) return 'Not yet'
  const successful = recent.filter(a => a.correct && a.firstTry && a.hintsUsed === 0)
  if (recent.length < 8 || successful.length / recent.length < .8) return 'Emerging'
  const latest = successful[0]
  const hasSpacedRecall = latest.responseMs <= 5000 && latest === recent[0]
    && successful.some(a => latest.timestamp - a.timestamp >= 3 * 86400000)
  return hasSpacedRecall ? 'Mastered' : 'Secure'
}
