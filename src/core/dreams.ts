export type SymbolDefinition = { id: string; match: readonly string[] }
export type SymbolHit = { id: string; count: number; matched: string[] }

function forms(word: string) {
  const variants = new Set([word])
  if (!/^[a-z]+$/.test(word)) return variants
  const y = /[^aeiou]y$/.test(word)
  variants.add(y ? word.slice(0, -1) + 'ies' : word + (/(s|x|z|ch|sh)$/.test(word) ? 'es' : 's'))
  const stem = /[^aeiou][aeiou][^aeiouwxy]$/.test(word) ? word + word.at(-1) : word
  variants.add(y ? word.slice(0, -1) + 'ied' : word.endsWith('e') ? word + 'd' : stem + 'ed')
  variants.add((/[^e]e$/.test(word) ? word.slice(0, -1) : stem) + 'ing')
  return variants
}

const tokenize = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?|[.,;:!?]/gu) ?? []

export function findSymbols(text: string, dictionary: readonly SymbolDefinition[]): SymbolHit[] {
  const phrases = dictionary.flatMap(({ id, match }) => match.map(phrase => ({
    id, words: tokenize(phrase).map(forms)
  }))).filter(p => p.words.length).sort((a, b) => b.words.length - a.words.length)
  const words = tokenize(text)
  const hits = new Map<string, SymbolHit>()
  for (let i = 0; i < words.length;) {
    const phrase = phrases.find(p => p.words.every((variants, j) => variants.has(words[i + j])))
    if (!phrase) {
      i++
      continue
    }
    const { id, words: parts } = phrase
    const prev = i - (/^(a|an|the|any)$/.test(words[i - 1]) ? 2 : 1)
    if (!/^(no|not|never|without|.*n['’]t)$/.test(words[prev])) {
      const hit: SymbolHit = hits.get(id) ?? { id, count: 0, matched: [] }
      hit.count++
      hit.matched.push(words.slice(i, i + parts.length).join(' '))
      hits.set(id, hit)
    }
    i += parts.length
  }
  return [...hits.values()]
}
