import type { Copy } from './types'
import { PT_BR_WHAT_IF_COPY } from './whatIf'
import { PT_BR_CLASS_QUESTIONS_COPY } from './classQuestions'
import { weekdayName } from '../time'

const COUNT_WORDS: Record<number, string> = { 3: 'Três', 4: 'Quatro', 5: 'Cinco', 6: 'Seis', 7: 'Sete' }
const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n)

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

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
      critical: ({ day, work }) => `${day} tem ${work} de trabalho agendado — provavelmente irreal.`,
      warning: ({ day, work }) => `${day} tem ${work} de trabalho agendado — dia pesado.`,
      overlapCritical: ({ day, overlap }) =>
        `${day} tem ${overlap} de trabalho marcado em cima de outro — não dá para estar nos dois.`,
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
      critical: ({ day, count }) => `${day} tem ${count} eventos separados — muito fragmentado.`,
      warning: ({ day, count }) => `${day} tem ${count} eventos separados — risco de fragmentação cognitiva.`,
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
        `${day} não tem intervalo maior que ${gapMin}min no expediente — crítico.`,
      warning: ({ day, gapMin }) => `${day} não tem intervalo maior que ${gapMin}min — pouco para respirar.`,
      evidence: {
        longestGap: min => `Maior intervalo entre eventos: ${min}min`,
        criticalThreshold: limit => `Limite crítico: intervalo de recuperação menor que ${limit}min`,
        warningThreshold: limit => `Limite de alerta: intervalo de recuperação menor que ${limit}min`,
        tailExcluded: 'O período depois do último evento não conta',
      },
    },
    impossibleTransition: {
      criticalTitle: 'Transição impossível',
      warningTitle: 'Transição arriscada',
      critical: ({ day, gapMin, fromTitle, fromLocation, toTitle, toLocation }) =>
        `${gapMin <= 0 ? 'Sobreposição' : `Só ${gapMin}min`} entre "${fromTitle}" (${fromLocation}) e "${toTitle}" (${toLocation}) em ${day}.`,
      warning: ({ day, gapMin, fromTitle, toTitle }) =>
        `Só ${gapMin}min entre "${fromTitle}" e "${toTitle}" em ${day} — sem folga.`,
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
        `${meetings} de reuniões em ${day} — não sobra capacidade para trabalhar.`,
      warning: ({ day, meetings }) => `${meetings} de reuniões em ${day} — carga síncrona pesada.`,
      evidence: {
        total: meetings => `${meetings} de tempo total em reuniões`,
        criticalThreshold: limit => `Limite crítico: mais de ${limit} de reuniões`,
        warningThreshold: limit => `Limite de alerta: mais de ${limit} de reuniões`,
      },
    },
    lateDaySpill: {
      title: 'Dia que invade a noite',
      critical: ({ day, eventTitle, endTime }) => `"${eventTitle}" termina às ${endTime} em ${day}.`,
      warning: ({ day, eventTitle, startTime, work }) =>
        `"${eventTitle}" começa às ${startTime} em ${day}, depois de ${work} já agendadas.`,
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
      critical: ({ day, count, titles }) =>
        `${count} eventos decisivos em ${day}: ${titles.map(t => `"${t}"`).join(', ')}.`,
      warning: ({ day, count, titles }) =>
        `${count} eventos decisivos em ${day}: ${titles.map(t => `"${t}"`).join(' + ')}.`,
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
        `${day} parece ter ${free} livres, mas ${shortGaps} intervalos têm menos de ${shortGapMin}min — inutilizáveis.`,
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
        `"${title}" às ${start} em ${day} vem depois de ${meetings} de reuniões — não vai sobreviver.`,
      tooShort: ({ day, title, start, minutes }) =>
        `"${title}" às ${start} em ${day} tem só ${minutes}min — pouco para trabalho profundo.`,
      squeezed: ({ day, title, before, after }) =>
        `"${title}" em ${day} tem só ${before}min antes e ${after}min depois — sem margem.`,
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
        `${day} parece o seu melhor dia — poucas reuniões, blocos de foco — mas "${title}" às ${start} não tem margem. Um atraso e tudo desmorona.`,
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
      critical: ({ days }) =>
        `${days.join(', ')} são todos pesados. ${countWord(days.length)} dias difíceis não parecem ${countWord(days.length).toLowerCase()} dias difíceis — parecem um colapso.`,
      consecutive: ({ first, second }) => `${first} e ${second} são pesados e vêm um atrás do outro.`,
      noSlack: 'Nenhum dia desta semana tem meio período de respiro de verdade.',
      weekend: ({ days, work }) =>
        `${work} de trabalho marcado em ${days.join(' e ')} — a semana não tem fim de semana de verdade.`,
      evenings: ({ days }) =>
        `O trabalho entra pela noite em ${days.join(', ')} — isso já é hábito, não exceção.`,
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
      'Este evento tem um título genérico — um nome específico ajuda o Lyra a ler seu dia com mais precisão.',
    buffer: (minutesBefore, suggestedMin) =>
      `Só ${minutesBefore}min antes deste — parece decisivo. Quer adicionar ${suggestedMin}min de folga?`,
    highStakesDescription:
      'Este evento parece decisivo. Uma breve descrição ajuda o Lyra a dar mais contexto antes dele.',
    focusTooShort: (minutes, suggestedMin) =>
      `Este bloco de foco tem só ${minutes}min — pouco para uma concentração real. Vale estender para ${suggestedMin}min?`,
    collaborativeNoAttendees:
      'Parece um evento de equipe, mas não tem participantes — incluí-los ajuda o Lyra a medir sua carga de colaboração.',
    invitePrompt: 'Mais alguém deveria estar neste evento?',
  },

  headlines: {
    overcommitment: day => `${day} parece que vai quebrar.`,
    fragmentation: day => `${day} está disperso demais para render.`,
    insufficient_recovery: day => `${day} não tem espaço para respirar.`,
    impossible_transition: day => `${day} tem uma transição que não vai funcionar.`,
    meeting_saturation: day => `${day} é só reunião — não sobra dia.`,
    late_day_spill: day => `${day} avança demais pela noite.`,
    stacked_stakes: day => `${day} empilha compromissos decisivos demais.`,
    false_slack: day => `${day} parece livre. Não é.`,
    protected_work_collapse: day => `O bloco de foco de ${day} provavelmente não vai sobreviver.`,
    deceptive_safety: day => `${day} parece o seu melhor dia. Não é.`,
    bad_week_shape: () => 'Esta semana foi desenhada para colapsar.',
  },

  fixes: {
    overcommitment: 'Mova um evento não essencial para a próxima semana ou corte de vez.',
    fragmentation: 'Agrupe os eventos menores em um bloco de 30min ou adie-os.',
    insufficient_recovery:
      'Proteja um intervalo de 45min no meio do dia — bloqueie agora, antes que algo ocupe.',
    impossible_transition: 'Reserve 30min de deslocamento ou mova o segundo evento.',
    meeting_saturation: 'Limite as reuniões de amanhã a 3h — passe o resto para assíncrono.',
    late_day_spill: 'Encerre o dia às 20:00. Mova ou cancele o evento tardio.',
    stacked_stakes: 'Distribua os eventos decisivos ao longo da semana — mova pelo menos um.',
    false_slack: 'Una os intervalos curtos em um único bloco protegido de 90min.',
    protected_work_collapse: 'Mova o bloco de foco para um dia com menos reuniões antes dele.',
    deceptive_safety: 'Deixe pelo menos 15min de folga antes e depois de cada bloco de foco.',
    bad_week_shape: 'Escolha um dia para reduzir à meia carga — até 4h já ajudam.',
  },

  immovableFixes: {
    overcommitment: 'Esses eventos são fixos. Tire outra coisa do dia para abrir espaço.',
    fragmentation: 'Esses blocos não mudam. Agrupe as outras tarefas flexíveis ao redor deles.',
    insufficient_recovery:
      'Este bloco é fixo. Proteja um intervalo de 30min em outro ponto — bloqueie agora, antes que encha.',
    impossible_transition:
      'Os dois eventos estão travados. Comece o primeiro 15min mais cedo para criar a folga necessária.',
    meeting_saturation:
      'Essas reuniões não mudam. Passe todo o resto para assíncrono e limite respostas a 30min.',
    late_day_spill: 'Este evento é fixo. Antecipe o trabalho anterior para o dia terminar no horário.',
    stacked_stakes: 'Todos estão travados. Reserve blocos de preparação antes de cada um — agende agora.',
    false_slack: 'A agenda é fixa. Una os intervalos aparentes em um bloco protegido e deliberado de 90min.',
    protected_work_collapse: 'As reuniões ao redor são imóveis. Mova o bloco de foco para um dia mais leve.',
    deceptive_safety: 'Esses eventos não mudam. Deixe 15min de folga antes e depois de cada bloco de foco.',
    bad_week_shape: 'A maioria é fixa. Corte um evento opcional — até um só dá fôlego à semana.',
  },

  allClear: {
    headline: 'Sua semana parece tranquila.',
    body: 'Nenhum problema crítico detectado.',
    evidence: 'Nenhum risco de agenda relevante detectado',
    fix: 'Mantenha um bloco de foco protegido por dia.',
  },

  structural: {
    optional: title => `Você está como opcional em "${title}" — recuse ou pule.`,
    organizer: title => `Você organiza "${title}" — mova para um horário que não quebre o dia.`,
    fixedMandatory: title => `"${title}" é fixo e obrigatório — negocie o horário em vez de absorver.`,
  },

  immovableButOptional: title => `"${title}" não pode mudar, mas você é opcional — recuse ou pule.`,
  unknownRule: { headline: day => `${day} tem um problema.`, fix: 'Revise e ajuste.' },

  pending: {
    headline: (day, title) => `${day} quebra se você aceitar "${title}".`,
    body: (title, hypotheticalBody) => `Você ainda não aceitou "${title}". Se aceitar: ${hypotheticalBody}`,
    evidenceNotAccepted: title => `"${title}" — convite ainda não aceito`,
    evidenceOptional: 'Você está como opcional neste convite',
    fixOptional: (title, day) => `Você está como opcional — recuse "${title}" e ${day} se sustenta.`,
    fixProposeNewTime: title => `Proponha um novo horário para "${title}" antes de aceitar.`,
    fixNegotiate: (title, day) =>
      `Negocie o horário antes de aceitar "${title}" — do jeito que veio, ele quebra ${day}.`,
  },
}
