/**
 * Wording for `describeClassQuestion`. Kept out of the `Copy` catalog so a host that built
 * its own full `Copy` keeps compiling; `Copy.classQuestions` is optional and the English text
 * is used when it is missing.
 */

import type { ClassQuestionsCopy } from './types'

export const EN_CLASS_QUESTIONS_COPY: ClassQuestionsCopy = {
  prompt: title => `What kind of event is “${title}”?`,
  context: (day, start, end, count) =>
    count > 1 ? `${day} ${start}–${end}, and ${count - 1} more this week` : `${day} ${start}–${end}`,
  skip: 'None of these',
  related: titles => `Also helps with ${titles.map(t => `“${t}”`).join(', ')}.`,
}

export const PT_BR_CLASS_QUESTIONS_COPY: ClassQuestionsCopy = {
  prompt: title => `Que tipo de evento é “${title}”?`,
  context: (day, start, end, count) =>
    count > 1 ? `${day} ${start}–${end}, e mais ${count - 1} nesta semana` : `${day} ${start}–${end}`,
  skip: 'Nenhum destes',
  related: titles => `Também ajuda com ${titles.map(t => `“${t}”`).join(', ')}.`,
}
