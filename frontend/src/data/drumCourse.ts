import { CanonicalDrumId, DrumHit } from '../types/paradiddle';

export type CourseLevel = 'Iniciante' | 'Básico' | 'Intermediário' | 'Avançado' | 'Expert';

export interface StickingStep {
  count: string;
  hand: 'D' | 'E' | 'PÉ' | 'D+PÉ' | 'D+E' | '—';
  piece?: string;
  accent?: boolean;
}

export interface TheoryCard {
  kind: 'technique' | 'notation' | 'vr_tip';
  title: string;
  body: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseLesson {
  id: string;
  week: number;
  lessonNum: number;
  weekTitle: string;
  weekGoal: string;
  title: string;
  subtitle: string;
  level: CourseLevel;
  bpm: number;
  bars: number;
  durationSec: number;
  audioUrl: string;
  narrationScript: string;
  focusPieces: CanonicalDrumId[];
  sticking: StickingStep[];
  theoryCards: TheoryCard[];
  events: DrumHit[];
  quiz: QuizQuestion[];
}

export interface CourseWeekGroup {
  week: number;
  title: string;
  goal: string;
  level: CourseLevel;
  lessons: CourseLesson[];
}

const STORAGE_BUCKET = 'paradiddle-studio.firebasestorage.app';

export function getCourseStorageUrl(storagePath: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${STORAGE_BUCKET}/o/${encodeURIComponent(storagePath)}?alt=media`;
}

// ============================================================================
// MUSICAL PATTERN GENERATOR (produces authentic, quantized DrumHit[] charts)
// ============================================================================

interface PatternStep {
  step: number; // 0..(stepsPerBar-1), where stepsPerBar = 16 (sixteenths) or 12 (triplets)
  inst: CanonicalDrumId;
  vel?: number;
}

function buildLessonChart(
  lessonId: string,
  bpm: number,
  bars: number,
  stepsPerBar: 12 | 16,
  barBuilder: (barIdx: number) => PatternStep[],
): { events: DrumHit[]; durationSec: number } {
  const secPerBar = (60 / bpm) * 4;
  const secPerStep = secPerBar / stepsPerBar;
  const leadInSec = (60 / bpm) * 2; // 2-beat lead-in before bar 1
  const events: DrumHit[] = [];
  let seq = 0;

  for (let bar = 0; bar < bars; bar++) {
    const items = barBuilder(bar);
    for (const item of items) {
      const time = Number((leadInSec + bar * secPerBar + item.step * secPerStep).toFixed(4));
      events.push({
        id: `${lessonId}_${seq++}`,
        time,
        instrument: item.inst,
        velocity: item.vel ?? 108,
        loc: 0,
        confidence: 1,
      });
    }
  }

  events.sort((a, b) => a.time - b.time);
  const durationSec = Number((leadInSec + bars * secPerBar + 1.5).toFixed(2));
  return { events, durationSec };
}

function makeLesson(
  cfg: Omit<CourseLesson, 'audioUrl' | 'durationSec' | 'events'>,
  stepsPerBar: 12 | 16,
  barBuilder: (barIdx: number) => PatternStep[],
): CourseLesson {
  const { events, durationSec } = buildLessonChart(cfg.id, cfg.bpm, cfg.bars, stepsPerBar, barBuilder);
  return {
    ...cfg,
    audioUrl: getCourseStorageUrl(`course/audio/${cfg.id}.mp3`),
    durationSec,
    events,
  };
}

// ============================================================================
// 8-WEEK / 24-LESSON COMPLETE DRUM & SHEET MUSIC CURRICULUM
// ============================================================================

export const COURSE_LESSONS: CourseLesson[] = [
  // ==========================================================================
  // SEMANA 1 — O KIT, POSTURA E PULSO 4/4 (INICIANTE)
  // ==========================================================================
  makeLesson(
    {
      id: 'w1_l1',
      week: 1,
      lessonNum: 1,
      weekTitle: 'Semana 1 · Kit, Postura & Pulso 4/4',
      weekGoal: 'Conhecer cada peça da bateria, segurar as baquetas sem tensão e sentir o pulso 4/4.',
      title: 'Conhecendo a Bateria e o Pulso de 4 Tempos',
      subtitle: 'Bumbo nos tempos 1 e 3, caixa firme nos tempos 2 e 4 (o coração da música moderna).',
      level: 'Iniciante',
      bpm: 72,
      bars: 4,
      narrationScript:
        'Bem-vindo à primeira aula do Curso Completo do Paradiddle Studio! Antes de correr, vamos dominar o coração da bateria: o pulso de quatro tempos. Relaxe os ombros, segure as baquetas com leveza usando o polegar e o indicador como pinça, e conte em voz alta: um, dois, três, quatro. Toque o bumbo nos tempos um e três, e a caixa firme no dois e no quatro. Vamos nessa!',
      focusPieces: ['kick', 'snare'],
      sticking: [
        { count: '1', hand: 'PÉ', piece: 'Bumbo', accent: true },
        { count: '2', hand: 'E', piece: 'Caixa', accent: true },
        { count: '3', hand: 'PÉ', piece: 'Bumbo' },
        { count: '4', hand: 'E', piece: 'Caixa', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Pinça Relaxada (Fulcrum)',
          body: 'Segure a baqueta no primeiro terço inferior entre polegar e indicador. Deixe o rebote natural da pele ou do controle VR fazer o trabalho — nunca aperte com força.',
        },
        {
          kind: 'notation',
          title: 'Partitura: Compasso 4/4 e Semínimas',
          body: 'A fórmula 4/4 indica 4 tempos por compasso. Na pauta de 5 linhas (PAS), o Bumbo fica no 1º espaço de baixo e a Caixa no 3º espaço (meio). Cada semínima (♩) vale 1 tempo inteiro.',
        },
        {
          kind: 'vr_tip',
          title: 'Dica no Paradiddle VR / Teclado',
          body: 'Ajuste a altura da caixa na linha da cintura. No navegador você pode usar Espaço (Bumbo) e S (Caixa) ou clicar direto nos tambores 3D.',
        },
      ],
      quiz: [
        {
          id: 'w1_l1_q1',
          question: 'No compasso 4/4, quantas semínimas (♩) cabem exatamente em um compasso?',
          options: ['2 semínimas', '4 semínimas', '8 semínimas', '16 semínimas'],
          correctIndex: 1,
          explanation: 'O número de cima do 4/4 indica 4 tempos por compasso, e o 4 de baixo representa a semínima como unidade de tempo.',
        },
        {
          id: 'w1_l1_q2',
          question: 'Na partitura padrão PAS de 5 linhas, onde ficam desenhados o Bumbo e a Caixa?',
          options: [
            'Bumbo acima da pauta e Caixa na linha de baixo',
            'Bumbo no 1º espaço inferior e Caixa no 3º espaço',
            'Ambos na mesma linha com símbolo X',
            'Bumbo no 4º espaço e Caixa fora da pauta',
          ],
          correctIndex: 1,
          explanation: 'No padrão internacional PAS, o Bumbo ocupa o 1º espaço (base) e a Caixa ocupa o 3º espaço (centro da pauta).',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'kick', vel: 112 },
      { step: 4, inst: 'snare', vel: 114 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 12, inst: 'snare', vel: 114 },
    ],
  ),

  makeLesson(
    {
      id: 'w1_l2',
      week: 1,
      lessonNum: 2,
      weekTitle: 'Semana 1 · Kit, Postura & Pulso 4/4',
      weekGoal: 'Conhecer cada peça da bateria, segurar as baquetas sem tensão e sentir o pulso 4/4.',
      title: 'Condução no Chimbal em Semínimas',
      subtitle: 'Adicionando a mão direita constante no chimbal fechado junto com bumbo e caixa.',
      level: 'Iniciante',
      bpm: 78,
      bars: 4,
      narrationScript:
        'Agora vamos adicionar a terceira peça fundamental do groove: o chimbal fechado. A mão direita marca todos os quatro tempos — um, dois, três, quatro — como um relógio preciso. Ao mesmo tempo, o pé toca o bumbo no um e no três, e a mão esquerda entra na caixa no dois e no quatro. Mantenha o chimbal mais suave que a caixa para o groove respirar!',
      focusPieces: ['hihat', 'kick', 'snare'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH + Bumbo', accent: true },
        { count: '2', hand: 'D+E', piece: 'HH + Caixa', accent: true },
        { count: '3', hand: 'D+PÉ', piece: 'HH + Bumbo' },
        { count: '4', hand: 'D+E', piece: 'HH + Caixa', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Independência de 3 Membros',
          body: 'Quando duas peças caem no mesmo tempo (como Chimbal + Caixa no 2 e 4), evite o efeito "flam" — elas devem soar exatamente juntas como um único impacto limpo.',
        },
        {
          kind: 'notation',
          title: 'Cabeça em X para Pratos',
          body: 'Na partitura de bateria, tambores usam cabeça redonda (●) e pratos usam cabeça em X (×). O Chimbal fechado aparece em X logo acima da 5ª linha superior.',
        },
        {
          kind: 'vr_tip',
          title: 'Equilíbrio de Volume (Mix Interno)',
          body: 'Um baterista profissional soa bem porque o chimbal fica mais baixo (~75%) enquanto a caixa no 2 e 4 destaca o backbeat com firmeza.',
        },
      ],
      quiz: [
        {
          id: 'w1_l2_q1',
          question: 'Como diferenciamos visualmente um prato (chimbal, crash, ride) de um tambor na partitura?',
          options: [
            'Pratos usam cabeça de nota em formato de X (×)',
            'Pratos sempre são desenhados em azul',
            'Tambores nunca possuem haste vertical',
            'Não há diferença visual na partitura',
          ],
          correctIndex: 0,
          explanation: 'Pratos metálicos são notados com cabeça em "×" na parte superior da pauta, enquanto peles/tambores usam cabeça redonda "●".',
        },
        {
          id: 'w1_l2_q2',
          question: 'Quais tempos formam o "backbeat" clássico da música Pop e Rock?',
          options: ['Tempos 1 e 2', 'Tempos 1 e 3', 'Tempos 2 e 4', 'Apenas o tempo 4'],
          correctIndex: 2,
          explanation: 'A caixa acentuada nos tempos 2 e 4 cria o balanço característico conhecido como backbeat.',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'hihat', vel: 88 },
      { step: 0, inst: 'kick', vel: 112 },
      { step: 4, inst: 'hihat', vel: 85 },
      { step: 4, inst: 'snare', vel: 114 },
      { step: 8, inst: 'hihat', vel: 88 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 12, inst: 'hihat', vel: 85 },
      { step: 12, inst: 'snare', vel: 114 },
    ],
  ),

  makeLesson(
    {
      id: 'w1_l3',
      week: 1,
      lessonNum: 3,
      weekTitle: 'Semana 1 · Kit, Postura & Pulso 4/4',
      weekGoal: 'Conhecer cada peça da bateria, segurar as baquetas sem tensão e sentir o pulso 4/4.',
      title: 'Seu Primeiro Groove Completo com Crash',
      subtitle: 'Abrindo o ciclo de 4 compassos com o prato de ataque (Crash) junto com o bumbo.',
      level: 'Iniciante',
      bpm: 84,
      bars: 4,
      narrationScript:
        'Parabéns por chegar ao fechamento da primeira semana! Na música real, as frases costumam durar quatro ou oito compassos, e o baterista sinaliza o início da frase com o prato de ataque, o Crash. No tempo um do primeiro compasso, substitua o chimbal pelo Crash batendo junto com o bumbo, e siga firme no chimbal até fechar o ciclo. Sinta o peso da entrada!',
      focusPieces: ['crash15', 'hihat', 'kick', 'snare'],
      sticking: [
        { count: '1 (C1)', hand: 'D+PÉ', piece: 'Crash + Bumbo', accent: true },
        { count: '2', hand: 'D+E', piece: 'HH + Caixa', accent: true },
        { count: '3', hand: 'D+PÉ', piece: 'HH + Bumbo' },
        { count: '4', hand: 'D+E', piece: 'HH + Caixa', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Crash Sempre Acompanhado de Bumbo',
          body: 'Bater o Crash junto com o Bumbo no tempo 1 dá sustentação grave ao ataque brilhante do prato — é o padrão universal de entrada de refrão.',
        },
        {
          kind: 'notation',
          title: 'Crash na Linha Suplementar Superior',
          body: 'O prato Crash aparece em X cortado por uma pequena linha suplementar acima do chimbal, indicando um som mais alto e explosivo.',
        },
        {
          kind: 'vr_tip',
          title: 'Movimento de Varredura no Crash',
          body: 'Em vez de bater reto para baixo no prato, faça um leve movimento lateral de "varredura" para um timbre mais musical e natural.',
        },
      ],
      quiz: [
        {
          id: 'w1_l3_q1',
          question: 'Por que costumamos tocar o Bumbo junto com o Crash no tempo 1?',
          options: [
            'Porque o Crash não faz som sozinho',
            'Para dar peso grave e firmar o início da frase musical',
            'Para cancelar a ressonância da caixa',
            'Apenas por regra de velocidade',
          ],
          correctIndex: 1,
          explanation: 'O Bumbo ancora o ataque agudo do Crash no tempo forte (tempo 1), dando impacto musical à virada de seção.',
        },
        {
          id: 'w1_l3_q2',
          question: 'Quantos tempos existem ao todo em uma frase de 4 compassos em 4/4?',
          options: ['8 tempos', '12 tempos', '16 tempos', '32 tempos'],
          correctIndex: 2,
          explanation: '4 compassos × 4 tempos por compasso = 16 tempos totais.',
        },
      ],
    },
    16,
    (bar) => [
      { step: 0, inst: bar === 0 ? 'crash15' : 'hihat', vel: bar === 0 ? 116 : 90 },
      { step: 0, inst: 'kick', vel: 114 },
      { step: 4, inst: 'hihat', vel: 86 },
      { step: 4, inst: 'snare', vel: 115 },
      { step: 8, inst: 'hihat', vel: 88 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 12, inst: 'hihat', vel: 86 },
      { step: 12, inst: 'snare', vel: 115 },
    ],
  ),

  // ==========================================================================
  // SEMANA 2 — LEITURA DE PARTITURA PAS & COLCHEIAS (INICIANTE / BÁSICO)
  // ==========================================================================
  makeLesson(
    {
      id: 'w2_l1',
      week: 2,
      lessonNum: 1,
      weekTitle: 'Semana 2 · Partitura PAS & Colcheias',
      weekGoal: 'Subdividir o tempo em colcheias (1 & 2 & 3 & 4 &) e ler todas as peças na partitura.',
      title: 'Subdivisão em Colcheias (1 e 2 e 3 e 4 e)',
      subtitle: 'O groove clássico de 8 notas no chimbal presente em 80% das músicas Pop e Rock.',
      level: 'Iniciante',
      bpm: 84,
      bars: 4,
      narrationScript:
        'Bem-vindo à segunda semana! Chegou a hora de destravar o groove mais famoso da história da bateria: a condução em colcheias. Cada tempo agora é dividido em duas partes iguais — conte um e, dois e, três e, quatro e. Sua mão direita toca todas as oito notas no chimbal com movimento fluido de pulso, enquanto o bumbo segura o um e o três e a caixa entra forte no dois e no quatro!',
      focusPieces: ['hihat', 'kick', 'snare'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH+Bumbo', accent: true },
        { count: '&', hand: 'D', piece: 'HH' },
        { count: '2', hand: 'D+E', piece: 'HH+Caixa', accent: true },
        { count: '&', hand: 'D', piece: 'HH' },
        { count: '3', hand: 'D+PÉ', piece: 'HH+Bumbo' },
        { count: '&', hand: 'D', piece: 'HH' },
        { count: '4', hand: 'D+E', piece: 'HH+Caixa', accent: true },
        { count: '&', hand: 'D', piece: 'HH' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Dinâmica Natural no Chimbal (Forte-Fraco)',
          body: 'Toque as cabeças de tempo (1, 2, 3, 4) ligeiramente mais presentes e os contratempos ("&") um pouco mais leves para dar swing e evitar som robótico.',
        },
        {
          kind: 'notation',
          title: 'Barras de Ligação (Colcheias ♪)',
          body: 'Colcheias valem meio tempo cada (8 por compasso 4/4) e aparecem ligadas por UMA barra horizontal unindo os grupos de tempos na partitura.',
        },
        {
          kind: 'vr_tip',
          title: 'Use a Aba Partitura ao Praticar',
          body: 'Alterne para a aba "Partitura" logo abaixo e acompanhe a agulha vermelha correndo exatamente em cima das 8 colcheias do compasso.',
        },
      ],
      quiz: [
        {
          id: 'w2_l1_q1',
          question: 'Quantas colcheias (♪) cabem em um único compasso 4/4?',
          options: ['4 colcheias', '6 colcheias', '8 colcheias', '16 colcheias'],
          correctIndex: 2,
          explanation: 'Cada semínima divide-se em 2 colcheias; portanto, 4 tempos × 2 = 8 colcheias por compasso.',
        },
        {
          id: 'w2_l1_q2',
          question: 'Como reconhecemos colcheias agrupadas na partitura?',
          options: [
            'Ligadas por 1 barra horizontal (beam)',
            'Ligadas por 2 barras horizontais',
            'Sem nenhuma haste vertical',
            'Com cabeça de nota branca vazada',
          ],
          correctIndex: 0,
          explanation: 'Uma única barra (beam) liga colcheias (1/8); duas barras ligam semicolcheias (1/16).',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'hihat', vel: 94 },
      { step: 0, inst: 'kick', vel: 112 },
      { step: 2, inst: 'hihat', vel: 72 },
      { step: 4, inst: 'hihat', vel: 92 },
      { step: 4, inst: 'snare', vel: 115 },
      { step: 6, inst: 'hihat', vel: 72 },
      { step: 8, inst: 'hihat', vel: 94 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 10, inst: 'hihat', vel: 72 },
      { step: 12, inst: 'hihat', vel: 92 },
      { step: 12, inst: 'snare', vel: 115 },
      { step: 14, inst: 'hihat', vel: 72 },
    ],
  ),

  makeLesson(
    {
      id: 'w2_l2',
      week: 2,
      lessonNum: 2,
      weekTitle: 'Semana 2 · Partitura PAS & Colcheias',
      weekGoal: 'Subdividir o tempo em colcheias (1 & 2 & 3 & 4 &) e ler todas as peças na partitura.',
      title: 'Bumbo no Contratempo ("3 e") — O Groove Billie Jean / Rock',
      subtitle: 'Trazendo energia com bumbo duplo nos tempos 3 e "3 &".',
      level: 'Básico',
      bpm: 88,
      bars: 4,
      narrationScript:
        'Agora vamos dar muito mais pressão ao groove colocando um segundo bumbo no contratempo do tempo três — o famoso "três e"! Repare como a mão direita no chimbal não muda nada: ela continua marcando um e, dois e, três e, quatro e. Seu pé apenas acompanha a mão direita no três e no "e" do três. Esse é um dos ritmos mais usados no Rock e no Pop!',
      focusPieces: ['hihat', 'kick', 'snare'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH+Bumbo', accent: true },
        { count: '&', hand: 'D', piece: 'HH' },
        { count: '2', hand: 'D+E', piece: 'HH+Caixa', accent: true },
        { count: '&', hand: 'D', piece: 'HH' },
        { count: '3', hand: 'D+PÉ', piece: 'HH+Bumbo' },
        { count: '&', hand: 'D+PÉ', piece: 'HH+Bumbo', accent: true },
        { count: '4', hand: 'D+E', piece: 'HH+Caixa', accent: true },
        { count: '&', hand: 'D', piece: 'HH' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Uníssono Mão Direita + Pé Direito',
          body: 'Pense no bumbo do "3 &" como um espelho da sua mão direita no chimbal. Se eles descerem juntos, o tempo fica travado no bolso (pocket).',
        },
        {
          kind: 'notation',
          title: 'Lendo Síncopas e Notas Ligadas no Bumbo',
          body: 'Na partitura, veja as duas notas no 1º espaço (Bumbo) aparecendo coladas no tempo 3 e no "&" do 3, alinhadas verticalmente com os Xs do chimbal.',
        },
        {
          kind: 'vr_tip',
          title: 'Reduza a Velocidade para 0.75× se Precisar',
          body: 'Antes de tentar em 100%, pratique duas voltas em 0.75× até o duplo bumbo sair completamente relaxado.',
        },
      ],
      quiz: [
        {
          id: 'w2_l2_q1',
          question: 'Neste groove, em quais subdivisões o Bumbo é tocado?',
          options: ['1 e 3', '1, 3 e no "&" do 3', '2 e 4', 'Em todas as 8 colcheias'],
          correctIndex: 1,
          explanation: 'O bumbo toca no 1 e faz o ataque duplo em colcheia no 3 e no "&" do 3, impulsionando para a caixa do tempo 4.',
        },
        {
          id: 'w2_l2_q2',
          question: 'O que acontece com a mão direita no chimbal quando adicionamos o bumbo no "&" do 3?',
          options: [
            'Ela pausa no "&" do 3',
            'Ela dobra a velocidade',
            'Ela permanece constante em colcheias sem alterar o padrão',
            'Ela troca automaticamente para o surdo',
          ],
          correctIndex: 2,
          explanation: 'A independência na bateria depende de manter o ostinato (chimbal) estável enquanto o pé varia.',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'hihat', vel: 94 },
      { step: 0, inst: 'kick', vel: 114 },
      { step: 2, inst: 'hihat', vel: 72 },
      { step: 4, inst: 'hihat', vel: 90 },
      { step: 4, inst: 'snare', vel: 116 },
      { step: 6, inst: 'hihat', vel: 72 },
      { step: 8, inst: 'hihat', vel: 94 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 10, inst: 'hihat', vel: 78 },
      { step: 10, inst: 'kick', vel: 106 },
      { step: 12, inst: 'hihat', vel: 92 },
      { step: 12, inst: 'snare', vel: 116 },
      { step: 14, inst: 'hihat', vel: 72 },
    ],
  ),

  makeLesson(
    {
      id: 'w2_l3',
      week: 2,
      lessonNum: 3,
      weekTitle: 'Semana 2 · Partitura PAS & Colcheias',
      weekGoal: 'Subdividir o tempo em colcheias (1 & 2 & 3 & 4 &) e ler todas as peças na partitura.',
      title: 'Mapa Completo da Partitura: Tons e Surdo',
      subtitle: 'Lendo a descida musical Caixa → Tom 1 → Tom 2 → Surdo na pauta de 5 linhas.',
      level: 'Básico',
      bpm: 88,
      bars: 4,
      narrationScript:
        'Para fechar a segunda semana, vamos aprender a ler todos os tambores do kit na partitura! Na pauta de cinco linhas, quanto mais agudo o tambor, mais alto ele aparece no desenho: o Tom um fica no quarto espaço, o Tom dois na quarta linha, a Caixa no terceiro espaço, o Surdo no segundo espaço e o Bumbo no primeiro espaço. Vamos tocar três compassos de groove e uma descida completa pelos tons no quarto compasso!',
      focusPieces: ['snare', 'tom1', 'tom2', 'floortom', 'crash15'],
      sticking: [
        { count: '1 &', hand: 'D', piece: 'Caixa (D-E)', accent: true },
        { count: '2 &', hand: 'D', piece: 'Tom 1 (D-E)' },
        { count: '3 &', hand: 'D', piece: 'Tom 2 (D-E)' },
        { count: '4 &', hand: 'D', piece: 'Surdo (D-E)', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Alternância D-E nos Tambores',
          body: 'Na virada do 4º compasso, alterne Direita-Esquerda (2 golpes por tambor) movendo o tronco suavemente da esquerda para a direita sem cruzar os braços.',
        },
        {
          kind: 'notation',
          title: 'Escada Visual dos Tambores na Pauta',
          body: 'Olhando de cima para baixo na partitura: Tom Agudo (4º espaço) → Tom Médio (4ª linha) → Caixa (3º espaço) → Surdo (2º espaço) → Bumbo (1º espaço).',
        },
        {
          kind: 'vr_tip',
          title: 'Olhe Sempre um Tambor à Frente',
          body: 'Seus olhos devem antecipar o próximo tambor um instante antes da mão chegar — isso garante precisão cirúrgica tanto em VR quanto na bateria real.',
        },
      ],
      quiz: [
        {
          id: 'w2_l3_q1',
          question: 'Na partitura padrão PAS, qual tambor fica desenhado MAIS ALTO na pauta?',
          options: ['Bumbo', 'Surdo (Floor Tom)', 'Tom Agudo (Tom 1)', 'Caixa'],
          correctIndex: 2,
          explanation: 'A altura visual acompanha a afinação: o Tom Agudo (Tom 1) fica no 4º espaço, acima do Tom Médio, Caixa, Surdo e Bumbo.',
        },
        {
          id: 'w2_l3_q2',
          question: 'Qual é a posição do Surdo (Floor Tom) na pauta de 5 linhas?',
          options: ['2º espaço', '5ª linha', 'Acima da pauta com X', '1º espaço (mesmo do Bumbo)'],
          correctIndex: 0,
          explanation: 'O Surdo fica no 2º espaço (logo acima do Bumbo no 1º espaço e abaixo da Caixa no 3º espaço).',
        },
      ],
    },
    16,
    (bar) => {
      if (bar < 3) {
        return [
          { step: 0, inst: bar === 0 ? 'crash15' : 'hihat', vel: bar === 0 ? 114 : 92 },
          { step: 0, inst: 'kick', vel: 112 },
          { step: 2, inst: 'hihat', vel: 72 },
          { step: 4, inst: 'hihat', vel: 90 },
          { step: 4, inst: 'snare', vel: 114 },
          { step: 6, inst: 'hihat', vel: 72 },
          { step: 8, inst: 'hihat', vel: 92 },
          { step: 8, inst: 'kick', vel: 110 },
          { step: 10, inst: 'hihat', vel: 72 },
          { step: 12, inst: 'hihat', vel: 90 },
          { step: 12, inst: 'snare', vel: 114 },
          { step: 14, inst: 'hihat', vel: 72 },
        ];
      }
      return [
        { step: 0, inst: 'snare', vel: 112 },
        { step: 2, inst: 'snare', vel: 102 },
        { step: 4, inst: 'tom1', vel: 112 },
        { step: 6, inst: 'tom1', vel: 104 },
        { step: 8, inst: 'tom2', vel: 112 },
        { step: 10, inst: 'tom2', vel: 104 },
        { step: 12, inst: 'floortom', vel: 116 },
        { step: 14, inst: 'floortom', vel: 112 },
      ];
    },
  ),

  // ==========================================================================
  // SEMANA 3 — GROOVES ROCK/POP, RIDE & CHIMBAL ABERTO (BÁSICO)
  // ==========================================================================
  makeLesson(
    {
      id: 'w3_l1',
      week: 3,
      lessonNum: 1,
      weekTitle: 'Semana 3 · Grooves, Ride & Chimbal Aberto',
      weekGoal: 'Dominar transições entre Chimbal e Ride, abrir o chimbal com musicalidade e tocar grooves Pop/Rock.',
      title: 'Chimbal Aberto no Contratempo ("4 &")',
      subtitle: 'Aquele brilho clássico de abertura que puxa o ouvinte de volta para o tempo 1.',
      level: 'Básico',
      bpm: 94,
      bars: 4,
      narrationScript:
        'Chegamos à terceira semana! Hoje vamos dar vida e textura ao chimbal usando uma técnica que transforma qualquer batida simples em som de estúdio: a abertura no contratempo do quatro, o "quatro e". Ao abrir o chimbal no final do compasso e fechá-lo exatamente junto com o bumbo do tempo um, você cria uma respiração viciante na música!',
      focusPieces: ['hihat', 'hihat_open', 'kick', 'snare'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH Fechado + Bumbo', accent: true },
        { count: '2', hand: 'D+E', piece: 'HH + Caixa', accent: true },
        { count: '3 &', hand: 'D+PÉ', piece: 'HH + Bumbo Duplo' },
        { count: '4', hand: 'D+E', piece: 'HH + Caixa', accent: true },
        { count: '&', hand: 'D', piece: 'Chimbal ABERTO!', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Fechamento Limpo ("Tss-Tck")',
          body: 'O segredo do chimbal aberto não é só abrir — é fechá-lo exatamente no tempo 1 do próximo compasso junto com o bumbo.',
        },
        {
          kind: 'notation',
          title: 'Círculo "o" Acima do Chimbal',
          body: 'Na partitura, um pequeno círculo (o) sobre o X indica Chimbal Aberto; um sinal de mais (+) indica fechamento imediato com o pé esquerdo.',
        },
        {
          kind: 'vr_tip',
          title: 'Atalho no Studio 3D',
          body: 'No teclado do Studio, use A para Chimbal Fechado e E para Chimbal Aberto — ou bata na borda/pedal aberto no Paradiddle VR.',
        },
      ],
      quiz: [
        {
          id: 'w3_l1_q1',
          question: 'Qual símbolo sobre a nota de chimbal indica "Chimbal Aberto" na partitura?',
          options: ['Um círculo pequeno (o)', 'Um asterisco (*)', 'Um triângulo (△)', 'Uma seta para baixo'],
          correctIndex: 0,
          explanation: 'O círculo "o" representa chimbal aberto (open), enquanto "+" representa fechado (closed).',
        },
        {
          id: 'w3_l1_q2',
          question: 'Quando devemos fechar o chimbal aberto tocado no "&" do tempo 4?',
          options: [
            'No tempo 2 do compasso seguinte',
            'Exatamente no tempo 1 do compasso seguinte',
            'Deixar aberto até a música terminar',
            'No tempo 3 do mesmo compasso',
          ],
          correctIndex: 1,
          explanation: 'Fechar no tempo 1 (junto ao bumbo) cria o corte seco que destaca o início do novo compasso.',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'hihat', vel: 96 },
      { step: 0, inst: 'kick', vel: 114 },
      { step: 2, inst: 'hihat', vel: 74 },
      { step: 4, inst: 'hihat', vel: 92 },
      { step: 4, inst: 'snare', vel: 116 },
      { step: 6, inst: 'hihat', vel: 74 },
      { step: 8, inst: 'hihat', vel: 94 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 10, inst: 'hihat', vel: 78 },
      { step: 10, inst: 'kick', vel: 106 },
      { step: 12, inst: 'hihat', vel: 92 },
      { step: 12, inst: 'snare', vel: 116 },
      { step: 14, inst: 'hihat_open', vel: 102 },
    ],
  ),

  makeLesson(
    {
      id: 'w3_l2',
      week: 3,
      lessonNum: 2,
      weekTitle: 'Semana 3 · Grooves, Ride & Chimbal Aberto',
      weekGoal: 'Dominar transições entre Chimbal e Ride, abrir o chimbal com musicalidade e tocar grooves Pop/Rock.',
      title: 'Condução no Ride e Mudança de Seção (Verso → Refrão)',
      subtitle: 'Trocando do Chimbal (verso) para o Prato de Condução Ride (refrão) com Crash na virada.',
      level: 'Básico',
      bpm: 100,
      bars: 4,
      narrationScript:
        'Sabe o que faz um refrão explodir numa música de banda? A mudança de timbre! Nos dois primeiros compassos, vamos conduzir de forma contida no chimbal, simulando o verso. No terceiro compasso, atacamos o Crash e migramos imediatamente para o prato de condução, o Ride, abrindo o som da bateria para o refrão. Sinta a diferença de energia entre as duas seções!',
      focusPieces: ['hihat', 'crash15', 'ride17', 'kick', 'snare'],
      sticking: [
        { count: 'C1–C2', hand: 'D', piece: 'Verso: Chimbal 1/8' },
        { count: 'C3 (1)', hand: 'D+PÉ', piece: 'Crash + Bumbo', accent: true },
        { count: 'C3–C4', hand: 'D', piece: 'Refrão: Ride 1/8', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Ponta da Baqueta no Ride',
          body: 'Use a ponta (oliva) da baqueta no corpo do Ride para um "ping" definido, e experimente a cúpula (Ride Bell) para acentos metálicos no refrão.',
        },
        {
          kind: 'notation',
          title: 'Posição do Ride na Partitura',
          body: 'O prato Ride aparece com cabeça X exatamente sobre a 5ª linha (linha superior da pauta), um degrau abaixo do Chimbal.',
        },
        {
          kind: 'vr_tip',
          title: 'Transição Sem Perder o Pulso',
          body: 'Ao sair do Crash para o Ride no "&" do tempo 1, mova o antebraço com antecedência para não atrasar a colcheia seguinte.',
        },
      ],
      quiz: [
        {
          id: 'w3_l2_q1',
          question: 'Qual é o efeito musical de migrar do Chimbal fechado para o Ride no refrão?',
          options: [
            'Deixa a música mais lenta automaticamente',
            'Aumenta a sustentação e abre o brilho sonoro da banda',
            'Remove a necessidade de tocar a caixa',
            'Altera o compasso de 4/4 para 3/4',
          ],
          correctIndex: 1,
          explanation: 'O Ride tem mais corpo e sustentação metálica (sustain), elevando a dinâmica da música no refrão.',
        },
        {
          id: 'w3_l2_q2',
          question: 'Onde fica notado o prato Ride na partitura PAS?',
          options: ['Na 1ª linha de baixo', 'Na 5ª linha superior (com cabeça X)', 'No 2º espaço', 'No 3º espaço'],
          correctIndex: 1,
          explanation: 'O Ride é grafado com X diretamente na 5ª linha superior da pauta.',
        },
      ],
    },
    16,
    (bar) => {
      const cymbal: CanonicalDrumId = bar < 2 ? 'hihat' : 'ride17';
      return [
        { step: 0, inst: bar === 2 ? 'crash15' : cymbal, vel: bar === 2 ? 118 : 96 },
        { step: 0, inst: 'kick', vel: 114 },
        { step: 2, inst: cymbal, vel: 78 },
        { step: 4, inst: cymbal, vel: 92 },
        { step: 4, inst: 'snare', vel: 116 },
        { step: 6, inst: cymbal, vel: 76 },
        { step: 8, inst: cymbal, vel: 96 },
        { step: 8, inst: 'kick', vel: 112 },
        { step: 10, inst: cymbal, vel: 80 },
        { step: 10, inst: 'kick', vel: 106 },
        { step: 12, inst: cymbal, vel: 92 },
        { step: 12, inst: 'snare', vel: 116 },
        { step: 14, inst: cymbal, vel: 78 },
      ];
    },
  ),

  makeLesson(
    {
      id: 'w3_l3',
      week: 3,
      lessonNum: 3,
      weekTitle: 'Semana 3 · Grooves, Ride & Chimbal Aberto',
      weekGoal: 'Dominar transições entre Chimbal e Ride, abrir o chimbal com musicalidade e tocar grooves Pop/Rock.',
      title: 'Groove "Four on the Floor" (Pop, Disco e Eletrônica)',
      subtitle: 'Bumbo pulsante em todos os 4 tempos com contratempo aberto no chimbal.',
      level: 'Básico',
      bpm: 112,
      bars: 4,
      narrationScript:
        'Para encerrar a terceira semana, vamos tocar o groove que faz qualquer pista dançar: o Four on the Floor! Aqui, o bumbo pulsa firme em todos os quatro tempos — um, dois, três, quatro — como um metrônomo vivo. A caixa continua no dois e no quatro, e o chimbal brilha nos contratempos. Sinta o balanço irresistível desse padrão usado no Pop, Disco e Indie Rock!',
      focusPieces: ['kick', 'snare', 'hihat', 'hihat_open'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH + Bumbo', accent: true },
        { count: '&', hand: 'D', piece: 'HH Aberto' },
        { count: '2', hand: 'D+E', piece: 'HH + Caixa + Bumbo', accent: true },
        { count: '&', hand: 'D', piece: 'HH Aberto' },
        { count: '3', hand: 'D+PÉ', piece: 'HH + Bumbo' },
        { count: '&', hand: 'D', piece: 'HH Aberto' },
        { count: '4', hand: 'D+E', piece: 'HH + Caixa + Bumbo', accent: true },
        { count: '&', hand: 'D', piece: 'HH Aberto' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Bumbo Constante Sem Travar o Tornozelo',
          body: 'Mantenha o calcanhar relaxado e aproveite o balanço natural do pé para tocar 1-2-3-4 contínuos sem cansar a perna.',
        },
        {
          kind: 'notation',
          title: 'Quatro Semínimas de Bumbo',
          body: 'Observe na partitura a linha inferior preenchida com 4 cabeças de Bumbo idênticas (tempos 1, 2, 3 e 4) alinhadas sob o chimbal fechado.',
        },
        {
          kind: 'vr_tip',
          title: 'Uníssono de 3 Peças no 2 e 4',
          body: 'Nos tempos 2 e 4, Bumbo + Caixa + Chimbal Fechado caem exatamente juntos. Esse "soco" sincronizado é a assinatura da música Pop.',
        },
      ],
      quiz: [
        {
          id: 'w3_l3_q1',
          question: 'Por que esse estilo de batida se chama "Four on the Floor"?',
          options: [
            'Porque usa 4 tambores surdo',
            'Porque o bumbo (no chão) é tocado em todos os 4 tempos do compasso',
            'Porque dura apenas 4 segundos',
            'Porque usa 4 baquetas ao mesmo tempo',
          ],
          correctIndex: 1,
          explanation: '"Four on the floor" refere-se aos 4 golpes regulares do pedal de bumbo (no chão) em cada compasso 4/4.',
        },
        {
          id: 'w3_l3_q2',
          question: 'Em qual parte do tempo o chimbal abre no estilo Disco clássico?',
          options: ['Exatamente nos tempos 1, 2, 3, 4', 'Nos contratempos ("&") entre cada batida', 'Apenas no tempo 1', 'Nunca se usa chimbal aberto'],
          correctIndex: 1,
          explanation: 'O chimbal aberto nos contratempos ("&") alternando com o bumbo nas cabeças cria o som "tum-tss-pá-tss".',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'kick', vel: 112 },
      { step: 0, inst: 'hihat', vel: 88 },
      { step: 2, inst: 'hihat_open', vel: 90 },
      { step: 4, inst: 'kick', vel: 110 },
      { step: 4, inst: 'snare', vel: 115 },
      { step: 4, inst: 'hihat', vel: 88 },
      { step: 6, inst: 'hihat_open', vel: 90 },
      { step: 8, inst: 'kick', vel: 112 },
      { step: 8, inst: 'hihat', vel: 88 },
      { step: 10, inst: 'hihat_open', vel: 90 },
      { step: 12, inst: 'kick', vel: 110 },
      { step: 12, inst: 'snare', vel: 115 },
      { step: 12, inst: 'hihat', vel: 88 },
      { step: 14, inst: 'hihat_open', vel: 90 },
    ],
  ),

  // ==========================================================================
  // SEMANA 4 — RUDIMENTOS ESSENCIAIS (INTERMEDIÁRIO)
  // ==========================================================================
  makeLesson(
    {
      id: 'w4_l1',
      week: 4,
      lessonNum: 1,
      weekTitle: 'Semana 4 · Rudimentos Essenciais no Kit',
      weekGoal: 'Dominar Single Stroke, Double Stroke e o famoso Paradiddle (D-E-D-D E-D-E-E) aplicando nos tambores.',
      title: 'Single Stroke & Double Stroke Roll na Caixa',
      subtitle: 'Construindo mãos iguais: alternando toques simples (D-E-D-E) e duplos (D-D-E-E).',
      level: 'Intermediário',
      bpm: 84,
      bars: 4,
      narrationScript:
        'Bem-vindo à quarta semana — o laboratório de técnica! Os rudimentos são o alfabeto de todo grande baterista. Hoje vamos alternar dois pilares fundamentais em semicolcheias na caixa: dois compassos de Single Stroke, direita-esquerda-direita-esquerda, e dois compassos de Double Stroke, direita-direita-esquerda-esquerda. O segredo é manter o som das duas mãos idêntico, sem deixar a mão esquerda mais fraca!',
      focusPieces: ['snare', 'kick'],
      sticking: [
        { count: '1', hand: 'D', piece: 'Caixa', accent: true },
        { count: 'e', hand: 'E', piece: 'Caixa' },
        { count: '&', hand: 'D', piece: 'Caixa' },
        { count: 'a', hand: 'E', piece: 'Caixa' },
        { count: '3', hand: 'D', piece: 'D-D (Duplo)', accent: true },
        { count: 'e', hand: 'D', piece: 'Rebote' },
        { count: '&', hand: 'E', piece: 'E-E (Duplo)' },
        { count: 'a', hand: 'E', piece: 'Rebote' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Igualdade Entre Mão Forte e Mão Fraca',
          body: 'Levante ambas as baquetas na mesma altura. No Double Stroke (D-D-E-E), use os dedos de trás para puxar o segundo golpe com o mesmo volume do primeiro.',
        },
        {
          kind: 'notation',
          title: 'Semicolcheias (1 e & a) — Barra Dupla',
          body: 'Semicolcheias valem 1/4 de tempo (16 notas por compasso 4/4) e são ligadas por DUAS barras horizontais em grupos de 4 notas.',
        },
        {
          kind: 'vr_tip',
          title: 'Contagem Fonética: "1 e & a"',
          body: 'Fale em voz alta "um-e-i-a, dois-e-i-a, três-e-i-a, qua-tro-e-i-a" com o bumbo marcando os 4 tempos como âncora.',
        },
      ],
      quiz: [
        {
          id: 'w4_l1_q1',
          question: 'Quantas semicolcheias cabem em 1 compasso 4/4?',
          options: ['4 semicolcheias', '8 semicolcheias', '12 semicolcheias', '16 semicolcheias'],
          correctIndex: 3,
          explanation: 'Cada tempo comporta 4 semicolcheias (1-e-&-a); em 4 tempos temos 4 × 4 = 16 semicolcheias.',
        },
        {
          id: 'w4_l1_q2',
          question: 'Qual é a manulação (sticking) do Double Stroke Roll?',
          options: ['D E D E', 'D D E E', 'D E D D E D E E', 'D D D E'],
          correctIndex: 1,
          explanation: 'Double Stroke significa dois golpes consecutivos por mão: D-D-E-E.',
        },
      ],
    },
    16,
    (bar) => {
      const steps: PatternStep[] = [];
      for (let s = 0; s < 16; s++) {
        const isBeat = s % 4 === 0;
        const vel = isBeat ? 116 : bar < 2 ? 96 : s % 2 === 0 ? 100 : 94;
        steps.push({ step: s, inst: 'snare', vel });
        if (isBeat) steps.push({ step: s, inst: 'kick', vel: 96 });
      }
      return steps;
    },
  ),

  makeLesson(
    {
      id: 'w4_l2',
      week: 4,
      lessonNum: 2,
      weekTitle: 'Semana 4 · Rudimentos Essenciais no Kit',
      weekGoal: 'Dominar Single Stroke, Double Stroke e o famoso Paradiddle (D-E-D-D E-D-E-E) aplicando nos tambores.',
      title: 'O Famoso Single Paradiddle (D-E-D-D · E-D-E-E)',
      subtitle: 'O rudimento que dá nome ao Paradiddle — transformado em groove moderno entre chimbal e caixa!',
      level: 'Intermediário',
      bpm: 88,
      bars: 4,
      narrationScript:
        'Esta é a aula mais icônica do nosso curso: o Single Paradiddle, o rudimento que batizou o próprio jogo Paradiddle! A fórmula é mágica: direita, esquerda, direita, direita — esquerda, direita, esquerda, esquerda. Repare que ele troca automaticamente a mão do acento em cada tempo. Vamos aplicá-lo direto no kit: mão direita no chimbal, mão esquerda na caixa com notas fantasmas suaves e acento forte no dois e no quatro!',
      focusPieces: ['hihat', 'snare', 'kick'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH + Bumbo', accent: true },
        { count: 'e', hand: 'E', piece: 'Caixa (ghost)' },
        { count: '&', hand: 'D', piece: 'HH' },
        { count: 'a', hand: 'D', piece: 'HH' },
        { count: '2', hand: 'E', piece: 'CAIXA FORTE', accent: true },
        { count: 'e', hand: 'D', piece: 'HH' },
        { count: '&', hand: 'E', piece: 'Caixa (ghost)' },
        { count: 'a', hand: 'E', piece: 'Caixa (ghost)' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Por Que o Paradiddle é Tão Musical?',
          body: 'Como cada bloco de 4 notas termina com um toque duplo (D-D ou E-E), a mão livre fica pronta para acentuar qualquer prato ou tambor no tempo seguinte!',
        },
        {
          kind: 'notation',
          title: 'Acentos (>) e Notas Fantasmas ( )',
          body: 'Na partitura, o sinal ">" acima de uma nota exige toque forte (acento), enquanto notas entre parênteses "(●)" são notas fantasmas super suaves.',
        },
        {
          kind: 'vr_tip',
          title: 'Contraste de Dinâmica',
          body: 'Mantenha as notas fantasmas bem baixinhas (2–3 cm da pele) e erga a baqueta apenas no acento do 2 e 4 — o groove soa instantaneamente profissional!',
        },
      ],
      quiz: [
        {
          id: 'w4_l2_q1',
          question: 'Qual é a sequência exata de mãos do Single Paradiddle?',
          options: [
            'D-E-D-E · D-E-D-E',
            'D-D-E-E · D-D-E-E',
            'D-E-D-D · E-D-E-E',
            'D-E-E-D · E-D-D-E',
          ],
          correctIndex: 2,
          explanation: 'Para (D-E) + diddle (D-D), invertendo em seguida: Para (E-D) + diddle (E-E)!',
        },
        {
          id: 'w4_l2_q2',
          question: 'Na partitura de bateria, o que significa o símbolo ">" sobre uma nota?',
          options: [
            'Tocar mais rápido',
            'Acento (tocar essa nota com mais volume e intensidade)',
            'Pausa silenciosa',
            'Tocar com o aro da caixa',
          ],
          correctIndex: 1,
          explanation: 'O sinal ">" é o acento musical, destacando a nota em relação às notas fantasmas ao redor.',
        },
      ],
    },
    16,
    () => [
      // Beat 1: R(HH+K) L(sn ghost) R(HH) R(HH)
      { step: 0, inst: 'hihat', vel: 100 },
      { step: 0, inst: 'kick', vel: 112 },
      { step: 1, inst: 'snare', vel: 52 },
      { step: 2, inst: 'hihat', vel: 76 },
      { step: 3, inst: 'hihat', vel: 72 },
      // Beat 2: L(SN ACCENT) R(HH) L(sn ghost) L(sn ghost)
      { step: 4, inst: 'snare', vel: 120 },
      { step: 5, inst: 'hihat', vel: 76 },
      { step: 6, inst: 'snare', vel: 48 },
      { step: 7, inst: 'snare', vel: 48 },
      // Beat 3: R(HH+K) L(sn ghost) R(HH) R(HH)
      { step: 8, inst: 'hihat', vel: 100 },
      { step: 8, inst: 'kick', vel: 110 },
      { step: 9, inst: 'snare', vel: 52 },
      { step: 10, inst: 'hihat', vel: 76 },
      { step: 11, inst: 'hihat', vel: 72 },
      // Beat 4: L(SN ACCENT) R(HH) L(sn ghost) L(sn ghost)
      { step: 12, inst: 'snare', vel: 120 },
      { step: 13, inst: 'hihat', vel: 76 },
      { step: 14, inst: 'snare', vel: 50 },
      { step: 15, inst: 'snare', vel: 50 },
    ],
  ),

  makeLesson(
    {
      id: 'w4_l3',
      week: 4,
      lessonNum: 3,
      weekTitle: 'Semana 4 · Rudimentos Essenciais no Kit',
      weekGoal: 'Dominar Single Stroke, Double Stroke e o famoso Paradiddle (D-E-D-D E-D-E-E) aplicando nos tambores.',
      title: 'Orquestrando Paradiddles e Flams nos Tambores',
      subtitle: 'Transformando rudimentos de caixa em viradas espetaculares pelos tons e surdo.',
      level: 'Intermediário',
      bpm: 92,
      bars: 4,
      narrationScript:
        'Rudimentos não servem só para treinar na caixa — eles são armas secretas para criar viradas incríveis pela bateria! Nesta aula, vamos jogar cada acento do Paradiddle em um tambor diferente: Tom um, Surdo, Caixa e Tom dois, mantendo as notas duplas suaves na caixa. O resultado parece super complexo para quem ouve, mas flui naturalmente nas suas mãos!',
      focusPieces: ['tom1', 'tom2', 'floortom', 'snare', 'crash15'],
      sticking: [
        { count: '1', hand: 'D', piece: 'TOM 1', accent: true },
        { count: 'e & a', hand: 'E', piece: 'Caixa (E-D-D)' },
        { count: '2', hand: 'E', piece: 'CAIXA', accent: true },
        { count: '3', hand: 'D', piece: 'SURDO', accent: true },
        { count: '4', hand: 'E', piece: 'TOM 2', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Orquestração de Acentos',
          body: 'Mantenha o mesmo movimento de mãos do Paradiddle (D-E-D-D E-D-E-E) e mova apenas a 1ª nota de cada bloco para um tambor diferente.',
        },
        {
          kind: 'notation',
          title: 'Leitura Rápida de Padrões Repetidos',
          body: 'Ao ler viradas na partitura, não tente ler nota por nota isolada — enxergue o "desenho" do bloco de 4 semicolcheias de uma só vez.',
        },
        {
          kind: 'vr_tip',
          title: 'Resolução no Crash',
          body: 'Sempre feche a orquestração caindo com firmeza no tempo 1 (Crash + Bumbo) para dar sensação de conclusão musical.',
        },
      ],
      quiz: [
        {
          id: 'w4_l3_q1',
          question: 'O que significa "orquestrar" um rudimento na bateria?',
          options: [
            'Tocar junto com violinos',
            'Distribuir as mãos e acentos do rudimento pelas diferentes peças do kit',
            'Diminuir o BPM pela metade',
            'Tocar apenas no prato Ride',
          ],
          correctIndex: 1,
          explanation: 'Orquestrar é espalhar um padrão de mãos (como o Paradiddle) entre tons, caixa, surdo e pratos.',
        },
        {
          id: 'w4_l3_q2',
          question: 'O que é um "Flam" na técnica de bateria?',
          options: [
            'Uma nota de graça baixinha imediatamente antes da nota principal (dá corpo ao golpe)',
            'Uma pausa de 2 tempos',
            'Um toque duplo com o pé',
            'Bater no suporte metálico',
          ],
          correctIndex: 0,
          explanation: 'O Flam combina uma nota de graça suave com a nota principal quase simultânea ("flá!"), criando um golpe gordo e expressivo.',
        },
      ],
    },
    16,
    (bar) => {
      if (bar % 2 === 0) {
        return [
          { step: 0, inst: bar === 0 ? 'crash15' : 'hihat', vel: 112 },
          { step: 0, inst: 'kick', vel: 112 },
          { step: 2, inst: 'hihat', vel: 76 },
          { step: 4, inst: 'hihat', vel: 92 },
          { step: 4, inst: 'snare', vel: 116 },
          { step: 6, inst: 'hihat', vel: 76 },
          { step: 8, inst: 'hihat', vel: 94 },
          { step: 8, inst: 'kick', vel: 112 },
          { step: 10, inst: 'hihat', vel: 78 },
          { step: 10, inst: 'kick', vel: 104 },
          { step: 12, inst: 'hihat', vel: 92 },
          { step: 12, inst: 'snare', vel: 116 },
          { step: 14, inst: 'hihat', vel: 76 },
        ];
      }
      return [
        { step: 0, inst: 'tom1', vel: 116 },
        { step: 1, inst: 'snare', vel: 68 },
        { step: 2, inst: 'snare', vel: 72 },
        { step: 3, inst: 'snare', vel: 72 },
        { step: 4, inst: 'tom2', vel: 116 },
        { step: 5, inst: 'snare', vel: 68 },
        { step: 6, inst: 'snare', vel: 72 },
        { step: 7, inst: 'snare', vel: 72 },
        { step: 8, inst: 'floortom', vel: 118 },
        { step: 9, inst: 'snare', vel: 70 },
        { step: 10, inst: 'tom1', vel: 92 },
        { step: 11, inst: 'tom1', vel: 92 },
        { step: 12, inst: 'tom2', vel: 114 },
        { step: 13, inst: 'tom2', vel: 98 },
        { step: 14, inst: 'floortom', vel: 116 },
        { step: 15, inst: 'floortom', vel: 114 },
      ];
    },
  ),

  // ==========================================================================
  // SEMANA 5 — SEMICOLCHEIAS & VIRADAS (FILLS) MUSICAIS (INTERMEDIÁRIO)
  // ==========================================================================
  makeLesson(
    {
      id: 'w5_l1',
      week: 5,
      lessonNum: 1,
      weekTitle: 'Semana 5 · Semicolcheias & Viradas Musicais',
      weekGoal: 'Conduzir chimbal em 16 notas, criar viradas limpas e encaixar o famoso Fill Linear (Mãos + Bumbo).',
      title: 'Condução em Semicolcheias com Duas Mãos no Chimbal',
      subtitle: 'O groove clássico de 16 notas (D-E-D-E) trazendo a mão direita na caixa nos tempos 2 e 4.',
      level: 'Intermediário',
      bpm: 84,
      bars: 4,
      narrationScript:
        'Bem-vindo à quinta semana! Hoje você vai dominar a condução de dezesseis notas no chimbal com as duas mãos alternadas — direita, esquerda, direita, esquerda sem parar. Quando chega o tempo dois e o tempo quatro, sua mão direita sai do chimbal por um instante para cravar a caixa e volta imediatamente na semicolcheia seguinte. Esse groove está em dezenas de clássicos do Pop, Funk e Indie!',
      focusPieces: ['hihat', 'snare', 'kick'],
      sticking: [
        { count: '1 e & a', hand: 'D', piece: 'HH (D-E-D-E) + Bumbo no 1', accent: true },
        { count: '2', hand: 'D', piece: 'CAIXA (Mão Direita)', accent: true },
        { count: 'e & a', hand: 'E', piece: 'HH (E-D-E)' },
        { count: '3 e & a', hand: 'D', piece: 'HH + Bumbo 3 e "&"' },
        { count: '4', hand: 'D', piece: 'CAIXA (Mão Direita)', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Transição Fluida Chimbal ↔ Caixa',
          body: 'Mantenha o movimento alternado contínuo como um motor. No 2 e no 4, apenas mude o alvo da mão direita do chimbal para o centro da caixa.',
        },
        {
          kind: 'notation',
          title: 'Grupos de 4 Semicolcheias no Chimbal',
          body: 'Na partitura, veja 4 blocos de 4 Xs com barra dupla — exceto nos tempos 2 e 4, onde o X some para dar lugar à caixa cheia no 3º espaço.',
        },
        {
          kind: 'vr_tip',
          title: 'Solte o Pulso (Sem Usar o Braço Todo)',
          body: 'Em 16 notas, movimentos pequenos de pulso e dedos economizam 70% de energia e deixam o tempo muito mais firme.',
        },
      ],
      quiz: [
        {
          id: 'w5_l1_q1',
          question: 'Na condução de 16 notas alternadas (D-E-D-E) para destros, qual mão costuma tocar a caixa nos tempos 2 e 4?',
          options: [
            'A mão direita (que já está caindo exatamente sobre os tempos 1, 2, 3 e 4)',
            'O pé esquerdo',
            'Ambas as mãos juntas',
            'Apenas o aro do surdo',
          ],
          correctIndex: 0,
          explanation: 'Na contagem D-E-D-E, a mão direita cai em todas as cabeças de tempo (1, 2, 3, 4), facilitando descer para a caixa no 2 e 4.',
        },
        {
          id: 'w5_l1_q2',
          question: 'Qual é a principal vantagem de conduzir 16 notas com as duas mãos em vez de uma mão só?',
          options: [
            'Exige menos resistência física em andamentos médios/rápidos e gera fluxo constante',
            'Elimina a necessidade do bumbo',
            'Permite ignorar o compasso',
            'Faz a bateria soar mais grave',
          ],
          correctIndex: 0,
          explanation: 'Dividir as 16 notas entre as duas mãos mantém a leveza e a velocidade sem tensionar o antebraço.',
        },
      ],
    },
    16,
    () => {
      const steps: PatternStep[] = [];
      for (let s = 0; s < 16; s++) {
        if (s === 4 || s === 12) {
          steps.push({ step: s, inst: 'snare', vel: 118 });
        } else {
          steps.push({ step: s, inst: 'hihat', vel: s % 4 === 0 ? 94 : s % 2 === 0 ? 80 : 64 });
        }
        if (s === 0 || s === 8 || s === 10) {
          steps.push({ step: s, inst: 'kick', vel: 112 });
        }
      }
      return steps;
    },
  ),

  makeLesson(
    {
      id: 'w5_l2',
      week: 5,
      lessonNum: 2,
      weekTitle: 'Semana 5 · Semicolcheias & Viradas Musicais',
      weekGoal: 'Conduzir chimbal em 16 notas, criar viradas limpas e encaixar o famoso Fill Linear (Mãos + Bumbo).',
      title: 'Viradas de 1 Tempo, 2 Tempos e Compasso Inteiro',
      subtitle: 'Como sair do groove e voltar no tempo 1 sem nunca atrasar ou correr.',
      level: 'Intermediário',
      bpm: 96,
      bars: 4,
      narrationScript:
        'Um erro super comum de quem está aprendendo bateria é acelerar durante as viradas e cair fora do tempo na volta! O antídoto é estruturar o tamanho da virada: hoje vamos tocar um compasso de groove normal, uma virada curta só no tempo quatro, depois uma virada de dois tempos e finalmente uma virada de compasso inteiro descendo pelos tons. Mantenha a contagem mental acesa o tempo todo!',
      focusPieces: ['snare', 'tom1', 'tom2', 'floortom', 'crash15'],
      sticking: [
        { count: 'C1', hand: 'D+PÉ', piece: 'Groove limpo' },
        { count: 'C2 (T4)', hand: 'D', piece: 'Fill curto: 4 e & a (Caixa/Tom)' },
        { count: 'C3 (T3–4)', hand: 'D', piece: 'Fill médio: 2 tempos' },
        { count: 'C4 (1–4)', hand: 'D', piece: 'Fill completo pelos Tons!', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Regra de Ouro das Viradas',
          body: 'Uma virada simples no tempo perfeito vale mil vezes mais do que uma virada rápida que atravessa o pulso da banda.',
        },
        {
          kind: 'notation',
          title: 'Contando Onde o Fill Começa',
          body: 'Olhe na partitura exatamente em qual tempo o chimbal para (tempo 4 no compasso 2; tempo 3 no compasso 3) — ali começa sua virada!',
        },
        {
          kind: 'vr_tip',
          title: 'Use o Metrônomo Ligado',
          body: 'Ative o botão Metrônomo aqui no player para conferir se a última nota da virada desemboca cravada no clique do tempo 1.',
        },
      ],
      quiz: [
        {
          id: 'w5_l2_q1',
          question: 'Se uma virada em semicolcheias ocupa apenas o tempo 4 de um compasso 4/4, quantas notas ela tem?',
          options: ['2 notas', '4 notas', '8 notas', '16 notas'],
          correctIndex: 1,
          explanation: 'Um tempo dividido em semicolcheias (4-e-&-a) contém exatamente 4 notas.',
        },
        {
          id: 'w5_l2_q2',
          question: 'Qual é o erro mais frequente ao executar viradas (fills) em música de banda?',
          options: [
            'Acelerar o andamento durante a virada e chegar adiantado no tempo 1',
            'Tocar no centro do tambor',
            'Usar o prato Crash na volta',
            'Segurar a baqueta relaxada',
          ],
          correctIndex: 0,
          explanation: 'A adrenalina faz muitos bateristas apressarem o fill; manter a subdivisão mental firme resolve o problema.',
        },
      ],
    },
    16,
    (bar) => {
      const groove: PatternStep[] = [
        { step: 0, inst: bar === 0 ? 'crash15' : 'hihat', vel: bar === 0 ? 116 : 94 },
        { step: 0, inst: 'kick', vel: 112 },
        { step: 2, inst: 'hihat', vel: 74 },
        { step: 4, inst: 'hihat', vel: 90 },
        { step: 4, inst: 'snare', vel: 116 },
        { step: 6, inst: 'hihat', vel: 74 },
        { step: 8, inst: 'hihat', vel: 94 },
        { step: 8, inst: 'kick', vel: 110 },
        { step: 10, inst: 'hihat', vel: 74 },
        { step: 12, inst: 'hihat', vel: 90 },
        { step: 12, inst: 'snare', vel: 116 },
        { step: 14, inst: 'hihat', vel: 74 },
      ];
      if (bar === 0) return groove;
      if (bar === 1) {
        return [
          ...groove.filter((n) => n.step < 12),
          { step: 12, inst: 'snare', vel: 112 },
          { step: 13, inst: 'snare', vel: 100 },
          { step: 14, inst: 'tom1', vel: 110 },
          { step: 15, inst: 'floortom', vel: 116 },
        ];
      }
      if (bar === 2) {
        return [
          ...groove.filter((n) => n.step < 8),
          { step: 8, inst: 'snare', vel: 112 },
          { step: 9, inst: 'snare', vel: 100 },
          { step: 10, inst: 'tom1', vel: 110 },
          { step: 11, inst: 'tom1', vel: 102 },
          { step: 12, inst: 'tom2', vel: 112 },
          { step: 13, inst: 'tom2', vel: 104 },
          { step: 14, inst: 'floortom', vel: 116 },
          { step: 15, inst: 'floortom', vel: 112 },
        ];
      }
      return [
        { step: 0, inst: 'snare', vel: 114 },
        { step: 1, inst: 'snare', vel: 96 },
        { step: 2, inst: 'snare', vel: 102 },
        { step: 3, inst: 'snare', vel: 108 },
        { step: 4, inst: 'tom1', vel: 112 },
        { step: 5, inst: 'tom1', vel: 98 },
        { step: 6, inst: 'tom1', vel: 104 },
        { step: 7, inst: 'tom1', vel: 108 },
        { step: 8, inst: 'tom2', vel: 112 },
        { step: 9, inst: 'tom2', vel: 100 },
        { step: 10, inst: 'tom2', vel: 106 },
        { step: 11, inst: 'tom2', vel: 110 },
        { step: 12, inst: 'floortom', vel: 116 },
        { step: 13, inst: 'floortom', vel: 104 },
        { step: 14, inst: 'floortom', vel: 112 },
        { step: 15, inst: 'floortom', vel: 118 },
      ];
    },
  ),

  makeLesson(
    {
      id: 'w5_l3',
      week: 5,
      lessonNum: 3,
      weekTitle: 'Semana 5 · Semicolcheias & Viradas Musicais',
      weekGoal: 'Conduzir chimbal em 16 notas, criar viradas limpas e encaixar o famoso Fill Linear (Mãos + Bumbo).',
      title: 'Virada Linear Moderna (D - E - Bumbo - Bumbo)',
      subtitle: 'O segredo dos bateristas gospel, rock moderno e progressivo: nenhum membro bate ao mesmo tempo!',
      level: 'Intermediário',
      bpm: 96,
      bars: 4,
      narrationScript:
        'Quer um truque que faz qualquer pessoa arregalar os olhos quando você toca? Chama-se bateria linear! Na frase linear, nenhum membro toca ao mesmo tempo — as mãos e o pé se alternam como engrenagens. Vamos usar o bloco clássico de quatro notas: mão direita, mão esquerda, bumbo, bumbo — distribuindo as mãos pela caixa, tom um, tom dois e surdo. Soa absurdamente rápido e moderno!',
      focusPieces: ['snare', 'tom1', 'tom2', 'floortom', 'kick'],
      sticking: [
        { count: '1', hand: 'D', piece: 'Caixa', accent: true },
        { count: 'e', hand: 'E', piece: 'Tom 1' },
        { count: '&', hand: 'PÉ', piece: 'Bumbo' },
        { count: 'a', hand: 'PÉ', piece: 'Bumbo' },
        { count: '2', hand: 'D', piece: 'Tom 2', accent: true },
        { count: 'e', hand: 'E', piece: 'Surdo' },
        { count: '&', hand: 'PÉ', piece: 'Bumbo' },
        { count: 'a', hand: 'PÉ', piece: 'Bumbo' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Fluxo Contínuo Sem Colisões',
          body: 'Como mão e pé nunca caem juntos no fill linear, o som fica super limpo e definido mesmo em velocidades altas.',
        },
        {
          kind: 'notation',
          title: 'Visual em "Escadinha" na Partitura',
          body: 'Na partitura, a frase linear desenha uma diagonal perfeita: duas notas no alto (tambores) seguidas de duas notas embaixo (bumbo).',
        },
        {
          kind: 'vr_tip',
          title: 'Comece Lento em 0.75×',
          body: 'Pratique primeiro em 0.75× focando na separação limpa entre a mão esquerda ("e") e o primeiro bumbo ("&").',
        },
      ],
      quiz: [
        {
          id: 'w5_l3_q1',
          question: 'O que define uma frase ou groove "linear" na bateria?',
          options: [
            'Tocar sempre na mesma linha da partitura',
            'Nenhum membro (mãos ou pés) toca simultaneamente no mesmo instante',
            'Usar apenas o bumbo o tempo inteiro',
            'Tocar sem metrônomo',
          ],
          correctIndex: 1,
          explanation: 'Na técnica linear (popularizada por Steve Gadd e gospel chops), apenas uma voz soa por subdivisão, criando clareza absoluta.',
        },
        {
          id: 'w5_l3_q2',
          question: 'No bloco linear D-E-PÉ-PÉ em semicolcheias, em quais subdivisões entra o bumbo?',
          options: ['1 e "e"', '"&" e "a"', 'Apenas no 1', 'Em todas'],
          correctIndex: 1,
          explanation: 'As mãos ocupam o "1" e o "e", enquanto o bumbo responde no "&" e no "a".',
        },
      ],
    },
    16,
    (bar) => {
      if (bar < 2) {
        return [
          { step: 0, inst: bar === 0 ? 'crash15' : 'hihat', vel: 112 },
          { step: 0, inst: 'kick', vel: 112 },
          { step: 2, inst: 'hihat', vel: 76 },
          { step: 4, inst: 'hihat', vel: 92 },
          { step: 4, inst: 'snare', vel: 116 },
          { step: 6, inst: 'hihat', vel: 76 },
          { step: 8, inst: 'hihat', vel: 94 },
          { step: 8, inst: 'kick', vel: 112 },
          { step: 10, inst: 'hihat', vel: 78 },
          { step: 12, inst: 'hihat', vel: 92 },
          { step: 12, inst: 'snare', vel: 116 },
          { step: 14, inst: 'hihat_open', vel: 98 },
        ];
      }
      return [
        { step: 0, inst: 'snare', vel: 116 },
        { step: 1, inst: 'tom1', vel: 108 },
        { step: 2, inst: 'kick', vel: 112 },
        { step: 3, inst: 'kick', vel: 106 },
        { step: 4, inst: 'tom1', vel: 114 },
        { step: 5, inst: 'tom2', vel: 108 },
        { step: 6, inst: 'kick', vel: 112 },
        { step: 7, inst: 'kick', vel: 106 },
        { step: 8, inst: 'tom2', vel: 114 },
        { step: 9, inst: 'floortom', vel: 110 },
        { step: 10, inst: 'kick', vel: 112 },
        { step: 11, inst: 'kick', vel: 106 },
        { step: 12, inst: 'snare', vel: 118 },
        { step: 13, inst: 'floortom', vel: 114 },
        { step: 14, inst: 'kick', vel: 114 },
        { step: 15, inst: 'kick', vel: 112 },
      ];
    },
  ),

  // ==========================================================================
  // SEMANA 6 — ESTILOS: FUNK, SHUFFLE/BLUES & BOSSA NOVA (INTERMEDIÁRIO / AVANÇADO)
  // ==========================================================================
  makeLesson(
    {
      id: 'w6_l1',
      week: 6,
      lessonNum: 1,
      weekTitle: 'Semana 6 · Estilos: Funk, Shuffle & Bossa Nova',
      weekGoal: 'Dominar a linguagem musical de 3 gêneros essenciais: Funk com ghost-notes, Blues Shuffle (tercinas) e Bossa/MPB.',
      title: 'Funk Pocket com Notas Fantasmas (Ghost Notes)',
      subtitle: 'O segredo do swing de James Brown, Red Hot Chili Peppers e Jamiroquai.',
      level: 'Intermediário',
      bpm: 94,
      bars: 4,
      narrationScript:
        'Bem-vindo à sexta semana — hora de ganhar versatilidade tocando estilos reais! Começamos pelo Funk, onde a mágica mora na dinâmica da mão esquerda. Entre as caixas fortes do dois e do quatro, vamos encaixar notas fantasmas baixinhas no "e" e no "a", criando aquele balanço molejado impossível de ficar parado. Lembre: notas fantasmas são sussurros na pele, quase sem levantar a baqueta!',
      focusPieces: ['hihat', 'snare', 'kick'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'HH + Bumbo', accent: true },
        { count: '2', hand: 'D+E', piece: 'HH + CAIXA', accent: true },
        { count: '2 a', hand: 'E', piece: 'ghost snare' },
        { count: '3 e', hand: 'E', piece: 'ghost snare' },
        { count: '3 &', hand: 'D+PÉ', piece: 'HH + Bumbo' },
        { count: '4', hand: 'D+E', piece: 'HH + CAIXA', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Diferença de Altura 10x1',
          body: 'Para a caixa forte (2 e 4), levante a baqueta até ~25 cm; para a nota fantasma, apenas 2 cm acima da pele. Esse contraste cria o "groove gordo".',
        },
        {
          kind: 'notation',
          title: 'Semicolcheias Sincopadas na Caixa',
          body: 'Na partitura de Funk, as notas fantasmas aparecem nos contratempos internos ("a" do 2 e "e" do 3) preenchendo os espaços entre bumbo e caixa.',
        },
        {
          kind: 'vr_tip',
          title: 'Bumbo Sincopado no "a" do 1 e "&" do 3',
          body: 'Sinta como o bumbo conversa com a caixa em vez de apenas marcar tempos retos — isso é o verdadeiro pocket.',
        },
      ],
      quiz: [
        {
          id: 'w6_l1_q1',
          question: 'Qual é a característica principal das Ghost Notes (notas fantasmas) no Funk?',
          options: [
            'São tocadas no volume máximo possível',
            'São toques muito suaves na caixa que criam balanço e textura entre os acentos',
            'São sempre tocadas no prato Crash',
            'Substituem completamente o tempo 2 e 4',
          ],
          correctIndex: 1,
          explanation: 'Notas fantasmas são sussurros rítmicos na caixa que dão movimento e suingue sem roubar o destaque do backbeat.',
        },
        {
          id: 'w6_l1_q2',
          question: 'O que é "síncopa" na música?',
          options: [
            'Quando todas as notas caem só no tempo 1',
            'Deslocar a acentuação para tempos fracos ou contratempos ("e", "&", "a")',
            'Tocar sem baquetas',
            'Parar a música abruptamente',
          ],
          correctIndex: 1,
          explanation: 'Síncopa é enfatizar subdivisões fracas/contratempos, gerando surpresa e balanço rítmico.',
        },
      ],
    },
    16,
    () => [
      { step: 0, inst: 'hihat', vel: 94 },
      { step: 0, inst: 'kick', vel: 114 },
      { step: 2, inst: 'hihat', vel: 72 },
      { step: 3, inst: 'kick', vel: 96 },
      { step: 4, inst: 'hihat', vel: 92 },
      { step: 4, inst: 'snare', vel: 120 },
      { step: 6, inst: 'hihat', vel: 72 },
      { step: 7, inst: 'snare', vel: 44 },
      { step: 8, inst: 'hihat', vel: 92 },
      { step: 9, inst: 'snare', vel: 44 },
      { step: 10, inst: 'hihat', vel: 76 },
      { step: 10, inst: 'kick', vel: 110 },
      { step: 12, inst: 'hihat', vel: 92 },
      { step: 12, inst: 'snare', vel: 120 },
      { step: 14, inst: 'hihat', vel: 72 },
      { step: 15, inst: 'snare', vel: 46 },
    ],
  ),

  makeLesson(
    {
      id: 'w6_l2',
      week: 6,
      lessonNum: 2,
      weekTitle: 'Semana 6 · Estilos: Funk, Shuffle & Bossa Nova',
      weekGoal: 'Dominar a linguagem musical de 3 gêneros essenciais: Funk com ghost-notes, Blues Shuffle (tercinas) e Bossa/MPB.',
      title: 'Blues Shuffle e Sensação Ternária (Tercinas)',
      subtitle: 'Saindo da divisão reta para o balanço saltitante do Blues, Jazz e Rock Clássico (Rosanna / Texas Shuffle).',
      level: 'Avançado',
      bpm: 96,
      bars: 4,
      narrationScript:
        'Até agora dividimos cada tempo em duas ou quatro partes retas. Agora abra sua mente para o mundo ternário das tercinas! Cada tempo passa a ter três pulsos internos: um-ta-ti, dois-ta-ti, três-ta-ti, quatro-ta-ti. No Blues Shuffle, tocamos apenas a primeira e a terceira nota de cada tercina no chimbal ou no ride — criando o famoso balanço "tá-tchi, tá-tchi". Sinta esse molejo!',
      focusPieces: ['ride17', 'snare', 'kick'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'Ride + Bumbo', accent: true },
        { count: 'ta', hand: '—', piece: '(pausa)' },
        { count: 'ti', hand: 'D', piece: 'Ride (swing)' },
        { count: '2', hand: 'D+E', piece: 'Ride + Caixa', accent: true },
        { count: 'ta', hand: '—', piece: '(pausa)' },
        { count: 'ti', hand: 'D', piece: 'Ride (swing)' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Sentindo a Tercina (1-ta-ti)',
          body: 'Nunca transforme o Shuffle em colcheia reta! Pense na palavra "mú-si-ca, mú-si-ca" tocando no "mú" e no "ca".',
        },
        {
          kind: 'notation',
          title: 'Quiálteras / Tercinas (3 sobre o grupo)',
          body: 'Na partitura, um pequeno "3" sobre um grupo de colcheias indica tercina — 3 notas no espaço onde normalmente caberiam 2.',
        },
        {
          kind: 'vr_tip',
          title: 'Base do Jazz e do Blues',
          body: 'Dominar o Shuffle no Ride abre imediatamente as portas para Blues, Swing Jazz, Rock dos anos 70 e o famoso Half-Time Shuffle!',
        },
      ],
      quiz: [
        {
          id: 'w6_l2_q1',
          question: 'Quantas subdivisões iguais formam cada tempo em uma tercina?',
          options: ['2 subdivisões', '3 subdivisões', '4 subdivisões', '5 subdivisões'],
          correctIndex: 1,
          explanation: 'Tercina divide 1 tempo em 3 partes iguais (1-ta-ti).',
        },
        {
          id: 'w6_l2_q2',
          question: 'No padrão Shuffle tradicional, quais notas da tercina (1 - 2 - 3) são tocadas no prato?',
          options: ['1ª e 2ª', '1ª e 3ª (pulando a do meio)', 'Apenas a 2ª', 'Todas as 3 com mesma força'],
          correctIndex: 1,
          explanation: 'Pular a nota central da tercina (tocando 1ª e 3ª) gera o balanço longo-curto característico do Shuffle e do Swing.',
        },
      ],
    },
    12,
    () => [
      { step: 0, inst: 'ride17', vel: 100 },
      { step: 0, inst: 'kick', vel: 112 },
      { step: 2, inst: 'ride17', vel: 82 },
      { step: 3, inst: 'ride17', vel: 96 },
      { step: 3, inst: 'snare', vel: 116 },
      { step: 5, inst: 'ride17', vel: 82 },
      { step: 6, inst: 'ride17', vel: 100 },
      { step: 6, inst: 'kick', vel: 110 },
      { step: 8, inst: 'ride17', vel: 82 },
      { step: 8, inst: 'kick', vel: 98 },
      { step: 9, inst: 'ride17', vel: 96 },
      { step: 9, inst: 'snare', vel: 116 },
      { step: 11, inst: 'ride17', vel: 82 },
    ],
  ),

  makeLesson(
    {
      id: 'w6_l3',
      week: 6,
      lessonNum: 3,
      weekTitle: 'Semana 6 · Estilos: Funk, Shuffle & Bossa Nova',
      weekGoal: 'Dominar a linguagem musical de 3 gêneros essenciais: Funk com ghost-notes, Blues Shuffle (tercinas) e Bossa/MPB.',
      title: 'Bossa Nova & Ritmo Brasileiro (Clave + Bumbo Surdo)',
      subtitle: 'O orgulho rítmico do Brasil: ostinato de surdo no bumbo + clave sincopada na caixa/aro.',
      level: 'Avançado',
      bpm: 116,
      bars: 4,
      narrationScript:
        'Não poderíamos ter um curso brasileiro sem celebrar o ritmo que conquistou o mundo: a Bossa Nova! Aqui a independência sobe de nível. O bumbo imita o surdo da escola de samba fazendo "tum... ta-tum... ta-tum", o chimbal desliza leve em colcheias e a mão esquerda desenha a clave da Bossa Nova no aro da caixa. Toque com suavidade, elegância e sorriso no rosto!',
      focusPieces: ['hihat', 'snare', 'kick'],
      sticking: [
        { count: '1 &', hand: 'D+PÉ', piece: 'HH + Bumbo + Clave no 1', accent: true },
        { count: '2 &', hand: 'E', piece: 'Clave no "&" do 2 + Bumbo', accent: true },
        { count: '3', hand: 'D+PÉ', piece: 'Bumbo no 3' },
        { count: '4', hand: 'E', piece: 'Clave no 4 + Bumbo no "&"', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Bumbo "Surdo" de 2 Notas',
          body: 'O bumbo toca no 1, depois faz o par "& do 2 → 3" e "& do 4 → 1", criando o pulso contínuo do samba/bossa.',
        },
        {
          kind: 'notation',
          title: 'Frase de 2 Compassos (Clave Brasileira)',
          body: 'A clave da Bossa Nova fecha o ciclo completo a cada 2 compassos (3 notas no primeiro compasso + 2 notas no segundo).',
        },
        {
          kind: 'vr_tip',
          title: 'Toque com Leveza (Dinâmica Piano)',
          body: 'Na Bossa Nova, menos é mais: controle a força para soar acústico e aveludado como um trio de jazz no Rio de Janeiro.',
        },
      ],
      quiz: [
        {
          id: 'w6_l3_q1',
          question: 'Qual instrumento de percussão brasileiro o bumbo imita na bateria de Samba e Bossa Nova?',
          options: ['Triângulo', 'Surdo (marcação de 1ª e 2ª)', 'Cuíca', 'Reco-reco'],
          correctIndex: 1,
          explanation: 'O ostinato de bumbo da Bossa/Samba reproduz diretamente a marcação pulsante do surdo de escola de samba.',
        },
        {
          id: 'w6_l3_q2',
          question: 'Em quantos compassos 4/4 se completa o ciclo tradicional da Clave de Bossa Nova?',
          options: ['Meio compasso', '1 compasso', '2 compassos (3-2)', '8 compassos'],
          correctIndex: 2,
          explanation: 'A clave da Bossa Nova é uma frase assimétrica de 2 compassos com 3 ataques no primeiro e 2 no segundo.',
        },
      ],
    },
    16,
    (bar) => {
      const base: PatternStep[] = [
        // Steady smooth hi-hat 8ths
        { step: 0, inst: 'hihat', vel: 78 },
        { step: 2, inst: 'hihat', vel: 66 },
        { step: 4, inst: 'hihat', vel: 76 },
        { step: 6, inst: 'hihat', vel: 66 },
        { step: 8, inst: 'hihat', vel: 78 },
        { step: 10, inst: 'hihat', vel: 66 },
        { step: 12, inst: 'hihat', vel: 76 },
        { step: 14, inst: 'hihat', vel: 66 },
        // Samba/Bossa kick ostinato (1, 2&, 3, 4&)
        { step: 0, inst: 'kick', vel: 102 },
        { step: 6, inst: 'kick', vel: 90 },
        { step: 8, inst: 'kick', vel: 102 },
        { step: 14, inst: 'kick', vel: 90 },
      ];
      // 2-bar Bossa clave on snare/cross-stick
      if (bar % 2 === 0) {
        base.push(
          { step: 0, inst: 'snare', vel: 86 },
          { step: 6, inst: 'snare', vel: 86 },
          { step: 12, inst: 'snare', vel: 86 },
        );
      } else {
        base.push(
          { step: 4, inst: 'snare', vel: 86 },
          { step: 10, inst: 'snare', vel: 86 },
        );
      }
      return base;
    },
  ),

  // ==========================================================================
  // SEMANA 7 — VELOCIDADE, BUMBO SINCOPADO & ROCK/METAL (AVANÇADO)
  // ==========================================================================
  makeLesson(
    {
      id: 'w7_l1',
      week: 7,
      lessonNum: 1,
      weekTitle: 'Semana 7 · Velocidade, Bumbo & Rock/Metal',
      weekGoal: 'Elevar precisão e resistência em grooves rápidos, galope de bumbo e acentos no Ride Bell.',
      title: 'Hard Rock & Ride Bell com Bumbo Sincopado',
      subtitle: 'Cortando a mixagem com a cúpula do Ride e ataques precisos de bumbo em semicolcheia.',
      level: 'Avançado',
      bpm: 118,
      bars: 4,
      narrationScript:
        'Chegamos à sétima semana — nível Avançado! Hoje vamos subir o andamento e colocar pressão de arena com o Hard Rock. Use a cúpula do Ride, o Ride Bell, para dar aquele som metálico que atravessa guitarras distorcidas, enquanto o bumbo entra sincopado no "a" do tempo dois e no tempo três. Mantenha a caixa explosiva no dois e no quatro!',
      focusPieces: ['ride20', 'crash15', 'kick', 'snare'],
      sticking: [
        { count: '1 &', hand: 'D+PÉ', piece: 'Bell + Bumbo', accent: true },
        { count: '2', hand: 'D+E', piece: 'Bell + CAIXA', accent: true },
        { count: '2 a', hand: 'PÉ', piece: 'Bumbo Sincopado' },
        { count: '3 &', hand: 'D+PÉ', piece: 'Bell + Bumbo Duplo' },
        { count: '4', hand: 'D+E', piece: 'Bell + CAIXA', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Golpe no Pescoço da Baqueta no Bell',
          body: 'Para tirar som cortante da cúpula do Ride, atinja com o ombro/pescoço da baqueta, não apenas com a pontinha.',
        },
        {
          kind: 'notation',
          title: 'Losango (◇) para Cúpula do Ride',
          body: 'Na partitura avançada, o Ride Bell é frequentemente grafado com um losango/diamante na 5ª linha para diferenciar do corpo do prato.',
        },
        {
          kind: 'vr_tip',
          title: 'Tecla K para Ride Bell no Web Studio',
          body: 'No Studio 3D do navegador, J toca o corpo do Ride e K toca o Ride Bell!',
        },
      ],
      quiz: [
        {
          id: 'w7_l1_q1',
          question: 'Por que bateristas de Rock e Metal usam o Ride Bell (cúpula) em passagens pesadas?',
          options: [
            'Porque tem som mais grave que o bumbo',
            'Porque produz um ping metálico agudo e penetrante que corta guitarras distorcidas',
            'Porque dispensa o uso da caixa',
            'Porque só pode ser tocado em 60 BPM',
          ],
          correctIndex: 1,
          explanation: 'A cúpula grossa no centro do Ride gera frequências altas e ataque seco que se destacam na mixagem pesada.',
        },
        {
          id: 'w7_l1_q2',
          question: 'No groove desta aula, em qual semicolcheia o bumbo antecipa o tempo 3?',
          options: ['No "a" do tempo 2', 'No tempo 4', 'No "e" do tempo 1', 'Em nenhuma'],
          correctIndex: 0,
          explanation: 'O bumbo no "a" do tempo 2 cria uma antecipação empolgante que empurra o groove direto para o tempo 3.',
        },
      ],
    },
    16,
    (bar) => [
      { step: 0, inst: bar === 0 ? 'crash15' : 'ride20', vel: 118 },
      { step: 0, inst: 'kick', vel: 118 },
      { step: 2, inst: 'ride20', vel: 92 },
      { step: 4, inst: 'ride20', vel: 102 },
      { step: 4, inst: 'snare', vel: 122 },
      { step: 6, inst: 'ride20', vel: 92 },
      { step: 7, inst: 'kick', vel: 110 },
      { step: 8, inst: 'ride20', vel: 104 },
      { step: 8, inst: 'kick', vel: 116 },
      { step: 10, inst: 'ride20', vel: 94 },
      { step: 10, inst: 'kick', vel: 112 },
      { step: 12, inst: 'ride20', vel: 102 },
      { step: 12, inst: 'snare', vel: 122 },
      { step: 14, inst: 'ride20', vel: 94 },
    ],
  ),

  makeLesson(
    {
      id: 'w7_l2',
      week: 7,
      lessonNum: 2,
      weekTitle: 'Semana 7 · Velocidade, Bumbo & Rock/Metal',
      weekGoal: 'Elevar precisão e resistência em grooves rápidos, galope de bumbo e acentos no Ride Bell.',
      title: 'Galope Heavy Metal e Double-Kick Controlado',
      subtitle: 'A pulsação clássica "tá-taca-tá" (Iron Maiden / Metallica) com Crash duplo.',
      level: 'Avançado',
      bpm: 124,
      bars: 4,
      narrationScript:
        'Prepare o fôlego porque agora vamos entrar no território do Heavy Metal! O padrão de galope combina uma colcheia seguida de duas semicolcheias no bumbo — "tum, tu-tum, tum, tu-tum". Enquanto o bumbo cavalga sem perder precisão, mantenha o chimbal ou crash conduzindo firme em colcheias e a caixa cravada no dois e no quatro. Relaxamento é velocidade!',
      focusPieces: ['kick', 'snare', 'crash15', 'crash17', 'hihat_open'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'Crash + Bumbo', accent: true },
        { count: '& a', hand: 'PÉ', piece: 'Galope (PÉ-PÉ)' },
        { count: '2', hand: 'D+E', piece: 'Prato + CAIXA', accent: true },
        { count: '3', hand: 'D+PÉ', piece: 'Prato + Bumbo' },
        { count: '& a', hand: 'PÉ', piece: 'Galope (PÉ-PÉ)' },
        { count: '4', hand: 'D+E', piece: 'Prato + CAIXA', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Técnica Slide / Pedal Duplo no Galope',
          body: 'Em um pedal simples use o deslize (slide) ou calcanhar-ponta; com pedal duplo alterne D-E-D mantendo o mesmo volume nos dois bumbos.',
        },
        {
          kind: 'notation',
          title: 'Figura Rítmica do Galope (♪ ♬)',
          body: 'O galope é escrito como 1 colcheia ligada a 2 semicolcheias (1 — & a). Reconhecer essa figura visual agiliza muito a leitura de Rock e Metal.',
        },
        {
          kind: 'vr_tip',
          title: 'Alterne Crash Esquerdo e Direito',
          body: 'Em refrões de Metal, alternar Crash 1 (Q) e Crash 2 (U) distribui o esforço e dá amplitude estéreo gigante!',
        },
      ],
      quiz: [
        {
          id: 'w7_l2_q1',
          question: 'Quais figuras rítmicas formam exatamente 1 tempo de "galope" (1 — & a)?',
          options: [
            '1 colcheia + 2 semicolcheias',
            '4 semínimas',
            '2 mínimas',
            '1 pausa inteira',
          ],
          correctIndex: 0,
          explanation: 'Meio tempo (1 colcheia) + dois quartos de tempo (2 semicolcheias) somam exatamente 1 tempo com o som "tá — ta-ca".',
        },
        {
          id: 'w7_l2_q2',
          question: 'Qual é o segredo para tocar bumbos rápidos sem cansar em 10 segundos?',
          options: [
            'Tensionar toda a coxa ao máximo',
            'Manter tornozelos relaxados e controlar o rebote em velocidade crescente',
            'Prender a respiração',
            'Bater o dobro mais forte na caixa',
          ],
          correctIndex: 1,
          explanation: 'Tensão muscular trava a velocidade; trabalhar relaxamento e rebote progressivo gera resistência real.',
        },
      ],
    },
    16,
    (bar) => {
      const leadCym: CanonicalDrumId = bar % 2 === 0 ? 'crash15' : 'crash17';
      return [
        { step: 0, inst: leadCym, vel: 118 },
        { step: 0, inst: 'kick', vel: 118 },
        { step: 2, inst: 'hihat_open', vel: 96 },
        { step: 2, inst: 'kick', vel: 108 },
        { step: 3, inst: 'kick', vel: 112 },
        { step: 4, inst: 'hihat_open', vel: 102 },
        { step: 4, inst: 'snare', vel: 124 },
        { step: 6, inst: 'hihat_open', vel: 94 },
        { step: 8, inst: 'hihat_open', vel: 100 },
        { step: 8, inst: 'kick', vel: 118 },
        { step: 10, inst: 'hihat_open', vel: 94 },
        { step: 10, inst: 'kick', vel: 108 },
        { step: 11, inst: 'kick', vel: 112 },
        { step: 12, inst: 'hihat_open', vel: 102 },
        { step: 12, inst: 'snare', vel: 124 },
        { step: 14, inst: 'hihat_open', vel: 96 },
      ];
    },
  ),

  makeLesson(
    {
      id: 'w7_l3',
      week: 7,
      lessonNum: 3,
      weekTitle: 'Semana 7 · Velocidade, Bumbo & Rock/Metal',
      weekGoal: 'Elevar precisão e resistência em grooves rápidos, galope de bumbo e acentos no Ride Bell.',
      title: 'Half-Time Breakdown & Virada Explosiva de Arena',
      subtitle: 'Mudando a sensação do tempo pela metade (Caixa no tempo 3) seguido de virada em 16 notas.',
      level: 'Avançado',
      bpm: 132,
      bars: 4,
      narrationScript:
        'Para coroar a sétima semana, vamos dominar uma arma dramática que transforma qualquer música ao vivo: o Half-Time Breakdown! Mesmo com o metrônomo correndo a 132 BPM, jogamos a caixa pesada apenas no tempo três, criando a sensação de que o chão tremeu em câmera lenta — e no quarto compasso explodimos numa virada completa de dezesseis notas com bumbo no meio. Sinta esse peso!',
      focusPieces: ['crash15', 'crash17', 'snare', 'kick', 'tom1', 'tom2', 'floortom'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'Crash + Bumbo', accent: true },
        { count: '2', hand: 'D', piece: 'Crash / China' },
        { count: '3', hand: 'D+E', piece: 'CAIXA HALF-TIME!', accent: true },
        { count: '4', hand: 'D+PÉ', piece: 'Bumbo preparando volta' },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Sensação Half-Time (Meio-Tempo)',
          body: 'Colocar a caixa no tempo 3 em vez de 2 e 4 reduz a sensação percebida pela metade sem mudar o BPM da música — efeito clássico de Rock, Metalcore e Trap.',
        },
        {
          kind: 'notation',
          title: 'Leitura de Quebras de Ritmo (Breakdowns)',
          body: 'Na partitura, o Half-Time salta aos olhos: apenas uma caixa gigante no centro de cada compasso (tempo 3) com bumbos sincopados ao redor.',
        },
        {
          kind: 'vr_tip',
          title: 'Dinâmica Máxima + Precisão',
          body: 'Por haver menos notas na caixa, cada impacto no tempo 3 precisa ser monumental e cravado no milissegundo!',
        },
      ],
      quiz: [
        {
          id: 'w7_l3_q1',
          question: 'Em um groove Half-Time (4/4), em qual tempo a caixa principal normalmente cai?',
          options: ['Tempos 2 e 4', 'Apenas no tempo 3', 'Apenas no tempo 1', 'Em todos os 4 tempos'],
          correctIndex: 1,
          explanation: 'A caixa única no tempo 3 cria a ilusão de metade da velocidade (half-time) preservando o BPM original.',
        },
        {
          id: 'w7_l3_q2',
          question: 'O BPM do metrônomo precisa mudar para tocar um trecho Half-Time?',
          options: [
            'Sim, cai pela metade obrigatoriamente',
            'Não — o BPM continua o mesmo, apenas mudamos onde acentuamos a caixa',
            'Sim, dobra de valor',
            'Não se usa metrônomo em Half-Time',
          ],
          correctIndex: 1,
          explanation: 'O andamento real permanece intacto, permitindo retornar ao groove normal instantaneamente no próximo compasso.',
        },
      ],
    },
    16,
    (bar) => {
      if (bar < 3) {
        return [
          { step: 0, inst: bar % 2 === 0 ? 'crash15' : 'crash17', vel: 120 },
          { step: 0, inst: 'kick', vel: 120 },
          { step: 2, inst: 'kick', vel: 112 },
          { step: 4, inst: 'hihat_open', vel: 102 },
          { step: 6, inst: 'kick', vel: 114 },
          { step: 8, inst: 'crash17', vel: 114 },
          { step: 8, inst: 'snare', vel: 126 },
          { step: 11, inst: 'kick', vel: 110 },
          { step: 12, inst: 'hihat_open', vel: 102 },
          { step: 14, inst: 'kick', vel: 116 },
        ];
      }
      return [
        { step: 0, inst: 'snare', vel: 120 },
        { step: 1, inst: 'snare', vel: 104 },
        { step: 2, inst: 'tom1', vel: 116 },
        { step: 3, inst: 'tom1', vel: 108 },
        { step: 4, inst: 'kick', vel: 116 },
        { step: 5, inst: 'kick', vel: 112 },
        { step: 6, inst: 'tom2', vel: 116 },
        { step: 7, inst: 'tom2', vel: 110 },
        { step: 8, inst: 'snare', vel: 122 },
        { step: 9, inst: 'tom1', vel: 112 },
        { step: 10, inst: 'tom2', vel: 114 },
        { step: 11, inst: 'floortom', vel: 116 },
        { step: 12, inst: 'kick', vel: 118 },
        { step: 13, inst: 'kick', vel: 114 },
        { step: 14, inst: 'snare', vel: 124 },
        { step: 15, inst: 'floortom', vel: 124 },
      ];
    },
  ),

  // ==========================================================================
  // SEMANA 8 — REPERTÓRIO COMPLETO & EXAME FINAL EXPERT (EXPERT)
  // ==========================================================================
  makeLesson(
    {
      id: 'w8_l1',
      week: 8,
      lessonNum: 1,
      weekTitle: 'Semana 8 · Repertório & Exame Final Expert',
      weekGoal: 'Unir leitura à primeira vista, dinâmica, viradas lineares e repertório de palco como um baterista Expert!',
      title: 'Leitura à Primeira Vista (Chart de Estúdio Completo)',
      subtitle: 'Combinando Verso em Chimbal, Pré-Refrão crescendo, Refrão no Ride e Virada Linear.',
      level: 'Expert',
      bpm: 116,
      bars: 8,
      narrationScript:
        'Você chegou à oitava e última semana — nível Expert! Agora vamos pensar como um baterista de estúdio profissional lendo uma música completa. Neste arranjo de oito compassos você vai atravessar um verso controlado no chimbal, um crescendo de pré-refrão, um refrão explosivo no Ride com Crash duplo e uma virada linear fechando o ciclo. Abra a partitura, respire fundo e regaça!',
      focusPieces: ['hihat', 'hihat_open', 'ride17', 'crash15', 'crash17', 'snare', 'kick', 'tom1', 'tom2', 'floortom'],
      sticking: [
        { count: 'C1–C2', hand: 'D+PÉ', piece: 'Verso: Funk-Rock Chimbal' },
        { count: 'C3–C4', hand: 'D+E', piece: 'Pré-Refrão + Virada nos Tons' },
        { count: 'C5–C7', hand: 'D+PÉ', piece: 'Refrão: Ride + Crash Duplo', accent: true },
        { count: 'C8', hand: 'D', piece: 'Virada Linear Expert!', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Arquitetura de uma Música Real',
          body: 'Grandes bateristas contam uma história: começam controlados (verso), criam tensão (pré-refrão) e liberam energia total (refrão).',
        },
        {
          kind: 'notation',
          title: 'Leitura Antecipada (Look-Ahead)',
          body: 'Ao ler a partitura rolando, mantenha o olhar 2 tempos à frente de onde suas mãos estão tocando agora — é assim que músicos leem à primeira vista.',
        },
        {
          kind: 'vr_tip',
          title: 'Transição Sem Engasgos',
          body: 'Preste atenção especial na virada do compasso 4 (subindo do verso ao refrão) e na finalização do compasso 8.',
        },
      ],
      quiz: [
        {
          id: 'w8_l1_q1',
          question: 'Qual é o segredo principal da leitura à primeira vista (sight-reading) na partitura?',
          options: [
            'Olhar apenas para a nota exata que já passou',
            'Manter os olhos sempre 1 ou 2 tempos à frente de onde as mãos estão tocando',
            'Fechar os olhos durante as viradas',
            'Ignorar as barras de compasso',
          ],
          correctIndex: 1,
          explanation: 'O "look-ahead" dá tempo para o cérebro preparar os braços e pés antes de chegar à próxima virada ou prato.',
        },
        {
          id: 'w8_l1_q2',
          question: 'Como um baterista cria sensação de "crescendo" entrando no refrão?',
          options: [
            'Diminuindo o volume até o silêncio',
            'Aumentando progressivamente a intensidade na caixa/tons e abrindo para Crash + Ride',
            'Parando de tocar o bumbo',
            'Desligando a música',
          ],
          correctIndex: 1,
          explanation: 'O crescendo dinâmico aliado à abertura para pratos de maior sustain cria o clímax perfeito para o refrão.',
        },
      ],
    },
    16,
    (bar) => {
      if (bar < 2) {
        return [
          { step: 0, inst: bar === 0 ? 'crash15' : 'hihat', vel: 108 },
          { step: 0, inst: 'kick', vel: 112 },
          { step: 2, inst: 'hihat', vel: 74 },
          { step: 4, inst: 'hihat', vel: 92 },
          { step: 4, inst: 'snare', vel: 116 },
          { step: 6, inst: 'hihat', vel: 74 },
          { step: 7, inst: 'snare', vel: 48 },
          { step: 8, inst: 'hihat', vel: 94 },
          { step: 8, inst: 'kick', vel: 110 },
          { step: 10, inst: 'hihat', vel: 78 },
          { step: 10, inst: 'kick', vel: 106 },
          { step: 12, inst: 'hihat', vel: 92 },
          { step: 12, inst: 'snare', vel: 116 },
          { step: 14, inst: bar === 1 ? 'hihat_open' : 'hihat', vel: 96 },
        ];
      }
      if (bar === 2) {
        return [
          { step: 0, inst: 'hihat_open', vel: 98 },
          { step: 0, inst: 'kick', vel: 114 },
          { step: 2, inst: 'hihat_open', vel: 88 },
          { step: 4, inst: 'hihat_open', vel: 100 },
          { step: 4, inst: 'snare', vel: 118 },
          { step: 6, inst: 'kick', vel: 108 },
          { step: 8, inst: 'hihat_open', vel: 100 },
          { step: 8, inst: 'kick', vel: 114 },
          { step: 10, inst: 'hihat_open', vel: 92 },
          { step: 12, inst: 'snare', vel: 118 },
          { step: 14, inst: 'snare', vel: 108 },
          { step: 15, inst: 'snare', vel: 112 },
        ];
      }
      if (bar === 3) {
        return [
          { step: 0, inst: 'snare', vel: 96 },
          { step: 2, inst: 'snare', vel: 102 },
          { step: 4, inst: 'snare', vel: 108 },
          { step: 6, inst: 'tom1', vel: 110 },
          { step: 8, inst: 'tom1', vel: 114 },
          { step: 10, inst: 'tom2', vel: 116 },
          { step: 12, inst: 'floortom', vel: 120 },
          { step: 12, inst: 'snare', vel: 116 },
          { step: 14, inst: 'floortom', vel: 122 },
          { step: 15, inst: 'kick', vel: 114 },
        ];
      }
      if (bar < 7) {
        const cym: CanonicalDrumId = bar === 4 ? 'crash15' : bar === 6 ? 'crash17' : 'ride20';
        return [
          { step: 0, inst: cym, vel: 118 },
          { step: 0, inst: 'kick', vel: 118 },
          { step: 2, inst: 'ride17', vel: 88 },
          { step: 4, inst: 'ride20', vel: 102 },
          { step: 4, inst: 'snare', vel: 122 },
          { step: 6, inst: 'ride17', vel: 88 },
          { step: 7, inst: 'kick', vel: 108 },
          { step: 8, inst: 'ride20', vel: 104 },
          { step: 8, inst: 'kick', vel: 116 },
          { step: 10, inst: 'ride17', vel: 90 },
          { step: 10, inst: 'kick', vel: 110 },
          { step: 12, inst: 'ride20', vel: 102 },
          { step: 12, inst: 'snare', vel: 122 },
          { step: 14, inst: 'ride17', vel: 90 },
        ];
      }
      // Bar 7 (8th bar): Expert Linear Fill
      return [
        { step: 0, inst: 'snare', vel: 118 },
        { step: 1, inst: 'tom1', vel: 110 },
        { step: 2, inst: 'kick', vel: 116 },
        { step: 3, inst: 'kick', vel: 112 },
        { step: 4, inst: 'tom1', vel: 116 },
        { step: 5, inst: 'tom2', vel: 112 },
        { step: 6, inst: 'kick', vel: 116 },
        { step: 7, inst: 'kick', vel: 112 },
        { step: 8, inst: 'tom2', vel: 116 },
        { step: 9, inst: 'floortom', vel: 116 },
        { step: 10, inst: 'snare', vel: 118 },
        { step: 11, inst: 'floortom', vel: 118 },
        { step: 12, inst: 'crash15', vel: 124 },
        { step: 12, inst: 'crash17', vel: 124 },
        { step: 12, inst: 'kick', vel: 124 },
      ];
    },
  ),

  makeLesson(
    {
      id: 'w8_l2',
      week: 8,
      lessonNum: 2,
      weekTitle: 'Semana 8 · Repertório & Exame Final Expert',
      weekGoal: 'Unir leitura à primeira vista, dinâmica, viradas lineares e repertório de palco como um baterista Expert!',
      title: 'Polirritmia e Groove Progressivo (Acentos em 3 sobre 4)',
      subtitle: 'Deslocando acentos de 3 semicolcheias sobre o pulso 4/4 mantendo a caixa firme no 2 e 4.',
      level: 'Expert',
      bpm: 108,
      bars: 4,
      narrationScript:
        'Penúltima aula da jornada! Vamos explorar um conceito adorado por bateristas progressivos: agrupar acentos de três em três dentro de um compasso quatro por quatro. O Ride Bell e o bumbo desenham uma melodia hipnótica que gira sobre o compasso, enquanto sua mão esquerda mantém a caixa inabalável nos tempos dois e quatro como âncora. Domine isso e seu senso rítmico nunca mais será o mesmo!',
      focusPieces: ['ride20', 'ride17', 'snare', 'kick', 'tom1', 'floortom'],
      sticking: [
        { count: '1', hand: 'D+PÉ', piece: 'Acento #1 (0)', accent: true },
        { count: '1 a', hand: 'D+PÉ', piece: 'Acento #2 (+3)', accent: true },
        { count: '2', hand: 'E', piece: 'CAIXA ÂNCORA', accent: true },
        { count: '2 &', hand: 'D+PÉ', piece: 'Acento #3 (+6)', accent: true },
        { count: '3 e', hand: 'D+PÉ', piece: 'Acento #4 (+9)', accent: true },
        { count: '4', hand: 'E', piece: 'CAIXA ÂNCORA', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Âncora da Caixa no 2 e 4',
          body: 'O segredo de qualquer groove progressivo é manter a caixa no 2 e 4 firme para que o público ainda consiga balançar a cabeça mesmo com a polirritmia!',
        },
        {
          kind: 'notation',
          title: 'Agrupamentos 3-3-3-3-4 (Total = 16)',
          body: 'Quatro grupos de 3 semicolcheias somam 12, mais um fechamento de 4 semicolcheias completam exatamente as 16 subdivisões do compasso 4/4.',
        },
        {
          kind: 'vr_tip',
          title: 'Use a Partitura para Ver o Padrão',
          body: 'Olhe na partitura os acentos do Ride Bell e do Bumbo se deslocando a cada 3 semicolcheias — visualmente fica super intuitivo!',
        },
      ],
      quiz: [
        {
          id: 'w8_l2_q1',
          question: 'Na soma de semicolcheias 3 + 3 + 3 + 3 + 4, quantas subdivisões temos ao todo?',
          options: ['12', '14', '16 (exatamente 1 compasso 4/4)', '20'],
          correctIndex: 2,
          explanation: '3+3+3+3+4 = 16 semicolcheias, encaixando perfeitamente dentro de um compasso 4/4 com sensação polirrítmica.',
        },
        {
          id: 'w8_l2_q2',
          question: 'Por que manter a caixa no 2 e 4 ajuda em grooves progressivos?',
          options: [
            'Porque ancora o pulso 4/4 para o ouvinte e para o restante da banda',
            'Porque impede o bumbo de soar',
            'Porque transforma a música em valsa',
            'Não ajuda em nada',
          ],
          correctIndex: 0,
          explanation: 'O backbeat no 2 e 4 age como um farol rítmico enquanto o bumbo e o prato passeiam pelos agrupamentos ímpares.',
        },
      ],
    },
    16,
    (bar) => {
      const steps: PatternStep[] = [];
      const accentSteps = [0, 3, 6, 9, 12];
      for (let s = 0; s < 16; s++) {
        const isPoly = accentSteps.includes(s);
        if (isPoly) {
          steps.push({ step: s, inst: s === 0 && bar === 0 ? 'crash15' : 'ride20', vel: 112 });
          if (s !== 12) steps.push({ step: s, inst: 'kick', vel: 112 });
        } else if (s % 2 === 0) {
          steps.push({ step: s, inst: 'ride17', vel: 74 });
        }
        if (s === 4 || s === 12) {
          steps.push({ step: s, inst: 'snare', vel: 122 });
        }
        if (s === 7 || s === 15) {
          steps.push({ step: s, inst: 'snare', vel: 48 });
        }
      }
      return steps;
    },
  ),

  makeLesson(
    {
      id: 'w8_l3',
      week: 8,
      lessonNum: 3,
      weekTitle: 'Semana 8 · Repertório & Exame Final Expert',
      weekGoal: 'Unir leitura à primeira vista, dinâmica, viradas lineares e repertório de palco como um baterista Expert!',
      title: 'Exame Final Expert: Solo & Show Completo Paradiddle',
      subtitle: 'O teste supremo: Funk, Hard Rock, Galope, Paradiddles Orquestrados e Final de Estádio!',
      level: 'Expert',
      bpm: 136,
      bars: 8,
      narrationScript:
        'Chegou o grande momento: seu Exame Final Expert do Paradiddle Studio! Durante oito semanas você saiu do zero absoluto e dominou leitura de partitura, colcheias, rudimentos, notas fantasmas, estilos musicais e viradas lineares. Agora é hora de colocar tudo no palco num show completo de oito compassos a 136 BPM. Mostre tudo que aprendeu, conquiste as três estrelas e torne-se uma Lenda da Bateria!',
      focusPieces: [
        'kick',
        'snare',
        'hihat',
        'hihat_open',
        'ride17',
        'ride20',
        'crash15',
        'crash17',
        'tom1',
        'tom2',
        'floortom',
      ],
      sticking: [
        { count: 'C1–C2', hand: 'D+PÉ', piece: 'Abertura Rock Arena (Crash + Bell)', accent: true },
        { count: 'C3–C4', hand: 'D+E', piece: 'Groove Sync + Ghost Notes' },
        { count: 'C5–C6', hand: 'PÉ', piece: 'Galope Metal + Crash Duplo', accent: true },
        { count: 'C7–C8', hand: 'D', piece: 'Solo Linear + Final Explosivo!', accent: true },
      ],
      theoryCards: [
        {
          kind: 'technique',
          title: 'Controle Total do Kit em 136 BPM',
          body: 'Respire fundo, mantenha os ombros baixos e confie na memória muscular que você construiu ao longo das 8 semanas!',
        },
        {
          kind: 'notation',
          title: 'Partitura de Show Completo',
          body: 'Todos os elementos estudados no curso aparecem aqui: cabeças em X, Bell, Ghost Notes, Semicolcheias, Galope e Virada Linear.',
        },
        {
          kind: 'vr_tip',
          title: 'Pronto para o Palco & Comunidade!',
          body: 'Após zerar o Exame Final, você está pronto para tocar faixas Expert da Comunidade, competir no Multiplayer ao vivo e criar suas próprias partituras no Studio 3D!',
        },
      ],
      quiz: [
        {
          id: 'w8_l3_q1',
          question: 'Ao combinar dinâmica (ghost notes + acentos), leitura PAS e tempo estável, qual é a maior qualidade de um baterista Expert?',
          options: [
            'Tocar sempre no volume máximo do início ao fim',
            'Servir à música com precisão rítmica, dinâmica musical e domínio técnico limpo',
            'Ignorar os outros instrumentos da banda',
            'Nunca usar metrônomo',
          ],
          correctIndex: 1,
          explanation: 'O verdadeiro nível Expert une técnica, leitura, groove firme e sensibilidade musical para fazer a banda inteira brilhar.',
        },
        {
          id: 'w8_l3_q2',
          question: 'Se um compasso 4/4 está em 120 BPM, quantos segundos exatos dura esse compasso inteiro?',
          options: ['1 segundo', '2 segundos', '4 segundos', '8 segundos'],
          correctIndex: 1,
          explanation: 'A 120 BPM temos 2 batidas por segundo (0,5 s por tempo); logo, 4 tempos duram exatamente 2,0 segundos!',
        },
      ],
    },
    16,
    (bar) => {
      if (bar < 2) {
        return [
          { step: 0, inst: bar === 0 ? 'crash15' : 'crash17', vel: 122 },
          { step: 0, inst: 'kick', vel: 120 },
          { step: 2, inst: 'ride20', vel: 96 },
          { step: 4, inst: 'ride20', vel: 104 },
          { step: 4, inst: 'snare', vel: 124 },
          { step: 6, inst: 'ride20', vel: 96 },
          { step: 7, inst: 'kick', vel: 112 },
          { step: 8, inst: 'ride20', vel: 106 },
          { step: 8, inst: 'kick', vel: 118 },
          { step: 10, inst: 'ride20', vel: 96 },
          { step: 10, inst: 'kick', vel: 112 },
          { step: 12, inst: 'ride20', vel: 104 },
          { step: 12, inst: 'snare', vel: 124 },
          { step: 14, inst: 'ride20', vel: 98 },
        ];
      }
      if (bar < 4) {
        return [
          { step: 0, inst: 'hihat', vel: 96 },
          { step: 0, inst: 'kick', vel: 116 },
          { step: 2, inst: 'hihat', vel: 76 },
          { step: 3, inst: 'kick', vel: 104 },
          { step: 4, inst: 'hihat', vel: 94 },
          { step: 4, inst: 'snare', vel: 122 },
          { step: 6, inst: 'hihat', vel: 78 },
          { step: 7, inst: 'snare', vel: 50 },
          { step: 8, inst: 'hihat', vel: 96 },
          { step: 9, inst: 'snare', vel: 50 },
          { step: 10, inst: 'hihat', vel: 82 },
          { step: 10, inst: 'kick', vel: 114 },
          { step: 12, inst: 'hihat', vel: 94 },
          { step: 12, inst: 'snare', vel: 122 },
          { step: 14, inst: 'hihat_open', vel: 104 },
        ];
      }
      if (bar < 6) {
        return [
          { step: 0, inst: bar === 4 ? 'crash15' : 'crash17', vel: 122 },
          { step: 0, inst: 'kick', vel: 120 },
          { step: 2, inst: 'hihat_open', vel: 96 },
          { step: 2, inst: 'kick', vel: 110 },
          { step: 3, inst: 'kick', vel: 114 },
          { step: 4, inst: 'hihat_open', vel: 104 },
          { step: 4, inst: 'snare', vel: 126 },
          { step: 6, inst: 'hihat_open', vel: 96 },
          { step: 8, inst: 'hihat_open', vel: 102 },
          { step: 8, inst: 'kick', vel: 120 },
          { step: 10, inst: 'hihat_open', vel: 96 },
          { step: 10, inst: 'kick', vel: 110 },
          { step: 11, inst: 'kick', vel: 114 },
          { step: 12, inst: 'hihat_open', vel: 104 },
          { step: 12, inst: 'snare', vel: 126 },
          { step: 14, inst: 'hihat_open', vel: 98 },
        ];
      }
      if (bar === 6) {
        return [
          { step: 0, inst: 'tom1', vel: 118 },
          { step: 1, inst: 'snare', vel: 82 },
          { step: 2, inst: 'snare', vel: 84 },
          { step: 3, inst: 'snare', vel: 88 },
          { step: 4, inst: 'tom2', vel: 118 },
          { step: 5, inst: 'snare', vel: 84 },
          { step: 6, inst: 'kick', vel: 116 },
          { step: 7, inst: 'kick', vel: 114 },
          { step: 8, inst: 'floortom', vel: 120 },
          { step: 9, inst: 'tom1', vel: 112 },
          { step: 10, inst: 'tom2', vel: 114 },
          { step: 11, inst: 'floortom', vel: 118 },
          { step: 12, inst: 'snare', vel: 122 },
          { step: 13, inst: 'snare', vel: 114 },
          { step: 14, inst: 'kick', vel: 118 },
          { step: 15, inst: 'kick', vel: 118 },
        ];
      }
      // Bar 7 (8th bar): Grand Finale!
      return [
        { step: 0, inst: 'snare', vel: 120 },
        { step: 1, inst: 'tom1', vel: 116 },
        { step: 2, inst: 'tom2', vel: 118 },
        { step: 3, inst: 'floortom', vel: 120 },
        { step: 4, inst: 'kick', vel: 120 },
        { step: 5, inst: 'kick', vel: 118 },
        { step: 6, inst: 'snare', vel: 122 },
        { step: 7, inst: 'tom1', vel: 116 },
        { step: 8, inst: 'tom2', vel: 120 },
        { step: 9, inst: 'floortom', vel: 122 },
        { step: 10, inst: 'kick', vel: 120 },
        { step: 11, inst: 'kick', vel: 120 },
        { step: 12, inst: 'crash15', vel: 127 },
        { step: 12, inst: 'crash17', vel: 127 },
        { step: 12, inst: 'kick', vel: 127 },
      ];
    },
  ),
];

export const COURSE_WEEKS: CourseWeekGroup[] = Array.from({ length: 8 }, (_, idx) => {
  const weekNum = idx + 1;
  const lessons = COURSE_LESSONS.filter((l) => l.week === weekNum);
  return {
    week: weekNum,
    title: lessons[0]?.weekTitle ?? `Semana ${weekNum}`,
    goal: lessons[0]?.weekGoal ?? '',
    level: lessons[0]?.level ?? 'Iniciante',
    lessons,
  };
});

export const TOTAL_COURSE_LESSONS = COURSE_LESSONS.length;
export const TOTAL_COURSE_STARS = COURSE_LESSONS.length * 3;
