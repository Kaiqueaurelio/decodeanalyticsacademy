/**
 * Fontes legais gratuitas validadas em 20/12/2026 (PDF conferido: HTTP
 * 200/206 + assinatura %PDF) para os 14 títulos da biblioteca cujo arquivo
 * no storage não abre. Só entra quando a sondagem do arquivo cadastrado
 * falha; se a administração reenviar o arquivo, o do banco manda.
 * Quando o título exato não tem edição gratuita legal, entra material
 * equivalente do mesmo tema, declarado em `realTitle`/`source`.
 */
export type ValidatedBookLink = {
  source: string;
  realTitle: string;
  url: string;
  /** Idioma da edição gratuita quando não é português. */
  language?: 'en';
  /** true quando é material equivalente do tema, não o título exato. */
  equivalent?: boolean;
};

const VALIDATED: Record<string, ValidatedBookLink> = {
  'aplicacoes de machine learning': {
    source: 'Editora Científica Digital (CC BY 4.0)',
    realTitle: 'Machine Learning: Teoria, Prática e Aplicações Avançadas',
    equivalent: true,
    url: 'https://downloads.editoracientifica.com.br/books/978-65-83998-86-6.pdf',
  },
  'linguagem c avancado': {
    source: 'SoftUni (CC BY-NC-SA)',
    realTitle: 'Programming Basics with C#',
    language: 'en',
    equivalent: true,
    url: 'https://raw.githubusercontent.com/SoftUni/Programming-Basics-Book-CSharp-EN/master/resources/Programming-Basics-CSharp-Book-and-Video-Lessons-Nakov-v2019.pdf',
  },
  'arduino guia do iniciante': {
    source: 'UVV (CC BY-NC 3.0)',
    realTitle: 'Curso Básico de Arduino',
    equivalent: true,
    url: 'https://disciplinas.uvv.br/assets/arduino/apostila_curso_basico_de_arduino.pdf',
  },
  'arduino basico guia de iniciacao': {
    source: 'UVV (CC BY-NC 3.0)',
    realTitle: 'Curso Básico de Arduino',
    equivalent: true,
    url: 'https://disciplinas.uvv.br/assets/arduino/apostila_curso_basico_de_arduino.pdf',
  },
  'java e orientacao a objetos': {
    source: 'Green Tea Press (CC BY-NC-SA)',
    realTitle: 'Think Java',
    language: 'en',
    equivalent: true,
    url: 'https://greenteapress.com/thinkjava7/thinkjava2.pdf',
  },
  'sistemas operacionais conceitos e mecanismos': {
    source: 'UFPR (CC BY-NC-SA 3.0)',
    realTitle: 'Sistemas Operacionais: Conceitos e Mecanismos',
    url: 'https://wiki.inf.ufpr.br/maziero/lib/exe/fetch.php?media=socm:socm-livro.pdf',
  },
  'computacao matematica discreta': {
    source: 'Open Math Books (CC BY-SA)',
    realTitle: 'Discrete Mathematics: An Open Introduction',
    language: 'en',
    equivalent: true,
    url: 'https://discrete.openmathbooks.org/pdfs/dmoi4.pdf',
  },
  'a internet das coisas': {
    source: 'Springer Open Access (CC BY 4.0)',
    realTitle: 'Embedded System Design: Foundations of Cyber-Physical Systems and the Internet of Things',
    language: 'en',
    equivalent: true,
    url: 'https://link.springer.com/content/pdf/10.1007/978-3-030-60910-8.pdf',
  },
  'inteligencia artificial avancos e tendencias': {
    source: 'IEA/USP (acesso aberto, CC)',
    realTitle: 'Inteligência Artificial: Avanços e Tendências',
    url: 'https://biblioteca.unisced.edu.mz/bitstreams/c18efcb6-f72f-436a-87cc-5e22eb2be867/download',
  },
  'inteligencia artificial': {
    source: 'IEA/USP (acesso aberto, CC)',
    realTitle: 'Inteligência Artificial: Avanços e Tendências',
    url: 'https://biblioteca.unisced.edu.mz/bitstreams/c18efcb6-f72f-436a-87cc-5e22eb2be867/download',
  },
  'logica de programacao para iniciantes': {
    source: 'IFTM (distribuição gratuita com autoria)',
    realTitle: 'Apostila de Lógica de Programação',
    equivalent: true,
    url: 'http://waltenomartins.com.br/logprog_apLogica.pdf',
  },
  'introducao a algoritmos e programacao': {
    source: 'Autores/UNIPAMPA (site do autor)',
    realTitle: 'Introdução a Algoritmos e Programação',
    url: 'http://www.ferrari.pro.br/home/documents/FFerrari-CCechinel-Introducao-a-algoritmos.pdf',
  },
  'algoritmos e programacao': {
    source: 'Autores/UNIPAMPA (site do autor)',
    realTitle: 'Introdução a Algoritmos e Programação',
    url: 'http://www.ferrari.pro.br/home/documents/FFerrari-CCechinel-Introducao-a-algoritmos.pdf',
  },
  'algoritmos e estruturas de dados 1': {
    source: 'PALNI Open Press (CC BY 4.0)',
    realTitle: 'An Open Guide to Data Structures and Algorithms',
    language: 'en',
    equivalent: true,
    url: 'https://pressbooks.palni.org/anopenguidetodatastructuresandalgorithms/open/download?type=pdf',
  },
  'pentest em aplicacoes web': {
    source: 'OWASP (CC BY-SA 4.0)',
    realTitle: 'OWASP Web Security Testing Guide v4.2',
    language: 'en',
    equivalent: true,
    url: 'https://github.com/OWASP/wstg/releases/download/v4.2/wstg-v4.2.pdf',
  },
};

export function validatedBookFor(normalizedTitle: string): ValidatedBookLink | null {
  return VALIDATED[normalizedTitle] || null;
}
