import type { Copy } from './types'
import { PT_BR_WHAT_IF_COPY } from './whatIf'
import { PT_BR_CLASS_QUESTIONS_COPY } from './classQuestions'
import { weekdayName } from '../time'

const COUNT_WORDS: Record<number, string> = { 3: 'Três', 4: 'Quatro', 5: 'Cinco', 6: 'Seis', 7: 'Sete' }
const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n)

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

const join = (parts: string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`

const list = (titles: string[]): string => join(titles.map(t => `“${t}”`))

export const PT_BR_COPY: Copy = {
  locale: 'pt-BR',
  whatIf: PT_BR_WHAT_IF_COPY,
  classQuestions: PT_BR_CLASS_QUESTIONS_COPY,

  dayLabel(date) {
    return capitalize(weekdayName(date, 'pt-BR'))
  },

  flags: {
    overcommitment: {
      title: 'Excesso de compromissos',
      critical: ({ day, work }) =>
        `${day} tem ${work} de trabalho agendado, mais do que cabe na maioria dos dias.`,
      warning: ({ day, work }) =>
        `${day} tem ${work} de trabalho agendado e pouco espaço para outras coisas.`,
      overlapCritical: ({ day, overlap }) =>
        `${day} tem ${overlap} de trabalho marcado em cima de outro. Não dá para estar nos dois.`,
      overlapWarning: ({ day, overlap }) => `${day} tem ${overlap} de trabalho marcado em cima de outro.`,
      evidence: {
        work: work => `${work} de trabalho agendado`,
        criticalThreshold: limit => `Limite crítico: mais de ${limit} de trabalho agendado`,
        warningThreshold: limit => `Limite de alerta: mais de ${limit} de trabalho agendado`,
        overlap: overlap => `${overlap} com horários sobrepostos`,
        overlapThreshold: minutes => `Limite de sobreposição: ${minutes}min ou mais`,
      },
    },
    fragmentation: {
      title: 'Fragmentação',
      critical: ({ day, count }) =>
        `${day} tem ${count} eventos separados, então vai ser difícil se concentrar.`,
      warning: ({ day, count }) =>
        `${day} tem ${count} eventos separados, então sua atenção vai mudar o tempo todo.`,
      evidence: {
        count: count => `${count} eventos separados`,
        criticalThreshold: limit => `Limite crítico: ${limit} ou mais eventos`,
        warningThreshold: limit => `Limite de alerta: ${limit} ou mais eventos`,
        administrativeExcluded: 'Eventos administrativos não entram na contagem',
      },
    },
    insufficientRecovery: {
      criticalTitle: 'Sem recuperação',
      warningTitle: 'Recuperação insuficiente',
      critical: ({ day, gapMin }) =>
        gapMin === 0
          ? `${day} não tem nenhuma pausa entre os eventos.`
          : `${day} tem no máximo ${gapMin} min de pausa, pouco para descansar.`,
      warning: ({ day, gapMin }) =>
        `${day} tem no máximo ${gapMin} min de pausa, pouco para desligar entre os eventos.`,
      longRun: ({ day, from, to, run }) =>
        `${day} vai das ${from} às ${to} sem uma pausa de verdade: ${run} seguidas.`,
      evidence: {
        longestGap: min => `Maior intervalo entre eventos: ${min}min`,
        criticalThreshold: limit => `Limite crítico: intervalo de recuperação menor que ${limit}min`,
        warningThreshold: limit => `Limite de alerta: intervalo de recuperação menor que ${limit}min`,
        longestRun: run => `Maior sequência sem pausa: ${run}`,
        runThreshold: limit => `Limite de sequência: ${limit}`,
        tailExcluded: 'O período depois do último evento não conta',
      },
    },
    impossibleTransition: {
      criticalTitle: 'Transição impossível',
      warningTitle: 'Transição arriscada',
      critical: ({ day, gapMin, fromTitle, fromLocation, toTitle, toLocation }) =>
        gapMin < 0
          ? `${day}: “${fromTitle}” (${fromLocation}) e “${toTitle}” (${toLocation}) se sobrepõem, em lugares diferentes.`
          : `${day} ${gapMin === 0 ? 'não deixa tempo' : `deixa só ${gapMin} min`} para ir de “${fromTitle}” (${fromLocation}) a “${toTitle}” (${toLocation}).`,
      warning: ({ day, gapMin, fromTitle, toTitle }) =>
        gapMin < 0
          ? `${day}: “${fromTitle}” e “${toTitle}” se sobrepõem.`
          : `${day} ${gapMin === 0 ? 'não deixa tempo' : `deixa só ${gapMin} min`} entre “${fromTitle}” e “${toTitle}”.`,
      evidence: {
        gap: min => `Intervalo da transição: ${min}min`,
        differentLocations: (from, to) => `Locais físicos diferentes: ${from} -> ${to}`,
        criticalThreshold: limit => `Limite crítico: menos de ${limit}min entre locais físicos`,
        physicalLocation: 'Pelo menos um evento tem local físico',
        warningThreshold: limit => `Limite de alerta: menos de ${limit}min entre eventos relevantes`,
      },
    },
    meetingSaturation: {
      title: 'Saturação de reuniões',
      critical: ({ day, meetings }) =>
        `${day} tem ${meetings} de reuniões e quase nenhum tempo para outros trabalhos.`,
      warning: ({ day, meetings }) =>
        `${day} tem ${meetings} de reuniões e pouco tempo para outros trabalhos.`,
      evidence: {
        total: meetings => `${meetings} de tempo total em reuniões`,
        criticalThreshold: limit => `Limite crítico: mais de ${limit} de reuniões`,
        warningThreshold: limit => `Limite de alerta: mais de ${limit} de reuniões`,
      },
    },
    lateDaySpill: {
      title: 'Dia que invade a noite',
      critical: ({ day, eventTitle, endTime }) => `${day}: “${eventTitle}” termina às ${endTime}.`,
      warning: ({ day, eventTitle, startTime, work }) =>
        `${day} tem ${work} de trabalho, e “${eventTitle}” só começa às ${startTime}.`,
      evidence: {
        latestEnd: time => `O último evento tardio termina às ${time}`,
        criticalThreshold: clock => `Limite crítico: evento termina depois das ${clock}`,
        eventStarts: (title, time) => `"${title}" começa às ${time}`,
        workIncluded: work => `${work} de trabalho agendado antes ou incluindo o evento tardio`,
        warningThreshold: (clock, workLimit) =>
          `Limite de alerta: evento começa depois das ${clock} com mais de ${workLimit} de trabalho`,
      },
    },
    stackedStakes: {
      title: 'Compromissos decisivos empilhados',
      critical: ({ day, count, titles }) => `${day} tem ${count} eventos decisivos: ${list(titles)}.`,
      warning: ({ day, count, titles }) => `${day} tem ${count} eventos decisivos: ${list(titles)}.`,
      evidence: {
        detected: count => `${count} eventos decisivos detectados`,
        criticalThreshold: limit => `Limite crítico: ${limit} ou mais eventos decisivos`,
        warningThreshold: limit => `Limite de alerta: ${limit} ou mais eventos decisivos`,
        detectionNote:
          'Detectado pelo título, pela natureza inferida, pelo local ou pelo domínio dos participantes',
      },
    },
    falseSlack: {
      title: 'Folga falsa',
      detail: ({ day, free, shortGaps, shortGapMin }) =>
        `${day} tem ${free} livres, mas em pedaços: ${shortGaps} dos intervalos têm menos de ${shortGapMin} min, pouco para usar.`,
      evidence: {
        totalFree: free => `${free} de tempo livre aparente`,
        shortGaps: (count, shortGapMin) => `${count} intervalos com menos de ${shortGapMin}min`,
        usableGaps: (count, usableGapMin) =>
          `${count} intervalos utilizáveis de pelo menos ${usableGapMin}min`,
      },
    },
    protectedWorkCollapse: {
      collapseTitle: 'Bloco de foco não vai sobreviver',
      tooShortTitle: 'Bloco de foco curto demais',
      squeezedTitle: 'Bloco de foco espremido',
      collapse: ({ day, title, start, meetings }) =>
        `${day}: “${title}”, às ${start}, vem depois de ${meetings} de reuniões e corre o risco de não acontecer.`,
      tooShort: ({ day, title, start, minutes }) =>
        `${day}: “${title}”, às ${start}, tem só ${minutes} min, pouco para trabalho profundo.`,
      squeezed: ({ day, title, before, after }) =>
        `${day}: “${title}” tem ${Math.max(0, before)} min antes e ${Math.max(0, after)} min depois, então qualquer atraso corta o foco.`,
      evidence: {
        block: (title, start) => `Bloco de foco: "${title}" às ${start}`,
        meetingsBefore: meetings => `${meetings} de reuniões antes do bloco de foco`,
        criticalThreshold: limit => `Limite crítico: ${limit} ou mais de reuniões antes do bloco de foco`,
        duration: min => `Duração do bloco de foco: ${min}min`,
        shortThreshold: limit => `Limite de alerta: bloco de foco menor que ${limit}min`,
        marginBefore: min => `Margem antes: ${min}min`,
        marginAfter: min => `Margem depois: ${min}min`,
        squeezedThreshold: limit => `Limite de alerta: as duas margens menores que ${limit}min`,
      },
    },
    deceptiveSafety: {
      title: 'Segurança enganosa',
      detail: ({ day, title, start }) =>
        `${day} tem poucas reuniões e tempo de foco, mas quase nada separa “${title}”, às ${start}, do que vem em volta. Um atraso já corta o foco.`,
      evidence: {
        meetingTime: meetings => `${meetings} de tempo total em reuniões`,
        focusBlocks: count => `${count} bloco(s) de foco detectado(s)`,
        marginBefore: (title, margin) =>
          `"${title}" margem antes: ${margin === null ? 'nenhum evento vizinho' : `${margin}min`}`,
        marginAfter: (title, margin) =>
          `"${title}" margem depois: ${margin === null ? 'nenhum evento vizinho' : `${margin}min`}`,
      },
    },
    badWeekShape: {
      criticalTitle: 'Semana mal desenhada',
      consecutiveTitle: 'Dias pesados em sequência',
      noSlackTitle: 'Nenhum dia de folga',
      weekendTitle: 'Trabalho no fim de semana',
      eveningsTitle: 'Noites de trabalho',
      critical: ({ days }) => `${countWord(days.length)} dias pesados nesta semana: ${join(days)}.`,
      consecutive: ({ first, second }) => `${first} e ${second} são dias pesados, um logo depois do outro.`,
      noSlack: 'Nenhum dia desta semana tem meio período livre.',
      weekend: ({ days, work }) =>
        `${work} de trabalho no fim de semana (${join(days)}), então a semana não tem descanso de verdade.`,
      evenings: ({ days }) => `O trabalho entra pela noite em vários dias: ${join(days)}.`,
      evidence: {
        weekendWork: work => `${work} de trabalho marcado no fim de semana`,
        weekendThreshold: limit => `Limite de alerta: mais de ${limit} de trabalho no fim de semana`,
        eveningDays: days => `Trabalho à noite: ${days.join(', ')}`,
        eveningThreshold: (count, after) =>
          `Limite de alerta: ${count} ou mais dias com trabalho terminando depois das ${after}`,
        heavyCount: count => `${count} dias pesados detectados`,
        heavyDays: days => `Dias pesados: ${days.join(', ')}`,
        criticalThreshold: limit => `Limite crítico: ${limit} ou mais dias pesados`,
        consecutive: (first, second) => `Dias pesados consecutivos: ${first}, ${second}`,
        consecutiveThreshold: 'Limite de alerta: 2 dias pesados seguidos',
        analyzedDays: count => `${count} dias analisados`,
        everyDayAbove: limit => `Todos os dias analisados têm mais de ${limit} de trabalho agendado`,
        noSlackThreshold: 'Limite de alerta: nenhum dia com meia carga',
      },
    },
  },

  eventClassLabels: {
    'high-stakes': 'Decisivo',
    'deep-work': 'Trabalho profundo',
    collaborative: 'Colaborativo',
    administrative: 'Administrativo',
    social: 'Social',
    personal: 'Pessoal',
    travel: 'Viagem',
    recovery: 'Recuperação',
  },

  suggestions: {
    genericTitle:
      'Este evento tem um título genérico. Um nome específico ajuda o Lyra a ler seu dia com mais precisão.',
    buffer: (minutesBefore, suggestedMin) =>
      `Só ${minutesBefore} min antes deste, que parece decisivo. Adicionar ${suggestedMin} min de folga?`,
    highStakesDescription:
      'Este evento parece decisivo. Uma breve descrição ajuda o Lyra a dar mais contexto antes dele.',
    focusTooShort: (minutes, suggestedMin) =>
      `Este bloco de foco tem só ${minutes} min, pouco para trabalho profundo. Estender para ${suggestedMin} min?`,
    collaborativeNoAttendees:
      'Parece um evento de equipe, mas não tem participantes. Incluí-los ajuda o Lyra a ver quanto da sua semana é trabalho em grupo.',
    invitePrompt: 'Mais alguém deveria estar neste evento?',
  },

  headlines: {
    overcommitment: day => `${day} tem coisa demais.`,
    double_booking: day => `${day} tem duas coisas no mesmo horário.`,
    fragmentation: day => `${day} tem pedaços demais.`,
    insufficient_recovery: day => `${day} não tem espaço para respirar.`,
    impossible_transition: day => `${day} deixa pouco tempo entre dois eventos.`,
    meeting_saturation: day => `${day} é quase só reunião.`,
    late_day_spill: day => `${day} vai até tarde demais.`,
    stacked_stakes: day => `${day} pede o seu melhor mais de uma vez.`,
    false_slack: day => `${day} parece livre, mas só em intervalos curtos.`,
    protected_work_collapse: day => `${day}: seu bloco de foco está em risco.`,
    deceptive_safety: day => `${day} parece um dia fácil, mas um atraso desfaz o dia.`,
    bad_week_shape: () => 'Esta semana deixa pouco espaço para descansar.',
  },

  fixes: {
    overcommitment: 'Passe um evento que pode esperar para a próxima semana, ou cancele.',
    double_booking: 'Mova um deles, ou avise que não vai.',
    fragmentation: 'Agrupe os eventos menores em um bloco de 30 min ou mude alguns de dia.',
    insufficient_recovery: 'Reserve uma pausa de 45 min no meio do dia, antes que algo ocupe.',
    impossible_transition: 'Reserve 30 min de deslocamento ou mova o segundo evento.',
    meeting_saturation: 'Reduza o dia a 3h de reuniões. Mova o resto ou resolva por mensagem.',
    late_day_spill: 'Mova ou cancele o evento tardio, para o dia terminar até as 20:00.',
    stacked_stakes: 'Passe pelo menos um desses eventos para outro dia.',
    false_slack: 'Junte os intervalos curtos em um bloco de 90 min e proteja esse tempo.',
    protected_work_collapse: 'Mova o bloco de foco para um dia com menos reuniões antes dele.',
    deceptive_safety: 'Deixe pelo menos 15 min livres antes e depois de cada bloco de foco.',
    bad_week_shape: 'Escolha um dia e reduza para cerca de 4h de trabalho.',
  },

  immovableFixes: {
    overcommitment: 'Esses eventos são fixos. Tire outra coisa do dia para abrir espaço.',
    fragmentation: 'Esses eventos são fixos. Agrupe as tarefas flexíveis ao redor deles.',
    insufficient_recovery:
      'Este evento é fixo. Reserve uma pausa de 30 min em outro ponto do dia, antes que encha.',
    impossible_transition:
      'Os dois eventos são fixos. Peça para sair mais cedo do primeiro ou chegar mais tarde ao segundo.',
    meeting_saturation: 'Essas reuniões são fixas. Resolva todo o resto do dia por mensagem.',
    late_day_spill: 'Este evento é fixo. Comece mais tarde ou faça uma pausa maior durante o dia.',
    stacked_stakes: 'Esses eventos são fixos. Reserve um tempo de preparação antes de cada um.',
    false_slack: 'Os eventos são fixos. Junte as suas tarefas em um bloco de 90 min e proteja esse tempo.',
    protected_work_collapse: 'As reuniões em volta são fixas. Mova o bloco de foco para um dia mais leve.',
    deceptive_safety: 'Esses eventos são fixos. Deixe 15 min livres antes e depois de cada bloco de foco.',
    bad_week_shape: 'A maioria desses eventos é fixa. Cancele um opcional para dar espaço à semana.',
  },

  allClear: {
    headline: 'Sua semana parece tranquila.',
    body: 'O Lyra não encontrou nada que precise da sua atenção.',
    evidence: 'Nenhum risco de agenda relevante detectado',
    fix: 'Mantenha um bloco de foco protegido por dia.',
  },

  structural: {
    optional: title => `Você é opcional em “${title}”, então pode recusar.`,
    organizer: title => `Você organiza “${title}”, então pode mudar para um horário melhor.`,
    fixedMandatory: title => `“${title}” é fixo e contam com você. Pergunte se o horário pode mudar.`,
    keepPersonal: (personal, other) =>
      `Mantenha “${personal}” e mova “${other}”, para dar tempo de se deslocar.`,
  },

  immovableButOptional: title => `“${title}” não pode mudar, mas você é opcional e pode recusar.`,
  unknownRule: { headline: day => `${day} tem um problema.`, fix: 'Revise e ajuste.' },

  pending: {
    headline: (day, title) => `${day} quebra se você aceitar “${title}”.`,
    body: (title, hypotheticalBody) => `Você ainda não aceitou “${title}”. Se aceitar: ${hypotheticalBody}`,
    evidenceNotAccepted: title => `"${title}" — convite ainda não aceito`,
    evidenceOptional: 'Você está como opcional neste convite',
    fixOptional: (title, day) => `Você é opcional. Recuse “${title}” e ${day} se sustenta.`,
    fixProposeNewTime: title => `Proponha um novo horário para “${title}” antes de aceitar.`,
    fixNegotiate: (title, day) =>
      `Peça outro horário antes de aceitar “${title}”. Neste horário, ${day} quebra.`,
  },
}
