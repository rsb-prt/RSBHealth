/** Instruções curtas de como fazer cada medida manual (texto da ajuda "?" em Dados › Medidas manuais). */
export type CampoMedida = 'data' | 'peitoral' | 'cintura' | 'abdomen' | 'braco' | 'bracoEsq' | 'coxa' | 'coxaEsq' | 'peso' | 'gordura';

export interface AjudaMedida {
  titulo: string;
  /** Onde medir, numa frase. */
  onde: string;
  /** Passos curtos. */
  passos: string[];
}

const FITA = 'Fita com trava, paralela ao chão, justa na pele sem apertar.';

export const AJUDA_MEDIDAS: Record<CampoMedida, AjudaMedida> = {
  data: {
    titulo: 'Quando medir',
    onde: 'Uma vez por semana, sempre no mesmo dia e nas mesmas condições.',
    passos: [
      'De manhã, ao acordar, depois de ir ao banheiro e antes de comer ou beber.',
      'Antes do treino: o músculo inchado depois do exercício aumenta braço e coxa.',
      'O que importa é a tendência de várias semanas, não uma medida isolada.'
    ]
  },
  peitoral: {
    titulo: 'Peitoral',
    onde: 'Na linha dos mamilos, passando por baixo das axilas e pela parte mais larga das costas (escápulas).',
    passos: [
      'Em pé, braços relaxados ao lado do corpo, sem camisa.',
      'Meça no fim de uma expiração normal, sem inflar o peito nem contrair.',
      FITA,
      'Peça ajuda ou confira no espelho se a fita está na mesma altura nas costas.'
    ]
  },
  cintura: {
    titulo: 'Cintura',
    onde: 'No ponto médio entre a última costela e o topo do osso do quadril (em geral a parte mais estreita do tronco).',
    passos: [
      'Em pé, pés juntos, braços soltos ao lado do corpo, sem camisa.',
      'Meça no fim de uma expiração normal, sem encolher nem estufar a barriga.',
      FITA,
      'Meça 2 vezes; se diferirem mais de 0,5 cm, meça a 3ª e anote a média.'
    ]
  },
  abdomen: {
    titulo: 'Abdômen',
    onde: 'Na altura do umbigo, passando por cima dele.',
    passos: [
      'Em pé, relaxado, olhando para a frente.',
      'Meça no fim de uma expiração normal, sem encolher a barriga.',
      FITA,
      'Confira no espelho se a fita não desce nas costas.'
    ]
  },
  braco: {
    titulo: 'Braço direito',
    onde: 'No ponto médio entre a ponta do ombro e a ponta do cotovelo.',
    passos: [
      'Braço relaxado e esticado ao lado do corpo (não contraído).',
      'Meça os dois braços do mesmo jeito; diferença de até 1 cm entre eles é comum.',
      'Fita perpendicular ao braço, justa sem afundar a pele.',
      'Se preferir medir contraído, faça sempre assim, para comparar igual com igual.'
    ]
  },
  bracoEsq: {
    titulo: 'Braço esquerdo',
    onde: 'No ponto médio entre a ponta do ombro e a ponta do cotovelo.',
    passos: [
      'Braço relaxado e esticado ao lado do corpo (não contraído).',
      'Meça os dois braços do mesmo jeito; diferença de até 1 cm entre eles é comum.',
      'Fita perpendicular ao braço, justa sem afundar a pele.',
      'Se preferir medir contraído, faça sempre assim, para comparar igual com igual.'
    ]
  },
  coxa: {
    titulo: 'Coxa direita',
    onde: 'No ponto médio entre a dobra da virilha e o topo da patela (joelho).',
    passos: [
      'Em pé, pés afastados na largura do quadril, peso igual nas duas pernas.',
      'Músculo relaxado; meça as duas pernas do mesmo jeito.',
      'Fita paralela ao chão, justa sem afundar a pele.',
      'Uma marquinha de caneta no 1º dia ajuda a achar o mesmo ponto.'
    ]
  },
  coxaEsq: {
    titulo: 'Coxa esquerda',
    onde: 'No ponto médio entre a dobra da virilha e o topo da patela (joelho).',
    passos: [
      'Em pé, pés afastados na largura do quadril, peso igual nas duas pernas.',
      'Músculo relaxado; meça as duas pernas do mesmo jeito.',
      'Fita paralela ao chão, justa sem afundar a pele.',
      'Uma marquinha de caneta no 1º dia ajuda a achar o mesmo ponto.'
    ]
  },
  peso: {
    titulo: 'Peso',
    onde: 'Ao acordar, depois de urinar e antes de comer ou beber.',
    passos: [
      'Sem roupa (ou sempre com a mesma roupa leve).',
      'Balança em piso firme e plano, sempre no mesmo lugar.',
      'Fique parado, com o peso igual nos dois pés.',
      'Só preencha se o peso não vier do Apple Health. Oscilar 1 kg de um dia para outro é normal (água e sal).'
    ]
  },
  gordura: {
    titulo: 'Gordura corporal (bioimpedância)',
    onde: 'Na balança de bioimpedância, nas mesmas condições do peso.',
    passos: [
      'Pés descalços, limpos e secos, apoiados sobre os eletrodos.',
      'Na balança de 8 eletrodos, segure a alça com os braços esticados, longe do corpo.',
      'Não meça depois de treinar, de sauna, de banho quente ou de beber álcool: a hidratação muda o resultado.',
      'Variar 1 a 2 pontos de um dia para outro é normal; olhe a tendência. Não use com marca-passo.'
    ]
  }
};
