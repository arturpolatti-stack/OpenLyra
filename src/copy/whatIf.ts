/**
 * Wording for `describeComparison`. Kept out of the `Copy` catalog so a host that
 * built its own full `Copy` keeps compiling; `Copy.whatIf` is optional and the
 * English text is used when it is missing.
 */

import type { WhatIfCopy } from './types'

export const EN_WHAT_IF_COPY: WhatIfCopy = {
  slot: (day, start, end) => `${day} ${start}–${end}`,
  status: { clean: 'Fits', costly: 'Costs something', blocked: 'Blocked' },
  headline: {
    clean: slot => `${slot} fits: nothing in your rules or alerts gets worse.`,
    costly: slot => `${slot} works, at a price.`,
    blocked: slot => `${slot} runs into something you treat as fixed.`,
  },
  reasons: {
    noFreeStretch: minutes => `Leaves no free stretch of ${minutes} or more in the day.`,
    focusShrinks: (before, after, minutes) =>
      `Your longest free stretch drops from ${before} to ${after} (you want at least ${minutes}).`,
    window: range => `Lands in ${range}, which you keep free of meetings.`,
    run: (total, limit) => `Makes ${total} of meetings with no real break (your limit: ${limit}).`,
    overlapMovable: (title, start, end) => `Overlaps “${title}” (${start}–${end}). You could move that one.`,
    overlapFixed: (title, start, end) => `Overlaps “${title}” (${start}–${end}), which you treat as fixed.`,
    awayDay: title => `“${title}” marks the whole day as away.`,
    multiDay: title => `“${title}” takes up the whole day, over several days.`,
    outsideHours: (start, end) => `${start}–${end} is outside your working hours.`,
    nonWorkDay: day => `${day} is a day you do not work.`,
    pendingOverlap: (title, start, end) =>
      `Overlaps an invite you have not answered: “${title}” (${start}–${end}).`,
    clears: title => `Clears: ${title}.`,
  },
  comparison: {
    best: slot => `${slot} is the cleanest option.`,
    leastBad: slot => `None of these is clean. ${slot} costs the least.`,
    none: 'None of these fits. Ask for other times.',
    empty: 'No times to compare.',
  },
}

export const PT_BR_WHAT_IF_COPY: WhatIfCopy = {
  slot: (day, start, end) => `${day} ${start}–${end}`,
  status: { clean: 'Cabe', costly: 'Tem custo', blocked: 'Bloqueado' },
  headline: {
    clean: slot => `${slot} cabe: nada nas suas regras ou alertas piora.`,
    costly: slot => `${slot} funciona, mas tem custo.`,
    blocked: slot => `${slot} bate em algo que você trata como fixo.`,
  },
  reasons: {
    noFreeStretch: minutes => `Não deixa nenhum trecho livre de ${minutes} ou mais no dia.`,
    focusShrinks: (before, after, minutes) =>
      `Seu maior trecho livre cai de ${before} para ${after} (você quer pelo menos ${minutes}).`,
    window: range => `Cai em ${range}, que você mantém sem reuniões.`,
    run: (total, limit) => `Forma ${total} de reuniões sem pausa de verdade (seu limite: ${limit}).`,
    overlapMovable: (title, start, end) => `Sobrepõe “${title}” (${start}–${end}). Esse você pode mover.`,
    overlapFixed: (title, start, end) => `Sobrepõe “${title}” (${start}–${end}), que você trata como fixo.`,
    awayDay: title => `“${title}” marca o dia inteiro como ausência.`,
    multiDay: title => `“${title}” ocupa o dia inteiro, por vários dias.`,
    outsideHours: (start, end) => `${start}–${end} fica fora do seu horário de trabalho.`,
    nonWorkDay: day => `${day} é um dia em que você não trabalha.`,
    pendingOverlap: (title, start, end) =>
      `Sobrepõe um convite que você ainda não respondeu: “${title}” (${start}–${end}).`,
    clears: title => `Resolve: ${title}.`,
  },
  comparison: {
    best: slot => `${slot} é a opção mais limpa.`,
    leastBad: slot => `Nenhum é limpo. ${slot} custa menos.`,
    none: 'Nenhum cabe. Peça outros horários.',
    empty: 'Nenhum horário para comparar.',
  },
}
